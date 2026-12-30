import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ScanModelConfig } from '../data/types';
import { createOrganicPitPBR, getContourAwareCutFacePBR } from './cutFaceTextures';
import { GenericHotspot, GenericSceneCallbacks, GenericSceneState } from './DailyItemScene';
import { applySilhouetteToGroup, SharedStageRuntime } from './sharedRuntime';
import { ExactSliceData, extractExactSliceData } from './sliceContour';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface RealScanSceneCallbacks extends GenericSceneCallbacks {
  onLoadingChange?: (loading: boolean, errorMessage?: string) => void;
}

interface TrackedMaterial {
  mat: THREE.MeshStandardMaterial;
  origTransparent: boolean;
  origOpacity: number;
  origDepthWrite: boolean;
  isGlass: boolean;
}

/** 翻转 PlaneGeometry 的 U 或 V 方向，确保左右/上下两半切面贴图与真实轮廓坐标严格同向 */
function flipPlaneUV(geo: THREE.PlaneGeometry, flipU: boolean, flipV: boolean): void {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    if (flipU) uv.setX(i, 1 - uv.getX(i));
    if (flipV) uv.setY(i, 1 - uv.getY(i));
  }
  uv.needsUpdate = true;
}

/**
 * 数据驱动的 100% 棚拍照片扫描级（Poly Haven CC0）真实 3D 模型场景引擎
 * 核心拟真升级：
 * - 精准子网格筛选（onlyNodes / hideNodes），消除多变体杂物与瘪球；
 * - 物理清澈玻璃镜片升级（放大镜、望远镜、显微镜、闹钟、怀表）；
 * - 切开态采用「WebGL Stencil Buffer 像素级硬裁切 + 真实网格截面轮廓距离场 PBR 贴图」双保险，
 *   无论梨形/手掌形/弯月形外壳均 100% 严丝合缝，零外溢穿帮、零黑缝；
 * - 垂直纵切按立体画册方向把两面湿润果肉朝向镜头展开，立体木质果核半嵌在果肉凹窝中。
 */
export class RealScanScene {
  private runtime: SharedStageRuntime;
  private itemId: string;
  private config: ScanModelConfig;
  private callbacks: RealScanSceneCallbacks;
  private active = false;

  private root: THREE.Group;
  private wholeGroup: THREE.Group; // Stage 0 未切开的完整扫描模型（零接缝、零 Stencil 开销）
  private splitContainer: THREE.Group; // 切开态容器（仅在 splitAnim > 0.002 时显示）
  private halfA: THREE.Group; // 垂直切：左半(x<=0) / 水平切：上半(y>=0)
  private halfB: THREE.Group; // 垂直切：右半(x>=0) / 水平切：下半(y<=0)

