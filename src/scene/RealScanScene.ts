import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CutFaceKind, getHighResCutFacePBR } from './cutFaceTextures';
import { GenericHotspot, GenericSceneCallbacks, GenericSceneState } from './DailyItemScene';
import { SharedStageRuntime } from './sharedRuntime';

export type RealScanItemId =
  | 'apple'
  | 'avocado'
  | 'kiwi'
  | 'pomegranate'
  | 'lemon'
  | 'lime'
  | 'pear'
  | 'lychee'
  | 'banana'
  | 'onion'
  | 'sweet_potato'
  | 'ginger'
  | 'croissant'
  | 'carrot_cake'
  | 'strawberry_cake'
  | 'tea_set'
  | 'pocket_watch'
  | 'wooden_bowl'
  | 'wrench';

interface ScanAssetConfig {
  url: string;
  targetSize: number;
  standY: number;
  splitAxis: 'none' | 'x' | 'y';
  cutFace?: CutFaceKind;
  partOrder: [string, string, string];
  anchors: Record<string, THREE.Vector3>;
}

const SCAN_CONFIGS: Record<RealScanItemId, ScanAssetConfig> = {
  apple: {
    url: '/models/food_apple_01/food_apple_01_1k.gltf',
    targetSize: 2.38,
    standY: -1.12,
    splitAxis: 'y',
    cutFace: 'apple',
    partOrder: ['skin', 'flesh', 'core'],
    anchors: {
      skin: new THREE.Vector3(0.95, 0.25, 0.25),
      flesh: new THREE.Vector3(-0.52, 0.05, 0.45),
      core: new THREE.Vector3(0.0, 0.06, 0.1),
    },
  },
  avocado: {
    url: '/models/food_avocado_01/food_avocado_01_1k.gltf',
    targetSize: 2.45,
    standY: -1.16,
    splitAxis: 'x',
    cutFace: 'avocado',
    partOrder: ['peel', 'flesh', 'pit'],
    anchors: {
      peel: new THREE.Vector3(0.86, 0.25, 0.2),
      flesh: new THREE.Vector3(-0.42, 0.22, 0.35),
      pit: new THREE.Vector3(0.0, -0.18, 0.42),
    },
  },
  kiwi: {
    url: '/models/food_kiwi_01/food_kiwi_01_1k.gltf',
    targetSize: 2.25,
    standY: -1.04,
    splitAxis: 'x',
    cutFace: 'kiwi',
    partOrder: ['peel', 'flesh', 'seeds'],
    anchors: {
      peel: new THREE.Vector3(0.9, 0.2, 0.25),
      flesh: new THREE.Vector3(-0.38, 0.16, 0.35),
      seeds: new THREE.Vector3(0.05, 0.0, 0.38),
    },
  },
  pomegranate: {
    url: '/models/food_pomegranate_01/food_pomegranate_01_1k.gltf',
    targetSize: 2.35,
    standY: -1.12,
    splitAxis: 'x',
    cutFace: 'pomegranate',
    partOrder: ['peel', 'flesh', 'arils'],
    anchors: {
      peel: new THREE.Vector3(0.95, 0.22, 0.25),
      flesh: new THREE.Vector3(-0.45, 0.35, 0.32),
      arils: new THREE.Vector3(0.08, -0.05, 0.45),
    },
  },
  lemon: {
    url: '/models/lemon/lemon_1k.gltf',
    targetSize: 2.35,
    standY: -0.96,
    splitAxis: 'x',
    cutFace: 'lemon',
    partOrder: ['peel', 'flesh', 'seeds'],
    anchors: {
      peel: new THREE.Vector3(0.96, 0.18, 0.22),
      flesh: new THREE.Vector3(-0.38, 0.15, 0.36),
      seeds: new THREE.Vector3(0.02, 0.0, 0.34),
    },
  },
  lime: {
    url: '/models/food_lime_01/food_lime_01_1k.gltf',
    targetSize: 2.2,
    standY: -0.96,
    splitAxis: 'x',
    cutFace: 'lime',
    partOrder: ['peel', 'flesh', 'seeds'],
    anchors: {
      peel: new THREE.Vector3(0.88, 0.2, 0.2),
      flesh: new THREE.Vector3(-0.36, 0.15, 0.34),
      seeds: new THREE.Vector3(0.02, 0.0, 0.32),
    },
  },
  pear: {
    url: '/models/food_pears_asian_01/food_pears_asian_01_1k.gltf',
    targetSize: 2.45,
    standY: -1.12,
    splitAxis: 'x',
    cutFace: 'pear',
    partOrder: ['peel', 'flesh', 'core'],
    anchors: {
      peel: new THREE.Vector3(0.92, 0.2, 0.22),
      flesh: new THREE.Vector3(-0.42, 0.16, 0.36),
      core: new THREE.Vector3(0.02, -0.04, 0.34),
    },
  },
  lychee: {
    url: '/models/food_lychee_01/food_lychee_01_1k.gltf',
    targetSize: 2.2,
    standY: -1.04,
    splitAxis: 'x',
    cutFace: 'lychee',
    partOrder: ['peel', 'flesh', 'pit'],
    anchors: {
      peel: new THREE.Vector3(0.88, 0.2, 0.22),
      flesh: new THREE.Vector3(-0.36, 0.15, 0.34),
      pit: new THREE.Vector3(0.0, 0.0, 0.32),
    },
  },
  banana: {
    url: '/models/bananas/bananas_1k.gltf',
    targetSize: 2.85,
    standY: -1.02,
    splitAxis: 'none',
    partOrder: ['peel', 'flesh', 'seeds'],
    anchors: {
      peel: new THREE.Vector3(0.75, 0.35, 0.3),
      flesh: new THREE.Vector3(-0.3, 0.15, 0.35),
      seeds: new THREE.Vector3(0.0, -0.25, 0.3),
    },
  },
  onion: {
    url: '/models/yellow_onion/yellow_onion_1k.gltf',
    targetSize: 2.38,
    standY: -1.1,
    splitAxis: 'y',
    cutFace: 'onion',
    partOrder: ['peel', 'rings', 'core'],
    anchors: {
      peel: new THREE.Vector3(0.92, 0.22, 0.22),
      rings: new THREE.Vector3(-0.45, 0.08, 0.42),
      core: new THREE.Vector3(0.0, 0.06, 0.08),
    },
  },
  sweet_potato: {
    url: '/models/sweet_potato/sweet_potato_1k.gltf',
    targetSize: 2.65,
    standY: -0.92,
    splitAxis: 'x',
    cutFace: 'sweet_potato',
    partOrder: ['peel', 'flesh', 'fiber'],
    anchors: {
      peel: new THREE.Vector3(0.95, 0.2, 0.22),
      flesh: new THREE.Vector3(-0.35, 0.15, 0.32),
      fiber: new THREE.Vector3(0.0, -0.05, 0.3),
    },
  },
  ginger: {
    url: '/models/food_ginger_01/food_ginger_01_1k.gltf',
    targetSize: 2.6,
    standY: -0.94,
    splitAxis: 'x',
    cutFace: 'ginger',
    partOrder: ['peel', 'flesh', 'oil'],
    anchors: {
      peel: new THREE.Vector3(0.9, 0.2, 0.2),
      flesh: new THREE.Vector3(-0.35, 0.14, 0.3),
      oil: new THREE.Vector3(0.0, -0.04, 0.28),
    },
  },
  croissant: {
    url: '/models/croissant/croissant_1k.gltf',
    targetSize: 2.7,
    standY: -0.92,
    splitAxis: 'x',
    cutFace: 'croissant',
    partOrder: ['crust', 'layers', 'butter'],
    anchors: {
      crust: new THREE.Vector3(0.92, 0.28, 0.22),
      layers: new THREE.Vector3(-0.35, 0.12, 0.32),
      butter: new THREE.Vector3(0.0, -0.02, 0.28),
    },
  },
  carrot_cake: {
    url: '/models/carrot_cake/carrot_cake_1k.gltf',
    targetSize: 2.45,
    standY: -0.94,
    splitAxis: 'none',
    partOrder: ['frosting', 'sponge', 'carrot'],
    anchors: {
      frosting: new THREE.Vector3(0.0, 0.58, 0.22),
      sponge: new THREE.Vector3(0.7, 0.05, 0.32),
      carrot: new THREE.Vector3(-0.5, -0.1, 0.32),
    },
  },
  strawberry_cake: {
    url: '/models/strawberry_chocolate_cake/strawberry_chocolate_cake_1k.gltf',
    targetSize: 2.45,
    standY: -0.96,
    splitAxis: 'none',
    partOrder: ['berry', 'chocolate', 'cream'],
    anchors: {
      berry: new THREE.Vector3(0.0, 0.65, 0.2),
      chocolate: new THREE.Vector3(0.75, 0.1, 0.3),
      cream: new THREE.Vector3(-0.55, -0.1, 0.3),
    },
  },
  tea_set: {
    url: '/models/tea_set_01/tea_set_01_1k.gltf',
    targetSize: 2.95,
    standY: -0.92,
    splitAxis: 'none',
    partOrder: ['teapot', 'spout', 'teacup'],
    anchors: {
      teapot: new THREE.Vector3(0.0, 0.45, 0.2),
      spout: new THREE.Vector3(0.75, 0.2, 0.25),
      teacup: new THREE.Vector3(-0.75, -0.1, 0.35),
    },
  },
  pocket_watch: {
    url: '/models/vintage_pocket_watch/vintage_pocket_watch_1k.gltf',
    targetSize: 2.45,
    standY: -1.04,
    splitAxis: 'none',
    partOrder: ['dial', 'hands', 'case'],
    anchors: {
      dial: new THREE.Vector3(0.0, 0.25, 0.45),
      hands: new THREE.Vector3(0.25, 0.0, 0.48),
      case: new THREE.Vector3(-0.85, 0.15, 0.2),
    },
  },
  wooden_bowl: {
    url: '/models/wooden_bowl_01/wooden_bowl_01_1k.gltf',
    targetSize: 2.65,
    standY: -0.92,
    splitAxis: 'none',
    partOrder: ['rim', 'grain', 'base'],
    anchors: {
      rim: new THREE.Vector3(0.85, 0.35, 0.25),
      grain: new THREE.Vector3(0.0, 0.05, 0.45),
      base: new THREE.Vector3(-0.55, -0.35, 0.3),
    },
  },
  wrench: {
    url: '/models/ratchet_wrench/ratchet_wrench_1k.gltf',
    targetSize: 2.95,
    standY: -0.82,
    splitAxis: 'none',
    partOrder: ['head', 'handle', 'lever'],
    anchors: {
      head: new THREE.Vector3(0.85, 0.2, 0.2),
      handle: new THREE.Vector3(-0.7, 0.05, 0.2),
      lever: new THREE.Vector3(0.1, 0.12, 0.2),
    },
  },
};

