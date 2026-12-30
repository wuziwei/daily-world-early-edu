import * as THREE from 'three';
import { EggPartId, EggStage } from '../data/eggKnowledge';
import {
  createAlbumenHalfGeometry,
  createChalazaGeometry,
  createEggLatheGeometry,
  createVoronoiShellShards,
  EGG_HALF_HEIGHT,
  ShellShardData,
} from './eggGeometry';
import { applySilhouetteToGroup, SharedStageRuntime } from './sharedRuntime';
import { createEggPBRBundle, createShellPBRTextures, EggPBRBundle, ShellVariety } from './textures';

export interface ProjectedHotspot {
  id: EggPartId;
  x: number;
  y: number;
  visible: boolean;
}

export interface EggSceneState {
  stage: EggStage;
  crackClicks: number;
  tapsToCrack: number;
  peeledCount: number;
  totalShards: number;
  selectedPart: EggPartId;
  xrayMode: boolean;
  albumenSplit: boolean;
  variety: ShellVariety;
}

export interface EggSceneCallbacks {
  onStateChange: (state: EggSceneState) => void;
  onTapShell: (crackLevel: number, reachedPeeling: boolean) => void;
  onPeelShard: (peeledCount: number, totalShards: number, allDone: boolean) => void;
  onPeelMembrane: () => void;
  onToggleSplit: (isSplit: boolean) => void;
  onSelectPart: (partId: EggPartId) => void;
  onHotspotsUpdate?: (hotspots: ProjectedHotspot[]) => void;
}

interface ActiveShard {
  data: ShellShardData;
  mesh: THREE.Mesh;
  peeled: boolean;
  peelProgress: number;
  hoverAmount: number;
  flyDir: THREE.Vector3;
  spinAxis: THREE.Vector3;
}

interface CrumbParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const PART_ANCHORS: Record<EggPartId, THREE.Vector3> = {
  shell: new THREE.Vector3(0.95, 0.32, 0.42),
  airCell: new THREE.Vector3(0.18, -1.24, 0.34),
  membrane: new THREE.Vector3(-0.76, 0.58, 0.52),
  albumen: new THREE.Vector3(0.76, 0.14, 0.56),
  chalaza: new THREE.Vector3(0.08, 0.78, 0.12),
  yolk: new THREE.Vector3(0.0, -0.06, 0.52),
  germinalDisc: new THREE.Vector3(0.08, 0.48, 0.24),
};

const PART_CAMERA_TARGETS: Record<EggPartId, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  shell: { pos: new THREE.Vector3(2.9, 1.05, 4.1), target: new THREE.Vector3(0, 0.05, 0) },
  airCell: { pos: new THREE.Vector3(1.5, -1.35, 3.25), target: new THREE.Vector3(0, -0.95, 0) },
  membrane: { pos: new THREE.Vector3(-2.4, 0.9, 3.6), target: new THREE.Vector3(0, 0.15, 0) },
  albumen: { pos: new THREE.Vector3(2.4, 0.65, 3.85), target: new THREE.Vector3(0.2, 0.0, 0) },
  chalaza: { pos: new THREE.Vector3(1.7, 1.25, 3.2), target: new THREE.Vector3(0, 0.45, 0) },
  yolk: { pos: new THREE.Vector3(0.45, 0.38, 3.45), target: new THREE.Vector3(0, -0.05, 0) },
  germinalDisc: { pos: new THREE.Vector3(0.55, 1.38, 2.35), target: new THREE.Vector3(0.05, 0.36, 0.15) },
};

export class EggScene {
  private runtime: SharedStageRuntime;
  private callbacks: EggSceneCallbacks;
  private active = false;

  private pbr: EggPBRBundle;
  private eggRoot: THREE.Group;
  private shardsGroup: THREE.Group;
  private shards: ActiveShard[] = [];

  private shellOuterMat!: THREE.MeshPhysicalMaterial;
  private shellInnerMat!: THREE.MeshStandardMaterial;
  private ghostShellMesh!: THREE.Mesh;

  private membraneMesh!: THREE.Mesh;
  private membraneMat!: THREE.MeshPhysicalMaterial;
  private airCellMesh!: THREE.Mesh;
  private airCellMat!: THREE.MeshPhysicalMaterial;

  private albumenLeftGroup!: THREE.Group;
  private albumenRightGroup!: THREE.Group;
  private albumenLeftMesh!: THREE.Mesh;
  private albumenRightMesh!: THREE.Mesh;
  private albumenOuterMat!: THREE.MeshPhysicalMaterial;
  private albumenCutMat!: THREE.MeshPhysicalMaterial;

  private chalazaGroup!: THREE.Group;
  private chalazaMeshes: THREE.Mesh[] = [];
  private chalazaMat!: THREE.MeshPhysicalMaterial;

  private yolkGroup!: THREE.Group;
  private yolkMesh!: THREE.Mesh;
  private yolkMat!: THREE.MeshPhysicalMaterial;
  private germinalDiscMesh!: THREE.Mesh;
  private germinalDiscMat!: THREE.MeshStandardMaterial;