  private clipPlaneA = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.001);
  private clipPlaneB = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.001);
  private sliceData: ExactSliceData | null = null;
  private sliceCoreLocal: THREE.Vector3 | null = null;
  private capMaterials: THREE.MeshPhysicalMaterial[] = [];
  private stencilMeshes: THREE.Object3D[] = [];

  private loaded = false;
  private loading = true;
  private loadError: string | null = null;
  private resolvedFloorY = -1.0;
  private materials: TrackedMaterial[] = [];
  private anchors: Record<string, THREE.Vector3> = {};

  private state: GenericSceneState;
  private splitAnim = 0;
  private nudgeTime = 0;
  private nudgeAmp = 0;
  private pointerDown = new THREE.Vector2();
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
      this.pointerDown.set(e.clientX, e.clientY);
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      if (!this.active || !this.loaded || this.runtime.interactionLocked) return;
      const threshold = e.pointerType === 'touch' ? 18 : 7;
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > threshold) return;
      this.performPrimaryAction();
    };

    this.loadPhotogrammetryAsset();
    this.bindPointerEvents();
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
          // 保留目标节点本身、其全部子节点及其全部祖先链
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
    clipPlane: THREE.Plane | null
  ): THREE.MeshStandardMaterial {
    const std = origMat as THREE.MeshStandardMaterial;
    const matName = (std.name || '').toLowerCase();
    const isGlass =
      /(glass|lense|\blens\b)/.test(matName) && !/(body|frame|rim|mount|cap|ring)/.test(matName);

    let result: THREE.MeshStandardMaterial;
    if (isGlass) {
      // 真实光学透亮玻璃镜片（清澈浅蓝光学通透感，不投射不透明实心黑影）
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
      // 提高纹理各向异性过滤，微距斜视角依然锐利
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

    this.materials.push({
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

  /** 构建像素级严丝合缝的 Stencil + 轮廓距离场 PBR 切面封口，及半嵌式真实有机立体果核 */
  private attachPrecisionStencilCutFaces(normalizedReference: THREE.Object3D, scaledSize: THREE.Vector3): void {
    if (this.config.splitAxis === 'none' || !this.config.cutFace) return;

    const axis = this.config.splitAxis;
    const slice = extractExactSliceData(normalizedReference, axis);
    this.sliceData = slice;

    const widthU = slice ? slice.widthU : axis === 'y' ? scaledSize.x : scaledSize.z;
    const heightV = slice ? slice.heightV : axis === 'y' ? scaledSize.z : scaledSize.y;
    const centerU = slice ? slice.centerU : 0;
    const centerV = slice ? slice.centerV : 0;

    // 牛油果、荔枝与水蜜桃左右两半区分：左半 A 呈现真实空果核窝，右半 B 半嵌立体有机果核！
    const needsDistinctHalves = this.itemId === 'avocado' || this.itemId === 'lychee' || this.itemId === 'peach';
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
        // 无论深度测试通没通过，绘制完立刻把模板清零，确保 halfA 与 halfB 互不串扰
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
      // 水平横切（苹果 / 洋葱）：halfA 为上半(法线朝 -Y)，halfB 为下半(法线朝 +Y)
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

      // 红苹果横切面：在真实五角星中心精准嵌入 5 颗饱满立体深棕苹果籽
      if (this.itemId === 'apple') {
        const seedMat = new THREE.MeshPhysicalMaterial({
          color: 0x3b1504,
          roughness: 0.18,
          clearcoat: 0.88,
          clearcoatRoughness: 0.09,
        });
        const rSeed = Math.max(0.045, pbrB.coreRadiusWorld * 0.072);
        const seedGeo = new THREE.SphereGeometry(rSeed, 14, 12);
        seedGeo.scale(0.56, 1.42, 0.44);
        const ringRad = pbrB.coreRadiusWorld * 0.22;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          const seed = new THREE.Mesh(seedGeo, seedMat);
          seed.position.set(pbrB.coreU + Math.cos(a) * ringRad, 0.012, pbrB.coreV + Math.sin(a) * ringRad);
          seed.rotation.set(Math.PI / 2, 0, -a - Math.PI / 2);
          seed.castShadow = true;
          seed.renderOrder = 9;
          this.halfB.add(seed);
        }
      }
    } else {
      this.sliceCoreLocal = new THREE.Vector3(0.02, pbrB.coreV, pbrB.coreU);
      // 垂直纵切：halfA 为左半(x<=0，法线朝 +X)，halfB 为右半(x>=0，法线朝 -X)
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

      // 真实半嵌式有机木质果核（牛油果 / 荔枝 / 水蜜桃稳稳嵌在右半果肉凹窝中，绝不悬空像塑料蛋！）
      if (this.itemId === 'avocado' || this.itemId === 'lychee' || this.itemId === 'peach') {
        const pitKind = this.itemId;
        const pitTex = createOrganicPitPBR(pitKind);
        const pitRad =
          pbrB.coreRadiusWorld * (pitKind === 'avocado' ? 0.52 : pitKind === 'peach' ? 0.44 : 0.36);
        const pitGeo = new THREE.SphereGeometry(pitRad, 32, 26);
        // 有机水滴微椭圆轮廓（非僵硬圆球），并半嵌于右半果肉平面
        pitGeo.scale(0.76, pitKind === 'avocado' ? 1.14 : pitKind === 'peach' ? 1.18 : 1.24, 0.92);
        const pitMat = new THREE.MeshPhysicalMaterial({
          map: pitTex.albedo,
          normalMap: pitTex.normal,
          normalScale: new THREE.Vector2(pitKind === 'peach' ? 2.1 : 1.2, pitKind === 'peach' ? 2.1 : 1.2),
          roughness: pitTex.roughness,
          clearcoat: pitTex.clearcoat,
          clearcoatRoughness: 0.28,
        });
        const pitMesh = new THREE.Mesh(pitGeo, pitMat);
        // 微微缩入右半果肉内一点，呈现逼真的“半嵌”立体隆起与接触阴影
        pitMesh.position.set(pitRad * 0.14, pbrB.coreV, pbrB.coreU);
        pitMesh.castShadow = true;
        pitMesh.receiveShadow = true;
        pitMesh.renderOrder = 9;
        this.halfB.add(pitMesh);
      }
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
        const scale = this.config.targetSize / maxDim;
        const scaledSize = size.clone().multiplyScalar(scale);

        // 无托盘纯净影棚接影平面：始终精准贴合当前实物底面正下方
        this.resolvedFloorY = -scaledSize.y * 0.5 - 0.01;

        const prepareShell = (clone: THREE.Object3D, clipPlane: THREE.Plane | null) => {
          clone.scale.setScalar(scale);
          clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
          clone.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const enhanced = origMats.map((m) => this.enhanceClonedMaterial(m, clipPlane));
              const isAllGlass = enhanced.every((m) => Boolean(m.userData?.isGlass));
              mesh.castShadow = !isAllGlass;
              mesh.receiveShadow = !isAllGlass;
              mesh.renderOrder = isAllGlass ? 2 : 0;
              mesh.material = Array.isArray(mesh.material) ? enhanced : enhanced[0];
            }
          });
        };

        // 1. 构建未切开态的完整高质量扫描主体（零中缝、零 Stencil 负担）
        const wholeClone = pivot.clone(true);
        prepareShell(wholeClone, null);
        this.wholeGroup.add(wholeClone);

        // 2. 若该物品支持剖切，则构建 Stencil 精准双半剖切组件与轮廓自适应切面
        if (this.config.splitAxis !== 'none') {
          const cloneA = pivot.clone(true);
          const cloneB = pivot.clone(true);
          prepareShell(cloneA, this.clipPlaneA);
          prepareShell(cloneB, this.clipPlaneB);

          const stencilA = this.createStencilPassGroup(cloneA, this.clipPlaneA, 1);
          const stencilB = this.createStencilPassGroup(cloneB, this.clipPlaneB, 5);

          this.halfA.add(cloneA, stencilA);
          this.halfB.add(cloneB, stencilB);

          // 用归一化后的完整参考网格提取精确三角形-切平面交线并生成 512px 轮廓贴合剖面
          this.attachPrecisionStencilCutFaces(wholeClone, scaledSize);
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
      this.emitState();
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
      this.state.isSplitOpen = !this.state.isSplitOpen;
      this.callbacks.onActionSound('split');
      this.emitState();
    }
  }

  public jumpToStage(idx: number, playAudio = false): void {
    const clamped = Math.max(0, Math.min(2, idx));
    this.state.stageIndex = clamped;
    this.state.isSplitOpen = this.config.splitAxis !== 'none' && clamped >= 1;
    this.state.selectedPart = this.config.partOrder[clamped] ?? this.config.partOrder[0];

    if (this.config.splitAxis === 'none') {
      if (clamped === 0) {
        this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
      } else {
        this.animateCameraToAnchor(this.state.selectedPart);
      }
    } else if (this.state.isSplitOpen) {
      const s = this.runtime.getResponsiveDistanceScale();
      if (this.config.splitAxis === 'y') {
        // 水平横切（苹果 / 洋葱 / 西红柿 / 南瓜）：舒展俯视切面，确保抬起的上半盖完整留白不切顶边
        this.runtime.animateCameraTo(new THREE.Vector3(0.32 * s, 2.95 * s, 4.95 * s), new THREE.Vector3(0, 0.24, 0));
      } else {
        // 垂直纵切：切面已优雅翻向镜头，镜头保持舒展构图，完整展示双面果肉与果核且不压标题
        this.runtime.animateCameraTo(new THREE.Vector3(0.0, 0.45 * s, 5.15 * s), new THREE.Vector3(0, -0.02, 0));
      }
    } else if (clamped === 0) {
      this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
    }

    if (playAudio) {
      this.callbacks.onActionSound(clamped === 2 ? 'celebrate' : this.config.splitAxis === 'none' ? 'tap' : 'split');
      this.callbacks.onStageReached(clamped);
    }
    this.emitState();
  }

  private applyXrayToMaterials(enabled: boolean): void {
    for (const item of this.materials) {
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
    // 透视模式下自动关闭模板缓冲遮罩，改为仅靠轮廓 AlphaMap 严丝合缝透视显示内部切面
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
      this.state.stageIndex = 0;
      this.state.isSplitOpen = false;
      this.splitAnim = 0;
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
    if (this.config.splitAxis === 'y' && partId !== this.config.partOrder[0]) {
      camPos = new THREE.Vector3(0.25 * s, 2.7 * s, 3.45 * s);
    } else if (this.config.splitAxis === 'x' && this.state.isSplitOpen) {
      camPos = new THREE.Vector3(anchor.x * 0.75, anchor.y * 0.65 + 0.45 * s, 4.75 * s);
    } else {
      camPos = new THREE.Vector3(anchor.x * 1.25 + 0.5 * s, anchor.y * 0.8 + 0.55 * s, 4.25 * s);
    }
    this.runtime.animateCameraTo(camPos, anchor.clone().multiplyScalar(0.3));
  }

  public focusPart(partId: string, emitCallback = true): void {
    this.state.selectedPart = partId;
    if (partId !== this.config.partOrder[0] && this.config.splitAxis !== 'none' && !this.state.isSplitOpen) {
      this.state.stageIndex = Math.max(1, this.state.stageIndex);
      this.state.isSplitOpen = true;
    }
    this.animateCameraToAnchor(partId);
    if (emitCallback) this.callbacks.onSelectPart(partId);
    this.emitState();
  }

  public reset(): void {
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

    if (this.nudgeAmp > 0.0008) {
      this.nudgeTime += dt * 18;
      this.nudgeAmp *= Math.exp(-dt * 5.2);
      this.root.rotation.y = Math.sin(this.nudgeTime) * this.nudgeAmp;
    } else if (Math.abs(this.root.rotation.y) > 0.0005) {
      this.root.rotation.y *= 0.85;
    }

    const targetSplit = this.config.splitAxis !== 'none' && this.state.isSplitOpen ? 1 : 0;
    this.splitAnim += (targetSplit - this.splitAnim) * Math.min(1, dt * 6.5);

    const showingSplit = this.config.splitAxis !== 'none' && this.splitAnim > 0.003;
    this.wholeGroup.visible = !showingSplit;
    this.splitContainer.visible = showingSplit;

    if (showingSplit) {
      if (this.config.splitAxis === 'y') {
        // 水平横切（苹果 / 洋葱 / 西红柿 / 南瓜）：上半轻盈抬起并后仰露出切面，留足顶部构图空间
        this.halfA.position.set(0, this.splitAnim * 0.76, -this.splitAnim * 0.56);
        this.halfA.rotation.set(-this.splitAnim * 0.76, 0, 0);
        this.halfB.position.set(0, 0, 0);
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
      } else if (this.config.splitAxis === 'x') {
        // 垂直纵切：如翻开立体画册般将两面果肉切面优雅朝向正前方镜头（修正旋转符号！）
        const sliceSpan = this.sliceData ? this.sliceData.tightWidthU : 1.6;
        const openX = this.splitAnim * Math.min(0.86, 0.34 + sliceSpan * 0.24);
        const faceCameraYaw = this.splitAnim * 0.62;
        const gentleTilt = this.splitAnim * 0.08;

        this.halfA.position.set(-openX, 0, 0);
        this.halfA.rotation.set(0, -faceCameraYaw, gentleTilt);
        this.halfB.position.set(openX, 0, 0);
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
    }

    if (this.callbacks.onHotspotsUpdate && this.loaded) {
      const w = this.runtime.renderer.domElement.clientWidth;
      const h = this.runtime.renderer.domElement.clientHeight;
      const outerId = this.config.partOrder[0];
      const fleshId = this.config.partOrder[1];
      const coreId = this.config.partOrder[2];

      const list: GenericHotspot[] = Object.entries(this.anchors).map(([id, anchor]) => {
        let pt: THREE.Vector3;
        if (showingSplit) {
          if (this.config.splitAxis === 'x') {
            if (id === coreId && this.sliceCoreLocal) {
              // 果核/中心标注精准锁定右半实体果核正中
              pt = this.sliceCoreLocal.clone().applyMatrix4(this.halfB.matrixWorld);
            } else if (id === fleshId) {
              // 果肉标注落在左半明亮剖面中上部
              const y = this.sliceCoreLocal ? this.sliceCoreLocal.y + 0.28 : anchor.y;
              const z = this.sliceCoreLocal ? this.sliceCoreLocal.z : 0;
              pt = new THREE.Vector3(-0.02, y, z).applyMatrix4(this.halfA.matrixWorld);
            } else if (id === outerId) {
              // 外皮标注贴靠右半外侧表皮边缘，不遮挡果核
              pt = new THREE.Vector3(Math.max(0.42, Math.abs(anchor.x) * 0.72), anchor.y + 0.12, anchor.z * 0.35).applyMatrix4(
                this.halfB.matrixWorld
              );
            } else {
              pt = anchor.clone().applyMatrix4(this.root.matrixWorld);
            }
          } else {
            // 水平横切（苹果 / 洋葱）：外皮跟上半盖，果肉与五角星果心贴下半切面
            if (id === outerId) {
              pt = anchor.clone().applyMatrix4(this.halfA.matrixWorld);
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
    this.materials = [];
    this.capMaterials = [];
    this.stencilMeshes = [];
    this.runtime.scene.remove(this.root);
  }
}