/**
 * 100% 棚拍照片扫描级（Poly Haven CC0）真实 3D 模型场景引擎
 * 关键特性：
 * - 切开后【永久保留】100% 棚拍照片扫描外壳，绝不降级成假球体！
 * - 自动按模型实际 BoundingBox 贴合 512px 高精法线湿润剖面，并支持水平横切（苹果/洋葱）与垂直纵切（牛油果/猕猴桃/石榴/柠檬/雪梨/荔枝/红薯/生姜/牛角包）！
 */
export class RealScanScene {
  private runtime: SharedStageRuntime;
  private itemId: RealScanItemId;
  private config: ScanAssetConfig;
  private callbacks: GenericSceneCallbacks;
  private active = false;

  private root: THREE.Group;
  private halfA: THREE.Group; // 垂直切：左半 / 水平切：上半
  private halfB: THREE.Group; // 垂直切：右半 / 水平切：下半
  private coreGroup: THREE.Group;

  private clipPlaneA = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.002);
  private clipPlaneB = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.002);
  private loaded = false;
  private materials: THREE.MeshStandardMaterial[] = [];

  private state: GenericSceneState;
  private splitAnim = 0;
  private pointerDown = new THREE.Vector2();
  private disposed = false;

  constructor(runtime: SharedStageRuntime, itemId: RealScanItemId, callbacks: GenericSceneCallbacks) {
    this.runtime = runtime;
    this.itemId = itemId;
    this.config = SCAN_CONFIGS[itemId];
    this.callbacks = callbacks;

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
      // 水平横切（苹果 / 洋葱）：精准内收 96% 贴合真实红皮/金皮边缘，绝无外溢穿帮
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

      // 红苹果横切面：在 5 个五角星果室中嵌放 5 颗饱满深棕立体苹果籽！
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
      // 垂直纵切（牛油果 / 猕猴桃 / 石榴 / 柠檬 / 青柠 / 雪梨 / 荔枝 / 红薯 / 生姜 / 牛角包）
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
    loader.load(this.config.url, (gltf) => {
      if (this.disposed) return;

      const raw = gltf.scene;
      const box = new THREE.Box3().setFromObject(raw);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = this.config.targetSize / maxDim;
      const scaledSize = size.clone().multiplyScalar(scale);

      const setupClone = (clone: THREE.Object3D, clipPlane: THREE.Plane | null) => {
        clone.scale.setScalar(scale);
        clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        clone.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const origMat = mesh.material as THREE.MeshStandardMaterial;
            const clonedMat = origMat.clone();
            if (clipPlane) {
              clonedMat.clippingPlanes = [clipPlane];
              clonedMat.clipShadows = true;
            }
            clonedMat.transparent = true;
            this.materials.push(clonedMat);
            mesh.material = clonedMat;
          }
        });
      };

      if (this.config.splitAxis !== 'none') {
        const cloneA = raw.clone(true);
        const cloneB = raw.clone(true);
        setupClone(cloneA, this.clipPlaneA);
        setupClone(cloneB, this.clipPlaneB);
        this.halfA.add(cloneA);
        this.halfB.add(cloneB);
        this.attachPrecisionCutFaces(scaledSize);
      } else {
        setupClone(raw, null);
        this.halfA.add(raw);
      }

      this.loaded = true;
      if (this.active) this.emitState();
    });
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
    if (active) {
      this.runtime.setStandHeight(this.config.standY);
      this.runtime.setActiveTick((dt) => this.tick(dt));
      this.runtime.snapCameraDefault();
      this.emitState();
    }
  }

  public performPrimaryAction(): void {
    if (this.config.splitAxis === 'none') {
      this.jumpToStage((this.state.stageIndex + 1) % 3, true);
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

    // 水平横切（苹果 / 洋葱）切开时自动微微俯视切面，第一时间震撼呈现五角星/洋葱同心圆！
    if (this.state.isSplitOpen && this.config.splitAxis === 'y') {
      const s = this.runtime.getResponsiveDistanceScale();
      this.runtime.animateCameraTo(new THREE.Vector3(0.35 * s, 2.35 * s, 3.65 * s), new THREE.Vector3(0, 0.1, 0));
    }

    if (playAudio) {
      this.callbacks.onActionSound(clamped === 2 ? 'celebrate' : 'split');
      this.callbacks.onStageReached(clamped);
    }
    this.emitState();
  }

  public setXrayMode(enabled: boolean): void {
    this.state.xrayMode = enabled;
    for (const mat of this.materials) {
      mat.opacity = enabled ? 0.34 : 1.0;
      mat.depthWrite = !enabled;
      mat.needsUpdate = true;
    }
    if (enabled) this.coreGroup.visible = true;
    this.emitState();
  }

  public focusPart(partId: string, emitCallback = true): void {
    this.state.selectedPart = partId;
    if (partId !== this.config.partOrder[0] && this.config.splitAxis !== 'none' && !this.state.isSplitOpen) {
      this.state.stageIndex = Math.max(1, this.state.stageIndex);
      this.state.isSplitOpen = true;
      this.coreGroup.visible = true;
    }
    const anchor = this.config.anchors[partId];
    if (anchor) {
      const s = this.runtime.getResponsiveDistanceScale();
      const camPos =
        this.config.splitAxis === 'y' && partId !== this.config.partOrder[0]
          ? new THREE.Vector3(0.25 * s, 2.55 * s, 2.9 * s)
          : new THREE.Vector3(anchor.x * 1.4 + 0.6 * s, anchor.y + 0.7 * s, 3.6 * s);
      this.runtime.animateCameraTo(camPos, anchor.clone().multiplyScalar(0.35));
    }
    if (emitCallback) this.callbacks.onSelectPart(partId);
    this.emitState();
  }

  public reset(): void {
    this.jumpToStage(0, false);
    this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.04, 0));
  }

  private bindPointerEvents(): void {
    const dom = this.runtime.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pointerDown.set(e.clientX, e.clientY);
    });
    dom.addEventListener('pointerup', (e) => {
      if (!this.active || !this.loaded) return;
      const threshold = e.pointerType === 'touch' ? 18 : 7;
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > threshold) return;
      this.performPrimaryAction();
    });
  }

  private emitState(): void {
    if (!this.active) return;
    this.callbacks.onStateChange({ ...this.state });
  }

  private tick(dt: number): void {
    if (this.disposed || !this.active) return;

    const targetSplit = this.config.splitAxis !== 'none' && this.state.isSplitOpen ? 1 : 0;
    this.splitAnim += (targetSplit - this.splitAnim) * Math.min(1, dt * 6.5);

    if (this.config.splitAxis === 'y') {
      // 水平横切动画：真实照片扫描上半果优雅升起并后倾展示底面，下半果稳稳展示五角星/洋葱同心圆！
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

    if (this.callbacks.onHotspotsUpdate) {
      const w = this.runtime.renderer.domElement.clientWidth;
      const h = this.runtime.renderer.domElement.clientHeight;
      const list: GenericHotspot[] = Object.entries(this.config.anchors).map(([id, anchor]) => {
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
    this.runtime.scene.remove(this.root);
  }
}