  private crumbsGroup: THREE.Group;
  private crumbs: CrumbParticle[] = [];
  private crumbGeo: THREE.BufferGeometry;
  private crumbMat: THREE.MeshStandardMaterial;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private hoveredShard: ActiveShard | null = null;

  private state: EggSceneState = {
    stage: 'whole',
    crackClicks: 0,
    tapsToCrack: 3,
    peeledCount: 0,
    totalShards: 0,
    selectedPart: 'shell',
    xrayMode: false,
    albumenSplit: false,
    variety: 'brown',
  };

  private impactUVs: Array<{ u: number; v: number }> = [];
  private wobbleTime = 0;
  private wobbleAmp = 0;
  private membranePeelAnim = 0; // 0: 完整包裹, 1: 已完全揭开
  private splitAnim = 0; // 0: 闭合, 1: 优雅掰开
  private savedSilhouetteMats = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private disposed = false;

  constructor(runtime: SharedStageRuntime, callbacks: EggSceneCallbacks, initialTapsToCrack = 3) {
    this.runtime = runtime;
    this.callbacks = callbacks;
    this.state.tapsToCrack = initialTapsToCrack;

    this.pbr = createEggPBRBundle(this.state.variety);
    this.eggRoot = new THREE.Group();
    this.eggRoot.visible = false;
    this.runtime.scene.add(this.eggRoot);

    this.shardsGroup = new THREE.Group();
    this.eggRoot.add(this.shardsGroup);

    this.crumbsGroup = new THREE.Group();
    this.eggRoot.add(this.crumbsGroup);
    this.crumbGeo = new THREE.DodecahedronGeometry(0.022, 0);
    this.crumbMat = new THREE.MeshStandardMaterial({
      color: 0xf4eee4,
      roughness: 0.75,
      metalness: 0,
    });

    this.buildEggLayers();
    this.bindPointerEvents();
  }

  /** 0ms 瞬切激活或休眠（不销毁 GPU 资源） */
  public setActive(active: boolean): void {
    this.active = active;
    this.eggRoot.visible = active;
    if (active) {
      this.runtime.setStandHeight(-EGG_HALF_HEIGHT - 0.02);
      this.runtime.setActiveTick((dt) => this.tick(dt));
      this.runtime.snapCameraDefault();
      this.emitState();
    }
  }

  /** 构建完整 7 层真实鸡蛋结构 */
  private buildEggLayers(): void {
    // 1. 蛋壳外/内 PBR 材质 + 18 块 Voronoi 真实厚度碎壳片
    this.shellOuterMat = new THREE.MeshPhysicalMaterial({
      map: this.pbr.shell.albedo,
      normalMap: this.pbr.shell.normal,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: this.pbr.shell.roughness,
      roughness: 0.88,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.68,
      sheen: 0.18,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xf8efe4),
    });

    this.shellInnerMat = new THREE.MeshStandardMaterial({
      map: this.pbr.shell.innerAlbedo,
      normalMap: this.pbr.shell.innerNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const shardDatas = createVoronoiShellShards(1.0, 0.036);
    this.state.totalShards = shardDatas.length;
    this.shards = shardDatas.map((data) => {
      // 每块蛋壳片独立克隆轻微透明能力用于剥离渐隐
      const outerClone = this.shellOuterMat.clone();
      const innerClone = this.shellInnerMat.clone();
      outerClone.transparent = true;
      innerClone.transparent = true;

      const mesh = new THREE.Mesh(data.geometry, [outerClone, innerClone]);
      mesh.position.copy(data.centroid);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { partId: 'shell' as EggPartId, shardId: data.id };
      this.shardsGroup.add(mesh);

      const flyDir = data.normal
        .clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.28, (Math.random() - 0.5) * 0.4))
        .normalize();
      const spinAxis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();

      return {
        data,
        mesh,
        peeled: false,
        peelProgress: 0,
        hoverAmount: 0,
        flyDir,
        spinAxis,
      };
    });

