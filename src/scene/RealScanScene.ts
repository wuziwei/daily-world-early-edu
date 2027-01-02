import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ScanModelConfig } from '../data/types';
import { AnatomyOrganRig, buildBiologicalOrganRig } from './biologicalAnatomy3D';
import { getContourAwareCutFacePBR } from './cutFaceTextures';
import { GenericHotspot, GenericSceneCallbacks, GenericSceneState } from './DailyItemScene';
import { applySilhouetteToGroup, SharedStageRuntime } from './sharedRuntime';
import { ExactSliceData, extractExactSliceData } from './sliceContour';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface RealScanSceneCallbacks extends GenericSceneCallbacks {
  onLoadingChange?: (loading: boolean, errorMessage?: string) => void;
  onDissectChange?: (level: number, axis: 'none' | 'x' | 'y' | 'z') => void;
}

interface TrackedMaterial {
  mat: THREE.MeshStandardMaterial;
  origTransparent: boolean;
  origOpacity: number;
  origDepthWrite: boolean;
  isGlass: boolean;
}

/** 翻转 PlaneGeometry 的 U 或 V 方向，确保左右/上下/前后两半切面贴图与真实轮廓坐标严格同向 */
function flipPlaneUV(geo: THREE.PlaneGeometry, flipU: boolean, flipV: boolean): void {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    if (flipU) uv.setX(i, 1 - uv.getX(i));
    if (flipV) uv.setY(i, 1 - uv.getY(i));
  }
  uv.needsUpdate = true;
}

/**
 * 数据驱动的 100% 棚拍照片扫描级（Poly Haven CC0 + NVIDIA SimReady CC BY 4.0）真实 3D 生物解剖场景引擎
 * 核心能力：
 * - 无托盘纯净影棚接影，精准子网格筛选（onlyNodes / hideNodes）与物理光学透明玻璃；
 * - 支持「完整(0%) → 切开剖面(50%) → 3D 生物器官立体拆解(100%)」连续平滑拆解与滑块自由拖动；
 * - 支持「纵切(x) ↔ 横切(y)」实时双切面切换，以及硬骨鱼类「矢状面(z)」生物剖面解剖；
 * - 切开态采用「WebGL Stencil Buffer 像素级硬裁切 + 512px 轮廓距离场 PBR 贴图」双保险，零外溢穿帮；
 * - 拆解态支持直接用鼠标/手指点击 3D 立体拆出的果核、种子、囊瓣、蒜瓣、鱼鳔、脊椎等器官触发弹跳讲解。
 */
export class RealScanScene {
  private runtime: SharedStageRuntime;
  private itemId: string;
  private config: ScanModelConfig;
  private callbacks: RealScanSceneCallbacks;
  private active = false;

  private root: THREE.Group;
  private wholeGroup: THREE.Group; // Stage 0 未切开的完整扫描模型（零接缝、零 Stencil 开销）
  private splitContainer: THREE.Group; // 切开/拆解态容器（仅在 dissectAnim > 0.003 时显示）
  private halfA: THREE.Group; // x切:左半 / y切:上半 / z切:后背侧鱼身(正对镜头展示完整鱼体解剖)
  private halfB: THREE.Group; // x切:右半 / y切:下半 / z切:前侧银鳞鱼皮盖

  private activeCutAxis: 'none' | 'x' | 'y' | 'z';
  private sourcePivot: THREE.Group | null = null;
  private wholeReference: THREE.Object3D | null = null;
  private normalizedScale = 1;
  private normalizedCenter = new THREE.Vector3();
  private scaledSize = new THREE.Vector3(1, 1, 1);

