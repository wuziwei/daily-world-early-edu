import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ScanModelConfig } from '../data/types';
import { getHighResCutFacePBR } from './cutFaceTextures';
import { GenericHotspot, GenericSceneCallbacks, GenericSceneState } from './DailyItemScene';
import { SharedStageRuntime } from './sharedRuntime';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface RealScanSceneCallbacks extends GenericSceneCallbacks {
  onLoadingChange?: (loading: boolean, errorMessage?: string) => void;
}

interface TrackedMaterial {
  mat: THREE.MeshStandardMaterial;
  origTransparent: boolean;
  origOpacity: number;
  origDepthWrite: boolean;
}

/**
 * 数据驱动的 100% 棚拍照片扫描级（Poly Haven CC0）真实 3D 模型场景引擎
 * 关键特性：
 * - 完全由 ScanModelConfig 驱动，新增任意 CC0 扫描物品无需修改场景代码；
 * - 切开后【永久保留】真实棚拍扫描外壳，按实际包围盒贴合 512px 高精湿润剖面；
 * - 支持自动包围盒展台贴合、初始展示角度、加载态反馈、非透视不透明渲染优化与完整事件清理。
 */
export class RealScanScene {
  private runtime: SharedStageRuntime;
  private itemId: string;
  private config: ScanModelConfig;
  private callbacks: RealScanSceneCallbacks;
  private active = false;

  private root: THREE.Group;
  private halfA: THREE.Group; // 垂直切：左半 / 水平切：上半
  private halfB: THREE.Group; // 垂直切：右半 / 水平切：下半
  private coreGroup: THREE.Group;