    // 透视模式下用于参照鸡蛋外廓的极淡玻璃轮廓壳
    const ghostGeo = createEggLatheGeometry(1.005, 0, 56, 64);
    this.ghostShellMesh = new THREE.Mesh(
      ghostGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xe7d6c1,
        transparent: true,
        opacity: 0.14,
        roughness: 0.35,
        depthWrite: false,
        side: THREE.FrontSide,
      })
    );
    this.ghostShellMesh.visible = false;
    this.ghostShellMesh.userData = { partId: 'shell' as EggPartId };
    this.eggRoot.add(this.ghostShellMesh);

    // 2. 钝端气室（Air Cell）：藏在鸡蛋底部双层膜之间的天然淡蓝空气腔
    const airCellGeo = new THREE.SphereGeometry(0.46, 36, 24);
    airCellGeo.scale(1.08, 0.34, 1.08);
    this.airCellMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.42,
      roughness: 0.25,
      metalness: 0,
      transmission: 0.35,
      depthWrite: false,
    });
    this.airCellMesh = new THREE.Mesh(airCellGeo, this.airCellMat);
    this.airCellMesh.position.set(0, -1.21, 0);
    this.airCellMesh.userData = { partId: 'airCell' as EggPartId };
    this.eggRoot.add(this.airCellMesh);

    // 3. 半透明角蛋白纤维蛋壳膜（Eggshell Membrane）
    const membraneGeo = createEggLatheGeometry(0.964, 0.55, 56, 64);
    this.membraneMat = new THREE.MeshPhysicalMaterial({
      map: this.pbr.membraneAlbedo,
      normalMap: this.pbr.membraneNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0xfbf9f4,
      transparent: true,
      opacity: 0.78,
      roughness: 0.46,
      metalness: 0,
      sheen: 0.85,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xffffff),
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.membraneMesh = new THREE.Mesh(membraneGeo, this.membraneMat);
    this.membraneMesh.userData = { partId: 'membrane' as EggPartId };
    this.eggRoot.add(this.membraneMesh);

    // 4. 左右两瓣可真实掰开的熟蛋白（含光滑外表皮、微粗糙掰开切面、蛋黄凹槽）
    this.albumenOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0xfaf7ef,
      normalMap: this.pbr.albumenOuterNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.2,
      metalness: 0,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xfffdf8),
      transparent: false,
      opacity: 1,
    });

    this.albumenCutMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f2e8,
      normalMap: this.pbr.albumenCutNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.42,
      metalness: 0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.45,
      transparent: false,
      opacity: 1,
    });

    const leftGeo = createAlbumenHalfGeometry('left', 0.942, -0.06, 0.565);
    const rightGeo = createAlbumenHalfGeometry('right', 0.942, -0.06, 0.565);

    this.albumenLeftGroup = new THREE.Group();
    this.albumenRightGroup = new THREE.Group();

    this.albumenLeftMesh = new THREE.Mesh(leftGeo, [this.albumenOuterMat, this.albumenCutMat]);
    this.albumenLeftMesh.castShadow = true;
    this.albumenLeftMesh.receiveShadow = true;
    this.albumenLeftMesh.userData = { partId: 'albumen' as EggPartId };
    this.albumenLeftGroup.add(this.albumenLeftMesh);

    this.albumenRightMesh = new THREE.Mesh(rightGeo, [this.albumenOuterMat, this.albumenCutMat]);
    this.albumenRightMesh.castShadow = true;
    this.albumenRightMesh.receiveShadow = true;
    this.albumenRightMesh.userData = { partId: 'albumen' as EggPartId };
    this.albumenRightGroup.add(this.albumenRightMesh);

    this.eggRoot.add(this.albumenLeftGroup);
    this.eggRoot.add(this.albumenRightGroup);

    // 5. 螺旋状系带（Chalaza）：上下两条扭转乳白蛋白悬吊索
    this.chalazaGroup = new THREE.Group();
    this.chalazaMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.34,
      metalness: 0,
      clearcoat: 0.55,
      transparent: true,
      opacity: 0.88,
    });
    const topChalaza = new THREE.Mesh(createChalazaGeometry(1), this.chalazaMat);
    const botChalaza = new THREE.Mesh(createChalazaGeometry(-1), this.chalazaMat);
    topChalaza.userData = { partId: 'chalaza' as EggPartId };
    botChalaza.userData = { partId: 'chalaza' as EggPartId };
    this.chalazaMeshes = [topChalaza, botChalaza];
    this.chalazaGroup.add(topChalaza, botChalaza);
    this.chalazaGroup.visible = false; // 常规水煮蛋态隐藏，解剖透视态清晰呈现
    this.eggRoot.add(this.chalazaGroup);

    // 6. 饱满金黄蛋黄（熟蛋黄微粒沙绵质感 / 透视生蛋黄湿润卵黄膜质感）
    this.yolkGroup = new THREE.Group();
    this.yolkGroup.position.set(0, -0.06, 0);

    const yolkGeo = new THREE.SphereGeometry(0.555, 64, 48);
    // 真实蛋黄略微扁圆饱满
    yolkGeo.scale(1.01, 0.96, 1.01);
    this.yolkMat = new THREE.MeshPhysicalMaterial({
      map: this.pbr.yolkCookedAlbedo,
      normalMap: this.pbr.yolkCookedNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.82,
      metalness: 0,
      clearcoat: 0.05,
      sheen: 0.32,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xfef08a),
    });
    this.yolkMesh = new THREE.Mesh(yolkGeo, this.yolkMat);
    this.yolkMesh.castShadow = true;
    this.yolkMesh.receiveShadow = true;
    this.yolkMesh.userData = { partId: 'yolk' as EggPartId };
    this.yolkGroup.add(this.yolkMesh);

    // 7. 蛋黄顶部乳白色胚盘（Germinal Disc）
    const discGeo = new THREE.SphereGeometry(0.088, 28, 18);
    discGeo.scale(1.0, 0.24, 1.0);
    this.germinalDiscMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf2,
      roughness: 0.45,
      metalness: 0,
      emissive: new THREE.Color(0xfffbeb),
      emissiveIntensity: 0.14,
    });
    this.germinalDiscMesh = new THREE.Mesh(discGeo, this.germinalDiscMat);
    this.germinalDiscMesh.position.set(0.06, 0.515, 0.12);
    this.germinalDiscMesh.rotation.set(0.24, 0, -0.12);
    this.germinalDiscMesh.userData = { partId: 'germinalDisc' as EggPartId };
    this.yolkGroup.add(this.germinalDiscMesh);

    this.eggRoot.add(this.yolkGroup);
  }

  /** 切换土鸡蛋（褐壳）与白壳蛋的真实 PBR 材质 */
  public setShellVariety(variety: ShellVariety): void {
    if (this.state.variety === variety) return;
    this.state.variety = variety;

    const oldShell = this.pbr.shell;
    this.pbr.shell = createShellPBRTextures(variety);
    this.pbr.shell.updateCracks(this.state.crackClicks, this.impactUVs);

    for (const shard of this.shards) {
      const mats = shard.mesh.material as THREE.MeshPhysicalMaterial[];
      mats[0].map = this.pbr.shell.albedo;
      mats[0].normalMap = this.pbr.shell.normal;
      mats[0].roughnessMap = this.pbr.shell.roughness;
      mats[0].needsUpdate = true;
    }
    oldShell.dispose();
    this.emitState();
  }

  public setTapsToCrack(taps: number): void {
    this.state.tapsToCrack = Math.max(1, taps);
    if (this.state.stage === 'cracked' && this.state.crackClicks >= this.state.tapsToCrack) {
      this.state.stage = 'peeling';
    }
    this.emitState();
  }

  /** 触发一次敲击蛋壳（支持点击 3D 位置或 TV 遥控器触发） */
  public triggerTap(uv?: { u: number; v: number }, worldPoint?: THREE.Vector3): void {
    if (this.state.stage !== 'whole' && this.state.stage !== 'cracked') return;

    this.state.crackClicks += 1;
    const impact = uv ?? {
      u: 0.25 + ((this.state.crackClicks * 0.23) % 0.6),
      v: 0.42 + ((this.state.crackClicks * 0.13) % 0.25),
    };
    this.impactUVs.push(impact);
    this.pbr.shell.updateCracks(this.state.crackClicks, this.impactUVs);

    // 物理微震动与细小蛋壳碎屑飞溅
    this.wobbleAmp = 0.085;
    this.wobbleTime = 0;
    const spawnPos = worldPoint ?? new THREE.Vector3(0, 0.1, 1.05);
    this.spawnCrumbs(spawnPos, 10);

    const reachedPeeling = this.state.crackClicks >= this.state.tapsToCrack;
    this.state.stage = reachedPeeling ? 'peeling' : 'cracked';
    this.state.selectedPart = 'shell';

    this.callbacks.onTapShell(this.state.crackClicks, reachedPeeling);
    this.emitState();
  }

  /** 剥离指定蛋壳碎片 */
  private peelShard(shard: ActiveShard): void {
    if (shard.peeled) return;
    shard.peeled = true;
    this.state.peeledCount += 1;

    const worldPos = shard.mesh.getWorldPosition(new THREE.Vector3());
    this.spawnCrumbs(worldPos, 7);
    this.wobbleAmp = 0.032;
    this.wobbleTime = 0;

    // 剥到最后 1 片或全部剥完时自动进入蛋壳膜阶段
    const remaining = this.shards.filter((s) => !s.peeled);
    let allDone = false;
    if (remaining.length === 0) {
      allDone = true;
      this.state.stage = 'membrane';
      this.state.selectedPart = 'membrane';
    } else if (this.state.peeledCount >= 4 && this.state.selectedPart === 'shell') {
      // 剥到一定进度时自动高亮钝端气室给孩子惊喜发现
      if (shard.data.centroid.y < -0.55) {
        this.state.selectedPart = 'airCell';
      }
    }

    this.callbacks.onPeelShard(this.state.peeledCount, this.state.totalShards, allDone);
    this.emitState();
  }

  /** 按合理顺序剥下一片蛋壳（供按钮 / TV 遥控器确认键调用） */
  public peelNextShard(): void {
    if (this.state.stage === 'whole' || this.state.stage === 'cracked') {
      this.triggerTap();
      return;
    }
    if (this.state.stage !== 'peeling') return;
    const next = this.shards.find((s) => !s.peeled);
    if (next) {
      this.peelShard(next);
    }
  }

  /** 一键剥除剩余全部蛋壳（照顾 2-4 岁低龄儿童或 TV 快速演示） */
  public peelAllRemaining(): void {
    if (this.state.stage === 'whole' || this.state.stage === 'cracked') {
      this.state.crackClicks = this.state.tapsToCrack;
      this.pbr.shell.updateCracks(this.state.crackClicks, this.impactUVs);
      this.state.stage = 'peeling';
    }
    if (this.state.stage !== 'peeling') return;

    const remaining = this.shards.filter((s) => !s.peeled);
    remaining.forEach((shard, idx) => {
      window.setTimeout(() => {
        if (!this.disposed && !shard.peeled) {
          this.peelShard(shard);
        }
      }, idx * 45);
    });
  }

  /** 撕开半透明蛋壳膜，露出吹弹可破的熟蛋白并顺滑准备探秘蛋黄 */
  public peelMembrane(): void {
    if (this.state.stage !== 'membrane') return;
    this.state.stage = 'yolk';
    this.state.albumenSplit = true;
    this.state.selectedPart = 'yolk';
    this.wobbleAmp = 0.04;
    this.wobbleTime = 0;

    this.callbacks.onPeelMembrane();
    this.focusPart('yolk');
    this.emitState();
  }

  /** 切换熟蛋白合上/掰开 */
  public toggleAlbumenSplit(): void {
    if (this.state.stage !== 'yolk') return;
    this.state.albumenSplit = !this.state.albumenSplit;
    this.state.selectedPart = this.state.albumenSplit ? 'yolk' : 'albumen';
    this.callbacks.onToggleSplit(this.state.albumenSplit);
    this.emitState();
  }

  /** 切换科学解剖半透明透视模式（清晰显示气室、螺旋系带、卵黄膜、胚盘） */
  public setXrayMode(enabled: boolean): void {
    this.state.xrayMode = enabled;
    this.applyXrayVisuals();
    this.emitState();
  }

  private applyXrayVisuals(): void {
    const xray = this.state.xrayMode;

    // 透视模式下让蛋白呈晶莹半透明水凝质感，展示生蛋内部解剖（螺旋系带 + 气室 + 油润蛋黄）
    this.albumenOuterMat.transparent = xray;
    this.albumenOuterMat.opacity = xray ? 0.24 : 1.0;
    this.albumenOuterMat.depthWrite = !xray;
    this.albumenOuterMat.needsUpdate = true;

    this.albumenCutMat.transparent = xray;
    this.albumenCutMat.opacity = xray ? 0.2 : 1.0;
    this.albumenCutMat.depthWrite = !xray;
    this.albumenCutMat.needsUpdate = true;

    // 蛋黄在透视解剖态切为油润饱满的生蛋黄卵黄膜质感，常规剥壳态为真实沙绵熟蛋黄
    this.yolkMat.map = xray ? this.pbr.yolkRawAlbedo : this.pbr.yolkCookedAlbedo;
    this.yolkMat.normalScale.set(xray ? 0.16 : 1.05, xray ? 0.16 : 1.05);
    this.yolkMat.roughness = xray ? 0.16 : 0.82;
    this.yolkMat.clearcoat = xray ? 0.92 : 0.05;
    this.yolkMat.clearcoatRoughness = 0.08;
    this.yolkMat.needsUpdate = true;

    this.chalazaGroup.visible = xray;
    this.ghostShellMesh.visible = xray && this.state.peeledCount > 0;
    this.airCellMat.opacity = xray ? 0.65 : 0.42;

    // 透视模式下如果蛋壳还在，降低未剥碎壳不透明度以便直接看穿内部
    for (const shard of this.shards) {
      if (!shard.peeled) {
        const mats = shard.mesh.material as THREE.MeshPhysicalMaterial[];
        mats[0].opacity = xray ? 0.22 : 1.0;
        mats[1].opacity = xray ? 0.15 : 1.0;
        mats[0].depthWrite = !xray;
        mats[1].depthWrite = !xray;
      }
    }
  }

  /** 执行当前阶段的主交互动作（方便按钮和 TV 遥控器确认键一键推进） */
  public performPrimaryAction(): void {
    switch (this.state.stage) {
      case 'whole':
      case 'cracked':
        this.triggerTap();
        break;
      case 'peeling':
        this.peelNextShard();
        break;
      case 'membrane':
        this.peelMembrane();
        break;
      case 'yolk':
        this.toggleAlbumenSplit();
        break;
    }
  }

  /** 跳转至任意指定阶段（用于步骤条自由回放或教学直达） */
  public jumpToStage(targetStage: EggStage): void {
    this.hoveredShard = null;
    if (targetStage === 'whole') {
      this.reset();
      return;
    }

    if (targetStage === 'cracked') {
      this.reset(false);
      this.state.crackClicks = Math.max(1, this.state.tapsToCrack - 1);
      this.impactUVs = [
        { u: 0.3, v: 0.48 },
        { u: 0.56, v: 0.52 },
      ];
      this.pbr.shell.updateCracks(this.state.crackClicks, this.impactUVs);
      this.state.stage = 'cracked';
      this.state.selectedPart = 'shell';
    } else if (targetStage === 'peeling') {
      this.reset(false);
      this.state.crackClicks = this.state.tapsToCrack;
      this.impactUVs = [
        { u: 0.28, v: 0.45 },
        { u: 0.58, v: 0.52 },
        { u: 0.45, v: 0.36 },
      ];
      this.pbr.shell.updateCracks(this.state.crackClicks, this.impactUVs);
      this.state.stage = 'peeling';
      // 预剥掉正面 3 片便于立即演示剥壳手感
      this.shards.slice(0, 3).forEach((s) => {
        s.peeled = true;
        s.peelProgress = 1;
        s.mesh.visible = false;
      });
      this.state.peeledCount = 3;
      this.state.selectedPart = 'shell';
    } else if (targetStage === 'membrane') {
      this.reset(false);
      this.shards.forEach((s) => {
        s.peeled = true;
        s.peelProgress = 1;
        s.mesh.visible = false;
      });
      this.state.peeledCount = this.state.totalShards;
      this.state.stage = 'membrane';
      this.membranePeelAnim = 0;
      this.membraneMesh.visible = true;
      this.state.selectedPart = 'membrane';
    } else if (targetStage === 'yolk') {
      this.reset(false);
      this.shards.forEach((s) => {
        s.peeled = true;
        s.peelProgress = 1;
        s.mesh.visible = false;
      });
      this.state.peeledCount = this.state.totalShards;
      this.state.stage = 'yolk';
      this.membranePeelAnim = 1;
      this.membraneMesh.visible = false;
      this.state.albumenSplit = true;
      this.state.selectedPart = 'yolk';
    }

    this.applyXrayVisuals();
    this.emitState();
  }

  /** 完全重置为一颗全新的完整拟真鸡蛋 */
  public reset(emit = true): void {
    this.state.stage = 'whole';
    this.state.crackClicks = 0;
    this.state.peeledCount = 0;
    this.state.albumenSplit = false;
    this.state.selectedPart = 'shell';
    this.impactUVs = [];
    this.membranePeelAnim = 0;
    this.splitAnim = 0;
    this.pbr.shell.updateCracks(0, []);

    for (const shard of this.shards) {
      shard.peeled = false;
      shard.peelProgress = 0;
      shard.hoverAmount = 0;
      shard.mesh.visible = true;
      shard.mesh.position.copy(shard.data.centroid);
      shard.mesh.rotation.set(0, 0, 0);
      shard.mesh.scale.setScalar(1);
      const mats = shard.mesh.material as THREE.MeshPhysicalMaterial[];
      mats[0].opacity = 1;
      mats[1].opacity = 1;
      mats[0].depthWrite = true;
      mats[1].depthWrite = true;
    }

    this.membraneMesh.visible = true;
    this.membraneMesh.scale.set(1, 1, 1);
    this.membraneMesh.position.set(0, 0, 0);
    this.membraneMat.opacity = 0.78;

    this.albumenLeftGroup.position.set(0, 0, 0);
    this.albumenLeftGroup.rotation.set(0, 0, 0);
    this.albumenRightGroup.position.set(0, 0, 0);
    this.albumenRightGroup.rotation.set(0, 0, 0);

    this.applyXrayVisuals();
    this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.05, 0));
    if (emit) {
      this.emitState();
    }
  }

  /** 选中并平滑微距聚焦到指定解剖部位 */
  public focusPart(partId: EggPartId): void {
    this.state.selectedPart = partId;
    if (partId === 'chalaza' && !this.state.xrayMode) {
      this.state.xrayMode = true;
      this.applyXrayVisuals();
    }
    if ((partId === 'yolk' || partId === 'germinalDisc') && this.state.stage === 'yolk' && !this.state.albumenSplit) {
      this.state.albumenSplit = true;
    }

    const preset = PART_CAMERA_TARGETS[partId];
    if (preset) {
      const s = this.runtime.getResponsiveDistanceScale();
      const scaledPos = preset.target
        .clone()
        .add(preset.pos.clone().sub(preset.target).multiplyScalar(s));
      this.runtime.animateCameraTo(scaledPos, preset.target);
    }
    this.callbacks.onSelectPart(partId);
    this.emitState();
  }

  public rotateBy(deltaAzimuth: number, deltaPolar: number): void {
    this.runtime.rotateBy(deltaAzimuth, deltaPolar);
  }

  public zoomBy(factor: number): void {
    this.runtime.zoomBy(factor);
  }

  /** 切换 3D 剪影模式（自动复原为完整未敲鸡蛋，确保轮廓清晰无剧透） */
  public setSilhouetteMode(enabled: boolean): void {
    if (enabled) {
      this.state.xrayMode = false;
      this.reset(false);
    }
    applySilhouetteToGroup(this.eggRoot, enabled, this.savedSilhouetteMats);
  }

  /** 敲蛋或剥壳时的微小碳酸钙碎屑粒子飞溅 */
  private spawnCrumbs(origin: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.crumbGeo, this.crumbMat);
      mesh.position.copy(origin);
      const scale = 0.55 + Math.random() * 1.1;
      mesh.scale.set(scale, scale * 0.4, scale * 0.85);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.crumbsGroup.add(mesh);

      const dir = origin.clone().normalize();
      const velocity = dir
        .multiplyScalar(0.9 + Math.random() * 1.4)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.2));

      this.crumbs.push({
        mesh,
        velocity,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45,
      });
    }
  }

  private bindPointerEvents(): void {
    const dom = this.runtime.renderer.domElement;

    const updatePointer = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    dom.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pointerDownPos.set(e.clientX, e.clientY);
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.active || this.runtime.interactionLocked) return;
      updatePointer(e);
      if (this.state.stage === 'peeling') {
        this.raycaster.setFromCamera(this.pointer, this.runtime.camera);
        const activeMeshes = this.shards.filter((s) => !s.peeled).map((s) => s.mesh);
        const hits = this.raycaster.intersectObjects(activeMeshes, false);
        if (hits.length > 0) {
          const shardId = hits[0].object.userData.shardId as number;
          this.hoveredShard = this.shards.find((s) => s.data.id === shardId) ?? null;
          dom.style.cursor = 'pointer';
        } else {
          this.hoveredShard = null;
          dom.style.cursor = 'grab';
        }
      } else {
        this.hoveredShard = null;
        this.raycaster.setFromCamera(this.pointer, this.runtime.camera);
        const interactive = this.getInteractiveObjects();
        const hits = this.raycaster.intersectObjects(interactive, false);
        dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      }
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this.active || this.runtime.interactionLocked) return;
      // 区分拖拽旋转与点击交互：针对 iPad / iPhone 触摸屏（尤其儿童手指）放宽轻触容差至 18px
      const tapThreshold = e.pointerType === 'touch' ? 18 : 7;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist > tapThreshold) return;

      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.runtime.camera);
      const hits = this.raycaster.intersectObjects(this.getInteractiveObjects(), false);
      if (hits.length === 0) return;

      const hit = hits[0];
      const partId = hit.object.userData.partId as EggPartId | undefined;

      if (this.state.stage === 'whole' || this.state.stage === 'cracked') {
        if (partId === 'shell') {
          this.triggerTap(hit.uv ? { u: hit.uv.x, v: hit.uv.y } : undefined, hit.point);
        }
        return;
      }

      if (this.state.stage === 'peeling') {
        const shardId = hit.object.userData.shardId as number | undefined;
        if (shardId !== undefined) {
          const shard = this.shards.find((s) => s.data.id === shardId);
          if (shard && !shard.peeled) {
            this.peelShard(shard);
            return;
          }
        }
        if (partId && partId !== 'shell') {
          this.focusPart(partId);
        }
        return;
      }

      if (this.state.stage === 'membrane') {
        if (partId === 'membrane' || partId === 'albumen') {
          this.peelMembrane();
        } else if (partId) {
          this.focusPart(partId);
        }
        return;
      }

      if (this.state.stage === 'yolk') {
        if (partId === 'albumen' && !this.state.albumenSplit) {
          this.toggleAlbumenSplit();
        } else if (partId) {
          this.focusPart(partId);
        }
      }
    });
  }

  private getInteractiveObjects(): THREE.Object3D[] {
    const objs: THREE.Object3D[] = [];
    if (this.state.stage === 'whole' || this.state.stage === 'cracked' || this.state.stage === 'peeling') {
      for (const s of this.shards) {
        if (!s.peeled) objs.push(s.mesh);
      }
    }
    if (this.membraneMesh.visible) {
      objs.push(this.membraneMesh);
    }
    objs.push(this.germinalDiscMesh, this.yolkMesh, this.airCellMesh, this.albumenLeftMesh, this.albumenRightMesh);
    if (this.chalazaGroup.visible) {
      objs.push(...this.chalazaMeshes);
    }
    return objs;
  }

  private emitState(): void {
    if (!this.active) return;
    this.callbacks.onStateChange({ ...this.state });
  }

  private updateHotspots(): void {
    if (!this.active || !this.callbacks.onHotspotsUpdate) return;
    const width = this.runtime.renderer.domElement.clientWidth;
    const height = this.runtime.renderer.domElement.clientHeight;

    const result: ProjectedHotspot[] = (Object.keys(PART_ANCHORS) as EggPartId[]).map((id) => {
      const worldPt = PART_ANCHORS[id].clone();
      if (id === 'albumen') {
        worldPt.x += this.splitAnim * 0.56;
      }
      worldPt.applyMatrix4(this.eggRoot.matrixWorld);
      const proj = worldPt.project(this.runtime.camera);

      // 根据当前阶段判断哪些结构锚点应显示
      let visible = proj.z < 1 && proj.x > -0.95 && proj.x < 0.95 && proj.y > -0.95 && proj.y < 0.95;
      if (!this.state.xrayMode) {
        if (id === 'chalaza') visible = false;
        if ((id === 'yolk' || id === 'germinalDisc') && !(this.state.stage === 'yolk' && this.state.albumenSplit)) {
          visible = false;
        }
        if (id === 'albumen' && (this.state.stage === 'whole' || this.state.stage === 'cracked')) {
          visible = false;
        }
        if (id === 'airCell' && (this.state.stage === 'whole' || this.state.stage === 'cracked')) {
          visible = false;
        }
        if (id === 'membrane' && (this.state.stage === 'whole' || this.state.stage === 'cracked' || this.state.stage === 'yolk')) {
          visible = false;
        }
        if (id === 'shell' && (this.state.stage === 'membrane' || this.state.stage === 'yolk')) {
          visible = false;
        }
      }

      return {
        id,
        x: (proj.x * 0.5 + 0.5) * width,
        y: (-proj.y * 0.5 + 0.5) * height,
        visible,
      };
    });

    this.callbacks.onHotspotsUpdate(result);
  }

  private tick(dt: number): void {
    if (this.disposed || !this.active) return;

    // 1. 敲击弹性阻尼晃动
    if (this.wobbleAmp > 0.0005) {
      this.wobbleTime += dt * 26;
      this.wobbleAmp *= Math.exp(-dt * 5.8);
      this.eggRoot.rotation.z = Math.sin(this.wobbleTime) * this.wobbleAmp;
      this.eggRoot.rotation.x = Math.cos(this.wobbleTime * 0.78) * this.wobbleAmp * 0.5;
    } else {
      this.eggRoot.rotation.z *= 0.85;
      this.eggRoot.rotation.x *= 0.85;
    }

    // 2. 蛋壳碎片悬停轻翘 & 物理剥离飞行动画
    for (const shard of this.shards) {
      if (shard.peeled) {
        if (shard.peelProgress < 1) {
          shard.peelProgress = Math.min(1, shard.peelProgress + dt * 1.95);
          const ease = 1 - Math.pow(1 - shard.peelProgress, 3);
          shard.mesh.position
            .copy(shard.data.centroid)
            .addScaledVector(shard.flyDir, ease * 2.1)
            .add(new THREE.Vector3(0, -ease * ease * 0.9, 0));
          shard.mesh.setRotationFromAxisAngle(shard.spinAxis, ease * 2.4);
          const fade = Math.max(0, 1 - Math.max(0, (shard.peelProgress - 0.35) / 0.65));
          const mats = shard.mesh.material as THREE.MeshPhysicalMaterial[];
          mats[0].opacity = fade;
          mats[1].opacity = fade;
          if (shard.peelProgress >= 1) {
            shard.mesh.visible = false;
          }
        }
      } else {
        const targetHover = this.hoveredShard === shard ? 1 : 0;
        shard.hoverAmount += (targetHover - shard.hoverAmount) * Math.min(1, dt * 14);
        // 剥壳阶段被敲裂的壳片带极微缝隙，悬停片轻轻翘起邀请剥开
        const crackGap = this.state.stage === 'peeling' ? 0.012 : this.state.stage === 'cracked' ? 0.003 : 0;
        const offset = crackGap + shard.hoverAmount * 0.068;
        shard.mesh.position.copy(shard.data.centroid).addScaledVector(shard.data.normal, offset);
      }
    }

    // 3. 蛋壳膜轻柔撕开卷缩动画
    if (this.state.stage === 'yolk' && this.membranePeelAnim < 1) {
      this.membranePeelAnim = Math.min(1, this.membranePeelAnim + dt * 1.9);
      const ease = 1 - Math.pow(1 - this.membranePeelAnim, 3);
      this.membraneMesh.position.y = ease * 0.95;
      this.membraneMesh.scale.set(1 + ease * 0.08, 1 - ease * 0.35, 1 + ease * 0.08);
      this.membraneMat.opacity = 0.78 * (1 - ease);
      if (this.membranePeelAnim >= 1) {
        this.membraneMesh.visible = false;
      }
    }

    // 4. 熟蛋白优雅对半掰开动画（平滑暴露中心饱满金黄蛋黄）
    const targetSplit = this.state.stage === 'yolk' && this.state.albumenSplit ? 1 : 0;
    this.splitAnim += (targetSplit - this.splitAnim) * Math.min(1, dt * 6.5);
    const openDist = this.splitAnim * 0.74;
    const openTilt = this.splitAnim * 0.28;
    this.albumenLeftGroup.position.set(-openDist, -this.splitAnim * 0.04, -this.splitAnim * 0.08);
    this.albumenLeftGroup.rotation.z = openTilt;
    this.albumenLeftGroup.rotation.y = this.splitAnim * 0.14;
    this.albumenRightGroup.position.set(openDist, -this.splitAnim * 0.04, -this.splitAnim * 0.08);
    this.albumenRightGroup.rotation.z = -openTilt;
    this.albumenRightGroup.rotation.y = -this.splitAnim * 0.14;

    // 5. 微小钙质蛋壳碎屑粒子物理更新
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.crumbsGroup.remove(c.mesh);
        this.crumbs.splice(i, 1);
        continue;
      }
      c.velocity.y -= 6.8 * dt;
      c.mesh.position.addScaledVector(c.velocity, dt);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;
      const s = 1 - c.life / c.maxLife;
      c.mesh.scale.setScalar(Math.max(0.01, s));
    }

    this.updateHotspots();
  }

  public dispose(): void {
    this.disposed = true;
    this.active = false;
    this.runtime.scene.remove(this.eggRoot);
    this.pbr.disposeAll();
  }
}