  private clipPlaneA = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.001);
  private clipPlaneB = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.001);
  private sliceData: ExactSliceData | null = null;
  private sliceCoreLocal: THREE.Vector3 | null = null;
  private organRig: AnatomyOrganRig | null = null;
  private capMaterials: THREE.MeshPhysicalMaterial[] = [];
  private stencilMeshes: THREE.Object3D[] = [];

  private loaded = false;
  private loading = true;
  private loadError: string | null = null;
  private resolvedFloorY = -1.0;
  private wholeMaterials: TrackedMaterial[] = [];
  private splitMaterials: TrackedMaterial[] = [];
  private anchors: Record<string, THREE.Vector3> = {};

  private state: GenericSceneState;
  /** 目标拆解深度：0=完整，0.5=切开剖面，1.0=核心生物器官立体拆解 */
  private dissectTarget = 0;
  private dissectAnim = 0;
  private organElapsed = 0;
  private organPulse = 0;
  private nudgeTime = 0;
  private nudgeAmp = 0;
  private autoSpin = false;
  private spinAngle = 0;
  private pointerDown = new THREE.Vector2();
  private isPointerDown = false;
  private raycaster = new THREE.Raycaster();
  private silhouetteMode = false;
  private savedSilhouetteMats = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private disposed = false;

  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;

  constructor(
    runtime: SharedStageRuntime,
    itemId: string,
    config: ScanModelConfig,
    callbacks: RealScanSceneCallbacks
  ) {
    this.runtime = runtime;
    this.itemId = itemId;
    this.config = config;
    this.callbacks = callbacks;
    this.activeCutAxis = config.splitAxis;
    this.resolvedFloorY = config.standY ?? -1.0;

    for (const [partId, vec] of Object.entries(config.anchors)) {
      this.anchors[partId] = new THREE.Vector3(vec[0], vec[1], vec[2]);
    }

    this.state = {
      itemId,
      stageIndex: 0,
      selectedPart: this.config.partOrder[0],
      xrayMode: false,
      progressCurrent: 0,
      progressTotal: 0,
      progressLabel: '',
      isSplitOpen: false,
    };

    this.root = new THREE.Group();
    this.root.visible = false;

    this.wholeGroup = new THREE.Group();
    this.splitContainer = new THREE.Group();
    this.splitContainer.visible = false;
    this.halfA = new THREE.Group();
    this.halfB = new THREE.Group();
    this.splitContainer.add(this.halfA, this.halfB);

    this.root.add(this.wholeGroup, this.splitContainer);
    this.runtime.scene.add(this.root);

    this.onPointerDownBound = (e: PointerEvent) => {
      if (!this.active) return;
      this.isPointerDown = true;
      this.pointerDown.set(e.clientX, e.clientY);
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      this.isPointerDown = false;
      if (!this.active || !this.loaded || this.runtime.interactionLocked) return;
      const threshold = e.pointerType === 'touch' ? 18 : 7;
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > threshold) return;

      // 优先检测是否直接点击了 3D 立体拆出的内部生物器官（果核、种子、囊瓣、蒜瓣、鱼鳔、脊椎等）
      if (this.organRig && this.dissectAnim > 0.16 && this.organRig.pickables.length > 0) {
        const rect = this.runtime.renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        this.raycaster.setFromCamera(ndc, this.runtime.camera);
        const hits = this.raycaster.intersectObjects(this.organRig.pickables, true);
        if (hits.length > 0) {
          const hitPartId = hits[0].object.userData?.anatomyPartId as string | undefined;
          if (hitPartId) {
            this.organPulse = 1.0;
            this.focusPart(hitPartId, true);
            return;
          }
        }
      }

      this.performPrimaryAction();
    };

    this.loadPhotogrammetryAsset();
    this.bindPointerEvents();
  }

  /** 是否支持拆解交互 */
  public canDissect(): boolean {
    return this.config.splitAxis !== 'none';
  }

  /** 是否支持在舞台实时切换「纵切(x) / 横切(y)」双切面方向 */
  public canToggleCutAxis(): boolean {
    if (this.config.dualCutAxis === false) return false;
    return this.config.splitAxis === 'x' || this.config.splitAxis === 'y';
  }

  public getCutAxis(): 'none' | 'x' | 'y' | 'z' {
    return this.activeCutAxis;
  }

  public getDissectLevel(): number {
    return this.dissectTarget;
  }

  public getAutoSpin(): boolean {
    return this.autoSpin;
  }

  public setAutoSpin(enabled: boolean): void {
    this.autoSpin = enabled;
  }

  /** 连续设置拆解深度（0=完整，0.5=切开剖面，1=3D 生物核心立体拆出） */
  public setDissectLevel(level: number, syncStage = true): void {
    if (this.config.splitAxis === 'none') return;
    const clamped = Math.max(0, Math.min(1, level));
    const wasClosed = this.dissectTarget <= 0.03;
    this.dissectTarget = clamped;
    this.state.isSplitOpen = clamped > 0.03;

    if (syncStage) {
      const nextStage = clamped < 0.14 ? 0 : clamped < 0.72 ? 1 : 2;
      if (nextStage !== this.state.stageIndex) {
        this.state.stageIndex = nextStage;
        this.state.selectedPart = this.config.partOrder[nextStage] ?? this.config.partOrder[0];
      }
      if (wasClosed && clamped > 0.14) {
        this.frameDissectedCamera(this.activeCutAxis, clamped);
      } else if (!wasClosed && clamped <= 0.03) {
        this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
      }
    }

    this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
    this.emitState();
  }

  /** 实时切换「纵切 (x)」与「横切 (y)」双切面方向并动态重建 Stencil 剖面与生物内部结构 */
  public setCutAxis(nextAxis: 'x' | 'y'): void {
    if (!this.canToggleCutAxis() || this.activeCutAxis === nextAxis) return;
    this.activeCutAxis = nextAxis;
    if (this.loaded && this.sourcePivot && this.wholeReference) {
      this.rebuildSplitForAxis(nextAxis);
      if (this.state.xrayMode) {
        this.applyXrayToMaterials(true);
      }
      // 切换切面方向时自动确保处于切开态（若原本为完整态则优雅打开到 55%）
      if (this.dissectTarget < 0.45) {
        this.dissectTarget = 0.52;
        this.state.isSplitOpen = true;
        this.state.stageIndex = 1;
        this.state.selectedPart = this.config.partOrder[1];
      }
      this.frameDissectedCamera(nextAxis, this.dissectTarget);
      this.callbacks.onActionSound('split');
      this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
      this.emitState();
    }
  }

  /** 根据 onlyNodes / hideNodes 剔除多变体杂物或过长配件，仅留精选主角 */
  private filterSourceNodes(raw: THREE.Object3D): void {
    const onlySet = this.config.onlyNodes ? new Set(this.config.onlyNodes) : null;
    const hideSet = this.config.hideNodes ? new Set(this.config.hideNodes) : null;
    if (!onlySet && !hideSet) return;

    const keepObjects = new Set<THREE.Object3D>();
    if (onlySet) {
      raw.traverse((obj) => {
        if (onlySet.has(obj.name)) {
          obj.traverse((sub) => keepObjects.add(sub));
          let cur: THREE.Object3D | null = obj.parent;
          while (cur) {
            keepObjects.add(cur);
            cur = cur.parent;
          }
        }
      });
    }

    const toRemove: THREE.Object3D[] = [];
    raw.traverse((obj) => {
      if (obj === raw) return;
      if (hideSet && hideSet.has(obj.name)) {
        toRemove.push(obj);
      } else if (onlySet && keepObjects.size > 0 && !keepObjects.has(obj)) {
        toRemove.push(obj);
      }
    });
    for (const node of toRemove) {
      node.parent?.remove(node);
    }
  }

  /** 材质精细化升级：物理清晰玻璃镜片、双面植物绒毛/叶片、8x 各向异性清晰纹理 */
  private enhanceClonedMaterial(
    origMat: THREE.Material,
    clipPlane: THREE.Plane | null,
    targetList: TrackedMaterial[]
  ): THREE.MeshStandardMaterial {
    const std = origMat as THREE.MeshStandardMaterial;
    const matName = (std.name || '').toLowerCase();
    const isGlass =
      /(glass|lense|\blens\b)/.test(matName) && !/(body|frame|rim|mount|cap|ring)/.test(matName);

    let result: THREE.MeshStandardMaterial;
    if (isGlass) {
      result = new THREE.MeshPhysicalMaterial({
        name: std.name,
        color: new THREE.Color(0xd2ebf8),
        roughness: 0.04,
        metalness: 0.0,
        transparent: true,
        opacity: 0.3,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 0.92,
        envMapIntensity: 1.45,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      result.userData = { ...result.userData, isGlass: true };
    } else {
      result = std.clone();
      if (result.map) result.map.anisotropy = 8;
      if (result.normalMap) result.normalMap.anisotropy = 8;
      if (result.roughnessMap) result.roughnessMap.anisotropy = 8;
      if (result.alphaTest > 0) {
        result.side = THREE.DoubleSide;
      }
      result.envMapIntensity = 0.96;
    }

    if (clipPlane) {
      result.clippingPlanes = [clipPlane];
      result.clipShadows = true;
    }

    targetList.push({
      mat: result,
      origTransparent: result.transparent,
      origOpacity: result.opacity,
      origDepthWrite: result.depthWrite,
      isGlass,
    });
    return result;
  }

  /** 为单半切块构建 WebGL Stencil Buffer 写入 Pass（BackSide +1, FrontSide -1） */
  private createStencilPassGroup(
    sourceShell: THREE.Object3D,
    clipPlane: THREE.Plane,
    baseOrder: number
  ): THREE.Group {
    const group = new THREE.Group();

    const makePassMat = (isBack: boolean) =>
      new THREE.MeshBasicMaterial({
        side: isBack ? THREE.BackSide : THREE.FrontSide,
        clippingPlanes: [clipPlane],
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        stencilWrite: true,
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilFail: isBack ? THREE.IncrementWrapStencilOp : THREE.DecrementWrapStencilOp,
        stencilZFail: isBack ? THREE.IncrementWrapStencilOp : THREE.DecrementWrapStencilOp,
        stencilZPass: isBack ? THREE.IncrementWrapStencilOp : THREE.DecrementWrapStencilOp,
      });

    const backMat = makePassMat(true);
    const frontMat = makePassMat(false);

    const buildClone = (mat: THREE.Material, order: number) => {
      const c = sourceShell.clone(true);
      c.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.material = mat;
          m.castShadow = false;
          m.receiveShadow = false;
          m.renderOrder = order;
        }
      });
      return c;
    };

    const backClone = buildClone(backMat, baseOrder);
    const frontClone = buildClone(frontMat, baseOrder + 1);
    group.add(backClone, frontClone);
    this.stencilMeshes.push(group);
    return group;
  }

  /** 清理旧的剖切容器资源（支持纵切↔横切零泄漏瞬切） */
  private clearSplitResources(): void {
    const keepGeos = new Set<THREE.BufferGeometry>();
    const keepTex = new Set<THREE.Texture>();
    // 完整模型与源网格共享几何体与贴图，只释放剖切过程新创建的几何体和材质
    this.wholeGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) keepGeos.add(mesh.geometry);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as unknown as Record<string, unknown>;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
            if (std[key] instanceof THREE.Texture) keepTex.add(std[key] as THREE.Texture);
          }
        });
      }
    });

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.splitContainer.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !keepGeos.has(mesh.geometry) && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        });
      }
    });

    this.halfA.clear();
    this.halfB.clear();
    this.splitContainer.clear();
    this.splitContainer.add(this.halfA, this.halfB);
    this.splitMaterials = [];
    this.capMaterials = [];
    this.stencilMeshes = [];
    this.organRig = null;
    this.sliceData = null;
    this.sliceCoreLocal = null;
  }

  private prepareShellClone(
    clone: THREE.Object3D,
    clipPlane: THREE.Plane | null,
    targetList: TrackedMaterial[]
  ): void {
    clone.scale.setScalar(this.normalizedScale);
    clone.position.set(
      -this.normalizedCenter.x * this.normalizedScale,
      -this.normalizedCenter.y * this.normalizedScale,
      -this.normalizedCenter.z * this.normalizedScale
    );
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const enhanced = origMats.map((m) => this.enhanceClonedMaterial(m, clipPlane, targetList));
        const isAllGlass = enhanced.every((m) => Boolean(m.userData?.isGlass));
        mesh.castShadow = !isAllGlass;
        mesh.receiveShadow = !isAllGlass;
        mesh.renderOrder = isAllGlass ? 2 : 0;
        mesh.material = Array.isArray(mesh.material) ? enhanced : enhanced[0];
      }
    });
  }

  /** 根据指定轴向（x纵切 / y横切 / z矢状切）构建像素级 Stencil 切面与 3D 生物可拆解内部器官 */
  private rebuildSplitForAxis(axis: 'x' | 'y' | 'z'): void {
    if (!this.sourcePivot || !this.wholeReference || !this.config.cutFace) return;
    this.clearSplitResources();

    const cloneA = this.sourcePivot.clone(true);
    const cloneB = this.sourcePivot.clone(true);
    this.prepareShellClone(cloneA, this.clipPlaneA, this.splitMaterials);
    this.prepareShellClone(cloneB, this.clipPlaneB, this.splitMaterials);

    const stencilA = this.createStencilPassGroup(cloneA, this.clipPlaneA, 1);
    const stencilB = this.createStencilPassGroup(cloneB, this.clipPlaneB, 5);
    this.halfA.add(cloneA, stencilA);
    this.halfB.add(cloneB, stencilB);

    const slice = extractExactSliceData(this.wholeReference, axis);
    this.sliceData = slice;

    const widthU = slice
      ? slice.widthU
      : axis === 'y'
        ? this.scaledSize.x
        : axis === 'z'
          ? this.scaledSize.x
          : this.scaledSize.z;
    const heightV = slice
      ? slice.heightV
      : axis === 'y'
        ? this.scaledSize.z
        : this.scaledSize.y;
    const centerU = slice ? slice.centerU : 0;
    const centerV = slice ? slice.centerV : 0;

    // 核果家族（牛油果 / 荔枝 / 水蜜桃 / 芒果）左右区分空核窝与立体核
    const needsDistinctHalves =
      this.itemId === 'avocado' ||
      this.itemId === 'lychee' ||
      this.itemId === 'peach' ||
      this.itemId === 'mango';
    const pbrA = getContourAwareCutFacePBR(this.config.cutFace, slice, needsDistinctHalves ? 'A' : 'B');
    const pbrB = needsDistinctHalves
      ? getContourAwareCutFacePBR(this.config.cutFace, slice, 'B')
      : pbrA;

    const makeCapMaterial = (pbr: typeof pbrA) => {
      const mat = new THREE.MeshPhysicalMaterial({
        map: pbr.albedo,
        normalMap: pbr.normal,
        normalScale: new THREE.Vector2(1.15, 1.15),
        alphaMap: pbr.alphaMap,
        alphaTest: 0.35,
        roughness: pbr.roughness,
        clearcoat: pbr.clearcoat,
        clearcoatRoughness: 0.16,
        side: THREE.FrontSide,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFail: THREE.ReplaceStencilOp,
        stencilZFail: THREE.ReplaceStencilOp,
        stencilZPass: THREE.ReplaceStencilOp,
      });
      this.capMaterials.push(mat);
      return mat;
    };

    const capMatA = makeCapMaterial(pbrA);
    const capMatB = makeCapMaterial(pbrB);

    const makeStencilClearMat = () =>
      new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilFail: THREE.ReplaceStencilOp,
        stencilZFail: THREE.ReplaceStencilOp,
        stencilZPass: THREE.ReplaceStencilOp,
      });

    if (axis === 'y') {
      this.sliceCoreLocal = new THREE.Vector3(pbrB.coreU, 0.02, pbrB.coreV);
      const geoA = new THREE.PlaneGeometry(widthU, heightV);
      flipPlaneUV(geoA, false, true);
      const topCut = new THREE.Mesh(geoA, capMatA);
      topCut.rotation.x = Math.PI / 2;
      topCut.position.set(centerU, 0.0006, centerV);
      topCut.receiveShadow = true;
      topCut.renderOrder = 3;
      this.halfA.add(topCut);

      const clearA = new THREE.Mesh(new THREE.PlaneGeometry(widthU * 1.12, heightV * 1.12), makeStencilClearMat());
      clearA.rotation.x = Math.PI / 2;
      clearA.position.set(centerU, 0.0006, centerV);
      clearA.renderOrder = 4;
      this.halfA.add(clearA);
      this.stencilMeshes.push(clearA);

      const geoB = new THREE.PlaneGeometry(widthU, heightV);
      const botCut = new THREE.Mesh(geoB, capMatB);
      botCut.rotation.x = -Math.PI / 2;
      botCut.position.set(centerU, -0.0006, centerV);
      botCut.receiveShadow = true;
      botCut.renderOrder = 7;
      this.halfB.add(botCut);

      const clearB = new THREE.Mesh(new THREE.PlaneGeometry(widthU * 1.12, heightV * 1.12), makeStencilClearMat());
      clearB.rotation.x = -Math.PI / 2;
      clearB.position.set(centerU, -0.0006, centerV);
      clearB.renderOrder = 8;
      this.halfB.add(clearB);
      this.stencilMeshes.push(clearB);
    } else if (axis === 'z') {
      // 矢状面纵切（三文鱼等侧视生物）：halfA=后侧主体(z<=0，切面法线朝 +Z 正对镜头)，halfB=前侧银鳞盖(z>=0，法线朝 -Z)
      this.sliceCoreLocal = new THREE.Vector3(pbrB.coreU, pbrB.coreV, 0.04);
      const geoA = new THREE.PlaneGeometry(widthU, heightV);
      const backCut = new THREE.Mesh(geoA, capMatA);
      backCut.position.set(centerU, centerV, -0.0006);
      backCut.receiveShadow = true;
      backCut.renderOrder = 3;
      this.halfA.add(backCut);

      const clearA = new THREE.Mesh(new THREE.PlaneGeometry(widthU * 1.12, heightV * 1.12), makeStencilClearMat());
      clearA.position.set(centerU, centerV, -0.0006);
      clearA.renderOrder = 4;
      this.halfA.add(clearA);
      this.stencilMeshes.push(clearA);

      const geoB = new THREE.PlaneGeometry(widthU, heightV);
      flipPlaneUV(geoB, true, false);
      const frontCut = new THREE.Mesh(geoB, capMatB);
      frontCut.rotation.y = Math.PI;
      frontCut.position.set(centerU, centerV, 0.0006);
      frontCut.receiveShadow = true;
      frontCut.renderOrder = 7;
      this.halfB.add(frontCut);

      const clearB = new THREE.Mesh(new THREE.PlaneGeometry(widthU * 1.12, heightV * 1.12), makeStencilClearMat());
      clearB.rotation.y = Math.PI;
      clearB.position.set(centerU, centerV, 0.0006);
      clearB.renderOrder = 8;
      this.halfB.add(clearB);
      this.stencilMeshes.push(clearB);
    } else {
      // 垂直纵切（x=0）：halfA 为左半(x<=0，法线朝 +X)，halfB 为右半(x>=0，法线朝 -X)
      this.sliceCoreLocal = new THREE.Vector3(0.02, pbrB.coreV, pbrB.coreU);
      const geoA = new THREE.PlaneGeometry(widthU, heightV);
      flipPlaneUV(geoA, true, false);
      const leftCut = new THREE.Mesh(geoA, capMatA);
      leftCut.rotation.y = Math.PI / 2;
      leftCut.position.set(-0.0006, centerV, centerU);
      leftCut.receiveShadow = true;
      leftCut.renderOrder = 3;
      this.halfA.add(leftCut);

      const clearA = new THREE.Mesh(new THREE.PlaneGeometry(widthU * 1.12, heightV * 1.12), makeStencilClearMat());
      clearA.rotation.y = Math.PI / 2;
      clearA.position.set(-0.0006, centerV, centerU);
      clearA.renderOrder = 4;
      this.halfA.add(clearA);
      this.stencilMeshes.push(clearA);

      const geoB = new THREE.PlaneGeometry(widthU, heightV);
      const rightCut = new THREE.Mesh(geoB, capMatB);
      rightCut.rotation.y = -Math.PI / 2;
      rightCut.position.set(0.0006, centerV, centerU);
      rightCut.receiveShadow = true;
      rightCut.renderOrder = 7;
      this.halfB.add(rightCut);

      const clearB = new THREE.Mesh(new THREE.PlaneGeometry(widthU * 1.12, heightV * 1.12), makeStencilClearMat());
      clearB.rotation.y = -Math.PI / 2;
      clearB.position.set(0.0006, centerV, centerU);
      clearB.renderOrder = 8;
      this.halfB.add(clearB);
      this.stencilMeshes.push(clearB);
    }

    // 挂载可立体拆出、可点击交互的 3D 生物核心器官（果核、五角星籽、柑橘瓣、大蒜瓣、玉米粒、鱼鳔脊椎鳃弓等）
    const rig = buildBiologicalOrganRig({
      itemId: this.itemId,
      axis,
      pbrB,
      scaledSize: this.scaledSize,
      partOrder: this.config.partOrder,
    });
    if (rig) {
      this.organRig = rig;
      this.splitContainer.add(rig.centerGroup);
      this.halfB.add(rig.embeddedGroup);
    }
  }

  private loadPhotogrammetryAsset(): void {
    const loader = new GLTFLoader();
    this.loading = true;
    this.loadError = null;
    if (this.active) this.callbacks.onLoadingChange?.(true);

    loader.load(
      resolveAssetUrl(this.config.url),
      (gltf) => {
        if (this.disposed) return;

        const raw = gltf.scene;
        this.filterSourceNodes(raw);

        const pivot = new THREE.Group();
        pivot.add(raw);
        if (this.config.defaultRotation) {
          raw.rotation.set(
            this.config.defaultRotation[0],
            this.config.defaultRotation[1],
            this.config.defaultRotation[2]
          );
        }
        pivot.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(pivot);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        this.normalizedScale = this.config.targetSize / maxDim;
        this.normalizedCenter.copy(center);
        this.scaledSize.copy(size).multiplyScalar(this.normalizedScale);
        this.sourcePivot = pivot;

        // 无托盘纯净影棚接影平面：始终精准贴合当前实物底面正下方
        this.resolvedFloorY = -this.scaledSize.y * 0.5 - 0.01;

        // 1. 构建未切开态的完整高质量扫描主体（零中缝、零 Stencil 负担）
        const wholeClone = pivot.clone(true);
        this.prepareShellClone(wholeClone, null, this.wholeMaterials);
        this.wholeGroup.add(wholeClone);
        this.wholeReference = wholeClone;

        // 2. 若该物品支持剖切，则按当前切面轴构建精确 Stencil 双半与 3D 生物可拆解内部器官
        if (this.activeCutAxis !== 'none') {
          this.rebuildSplitForAxis(this.activeCutAxis);
        }

        if (this.state.xrayMode) {
          this.applyXrayToMaterials(true);
        }
        if (this.silhouetteMode) {
          applySilhouetteToGroup(this.wholeGroup, true, this.savedSilhouetteMats);
        }

        this.loaded = true;
        this.loading = false;
        if (this.active) {
          this.runtime.setStandHeight(this.resolvedFloorY);
          this.callbacks.onLoadingChange?.(false);
          this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
          this.emitState();
        }
      },
      undefined,
      () => {
        if (this.disposed) return;
        this.loading = false;
        this.loadError = '3D 实拍模型加载失败，请检查网络或刷新重试。';
        if (this.active) {
          this.callbacks.onLoadingChange?.(false, this.loadError);
        }
      }
    );
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
    if (active) {
      this.runtime.setStandHeight(this.resolvedFloorY);
      this.runtime.setActiveTick((dt) => this.tick(dt));
      this.runtime.snapCameraDefault();
      this.callbacks.onLoadingChange?.(this.loading, this.loadError ?? undefined);
      this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
      this.emitState();
    }
  }

  private frameDissectedCamera(axis: 'none' | 'x' | 'y' | 'z', dissectLevel: number): void {
    const s = this.runtime.getResponsiveDistanceScale();
    const extraPull = dissectLevel > 0.7 ? 0.35 * s : 0;
    if (axis === 'y') {
      // 水平横切：舒展俯视切面与上方浮升的 3D 核心结构，为高挑水果留足顶部安全边距不切边
      this.runtime.animateCameraTo(
        new THREE.Vector3(0.32 * s, (3.22 + extraPull * 0.65) * s, (5.35 + extraPull * 1.15) * s),
        new THREE.Vector3(0, 0.34, 0)
      );
    } else if (axis === 'z') {
      // 矢状面生物解剖（三文鱼）：正对完整鱼体切面，抬起的银鳞盖与前移 3D 鱼鳔/脊椎/鳃弓完整入镜
      this.runtime.animateCameraTo(
        new THREE.Vector3(0.0, (0.58 + extraPull * 0.2) * s, (5.25 + extraPull) * s),
        new THREE.Vector3(0, 0.22, 0)
      );
    } else {
      // 垂直纵切：立体画册双面朝向镜头，拆解态微退镜头完整展示中央悬停 3D 生物核心
      this.runtime.animateCameraTo(
        new THREE.Vector3(0.0, 0.42 * s, (5.15 + extraPull) * s),
        new THREE.Vector3(0, -0.02, 0)
      );
    }
  }

  public performPrimaryAction(): void {
    if (this.config.splitAxis === 'none') {
      const next = (this.state.stageIndex + 1) % 3;
      this.nudgeAmp = 0.08;
      this.nudgeTime = 0;
      this.jumpToStage(next, true);
      return;
    }
    if (this.state.stageIndex < 2) {
      this.jumpToStage(this.state.stageIndex + 1, true);
    } else {
      // 阶段 2 再点：在「完整合上 (0%)」与「全拆解 (100%)」之间顺畅切换
      const nextLevel = this.dissectTarget > 0.2 ? 0 : 1;
      this.dissectTarget = nextLevel;
      this.state.isSplitOpen = nextLevel > 0;
      if (nextLevel === 0) {
        this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
      } else {
        this.frameDissectedCamera(this.activeCutAxis, nextLevel);
      }
      this.callbacks.onActionSound('split');
      this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
      this.emitState();
    }
  }

  public jumpToStage(idx: number, playAudio = false): void {
    const clamped = Math.max(0, Math.min(2, idx));
    this.state.stageIndex = clamped;
    this.state.selectedPart = this.config.partOrder[clamped] ?? this.config.partOrder[0];

    if (this.config.splitAxis === 'none') {
      this.state.isSplitOpen = false;
      this.dissectTarget = 0;
      if (clamped === 0) {
        this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
      } else {
        this.animateCameraToAnchor(this.state.selectedPart);
      }
    } else {
      // 阶段 0=0%(完整) / 阶段 1=50%(切开剖面) / 阶段 2=100%(3D生物器官立体拆解!)
      this.dissectTarget = clamped === 0 ? 0 : clamped === 1 ? 0.5 : 1.0;
      this.state.isSplitOpen = clamped >= 1;
      if (clamped === 0) {
        this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
      } else {
        this.frameDissectedCamera(this.activeCutAxis, this.dissectTarget);
        if (clamped === 2) {
          this.organPulse = 0.85;
        }
      }
    }

    if (playAudio) {
      this.callbacks.onActionSound(clamped === 2 ? 'celebrate' : this.config.splitAxis === 'none' ? 'tap' : 'split');
      this.callbacks.onStageReached(clamped);
    }
    this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
    this.emitState();
  }

  private applyXrayToMaterials(enabled: boolean): void {
    const allMats = [...this.wholeMaterials, ...this.splitMaterials];
    for (const item of allMats) {
      if (item.isGlass) continue;
      if (enabled) {
        item.mat.transparent = true;
        item.mat.opacity = 0.32;
        item.mat.depthWrite = false;
      } else {
        item.mat.transparent = item.origTransparent;
        item.mat.opacity = item.origOpacity;
        item.mat.depthWrite = item.origDepthWrite;
      }
      item.mat.needsUpdate = true;
    }
    for (const sm of this.stencilMeshes) {
      sm.visible = !enabled;
    }
    for (const cm of this.capMaterials) {
      cm.stencilWrite = !enabled;
      cm.stencilFunc = enabled ? THREE.AlwaysStencilFunc : THREE.NotEqualStencilFunc;
      cm.needsUpdate = true;
    }
  }

  public setXrayMode(enabled: boolean): void {
    this.state.xrayMode = enabled;
    this.applyXrayToMaterials(enabled);
    this.emitState();
  }

  /** 切换 3D 影子猜猜乐深蓝剪影模式（异步模型加载完成后亦自动生效，绝不闪现原色剧透） */
  public setSilhouetteMode(enabled: boolean): void {
    this.silhouetteMode = enabled;
    if (enabled) {
      if (this.state.xrayMode) {
        this.state.xrayMode = false;
        this.applyXrayToMaterials(false);
      }
      this.autoSpin = false;
      this.state.stageIndex = 0;
      this.state.isSplitOpen = false;
      this.dissectTarget = 0;
      this.dissectAnim = 0;
      this.wholeGroup.visible = true;
      this.splitContainer.visible = false;
    }
    if (this.loaded) {
      applySilhouetteToGroup(this.wholeGroup, enabled, this.savedSilhouetteMats);
    }
  }

  private animateCameraToAnchor(partId: string): void {
    const anchor = this.anchors[partId];
    if (!anchor) return;
    const s = this.runtime.getResponsiveDistanceScale();
    let camPos: THREE.Vector3;
    if (this.activeCutAxis === 'y' && this.state.isSplitOpen && partId !== this.config.partOrder[0]) {
      camPos = new THREE.Vector3(0.28 * s, 2.95 * s, 4.75 * s);
    } else if (this.activeCutAxis === 'z' && this.state.isSplitOpen) {
      camPos = new THREE.Vector3(anchor.x * 0.55, 0.52 * s, 5.1 * s);
    } else if (this.activeCutAxis === 'x' && this.state.isSplitOpen) {
      camPos = new THREE.Vector3(anchor.x * 0.65, anchor.y * 0.55 + 0.42 * s, 5.1 * s);
    } else {
      camPos = new THREE.Vector3(anchor.x * 1.25 + 0.5 * s, anchor.y * 0.8 + 0.55 * s, 4.25 * s);
    }
    this.runtime.animateCameraTo(camPos, anchor.clone().multiplyScalar(0.25));
  }

  public focusPart(partId: string, emitCallback = true): void {
    this.state.selectedPart = partId;
    const partIdx = this.config.partOrder.indexOf(partId);
    if (this.config.splitAxis !== 'none') {
      if (partIdx === 1 && this.dissectTarget < 0.48) {
        this.dissectTarget = 0.5;
        this.state.stageIndex = 1;
        this.state.isSplitOpen = true;
      } else if (partIdx === 2 && this.dissectTarget < 0.92) {
        this.dissectTarget = 1.0;
        this.state.stageIndex = 2;
        this.state.isSplitOpen = true;
        this.organPulse = 0.9;
      }
    }
    this.animateCameraToAnchor(partId);
    if (emitCallback) this.callbacks.onSelectPart(partId);
    this.callbacks.onDissectChange?.(this.dissectTarget, this.activeCutAxis);
    this.emitState();
  }

  public reset(): void {
    this.autoSpin = false;
    this.spinAngle = 0;
    this.root.rotation.y = 0;
    this.jumpToStage(0, false);
    this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
  }

  private bindPointerEvents(): void {
    const dom = this.runtime.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointerup', this.onPointerUpBound);
  }

  private emitState(): void {
    if (!this.active) return;
    this.callbacks.onStateChange({ ...this.state });
  }

  private tick(dt: number): void {
    if (this.disposed || !this.active) return;

    this.organElapsed += dt;
    if (this.organPulse > 0.002) {
      this.organPulse *= Math.exp(-dt * 5.6);
    } else {
      this.organPulse = 0;
    }

    if (this.autoSpin && !this.isPointerDown && !this.silhouetteMode) {
      this.spinAngle += dt * 0.42;
    }

    let nudgeRot = 0;
    if (this.nudgeAmp > 0.0008) {
      this.nudgeTime += dt * 18;
      this.nudgeAmp *= Math.exp(-dt * 5.2);
      nudgeRot = Math.sin(this.nudgeTime) * this.nudgeAmp;
    }
    this.root.rotation.y = this.spinAngle + nudgeRot;

    const target = this.config.splitAxis !== 'none' ? this.dissectTarget : 0;
    this.dissectAnim += (target - this.dissectAnim) * Math.min(1, dt * 7.2);

    const showingSplit = this.config.splitAxis !== 'none' && this.dissectAnim > 0.003;
    this.wholeGroup.visible = !showingSplit;
    this.splitContainer.visible = showingSplit;

    if (showingSplit) {
      // 0..0.5 -> 两半切开；0.5..1.0 -> 两半再舒展留空 + 3D 内部生物核心器官立体抽出
      const splitAnim = Math.min(1, this.dissectAnim * 2);
      const extractAnim = Math.max(0, Math.min(1, (this.dissectAnim - 0.5) * 2));

      if (this.activeCutAxis === 'y') {
        const extraLift = extractAnim * 0.15;
        this.halfA.position.set(0, splitAnim * 0.68 + extraLift, -splitAnim * 0.52 - extractAnim * 0.12);
        this.halfA.rotation.set(-splitAnim * 0.72, 0, 0);
        this.halfB.position.set(0, -extractAnim * 0.1, 0);
        this.halfB.rotation.set(0, 0, 0);

        this.halfA.updateMatrixWorld(true);
        this.halfB.updateMatrixWorld(true);

        this.clipPlaneA.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 1, 0).applyQuaternion(this.halfA.quaternion).normalize(),
          this.halfA.position
        );
        this.clipPlaneA.constant += 0.001;
        this.clipPlaneB.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, -1, 0), this.halfB.position);
        this.clipPlaneB.constant += 0.001;
      } else if (this.activeCutAxis === 'z') {
        // 矢状面生物解剖（三文鱼）：halfA 稳居正中展示完整内部切面，halfB（前侧银鳞盖）优雅抬起后倾让出视野
        this.halfA.position.set(0, -extractAnim * 0.05, -splitAnim * 0.06);
        this.halfA.rotation.set(0, 0, 0);
        this.halfB.position.set(0, splitAnim * 0.84 + extractAnim * 0.1, -splitAnim * 0.28);
        this.halfB.rotation.set(-splitAnim * 0.48, 0, 0);

        this.halfA.updateMatrixWorld(true);
        this.halfB.updateMatrixWorld(true);

        this.clipPlaneA.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, -1), this.halfA.position);
        this.clipPlaneA.constant += 0.001;
        this.clipPlaneB.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(0, 0, 1).applyQuaternion(this.halfB.quaternion).normalize(),
          this.halfB.position
        );
        this.clipPlaneB.constant += 0.001;
      } else {
        // 垂直纵切：如翻开立体百科画册般朝向镜头，拆解态进一步向左右舒展给中央 3D 器官留出舞台
        const sliceSpan = this.sliceData ? this.sliceData.tightWidthU : 1.6;
        const baseOpenX = Math.min(0.86, 0.34 + sliceSpan * 0.24);
        const openX = splitAnim * baseOpenX + extractAnim * 0.28;
        const faceCameraYaw = splitAnim * 0.62 - extractAnim * 0.08;
        const gentleTilt = splitAnim * 0.08;

        this.halfA.position.set(-openX, 0, -extractAnim * 0.12);
        this.halfA.rotation.set(0, -faceCameraYaw, gentleTilt);
        this.halfB.position.set(openX, 0, -extractAnim * 0.12);
        this.halfB.rotation.set(0, faceCameraYaw, -gentleTilt);

        this.halfA.updateMatrixWorld(true);
        this.halfB.updateMatrixWorld(true);

        this.clipPlaneA.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(-1, 0, 0).applyQuaternion(this.halfA.quaternion).normalize(),
          this.halfA.position
        );
        this.clipPlaneA.constant += 0.001;
        this.clipPlaneB.setFromNormalAndCoplanarPoint(
          new THREE.Vector3(1, 0, 0).applyQuaternion(this.halfB.quaternion).normalize(),
          this.halfB.position
        );
        this.clipPlaneB.constant += 0.001;
      }

      this.organRig?.update(splitAnim, extractAnim, this.organElapsed, this.organPulse);
    }

    if (this.callbacks.onHotspotsUpdate && this.loaded) {
      const w = this.runtime.renderer.domElement.clientWidth;
      const h = this.runtime.renderer.domElement.clientHeight;
      const outerId = this.config.partOrder[0];
      const fleshId = this.config.partOrder[1];
      const coreId = this.config.partOrder[2];
      const extractAnim = Math.max(0, Math.min(1, (this.dissectAnim - 0.5) * 2));

      const list: GenericHotspot[] = Object.entries(this.anchors).map(([id, anchor]) => {
        let pt: THREE.Vector3;
        if (showingSplit) {
          if (this.activeCutAxis === 'x') {
            if (id === coreId && this.organRig && extractAnim > 0.35) {
              // 拆解态：核心标注直接锁定浮出在中央的 3D 生物核心器官
              pt = new THREE.Vector3(0, (this.sliceCoreLocal?.y ?? 0) + 0.18, 0.62 * extractAnim).applyMatrix4(
                this.root.matrixWorld
              );
            } else if (id === coreId && this.sliceCoreLocal) {
              pt = this.sliceCoreLocal.clone().applyMatrix4(this.halfB.matrixWorld);
            } else if (id === fleshId) {
              const y = this.sliceCoreLocal ? this.sliceCoreLocal.y + 0.28 : anchor.y;
              const z = this.sliceCoreLocal ? this.sliceCoreLocal.z : 0;
              pt = new THREE.Vector3(-0.02, y, z).applyMatrix4(this.halfA.matrixWorld);
            } else if (id === outerId) {
              pt = new THREE.Vector3(
                Math.max(0.42, Math.abs(anchor.x) * 0.72),
                anchor.y + 0.12,
                anchor.z * 0.35
              ).applyMatrix4(this.halfB.matrixWorld);
            } else {
              pt = anchor.clone().applyMatrix4(this.root.matrixWorld);
            }
          } else if (this.activeCutAxis === 'z') {
            // 矢状面生物解剖（三文鱼）：头部鳃弓 / 腹中鱼鳔 / 背脊脊椎精准定位
            if (id === outerId) {
              pt = new THREE.Vector3(-this.scaledSize.x * 0.26, -0.02, 0.28 * extractAnim + 0.08).applyMatrix4(
                this.root.matrixWorld
              );
            } else if (id === fleshId) {
              pt = new THREE.Vector3(0.02, -0.04, 0.48 * extractAnim + 0.12).applyMatrix4(this.root.matrixWorld);
            } else {
              pt = new THREE.Vector3(this.scaledSize.x * 0.24, 0.22, 0.24 * extractAnim + 0.08).applyMatrix4(
                this.root.matrixWorld
              );
            }
          } else {
            // 水平横切（苹果 / 砂糖橘 / 洋葱 / 大蒜 / 甜玉米 / 西红柿 / 南瓜）
            if (id === outerId) {
              pt = anchor.clone().applyMatrix4(this.halfA.matrixWorld);
            } else if (id === coreId && this.organRig && extractAnim > 0.35) {
              pt = new THREE.Vector3(0, 0.44 * extractAnim + 0.12, 0.16 * extractAnim).applyMatrix4(
                this.root.matrixWorld
              );
            } else if (id === coreId && this.sliceCoreLocal) {
              pt = this.sliceCoreLocal.clone().applyMatrix4(this.halfB.matrixWorld);
            } else if (id === fleshId) {
              pt = new THREE.Vector3(anchor.x * 0.62, 0.02, anchor.z * 0.62).applyMatrix4(this.halfB.matrixWorld);
            } else {
              pt = anchor.clone().applyMatrix4(this.root.matrixWorld);
            }
          }
        } else {
          pt = anchor.clone().applyMatrix4(this.root.matrixWorld);
        }

        const proj = pt.project(this.runtime.camera);
        return {
          id,
          x: (proj.x * 0.5 + 0.5) * w,
          y: (-proj.y * 0.5 + 0.5) * h,
          visible: proj.z < 1 && proj.x > -0.94 && proj.x < 0.94 && proj.y > -0.94 && proj.y < 0.94,
        };
      });
      this.callbacks.onHotspotsUpdate(list);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.active = false;
    const dom = this.runtime.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDownBound);
    dom.removeEventListener('pointerup', this.onPointerUpBound);

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTex = new Set<THREE.Texture>();

    const disposeMat = (m: THREE.Material) => {
      if (disposedMats.has(m)) return;
      disposedMats.add(m);
      const std = m as unknown as Record<string, unknown>;
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) {
        const val = std[key];
        if (val instanceof THREE.Texture && !disposedTex.has(val)) {
          disposedTex.add(val);
          val.dispose();
        }
      }
      m.dispose();
    };

    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        if (Array.isArray(mesh.material)) mesh.material.forEach(disposeMat);
        else if (mesh.material) disposeMat(mesh.material);
      }
    });
    this.capMaterials.forEach(disposeMat);
    this.wholeMaterials = [];
    this.splitMaterials = [];
    this.capMaterials = [];
    this.stencilMeshes = [];
    this.organRig = null;
    this.sourcePivot = null;
    this.wholeReference = null;
    this.runtime.scene.remove(this.root);
  }
}