  private clipPlaneA = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.002);
  private clipPlaneB = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.002);
  private loaded = false;
  private loading = true;
  private loadError: string | null = null;
  private resolvedStandY: number;
  private materials: TrackedMaterial[] = [];
  private anchors: Record<string, THREE.Vector3> = {};

  private state: GenericSceneState;
  private splitAnim = 0;
  private nudgeTime = 0;
  private nudgeAmp = 0;
  private pointerDown = new THREE.Vector2();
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
    this.resolvedStandY = config.standY ?? -1.0;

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
    this.halfA = new THREE.Group();
    this.halfB = new THREE.Group();
    this.coreGroup = new THREE.Group();
    this.coreGroup.visible = false;
    this.root.add(this.halfA, this.halfB, this.coreGroup);
    this.runtime.scene.add(this.root);

    this.onPointerDownBound = (e: PointerEvent) => {
      if (!this.active) return;
      this.pointerDown.set(e.clientX, e.clientY);
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      if (!this.active || !this.loaded) return;
      const threshold = e.pointerType === 'touch' ? 18 : 7;
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > threshold) return;
      this.performPrimaryAction();
    };

    this.loadPhotogrammetryAsset();
    this.bindPointerEvents();
  }

  /** 根据真实扫描模型加载后的精准尺寸，无缝贴合 512px 微距剖面与立体果核/苹果籽 */
  private attachPrecisionCutFaces(scaledSize: THREE.Vector3): void {
    if (this.config.splitAxis === 'none' || !this.config.cutFace) return;

    const pbr = getHighResCutFacePBR(this.config.cutFace);
    const cutMat = new THREE.MeshPhysicalMaterial({
      map: pbr.albedo,
      normalMap: pbr.normal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: pbr.roughness,
      clearcoat: pbr.clearcoat,
      clearcoatRoughness: 0.16,
      side: THREE.DoubleSide,
    });

    if (this.config.splitAxis === 'y') {
      // 水平横切（苹果 / 洋葱）：内收贴合真实表皮边缘
      const rx = scaledSize.x * 0.475;
      const rz = scaledSize.z * 0.475;
      const geo = new THREE.CircleGeometry(1, 64);
      geo.scale(rx, rz, 1);

      const topCut = new THREE.Mesh(geo, cutMat);
      topCut.rotation.x = Math.PI / 2;
      topCut.position.y = 0.004;
      this.halfA.add(topCut);

      const botCut = new THREE.Mesh(geo, cutMat);
      botCut.rotation.x = -Math.PI / 2;
      botCut.position.y = -0.004;
      this.halfB.add(botCut);

      // 红苹果横切面：在 5 个五角星果室中嵌放 5 颗饱满深棕立体苹果籽
      if (this.itemId === 'apple') {
        const seedMat = new THREE.MeshPhysicalMaterial({
          color: 0x3b1504,
          roughness: 0.14,
          clearcoat: 0.96,
          clearcoatRoughness: 0.06,
        });
        const seedGeo = new THREE.SphereGeometry(0.064, 14, 12);
        seedGeo.scale(0.58, 1.42, 0.46);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
          const seed = new THREE.Mesh(seedGeo, seedMat);
          seed.position.set(Math.cos(a) * rx * 0.21, 0.016, Math.sin(a) * rz * 0.21);
          seed.rotation.set(Math.PI / 2, 0, -a - Math.PI / 2);
          this.halfB.add(seed);
        }
      }
    } else {
      // 垂直纵切
      const rz = scaledSize.z * 0.465;
      const ry = scaledSize.y * 0.465;
      const geo = new THREE.CircleGeometry(1, 64);
      geo.scale(rz, ry, 1);

      const leftCut = new THREE.Mesh(geo, cutMat);
      leftCut.rotation.y = Math.PI / 2;
      leftCut.position.x = -0.004;
      this.halfA.add(leftCut);

      const rightCut = new THREE.Mesh(geo, cutMat);
      rightCut.rotation.y = -Math.PI / 2;
      rightCut.position.x = 0.004;
      this.halfB.add(rightCut);

      if (this.itemId === 'avocado') {
        const pitGeo = new THREE.SphereGeometry(Math.min(rz, ry) * 0.44, 28, 24);
        pitGeo.scale(0.92, 1.15, 0.92);
        const pit = new THREE.Mesh(
          pitGeo,
          new THREE.MeshPhysicalMaterial({ color: 0x6b3a1c, roughness: 0.24, clearcoat: 0.78, clearcoatRoughness: 0.18 })
        );
        pit.position.set(0, -ry * 0.18, 0);
        pit.castShadow = true;
        this.coreGroup.add(pit);
      } else if (this.itemId === 'pomegranate') {
        const arilMat = new THREE.MeshPhysicalMaterial({
          color: 0xd90429,
          roughness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          transmission: 0.35,
        });
        const arilGeo = new THREE.DodecahedronGeometry(0.1, 1);
        for (let i = 0; i < 22; i++) {
          const a = i * 2.399;
          const r = 0.06 + Math.sqrt(i) * 0.1;
          const m = new THREE.Mesh(arilGeo, arilMat);
          m.position.set((Math.random() - 0.5) * 0.14, Math.sin(a) * r, Math.cos(a) * r);
          this.coreGroup.add(m);
        }
      } else if (this.itemId === 'lychee') {
        const pitGeo = new THREE.SphereGeometry(Math.min(rz, ry) * 0.34, 24, 20);
        pitGeo.scale(0.85, 1.25, 0.85);
        const pit = new THREE.Mesh(
          pitGeo,
          new THREE.MeshPhysicalMaterial({ color: 0x451a0a, roughness: 0.16, clearcoat: 0.9 })
        );
        this.coreGroup.add(pit);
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
        // 先套用可选的初始展示角度，再统一居中与按 targetSize 缩放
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

        // 未指定手动 standY 时，自动贴合木底座顶面（底座托盘表面约位于 y = -0.04）
        if (this.config.standY === undefined) {
          this.resolvedStandY = Math.max(-1.26, Math.min(-0.68, -scaledSize.y * 0.5 + 0.04));
        }

        const setupClone = (clone: THREE.Object3D, clipPlane: THREE.Plane | null) => {
          clone.scale.setScalar(scale);
          clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
          clone.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              const origMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const clonedMats = origMaterials.map((m) => {
                const clonedMat = (m as THREE.MeshStandardMaterial).clone();
                if (clipPlane) {
                  clonedMat.clippingPlanes = [clipPlane];
                  clonedMat.clipShadows = true;
                }
                // 保持原始不透明渲染状态，仅在透视态开启 transparent 避免深度排序伪影
                this.materials.push({
                  mat: clonedMat,
                  origTransparent: clonedMat.transparent,
                  origOpacity: clonedMat.opacity,
                  origDepthWrite: clonedMat.depthWrite,
                });
                return clonedMat;
              });
              mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
            }
          });
        };

        if (this.config.splitAxis !== 'none') {
          const cloneA = pivot.clone(true);
          const cloneB = pivot.clone(true);
          setupClone(cloneA, this.clipPlaneA);
          setupClone(cloneB, this.clipPlaneB);
          this.halfA.add(cloneA);
          this.halfB.add(cloneB);
          this.attachPrecisionCutFaces(scaledSize);
        } else {
          setupClone(pivot, null);
          this.halfA.add(pivot);
        }

        if (this.state.xrayMode) {
          this.applyXrayToMaterials(true);
        }

        this.loaded = true;
        this.loading = false;
        if (this.active) {
          this.runtime.setStandHeight(this.resolvedStandY);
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
      this.runtime.setStandHeight(this.resolvedStandY);
      this.runtime.setActiveTick((dt) => this.tick(dt));
      this.runtime.snapCameraDefault();
      this.callbacks.onLoadingChange?.(this.loading, this.loadError ?? undefined);
      this.emitState();
    }
  }

  public performPrimaryAction(): void {
    if (this.config.splitAxis === 'none') {
      const next = (this.state.stageIndex + 1) % 3;
      this.nudgeAmp = 0.09;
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
    this.coreGroup.visible = this.state.isSplitOpen;

    if (this.config.splitAxis === 'none') {
      // 整件观察型物品：第 1、2 阶段自动平滑聚焦对应部位特写，第 0 阶段恢复全景视角
      if (clamped === 0) {
        this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.04, 0));
      } else {
        this.animateCameraToAnchor(this.state.selectedPart);
      }
    } else if (this.state.isSplitOpen && this.config.splitAxis === 'y') {
      // 水平横切（苹果 / 洋葱）切开时自动微微俯视切面
      const s = this.runtime.getResponsiveDistanceScale();
      this.runtime.animateCameraTo(new THREE.Vector3(0.35 * s, 2.35 * s, 3.65 * s), new THREE.Vector3(0, 0.1, 0));
    }

    if (playAudio) {
      this.callbacks.onActionSound(clamped === 2 ? 'celebrate' : this.config.splitAxis === 'none' ? 'tap' : 'split');
      this.callbacks.onStageReached(clamped);
    }
    this.emitState();
  }

  private applyXrayToMaterials(enabled: boolean): void {
    for (const item of this.materials) {
      if (enabled) {
        item.mat.transparent = true;
        item.mat.opacity = 0.34;
        item.mat.depthWrite = false;
      } else {
        item.mat.transparent = item.origTransparent;
        item.mat.opacity = item.origOpacity;
        item.mat.depthWrite = item.origDepthWrite;
      }
      item.mat.needsUpdate = true;
    }
  }

  public setXrayMode(enabled: boolean): void {
    this.state.xrayMode = enabled;
    this.applyXrayToMaterials(enabled);
    if (enabled) this.coreGroup.visible = true;
    this.emitState();
  }

  private animateCameraToAnchor(partId: string): void {
    const anchor = this.anchors[partId];
    if (!anchor) return;
    const s = this.runtime.getResponsiveDistanceScale();
    const camPos =
      this.config.splitAxis === 'y' && partId !== this.config.partOrder[0]
        ? new THREE.Vector3(0.25 * s, 2.6 * s, 3.15 * s)
        : new THREE.Vector3(anchor.x * 1.4 + 0.55 * s, anchor.y + 0.65 * s, 4.15 * s);
    this.runtime.animateCameraTo(camPos, anchor.clone().multiplyScalar(0.38));
  }

  public focusPart(partId: string, emitCallback = true): void {
    this.state.selectedPart = partId;
    if (partId !== this.config.partOrder[0] && this.config.splitAxis !== 'none' && !this.state.isSplitOpen) {
      this.state.stageIndex = Math.max(1, this.state.stageIndex);
      this.state.isSplitOpen = true;
      this.coreGroup.visible = true;
    }
    this.animateCameraToAnchor(partId);
    if (emitCallback) this.callbacks.onSelectPart(partId);
    this.emitState();
  }

  public reset(): void {
    this.jumpToStage(0, false);
    this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.04, 0));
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

    // 整件交互轻弹回馈动画
    if (this.nudgeAmp > 0.0008) {
      this.nudgeTime += dt * 18;
      this.nudgeAmp *= Math.exp(-dt * 5.2);
      this.root.rotation.y = Math.sin(this.nudgeTime) * this.nudgeAmp;
    } else if (Math.abs(this.root.rotation.y) > 0.0005) {
      this.root.rotation.y *= 0.85;
    }

    const targetSplit = this.config.splitAxis !== 'none' && this.state.isSplitOpen ? 1 : 0;
    this.splitAnim += (targetSplit - this.splitAnim) * Math.min(1, dt * 6.5);

    if (this.config.splitAxis === 'y') {
      // 水平横切动画：上半优雅升起后倾，下半展示剖面
      this.halfA.position.set(0, this.splitAnim * 0.86, -this.splitAnim * 0.56);
      this.halfA.rotation.set(-this.splitAnim * 0.78, 0, 0);
      this.halfB.position.set(0, 0, 0);
      this.halfB.rotation.set(0, 0, 0);

      this.clipPlaneA.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 1, 0).applyEuler(this.halfA.rotation).normalize(),
        this.halfA.position
      );
      this.clipPlaneB.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, -1, 0), this.halfB.position);
    } else if (this.config.splitAxis === 'x') {
      const openX = this.splitAnim * 0.72;
      const tilt = this.splitAnim * 0.34;
      this.halfA.position.set(-openX, 0, -this.splitAnim * 0.08);
      this.halfA.rotation.set(0, this.splitAnim * 0.38, tilt);
      this.halfB.position.set(openX, 0, -this.splitAnim * 0.08);
      this.halfB.rotation.set(0, -this.splitAnim * 0.38, -tilt);

      this.clipPlaneA.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(-1, 0, 0).applyEuler(this.halfA.rotation).normalize(),
        this.halfA.position
      );
      this.clipPlaneB.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(1, 0, 0).applyEuler(this.halfB.rotation).normalize(),
        this.halfB.position
      );
    }

    if (this.callbacks.onHotspotsUpdate && this.loaded) {
      const w = this.runtime.renderer.domElement.clientWidth;
      const h = this.runtime.renderer.domElement.clientHeight;
      const list: GenericHotspot[] = Object.entries(this.anchors).map(([id, anchor]) => {
        const pt = anchor.clone().applyMatrix4(this.root.matrixWorld);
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
    this.runtime.scene.remove(this.root);
  }
}
