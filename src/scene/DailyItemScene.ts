import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ItemId } from '../data/itemsCatalog';
export type ProceduralItemId = 'orange' | 'walnut' | 'apple' | 'tooth';
import {
  createAppleTextures,
  createOrangeTextures,
  createToothAndStandTextures,
  createWalnutTextures,
} from './extraTextures';
import { SharedStageRuntime } from './sharedRuntime';

export interface GenericHotspot {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface GenericSceneState {
  itemId: ItemId;
  stageIndex: number;
  selectedPart: string;
  xrayMode: boolean;
  progressCurrent: number;
  progressTotal: number;
  progressLabel: string;
  isSplitOpen: boolean;
}

export interface GenericSceneCallbacks {
  onStateChange: (state: GenericSceneState) => void;
  onActionSound: (kind: 'tap' | 'crack' | 'peel' | 'membrane' | 'split' | 'celebrate', ratio?: number) => void;
  onStageReached: (stageIndex: number) => void;
  onSelectPart: (partId: string) => void;
  onHotspotsUpdate?: (hotspots: GenericHotspot[]) => void;
}

interface OrangePeelPiece {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  angle: number;
  peeled: boolean;
  progress: number;
  hover: number;
}

interface PlaqueSpot {
  mesh: THREE.Mesh;
  cleaned: boolean;
  scale: number;
}

const ITEM_PART_CAMERAS: Record<string, Record<string, { pos: THREE.Vector3; target: THREE.Vector3 }>> = {
  orange: {
    peel: { pos: new THREE.Vector3(2.8, 1.15, 4.1), target: new THREE.Vector3(0, 0, 0) },
    stem: { pos: new THREE.Vector3(0.75, 2.85, 2.55), target: new THREE.Vector3(0, 0.78, 0) },
    pith: { pos: new THREE.Vector3(2.2, 0.65, 3.6), target: new THREE.Vector3(0, 0, 0) },
    segment: { pos: new THREE.Vector3(0.35, 1.65, 3.45), target: new THREE.Vector3(0, -0.04, 0.2) },
    seed: { pos: new THREE.Vector3(0.2, 1.05, 2.25), target: new THREE.Vector3(0, 0.02, 0.35) },
  },
  walnut: {
    huskShell: { pos: new THREE.Vector3(2.9, 1.0, 4.1), target: new THREE.Vector3(0, 0, 0) },
    seam: { pos: new THREE.Vector3(0.2, 0.6, 3.7), target: new THREE.Vector3(0, 0, 0.6) },
    septum: { pos: new THREE.Vector3(0.5, 1.1, 3.1), target: new THREE.Vector3(0, 0.1, 0) },
    skin: { pos: new THREE.Vector3(-1.8, 0.9, 3.2), target: new THREE.Vector3(-0.2, 0, 0) },
    kernel: { pos: new THREE.Vector3(0.35, 0.95, 3.2), target: new THREE.Vector3(0, 0, 0) },
  },
  apple: {
    skin: { pos: new THREE.Vector3(2.8, 1.0, 4.1), target: new THREE.Vector3(0, 0, 0) },
    stem: { pos: new THREE.Vector3(0.9, 2.9, 2.7), target: new THREE.Vector3(0, 0.9, 0) },
    flesh: { pos: new THREE.Vector3(1.6, 1.85, 3.35), target: new THREE.Vector3(0, 0.05, 0) },
    core: { pos: new THREE.Vector3(0.15, 2.55, 2.35), target: new THREE.Vector3(0, -0.05, 0) },
    seed: { pos: new THREE.Vector3(0.2, 2.1, 1.95), target: new THREE.Vector3(0.12, -0.02, 0.15) },
  },
  tooth: {
    enamel: { pos: new THREE.Vector3(2.4, 1.6, 3.6), target: new THREE.Vector3(0, 0.58, 0) },
    dentin: { pos: new THREE.Vector3(1.2, 0.85, 3.1), target: new THREE.Vector3(0, 0.32, 0) },
    pulp: { pos: new THREE.Vector3(0.3, 0.45, 2.75), target: new THREE.Vector3(0, 0.15, 0) },
    gum: { pos: new THREE.Vector3(2.5, 0.35, 3.5), target: new THREE.Vector3(0, -0.18, 0) },
    root: { pos: new THREE.Vector3(1.4, -0.75, 3.5), target: new THREE.Vector3(0, -0.72, 0) },
  },
};

/** 真实蜜橘有机三维轮廓：扁圆宽体 + 顶部果蒂辐射浅沟凹坑 + 底部平缓脐洼 + 10 道微妙果瓣起伏 */
function sampleOrangePoint(theta: number, phi: number, scale = 1.0): THREE.Vector3 {
  // phi ∈ [0, PI]: 0 在顶部果蒂，PI 在底部花脐
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);

  // 10 瓣自然微弱起伏（真实蜜橘绝非完美圆球）
  const lobeRipple = 1 + Math.cos(theta * 10) * 0.024 * Math.pow(sinP, 1.4);
  // 顶部果蒂四周辐射小褶皱（真实橘子顶部特征！）
  const topWrinkle = Math.exp(-phi * phi * 6.5) * (0.045 * Math.cos(theta * 7) - 0.16);
  // 底部花脐轻微平底微凹
  const botFlat = Math.exp(-Math.pow(Math.PI - phi, 2) * 8.5) * 0.11;

  const r = 1.18 * sinP * lobeRipple * scale;
  const y = (0.94 * cosP + topWrinkle + botFlat) * scale;
  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
}

/** 构造真实厚壁弧形橘皮瓣（外壁油胞 + 内壁雪白海绵 + 断裂厚边闭合） */
function createOrangePeelWedgeGeometry(thetaStart: number, thetaLen: number, thickness = 0.075): THREE.BufferGeometry {
  const latSteps = 22;
  const lonSteps = 10;
  const phiMin = 0.14;
  const phiMax = Math.PI - 0.12;

  const outGrid: THREE.Vector3[][] = [];
  const inGrid: THREE.Vector3[][] = [];
  const uvGrid: THREE.Vector2[][] = [];

  for (let iy = 0; iy <= latSteps; iy++) {
    const v = iy / latSteps;
    const phi = phiMin + (phiMax - phiMin) * v;
    outGrid[iy] = [];
    inGrid[iy] = [];
    uvGrid[iy] = [];
    for (let ix = 0; ix <= lonSteps; ix++) {
      const u = ix / lonSteps;
      const theta = thetaStart + thetaLen * u;
      const pOut = sampleOrangePoint(theta, phi, 1.0);
      const pIn = sampleOrangePoint(theta, phi, 1.0 - thickness);
      outGrid[iy][ix] = pOut;
      inGrid[iy][ix] = pIn;
      uvGrid[iy][ix] = new THREE.Vector2(theta / (Math.PI * 2), v);
    }
  }

  const outerPos: number[] = [];
  const outerUV: number[] = [];
  const innerPos: number[] = [];
  const innerUV: number[] = [];

  const pushTri = (
    arr: number[],
    uvArr: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ua: THREE.Vector2,
    ub: THREE.Vector2,
    uc: THREE.Vector2
  ) => {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvArr.push(ua.x, ua.y, ub.x, ub.y, uc.x, uc.y);
  };

  for (let iy = 0; iy < latSteps; iy++) {
    for (let ix = 0; ix < lonSteps; ix++) {
      const a = outGrid[iy][ix];
      const b = outGrid[iy][ix + 1];
      const c = outGrid[iy + 1][ix + 1];
      const d = outGrid[iy + 1][ix];
      const ua = uvGrid[iy][ix];
      const ub = uvGrid[iy][ix + 1];
      const uc = uvGrid[iy + 1][ix + 1];
      const ud = uvGrid[iy + 1][ix];

      // 外橙皮面
      pushTri(outerPos, outerUV, a, b, c, ua, ub, uc);
      pushTri(outerPos, outerUV, a, c, d, ua, uc, ud);

      // 内白海绵面
      const ia = inGrid[iy][ix];
      const ib = inGrid[iy][ix + 1];
      const ic = inGrid[iy + 1][ix + 1];
      const id = inGrid[iy + 1][ix];
      pushTri(innerPos, innerUV, ia, ic, ib, ua, uc, ub);
      pushTri(innerPos, innerUV, ia, id, ic, ua, ud, uc);
    }
  }

  // 闭合左右断裂白海绵厚壁
  for (let iy = 0; iy < latSteps; iy++) {
    // 左断口 ix = 0
    pushTri(innerPos, innerUV, outGrid[iy][0], outGrid[iy + 1][0], inGrid[iy + 1][0], uvGrid[iy][0], uvGrid[iy + 1][0], uvGrid[iy + 1][0]);
    pushTri(innerPos, innerUV, outGrid[iy][0], inGrid[iy + 1][0], inGrid[iy][0], uvGrid[iy][0], uvGrid[iy + 1][0], uvGrid[iy][0]);
    // 右断口 ix = lonSteps
    const r = lonSteps;
    pushTri(innerPos, innerUV, outGrid[iy][r], inGrid[iy + 1][r], outGrid[iy + 1][r], uvGrid[iy][r], uvGrid[iy + 1][r], uvGrid[iy + 1][r]);
    pushTri(innerPos, innerUV, outGrid[iy][r], inGrid[iy][r], inGrid[iy + 1][r], uvGrid[iy][r], uvGrid[iy][r], uvGrid[iy + 1][r]);
  }

  // 顶部与底部开口白海绵厚边
  for (let ix = 0; ix < lonSteps; ix++) {
    pushTri(innerPos, innerUV, outGrid[0][ix], inGrid[0][ix + 1], outGrid[0][ix + 1], uvGrid[0][ix], uvGrid[0][ix + 1], uvGrid[0][ix + 1]);
    pushTri(innerPos, innerUV, outGrid[0][ix], inGrid[0][ix], inGrid[0][ix + 1], uvGrid[0][ix], uvGrid[0][ix], uvGrid[0][ix + 1]);

    const b = latSteps;
    pushTri(innerPos, innerUV, outGrid[b][ix], outGrid[b][ix + 1], inGrid[b][ix + 1], uvGrid[b][ix], uvGrid[b][ix + 1], uvGrid[b][ix + 1]);
    pushTri(innerPos, innerUV, outGrid[b][ix], inGrid[b][ix + 1], inGrid[b][ix], uvGrid[b][ix], uvGrid[b][ix + 1], uvGrid[b][ix]);
  }

  const totalPos = new Float32Array(outerPos.length + innerPos.length);
  totalPos.set(outerPos, 0);
  totalPos.set(innerPos, outerPos.length);
  const totalUV = new Float32Array(outerUV.length + innerUV.length);
  totalUV.set(outerUV, 0);
  totalUV.set(innerUV, outerUV.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(totalPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(totalUV, 2));
  geo.addGroup(0, outerPos.length / 3, 0);
  geo.addGroup(outerPos.length / 3, innerPos.length / 3, 1);
  geo.computeVertexNormals();
  return geo;
}

/** 构造真实月牙楔形单瓣橘肉（外弧圆润、两翼微收、紧密拼接成 10 瓣真橘球！） */
function createCitrusSegmentGeometry(sectorAngle: number): THREE.BufferGeometry {
  const latSteps = 18;
  const crossSteps = 14;
  const halfAng = sectorAngle * 0.485;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= latSteps; iy++) {
    const v = iy / latSteps;
    const phi = 0.22 + (Math.PI - 0.44) * v;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const outerR = 1.03 * Math.pow(sinP, 0.92);
    const innerR = 0.08 * sinP;
    const y = 0.84 * cosP;

    for (let ic = 0; ic <= crossSteps; ic++) {
      // 围绕截面一圈生成饱满月牙楔形横截面（内尖外圆）
      const u = ic / crossSteps;
      const a = u * Math.PI * 2;
      // 用参数曲线描绘楔形截面：cos(a) 控制径向，sin(a) 控制横向宽度
      const radialT = (Math.cos(a) + 1) * 0.5; // 0 在橘心尖端，1 在外弧背部
      const r = innerR + (outerR - innerR) * Math.pow(radialT, 0.72);
      // 宽度随径向展开并在线端圆滑倒角
      const widthScale = Math.sin(a) * Math.pow(radialT, 0.68) * Math.sin(radialT * Math.PI * 0.85 + 0.15);
      const localTheta = widthScale * halfAng;
      positions.push(Math.cos(localTheta) * r, y, Math.sin(localTheta) * r);
      uvs.push(u, v);
    }
  }

  const stride = crossSteps + 1;
  for (let iy = 0; iy < latSteps; iy++) {
    for (let ic = 0; ic < crossSteps; ic++) {
      const a = iy * stride + ic;
      const b = a + 1;
      const c = (iy + 1) * stride + ic + 1;
      const d = (iy + 1) * stride + ic;
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 多实物高拟真 3D 交互引擎（覆盖橘子、核桃、红富士苹果、磨牙牙齿）
 * 挂载于全局 SharedStageRuntime，支持 0ms 瞬切、微距级真实 PBR 与多阶段拆解交互
 */
export class DailyItemScene {
  private runtime: SharedStageRuntime;
  private itemId: ProceduralItemId;
  private callbacks: GenericSceneCallbacks;
  private active = false;

  private root: THREE.Group;
  private partAnchors = new Map<string, THREE.Vector3>();
  private interactiveMeshes: THREE.Object3D[] = [];
  private xrayOuterMaterials: THREE.MeshPhysicalMaterial[] = [];

  // 橘子专属引用
  private orangeStemGroup?: THREE.Group;
  private orangePeels: OrangePeelPiece[] = [];
  private orangePithGroup?: THREE.Group;
  private orangeSegments: Array<{ pivot: THREE.Group; angle: number }> = [];
  private orangeJuiceGroup?: THREE.Group;

  // 核桃专属引用
  private walnutLeftShell?: THREE.Group;
  private walnutRightShell?: THREE.Group;
  private walnutSeptum?: THREE.Mesh;
  private walnutKernelGroup?: THREE.Group;

  // 苹果专属引用
  private applePeelRibbon?: THREE.Mesh;
  private appleTopHalf?: THREE.Group;
  private appleBottomHalf?: THREE.Group;
  private appleWholeSkinMesh?: THREE.Mesh;
  private appleScanGroup?: THREE.Group;

  // 牙齿专属引用
  private toothPlaques: PlaqueSpot[] = [];
  private toothFrontCrown?: THREE.Group;
  private toothFrontGum?: THREE.Mesh;
  private toothPulpGroup?: THREE.Group;

  private state: GenericSceneState;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDown = new THREE.Vector2();
  private hoveredPeel: OrangePeelPiece | null = null;

  private wobbleAmp = 0;
  private wobbleTime = 0;
  private animStage1 = 0;
  private animStage2 = 0;
  private animStage3 = 0;
  private animStage4 = 0;
  private disposed = false;

  constructor(runtime: SharedStageRuntime, itemId: ProceduralItemId, callbacks: GenericSceneCallbacks) {
    this.runtime = runtime;
    this.itemId = itemId;
    this.callbacks = callbacks;

    const firstPart =
      itemId === 'orange' ? 'peel' : itemId === 'walnut' ? 'huskShell' : itemId === 'apple' ? 'skin' : 'enamel';

    this.state = {
      itemId,
      stageIndex: 0,
      selectedPart: firstPart,
      xrayMode: false,
      progressCurrent: 0,
      progressTotal: 0,
      progressLabel: '',
      isSplitOpen: false,
    };

    this.root = new THREE.Group();
    this.root.visible = false;
    this.runtime.scene.add(this.root);

    if (itemId === 'orange') this.buildOrange();
    else if (itemId === 'walnut') this.buildWalnut();
    else if (itemId === 'apple') this.buildApple();
    else this.buildTooth(createToothAndStandTextures().enamelNormal);

    this.bindPointerEvents();
  }

  /** 0ms 瞬切激活或休眠，彻底复用 GPU 资源 */
  public setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
    if (active) {
      const standY = this.itemId === 'orange' ? -0.96 : this.itemId === 'apple' ? -1.04 : -1.24;
      this.runtime.setStandHeight(standY);
      this.runtime.setActiveTick((dt) => this.tick(dt));
      this.runtime.snapCameraDefault();
      this.emitState();
    }
  }

  // =========================================================================
  // 1. 重塑级高拟真 3D 蜜橘（扁圆有机油胞轮廓 + 8 瓣厚白海绵可翻剥橘皮 + 真实 10 瓣紧密月牙橘肉 + 细白橘络 + 汁胞与橘籽）
  // =========================================================================
  private buildOrange(): void {
    const tex = createOrangeTextures();

    const peelOuterMat = new THREE.MeshPhysicalMaterial({
      map: tex.peelAlbedo,
      normalMap: tex.peelNormal,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.44,
      clearcoat: 0.52,
      clearcoatRoughness: 0.3,
      sheen: 0.14,
      sheenColor: new THREE.Color(0xfff1d6),
      transparent: true,
      opacity: 1,
    });
    const peelInnerMat = new THREE.MeshStandardMaterial({
      map: tex.innerAlbedo,
      normalMap: tex.innerNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.94,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
    });

    // 8 瓣真实有机曲面 + 厚雪白海绵内壁可翻剥橘皮
    const peelCount = 8;
    this.state.progressTotal = peelCount;
    for (let i = 0; i < peelCount; i++) {
      const thetaStart = (i / peelCount) * Math.PI * 2;
      const thetaLen = (Math.PI * 2) / peelCount;
      const midAngle = thetaStart + thetaLen * 0.5;

      const wedgeGeo = createOrangePeelWedgeGeometry(thetaStart, thetaLen, 0.072);
      const pOuter = peelOuterMat.clone();
      const pInner = peelInnerMat.clone();
      this.xrayOuterMaterials.push(pOuter);

      // 铰链支点设在底部附近，实现真实的“由顶向下向外翻卷剥皮”物理感
      const pivot = new THREE.Group();
      pivot.position.set(0, -0.78, 0);
      const mesh = new THREE.Mesh(wedgeGeo, [pOuter, pInner]);
      mesh.position.set(0, 0.78, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { partId: 'peel', peelIdx: i };

      pivot.add(mesh);
      this.root.add(pivot);
      this.interactiveMeshes.push(mesh);
      this.orangePeels.push({
        pivot,
        mesh,
        angle: midAngle,
        peeled: false,
        progress: 0,
        hover: 0,
      });
    }

    // 顶部贴合果蒂凹坑的 5 瓣微卷翠绿花萼 + 短木果梗
    this.orangeStemGroup = new THREE.Group();
    this.orangeStemGroup.position.set(0, 0.8, 0);
    const calyxMat = new THREE.MeshStandardMaterial({ color: 0x3b6e24, roughness: 0.72, side: THREE.DoubleSide });
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.065, 0.06, 0.032, 0.17);
    leafShape.lineTo(0, 0.21);
    leafShape.lineTo(-0.032, 0.17);
    leafShape.quadraticCurveTo(-0.065, 0.06, 0, 0);
    const leafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: 0.016, bevelEnabled: false });
    leafGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, calyxMat);
      leaf.rotation.y = a;
      leaf.rotation.x = 0.24;
      leaf.position.y = 0.01;
      leaf.userData = { partId: 'stem' };
      this.orangeStemGroup.add(leaf);
      this.interactiveMeshes.push(leaf);
    }
    const stub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.044, 0.11, 10),
      new THREE.MeshStandardMaterial({ color: 0x5c6f2e, roughness: 0.82 })
    );
    stub.position.y = 0.05;
    stub.userData = { partId: 'stem' };
    this.orangeStemGroup.add(stub);
    this.interactiveMeshes.push(stub);
    this.root.add(this.orangeStemGroup);

    // 极细腻贴合橘瓣表面的轻纱状白色橘络（彻底替代丑陋粗管子！）
    this.orangePithGroup = new THREE.Group();
    const pithMat = new THREE.MeshStandardMaterial({
      color: 0xfefbf2,
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 12; s++) {
        const phi = 0.26 + (s / 12) * (Math.PI - 0.52);
        const p = sampleOrangePoint(a + Math.sin(s * 1.4 + i) * 0.04, phi, 0.915);
        pts.push(p);
      }
      const strand = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.0085, 5, false),
        pithMat
      );
      strand.userData = { partId: 'pith' };
      this.orangePithGroup.add(strand);
      this.interactiveMeshes.push(strand);
    }
    this.root.add(this.orangePithGroup);

    // 10 瓣精确拼接的真实月牙楔形果瓣（披覆半透明白络 + 晶莹汁胞复合 PBR 纹理）
    const segCount = 10;
    const segSector = (Math.PI * 2) / segCount;
    const segGeo = createCitrusSegmentGeometry(segSector);
    const segMat = new THREE.MeshPhysicalMaterial({
      map: tex.segmentAlbedo,
      normalMap: tex.segmentNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xfff9eb),
      transparent: true,
      opacity: 0.98,
    });

    for (let i = 0; i < segCount; i++) {
      const angle = i * segSector;
      const pivot = new THREE.Group();
      pivot.position.set(0, -0.32, 0);

      const segMesh = new THREE.Mesh(segGeo, segMat);
      segMesh.position.set(0, 0.32, 0);
      segMesh.rotation.y = angle;
      segMesh.castShadow = true;
      segMesh.receiveShadow = true;
      segMesh.userData = { partId: 'segment' };

      pivot.add(segMesh);
      this.root.add(pivot);
      this.interactiveMeshes.push(segMesh);
      this.orangeSegments.push({ pivot, angle });
    }

    // 掰开果瓣时中央露出的饱满晶莹水滴状汁胞 + 2 颗湿润乳黄小橘籽
    this.orangeJuiceGroup = new THREE.Group();
    const vesicleMat = new THREE.MeshPhysicalMaterial({
      color: 0xff7b00,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transmission: 0.22,
    });
    for (let k = 0; k < 20; k++) {
      const vGeo = new THREE.SphereGeometry(0.056, 10, 8);
      vGeo.scale(0.58, 1.62, 0.58);
      const vMesh = new THREE.Mesh(vGeo, vesicleMat);
      const row = Math.floor(k / 5) - 1.5;
      const col = (k % 5) - 2;
      vMesh.position.set(col * 0.072, row * 0.105, 0.44 + Math.cos(col * 0.55) * 0.12);
      vMesh.rotation.z = col * 0.16;
      vMesh.userData = { partId: 'segment' };
      this.orangeJuiceGroup.add(vMesh);
      this.interactiveMeshes.push(vMesh);
    }

    const seedMat = new THREE.MeshPhysicalMaterial({ color: 0xf7e7b4, roughness: 0.24, clearcoat: 0.72 });
    const seedGeo = new THREE.SphereGeometry(0.072, 14, 12);
    seedGeo.scale(0.68, 1.48, 0.56);
    const seed1 = new THREE.Mesh(seedGeo, seedMat);
    seed1.position.set(-0.07, 0.08, 0.2);
    seed1.rotation.set(0.28, 0.2, 0.32);
    seed1.userData = { partId: 'seed' };
    const seed2 = new THREE.Mesh(seedGeo, seedMat);
    seed2.position.set(0.09, -0.07, 0.18);
    seed2.rotation.set(-0.22, -0.1, -0.36);
    seed2.userData = { partId: 'seed' };
    this.orangeJuiceGroup.add(seed1, seed2);
    this.interactiveMeshes.push(seed1, seed2);
    this.orangeJuiceGroup.visible = false;
    this.root.add(this.orangeJuiceGroup);

    this.partAnchors.set('peel', new THREE.Vector3(1.16, 0.2, 0.32));
    this.partAnchors.set('stem', new THREE.Vector3(0.0, 0.9, 0.0));
    this.partAnchors.set('pith', new THREE.Vector3(-0.78, 0.48, 0.6));
    this.partAnchors.set('segment', new THREE.Vector3(0.66, 0.14, 0.7));
    this.partAnchors.set('seed', new THREE.Vector3(0.04, 0.02, 0.28));
  }

  // =========================================================================
  // 2. 重塑级高拟真 3D 核桃（深沟壑立体位移硬木外壳 + 合缝脊 + 分心木 + 双翼连续脑回核桃仁）
  // =========================================================================
  private buildWalnut(): void {
    const tex = createWalnutTextures();

    const shellOuterMat = new THREE.MeshPhysicalMaterial({
      map: tex.shellAlbedo,
      normalMap: tex.shellNormal,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughness: 0.88,
      metalness: 0,
      transparent: true,
      opacity: 1,
    });
    const shellInnerMat = new THREE.MeshStandardMaterial({
      color: 0xd9be98,
      roughness: 0.94,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
    });
    this.xrayOuterMaterials.push(shellOuterMat);

    const buildWalnutHalf = (side: -1 | 1): THREE.Group => {
      const grp = new THREE.Group();
      const phiStart = side === 1 ? -Math.PI / 2 : Math.PI / 2;
      const outerGeo = new THREE.SphereGeometry(1.14, 32, 32, phiStart, Math.PI);
      const pos = outerGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const topTaper = y > 0 ? 1 - y * 0.19 : 1 - Math.abs(y) * 0.04;
        // 真实木质深纵沟 + 不规则坑洼轮廓位移
        const furrows =
          1 +
          Math.sin(y * 8.5 + z * 6.2) * 0.042 +
          Math.cos(x * 11.0 - y * 7.8) * 0.032 -
          Math.abs(Math.sin(z * 13.5 + y * 9.1)) * 0.028;
        const seamBoost = Math.exp(-x * x * 20) * 0.085;
        x = x * 0.93 * topTaper * furrows;
        y = y * 1.14 * furrows;
        z = z * (0.97 * topTaper * furrows + seamBoost);
        pos.setXYZ(i, x, y, z);
      }
      outerGeo.computeVertexNormals();

      const innerGeo = outerGeo.clone();
      innerGeo.scale(0.87, 0.88, 0.88);

      const outerMesh = new THREE.Mesh(outerGeo, shellOuterMat);
      outerMesh.castShadow = true;
      outerMesh.receiveShadow = true;
      outerMesh.userData = { partId: 'huskShell' };

      const innerMesh = new THREE.Mesh(innerGeo, shellInnerMat);
      innerMesh.userData = { partId: 'huskShell' };

      const rimGeo = new THREE.TorusGeometry(0.98, 0.056, 10, 44);
      rimGeo.scale(0.95, 1.12, 1.0);
      rimGeo.rotateY(Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, new THREE.MeshStandardMaterial({ color: 0xa47448, roughness: 0.9 }));
      rimMesh.position.x = side * 0.025;
      rimMesh.userData = { partId: 'seam' };

      grp.add(outerMesh, innerMesh, rimMesh);
      this.interactiveMeshes.push(outerMesh, rimMesh);
      return grp;
    };

    this.walnutLeftShell = buildWalnutHalf(-1);
    this.walnutRightShell = buildWalnutHalf(1);
    this.root.add(this.walnutLeftShell, this.walnutRightShell);

    // 红棕色薄木片分心木
    const sepShape = new THREE.Shape();
    sepShape.moveTo(0, -0.78);
    sepShape.quadraticCurveTo(0.42, -0.45, 0.32, 0.02);
    sepShape.quadraticCurveTo(0.45, 0.48, 0, 0.82);
    sepShape.quadraticCurveTo(-0.45, 0.48, -0.32, 0.02);
    sepShape.quadraticCurveTo(-0.42, -0.45, 0, -0.78);
    const sepGeo = new THREE.ExtrudeGeometry(sepShape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 });
    sepGeo.center();
    sepGeo.rotateY(Math.PI / 2);
    this.walnutSeptum = new THREE.Mesh(
      sepGeo,
      new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.88, transparent: true, opacity: 1 })
    );
    this.walnutSeptum.userData = { partId: 'septum' };
    this.interactiveMeshes.push(this.walnutSeptum);
    this.root.add(this.walnutSeptum);

    // 真实连续蝴蝶双翼脑回褶皱 3D 核桃仁（告别圆球拼凑）
    this.walnutKernelGroup = new THREE.Group();
    const kernelMat = new THREE.MeshPhysicalMaterial({
      map: tex.kernelAlbedo,
      normalMap: tex.kernelNormal,
      normalScale: new THREE.Vector2(1.65, 1.65),
      roughness: 0.64,
      clearcoat: 0.14,
      clearcoatRoughness: 0.56,
    });

    const buildBrainWing = (side: -1 | 1): THREE.Mesh => {
      const geo = new THREE.SphereGeometry(0.68, 36, 30);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        // 蝴蝶双瓣上下微微束腰 + 外缘饱满脑回沟壑
        const waist = 1 - Math.exp(-y * y * 11) * 0.24;
        const gyri =
          1 +
          Math.sin(y * 12.5 + z * 9.0) * 0.095 +
          Math.cos(x * 13.0 - y * 8.2) * 0.075 -
          Math.abs(Math.sin(y * 15.0 + x * 11.0)) * 0.045;
        // 内侧靠分心木一侧略扁平
        if (x * side < 0) x *= 0.45;
        x = x * 0.62 * waist * gyri + side * 0.24;
        y = y * 1.12 * gyri;
        z = z * 0.78 * waist * gyri;
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      const wing = new THREE.Mesh(geo, kernelMat);
      wing.castShadow = true;
      wing.receiveShadow = true;
      wing.userData = { partId: side < 0 ? 'skin' : 'kernel' };
      return wing;
    };

    const leftWing = buildBrainWing(-1);
    const rightWing = buildBrainWing(1);
    this.walnutKernelGroup.add(leftWing, rightWing);
    this.interactiveMeshes.push(leftWing, rightWing);
    this.root.add(this.walnutKernelGroup);

    this.partAnchors.set('huskShell', new THREE.Vector3(1.12, 0.25, 0.25));
    this.partAnchors.set('seam', new THREE.Vector3(0.0, 0.35, 1.12));
    this.partAnchors.set('septum', new THREE.Vector3(0.0, 0.65, 0.08));
    this.partAnchors.set('skin', new THREE.Vector3(-0.56, 0.28, 0.28));
    this.partAnchors.set('kernel', new THREE.Vector3(0.52, -0.15, 0.35));
  }

  // =========================================================================
  // 3. 重塑级高拟真 3D 红富士苹果（红黄条纹果点果皮 + 螺旋削皮带 + 横切五角星果心 + 5 颗立体苹果籽）
  // =========================================================================
  private buildApple(): void {
    const tex = createAppleTextures();

    const buildAppleLatheHalf = (isTop: boolean, scale = 1.0): THREE.BufferGeometry => {
      const pts: THREE.Vector2[] = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const t = isTop ? f : -f;
        const absT = Math.abs(t);
        const r = Math.sin(Math.acos(Math.min(1, absT * 0.96))) * (1.16 + (isTop ? 0.07 : -0.08) * absT) * scale;
        const dimple = Math.pow(absT, 5) * (isTop ? 0.38 : 0.26);
        const y = (t * 1.06 + (isTop ? -dimple : dimple)) * scale;
        pts.push(new THREE.Vector2(Math.max(0.002, r), y));
      }
      if (!isTop) pts.reverse();
      const geo = new THREE.LatheGeometry(pts, 56);
      geo.computeVertexNormals();
      return geo;
    };

    const skinMat = new THREE.MeshPhysicalMaterial({
      map: tex.skinAlbedo,
      normalMap: tex.skinNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.22,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
      transparent: true,
      opacity: 1,
    });
    const fleshOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0xfdf8e2,
      roughness: 0.34,
      clearcoat: 0.42,
      clearcoatRoughness: 0.26,
      transparent: true,
      opacity: 1,
    });
    const cutMat = new THREE.MeshPhysicalMaterial({
      map: tex.cutAlbedo,
      roughness: 0.24,
      clearcoat: 0.62,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
    });
    this.xrayOuterMaterials.push(skinMat, fleshOuterMat);

    this.appleTopHalf = new THREE.Group();
    const topBody = new THREE.Mesh(buildAppleLatheHalf(true, 0.97), fleshOuterMat);
    topBody.castShadow = true;
    topBody.userData = { partId: 'flesh' };
    const topCut = new THREE.Mesh(new THREE.CircleGeometry(1.125, 56), cutMat);
    topCut.rotation.x = Math.PI / 2;
    topCut.position.y = 0.004;
    topCut.userData = { partId: 'flesh' };

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.66, 0),
      new THREE.Vector3(0.04, 0.96, 0.02),
      new THREE.Vector3(0.16, 1.22, 0.08),
    ]);
    const stemMesh = new THREE.Mesh(
      new THREE.TubeGeometry(stemCurve, 16, 0.042, 10, false),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
    );
    stemMesh.castShadow = true;
    stemMesh.userData = { partId: 'stem' };

    this.appleTopHalf.add(topBody, topCut, stemMesh);
    this.interactiveMeshes.push(topBody, topCut, stemMesh);
    this.root.add(this.appleTopHalf);

    this.appleBottomHalf = new THREE.Group();
    const botBody = new THREE.Mesh(buildAppleLatheHalf(false, 0.97), fleshOuterMat);
    botBody.castShadow = true;
    botBody.receiveShadow = true;
    botBody.userData = { partId: 'flesh' };

    const botCut = new THREE.Mesh(new THREE.CircleGeometry(1.125, 56), cutMat);
    botCut.rotation.x = -Math.PI / 2;
    botCut.position.y = -0.004;
    botCut.userData = { partId: 'core' };

    const seedMat = new THREE.MeshPhysicalMaterial({ color: 0x451a03, roughness: 0.16, clearcoat: 0.94, clearcoatRoughness: 0.08 });
    const seedGeo = new THREE.SphereGeometry(0.068, 14, 12);
    seedGeo.scale(0.62, 1.38, 0.5);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const seed = new THREE.Mesh(seedGeo, seedMat);
      seed.position.set(Math.cos(a) * 0.21, 0.018, Math.sin(a) * 0.21);
      seed.rotation.set(Math.PI / 2, 0, -a - Math.PI / 2);
      seed.userData = { partId: 'seed' };
      this.appleBottomHalf.add(seed);
      this.interactiveMeshes.push(seed);
    }

    const calyxMat = new THREE.MeshStandardMaterial({ color: 0x4a3219, roughness: 0.95 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 4), calyxMat);
      c.position.set(Math.cos(a) * 0.06, -0.84, Math.sin(a) * 0.06);
      c.rotation.x = Math.PI;
      c.userData = { partId: 'stem' };
      this.appleBottomHalf.add(c);
    }

    this.appleBottomHalf.add(botBody, botCut);
    this.interactiveMeshes.push(botBody, botCut);
    this.root.add(this.appleBottomHalf);

    const fullPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 52; i++) {
      const t = -1 + (2 * i) / 52;
      const absT = Math.abs(t);
      const isTop = t >= 0;
      const r = Math.sin(Math.acos(Math.min(1, absT * 0.96))) * (1.175 + (isTop ? 0.07 : -0.08) * absT);
      const dimple = Math.pow(absT, 5) * (isTop ? 0.37 : 0.25);
      const y = t * 1.075 + (isTop ? -dimple : dimple);
      fullPts.push(new THREE.Vector2(Math.max(0.002, r), y));
    }
    const latheSkin = new THREE.LatheGeometry(fullPts, 56);
    latheSkin.computeVertexNormals();
    this.appleWholeSkinMesh = new THREE.Mesh(latheSkin, skinMat);
    this.appleWholeSkinMesh.castShadow = true;
    this.appleWholeSkinMesh.userData = { partId: 'skin' };
    this.interactiveMeshes.push(this.appleWholeSkinMesh);
    this.root.add(this.appleWholeSkinMesh);

    // 异步加载 Poly Haven CC0 棚拍照片扫描真实苹果，加载完成后无缝替换 Stage 0 完整苹果外貌
    const loader = new GLTFLoader();
    loader.load('/models/food_apple_01/food_apple_01_1k.gltf', (gltf) => {
      if (this.disposed) return;
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const targetScale = 2.38 / maxDim;
      model.scale.setScalar(targetScale);
      model.position.set(-center.x * targetScale, -center.y * targetScale + 0.04, -center.z * targetScale);
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData = { partId: 'skin' };
          this.interactiveMeshes.push(m);
        }
      });
      this.appleScanGroup = new THREE.Group();
      this.appleScanGroup.add(model);
      this.appleScanGroup.visible = this.state.stageIndex === 0 && !this.state.xrayMode;
      this.root.add(this.appleScanGroup);
      if (this.appleWholeSkinMesh && this.appleScanGroup.visible) {
        this.appleWholeSkinMesh.visible = false;
      }
    });

    const ribbonPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const f = i / 64;
      const ang = f * Math.PI * 6;
      const y = 0.7 - f * 1.45;
      const r = Math.sqrt(Math.max(0.15, 1 - y * y * 0.85)) * 1.25;
      ribbonPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    this.applePeelRibbon = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbonPts), 72, 0.052, 8, false),
      new THREE.MeshPhysicalMaterial({ color: 0xc92a2a, roughness: 0.28, clearcoat: 0.72, transparent: true, opacity: 0 })
    );
    this.applePeelRibbon.visible = false;
    this.root.add(this.applePeelRibbon);

    this.partAnchors.set('skin', new THREE.Vector3(1.16, 0.25, 0.25));
    this.partAnchors.set('stem', new THREE.Vector3(0.12, 1.13, 0.06));
    this.partAnchors.set('flesh', new THREE.Vector3(0.76, 0.14, 0.65));
    this.partAnchors.set('core', new THREE.Vector3(0.0, 0.05, 0.0));
    this.partAnchors.set('seed', new THREE.Vector3(0.22, 0.06, 0.18));
  }

  // =========================================================================
  // 4. 重塑级高拟真 3D 磨牙（自然波浪贴合牙龈袖口 + 四尖咬合窝沟 + 可刷菌斑 + 三层解剖纵切面）
  // =========================================================================
  private buildTooth(enamelNormal: THREE.Texture): void {
    const enamelMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbf9f3,
      normalMap: enamelNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.14,
      clearcoat: 0.96,
      clearcoatRoughness: 0.07,
      sheen: 0.25,
      sheenColor: new THREE.Color(0xffffff),
      transparent: true,
      opacity: 1,
    });
    const dentinMat = new THREE.MeshPhysicalMaterial({
      color: 0xf3df9e,
      roughness: 0.46,
      clearcoat: 0.22,
      transparent: true,
      opacity: 1,
    });
    const pulpMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      emissive: new THREE.Color(0x9f1239),
      emissiveIntensity: 0.18,
      roughness: 0.3,
      clearcoat: 0.68,
    });
    const gumMat = new THREE.MeshPhysicalMaterial({
      color: 0xf08ca8,
      roughness: 0.32,
      clearcoat: 0.68,
      clearcoatRoughness: 0.22,
      transparent: true,
      opacity: 0.95,
    });
    const rootMat = new THREE.MeshStandardMaterial({ color: 0xeee5cd, roughness: 0.56, transparent: true, opacity: 1 });
    this.xrayOuterMaterials.push(enamelMat, gumMat);

    const createCrownHalf = (isFront: boolean, scale = 1.0): THREE.BufferGeometry => {
      const geo = new THREE.SphereGeometry(0.88 * scale, 32, 26, isFront ? 0 : Math.PI, Math.PI);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const neck = y < 0 ? 1 + y * 0.28 : 1;
        x *= 1.12 * neck;
        z *= 0.96 * neck;
        if (y > 0.15) {
          const cusp = Math.abs(Math.sin(x * 2.15)) * Math.abs(Math.sin(z * 2.35)) * 0.26;
          const fissure = Math.exp(-(x * x * 12)) * 0.14 + Math.exp(-(z * z * 12)) * 0.14;
          y = y * 0.84 + cusp - fissure;
        } else {
          y *= 0.72;
        }
        pos.setXYZ(i, x, y + 0.56, z);
      }
      geo.computeVertexNormals();
      return geo;
    };

    /** 自然波浪贴合牙颈的真实解剖牙龈袖口（告别圆环游泳圈） */
    const createScallopedGumHalf = (isFront: boolean): THREE.BufferGeometry => {
      const geo = new THREE.CylinderGeometry(0.84, 1.06, 0.54, 32, 12, false, isFront ? -Math.PI / 2 : Math.PI / 2, Math.PI);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const angle = Math.atan2(z, x);
        // 牙龈颈缘呈自然解剖波浪（正中微凹、邻面龈乳头微高）
        const scallop = Math.cos(angle * 2) * 0.085;
        const bulge = Math.sin(((y + 0.27) / 0.54) * Math.PI) * 0.07;
        x = x * (1.06 + bulge);
        z = z * (0.94 + bulge);
        if (y > 0.15) y += scallop;
        pos.setXYZ(i, x, y - 0.16, z);
      }
      geo.computeVertexNormals();
      return geo;
    };

    const backCrown = new THREE.Mesh(createCrownHalf(false, 1.0), enamelMat);
    backCrown.castShadow = true;
    backCrown.receiveShadow = true;
    backCrown.userData = { partId: 'enamel' };
    this.root.add(backCrown);
    this.interactiveMeshes.push(backCrown);

    const dentinBack = new THREE.Mesh(createCrownHalf(false, 0.84), dentinMat);
    dentinBack.position.y = -0.02;
    dentinBack.userData = { partId: 'dentin' };
    const dentinFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.74, 36),
      new THREE.MeshStandardMaterial({ color: 0xf4e3a8, roughness: 0.55, side: THREE.DoubleSide })
    );
    dentinFace.position.set(0, 0.45, 0.002);
    dentinFace.scale.set(1.06, 0.84, 1);
    dentinFace.userData = { partId: 'dentin' };
    this.root.add(dentinBack, dentinFace);
    this.interactiveMeshes.push(dentinBack, dentinFace);

    this.toothFrontCrown = new THREE.Group();
    const frontCrownMesh = new THREE.Mesh(createCrownHalf(true, 1.0), enamelMat);
    frontCrownMesh.castShadow = true;
    frontCrownMesh.receiveShadow = true;
    frontCrownMesh.userData = { partId: 'enamel' };
    this.toothFrontCrown.add(frontCrownMesh);
    this.interactiveMeshes.push(frontCrownMesh);
    this.root.add(this.toothFrontCrown);

    const plaqueMat = new THREE.MeshStandardMaterial({ color: 0xd9a426, roughness: 0.78 });
    const plaquePos: Array<[number, number, number, number]> = [
      [-0.22, 1.14, 0.14, 0.14],
      [0.24, 1.13, 0.18, 0.13],
      [0.0, 1.11, 0.02, 0.15],
      [-0.18, 1.13, -0.18, 0.13],
      [0.2, 1.12, -0.16, 0.14],
      [0.04, 0.36, 0.72, 0.15],
    ];
    this.state.progressTotal = plaquePos.length;
    plaquePos.forEach(([px, py, pz, r], idx) => {
      const geo = new THREE.SphereGeometry(r, 12, 10);
      geo.scale(1.2, 0.42, 1.0);
      const mesh = new THREE.Mesh(geo, plaqueMat.clone());
      mesh.position.set(px, py, pz);
      mesh.userData = { partId: 'enamel', plaqueIdx: idx };
      this.root.add(mesh);
      this.interactiveMeshes.push(mesh);
      this.toothPlaques.push({ mesh, cleaned: false, scale: 1 });
    });

    this.toothPulpGroup = new THREE.Group();
    const pulpChamber = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), pulpMat);
    pulpChamber.position.set(0, 0.44, 0.04);
    pulpChamber.scale.set(1.22, 0.85, 0.55);
    pulpChamber.userData = { partId: 'pulp' };

    const leftCanal = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.18, 0.36, 0.03),
          new THREE.Vector3(-0.32, -0.25, 0.02),
          new THREE.Vector3(-0.42, -0.96, 0),
        ]),
        18,
        0.055,
        10,
        false
      ),
      pulpMat
    );
    const rightCanal = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.36, 0.03),
          new THREE.Vector3(0.32, -0.25, 0.02),
          new THREE.Vector3(0.42, -0.96, 0),
        ]),
        18,
        0.055,
        10,
        false
      ),
      pulpMat
    );
    leftCanal.userData = { partId: 'pulp' };
    rightCanal.userData = { partId: 'pulp' };
    this.toothPulpGroup.add(pulpChamber, leftCanal, rightCanal);
    this.interactiveMeshes.push(pulpChamber, leftCanal, rightCanal);
    this.root.add(this.toothPulpGroup);

    const buildRootBranch = (dir: -1 | 1) => {
      const geo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(dir * 0.26, 0.14, -0.04),
          new THREE.Vector3(dir * 0.36, -0.45, -0.02),
          new THREE.Vector3(dir * 0.46, -1.04, 0),
        ]),
        20,
        0.22,
        14,
        false
      );
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const taper = Math.max(0.35, 1 - Math.max(0, 0.14 - y) * 0.56);
        const cx = dir * (0.26 + Math.max(0, 0.14 - y) * 0.17);
        pos.setX(i, cx + (pos.getX(i) - cx) * taper);
        pos.setZ(i, pos.getZ(i) * taper);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, rootMat);
      mesh.castShadow = true;
      mesh.userData = { partId: 'root' };
      this.root.add(mesh);
      this.interactiveMeshes.push(mesh);
    };
    buildRootBranch(-1);
    buildRootBranch(1);

    const gumBack = new THREE.Mesh(createScallopedGumHalf(false), gumMat);
    gumBack.userData = { partId: 'gum' };
    this.root.add(gumBack);
    this.interactiveMeshes.push(gumBack);

    this.toothFrontGum = new THREE.Mesh(createScallopedGumHalf(true), gumMat);
    this.toothFrontGum.userData = { partId: 'gum' };
    this.root.add(this.toothFrontGum);
    this.interactiveMeshes.push(this.toothFrontGum);

    this.partAnchors.set('enamel', new THREE.Vector3(0.66, 0.96, 0.35));
    this.partAnchors.set('dentin', new THREE.Vector3(-0.42, 0.56, 0.08));
    this.partAnchors.set('pulp', new THREE.Vector3(0.0, 0.44, 0.14));
    this.partAnchors.set('gum', new THREE.Vector3(0.86, -0.14, 0.28));
    this.partAnchors.set('root', new THREE.Vector3(0.42, -0.74, 0.1));
  }

  public performPrimaryAction(): void {
    const s = this.state.stageIndex;

    if (this.itemId === 'orange') {
      if (s === 0) {
        this.jumpToStage(1, true);
      } else if (s === 1 || s === 2) {
        const next = this.orangePeels.find((p) => !p.peeled);
        if (next) this.peelOrangePiece(next);
      } else if (s === 3) {
        this.jumpToStage(4, true);
      } else {
        this.state.isSplitOpen = !this.state.isSplitOpen;
        this.callbacks.onActionSound('split');
        this.emitState();
      }
      return;
    }

    if (this.itemId === 'tooth') {
      if (s === 0 || s === 1) {
        const nextPlaque = this.toothPlaques.find((p) => !p.cleaned);
        if (nextPlaque) this.cleanPlaque(nextPlaque);
      } else if (s === 2) {
        this.jumpToStage(3, true);
      } else if (s === 3) {
        this.jumpToStage(4, true);
      } else {
        this.state.isSplitOpen = !this.state.isSplitOpen;
        this.callbacks.onActionSound('split');
        this.emitState();
      }
      return;
    }

    if (s < 4) {
      this.jumpToStage(s + 1, true);
    } else {
      this.state.isSplitOpen = !this.state.isSplitOpen;
      this.callbacks.onActionSound('split');
      this.emitState();
    }
  }

  public peelAllRemaining(): void {
    if (this.itemId === 'orange') {
      this.orangePeels.forEach((p, i) => {
        window.setTimeout(() => {
          if (!this.disposed && !p.peeled) this.peelOrangePiece(p);
        }, i * 55);
      });
    } else if (this.itemId === 'tooth') {
      this.toothPlaques.forEach((p, i) => {
        window.setTimeout(() => {
          if (!this.disposed && !p.cleaned) this.cleanPlaque(p);
        }, i * 65);
      });
    }
  }

  private peelOrangePiece(piece: OrangePeelPiece): void {
    if (piece.peeled) return;
    piece.peeled = true;
    const peeled = this.orangePeels.filter((p) => p.peeled).length;
    this.state.progressCurrent = peeled;
    this.state.progressLabel = `已剥离 ${peeled} / ${this.orangePeels.length} 瓣橘皮`;
    this.wobbleAmp = 0.028;
    this.wobbleTime = 0;
    this.callbacks.onActionSound('peel', peeled / this.orangePeels.length);

    if (peeled >= this.orangePeels.length) {
      this.state.stageIndex = 3;
      this.state.selectedPart = 'pith';
      this.callbacks.onStageReached(3);
    } else if (this.state.stageIndex < 2) {
      this.state.stageIndex = 2;
      this.callbacks.onStageReached(2);
    }
    this.emitState();
  }

  private cleanPlaque(spot: PlaqueSpot): void {
    if (spot.cleaned) return;
    spot.cleaned = true;
    const cleaned = this.toothPlaques.filter((p) => p.cleaned).length;
    this.state.progressCurrent = cleaned;
    this.state.progressLabel = `已刷净 ${cleaned} / ${this.toothPlaques.length} 处牙菌斑`;
    this.wobbleAmp = 0.025;
    this.wobbleTime = 0;
    this.callbacks.onActionSound('membrane', cleaned / this.toothPlaques.length);

    if (cleaned >= this.toothPlaques.length) {
      this.state.stageIndex = 2;
      this.state.selectedPart = 'enamel';
      this.callbacks.onActionSound('celebrate');
      this.callbacks.onStageReached(2);
    } else if (this.state.stageIndex < 1) {
      this.state.stageIndex = 1;
      this.callbacks.onStageReached(1);
    }
    this.emitState();
  }

  public jumpToStage(targetIndex: number, playAudio = false): void {
    const idx = Math.max(0, Math.min(4, targetIndex));
    this.state.stageIndex = idx;
    this.wobbleAmp = 0.045;
    this.wobbleTime = 0;

    if (this.itemId === 'orange') {
      if (idx === 0) {
        this.resetOrange();
      } else if (idx === 1) {
        this.resetOrange();
        this.state.stageIndex = 1;
        this.state.selectedPart = 'stem';
      } else if (idx === 2) {
        this.resetOrange();
        this.state.stageIndex = 2;
        this.orangePeels.slice(0, 2).forEach((p) => {
          p.peeled = true;
          p.progress = 1;
          p.pivot.visible = false;
        });
        this.state.progressCurrent = 2;
        this.state.progressLabel = `已剥离 2 / ${this.orangePeels.length} 瓣橘皮`;
        this.state.selectedPart = 'peel';
      } else if (idx === 3) {
        this.orangePeels.forEach((p) => {
          p.peeled = true;
          p.progress = 1;
          p.pivot.visible = false;
        });
        this.state.progressCurrent = this.orangePeels.length;
        this.state.selectedPart = 'pith';
        this.state.isSplitOpen = false;
      } else if (idx === 4) {
        this.orangePeels.forEach((p) => {
          p.peeled = true;
          p.progress = 1;
          p.pivot.visible = false;
        });
        this.state.isSplitOpen = true;
        this.state.selectedPart = 'segment';
        if (this.orangeJuiceGroup) this.orangeJuiceGroup.visible = true;
        this.focusPart('segment', false);
      }
      if (playAudio) {
        this.callbacks.onActionSound(idx === 4 ? 'celebrate' : idx === 1 ? 'crack' : 'split');
        this.callbacks.onStageReached(idx);
      }
    } else if (this.itemId === 'walnut') {
      this.state.isSplitOpen = idx >= 2;
      if (idx === 0) this.state.selectedPart = 'huskShell';
      if (idx === 1) this.state.selectedPart = 'seam';
      if (idx === 2) this.state.selectedPart = 'septum';
      if (idx === 3) this.state.selectedPart = 'skin';
      if (idx === 4) {
        this.state.selectedPart = 'kernel';
        this.focusPart('kernel', false);
      }
      if (playAudio) {
        this.callbacks.onActionSound(idx === 1 ? 'crack' : idx === 4 ? 'celebrate' : 'split');
        this.callbacks.onStageReached(idx);
      }
    } else if (this.itemId === 'apple') {
      this.state.isSplitOpen = idx >= 2;
      if (this.applePeelRibbon) this.applePeelRibbon.visible = idx === 1;
      if (idx === 0) this.state.selectedPart = 'skin';
      if (idx === 1) this.state.selectedPart = 'flesh';
      if (idx === 2 || idx === 3) {
        this.state.selectedPart = 'core';
        this.focusPart('core', false);
      }
      if (idx === 4) {
        this.state.selectedPart = 'seed';
        this.focusPart('seed', false);
      }
      if (playAudio) {
        this.callbacks.onActionSound(idx === 1 ? 'membrane' : idx === 4 ? 'celebrate' : 'split');
        this.callbacks.onStageReached(idx);
      }
    } else if (this.itemId === 'tooth') {
      if (idx === 0) {
        this.toothPlaques.forEach((p) => {
          p.cleaned = false;
          p.scale = 1;
          p.mesh.visible = true;
          p.mesh.scale.setScalar(1);
        });
        this.state.progressCurrent = 0;
        this.state.progressLabel = `已刷净 0 / ${this.toothPlaques.length} 处牙菌斑`;
        this.state.isSplitOpen = false;
        this.state.selectedPart = 'enamel';
      } else if (idx === 1) {
        this.toothPlaques.forEach((p, i) => {
          p.cleaned = i < 2;
          p.scale = p.cleaned ? 0 : 1;
          p.mesh.visible = !p.cleaned;
        });
        this.state.progressCurrent = 2;
        this.state.progressLabel = `已刷净 2 / ${this.toothPlaques.length} 处牙菌斑`;
        this.state.isSplitOpen = false;
        this.state.selectedPart = 'enamel';
      } else {
        this.toothPlaques.forEach((p) => {
          p.cleaned = true;
          p.scale = 0;
          p.mesh.visible = false;
        });
        this.state.progressCurrent = this.toothPlaques.length;
        this.state.isSplitOpen = idx >= 3;
        this.state.selectedPart = idx === 2 ? 'enamel' : idx === 3 ? 'dentin' : 'pulp';
        if (idx >= 3) this.focusPart(this.state.selectedPart, false);
      }
      if (playAudio) {
        this.callbacks.onActionSound(idx === 4 ? 'celebrate' : idx === 3 ? 'split' : 'membrane');
        this.callbacks.onStageReached(idx);
      }
    }

    this.emitState();
  }

  private resetOrange(): void {
    this.orangePeels.forEach((p) => {
      p.peeled = false;
      p.progress = 0;
      p.hover = 0;
      p.pivot.visible = true;
      p.pivot.position.set(0, -0.78, 0);
      p.pivot.rotation.set(0, 0, 0);
      const mats = p.mesh.material as THREE.MeshPhysicalMaterial[];
      mats[0].opacity = this.state.xrayMode ? 0.24 : 1;
      mats[1].opacity = this.state.xrayMode ? 0.18 : 1;
    });
    if (this.orangeJuiceGroup) this.orangeJuiceGroup.visible = false;
    this.state.progressCurrent = 0;
    this.state.progressLabel = `已剥离 0 / ${this.orangePeels.length} 瓣橘皮`;
    this.state.isSplitOpen = false;
    this.state.selectedPart = 'peel';
  }

  public reset(): void {
    this.jumpToStage(0, false);
    this.runtime.animateCameraTo(this.runtime.getDefaultCameraPos(), new THREE.Vector3(0, -0.04, 0));
  }

  public setXrayMode(enabled: boolean): void {
    this.state.xrayMode = enabled;
    for (const mat of this.xrayOuterMaterials) {
      mat.opacity = enabled ? 0.24 : 1.0;
      mat.depthWrite = !enabled;
      mat.needsUpdate = true;
    }
    if (this.orangeJuiceGroup && enabled) this.orangeJuiceGroup.visible = true;
    this.emitState();
  }

  public focusPart(partId: string, emitSelectCallback = true): void {
    this.state.selectedPart = partId;
    const preset = ITEM_PART_CAMERAS[this.itemId]?.[partId];
    if (preset) {
      const s = this.runtime.getResponsiveDistanceScale();
      const scaledPos = preset.target.clone().add(preset.pos.clone().sub(preset.target).multiplyScalar(s));
      this.runtime.animateCameraTo(scaledPos, preset.target);
    }
    if (emitSelectCallback) {
      this.callbacks.onSelectPart(partId);
    }
    this.emitState();
  }

  public rotateBy(deltaAzimuth: number, deltaPolar: number): void {
    this.runtime.rotateBy(deltaAzimuth, deltaPolar);
  }

  public zoomBy(factor: number): void {
    this.runtime.zoomBy(factor);
  }

  private bindPointerEvents(): void {
    const dom = this.runtime.renderer.domElement;
    const setPtr = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    dom.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pointerDown.set(e.clientX, e.clientY);
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      setPtr(e);
      if (this.itemId === 'orange' && (this.state.stageIndex === 1 || this.state.stageIndex === 2)) {
        this.raycaster.setFromCamera(this.pointer, this.runtime.camera);
        const meshes = this.orangePeels.filter((p) => !p.peeled).map((p) => p.mesh);
        const hits = this.raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.peelIdx as number;
          this.hoveredPeel = this.orangePeels[idx] ?? null;
          dom.style.cursor = 'pointer';
        } else {
          this.hoveredPeel = null;
          dom.style.cursor = 'grab';
        }
      }
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this.active) return;
      const threshold = e.pointerType === 'touch' ? 18 : 7;
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > threshold) return;

      setPtr(e);
      this.raycaster.setFromCamera(this.pointer, this.runtime.camera);
      const visibleInteractive = this.interactiveMeshes.filter((m) => m.visible && m.parent?.visible !== false);
      const hits = this.raycaster.intersectObjects(visibleInteractive, false);
      if (hits.length === 0) return;

      const hitObj = hits[0].object;
      const partId = hitObj.userData.partId as string | undefined;

      if (this.itemId === 'orange' && (this.state.stageIndex === 1 || this.state.stageIndex === 2)) {
        const peelIdx = hitObj.userData.peelIdx as number | undefined;
        if (peelIdx !== undefined && this.orangePeels[peelIdx] && !this.orangePeels[peelIdx].peeled) {
          this.peelOrangePiece(this.orangePeels[peelIdx]);
          return;
        }
      }

      if (this.itemId === 'tooth' && (this.state.stageIndex === 0 || this.state.stageIndex === 1)) {
        const plaqueIdx = hitObj.userData.plaqueIdx as number | undefined;
        if (plaqueIdx !== undefined && this.toothPlaques[plaqueIdx] && !this.toothPlaques[plaqueIdx].cleaned) {
          this.cleanPlaque(this.toothPlaques[plaqueIdx]);
          return;
        }
      }

      if (this.state.stageIndex < 4) {
        this.performPrimaryAction();
      } else if (partId) {
        this.focusPart(partId, true);
      }
    });
  }

  private emitState(): void {
    if (!this.active) return;
    this.callbacks.onStateChange({ ...this.state });
  }

  private updateHotspots(): void {
    if (!this.active || !this.callbacks.onHotspotsUpdate) return;
    const w = this.runtime.renderer.domElement.clientWidth;
    const h = this.runtime.renderer.domElement.clientHeight;
    const list: GenericHotspot[] = [];

    this.partAnchors.forEach((anchor, id) => {
      const pt = anchor.clone().applyMatrix4(this.root.matrixWorld);
      const proj = pt.project(this.runtime.camera);
      const inView = proj.z < 1 && proj.x > -0.94 && proj.x < 0.94 && proj.y > -0.94 && proj.y < 0.94;
      list.push({
        id,
        x: (proj.x * 0.5 + 0.5) * w,
        y: (-proj.y * 0.5 + 0.5) * h,
        visible: inView,
      });
    });

    this.callbacks.onHotspotsUpdate(list);
  }

  private tick(dt: number): void {
    if (this.disposed || !this.active) return;

    if (this.wobbleAmp > 0.0005) {
      this.wobbleTime += dt * 24;
      this.wobbleAmp *= Math.exp(-dt * 5.8);
      this.root.rotation.z = Math.sin(this.wobbleTime) * this.wobbleAmp;
    } else {
      this.root.rotation.z *= 0.85;
    }

    if (this.itemId === 'orange') {
      const targetStem = this.state.stageIndex >= 1 ? 1 : 0;
      this.animStage1 += (targetStem - this.animStage1) * Math.min(1, dt * 7);
      if (this.orangeStemGroup) {
        this.orangeStemGroup.position.y = 0.8 + this.animStage1 * 0.72;
        this.orangeStemGroup.rotation.z = this.animStage1 * 0.65;
        this.orangeStemGroup.visible = this.animStage1 < 0.96;
      }

      for (const p of this.orangePeels) {
        if (p.peeled) {
          if (p.progress < 1) {
            p.progress = Math.min(1, p.progress + dt * 1.85);
            const e = 1 - Math.pow(1 - p.progress, 3);
            // 绕底部铰链像真剥橘子一样向外翻卷展开再飘落
            const flipAxis = new THREE.Vector3(-Math.sin(p.angle), 0, Math.cos(p.angle));
            p.pivot.setRotationFromAxisAngle(flipAxis, e * 1.75);
            p.pivot.position.set(Math.cos(p.angle) * e * 0.9, -0.78 - e * 0.65, Math.sin(p.angle) * e * 0.9);
            const fade = Math.max(0, 1 - Math.max(0, (p.progress - 0.3) / 0.7));
            const mats = p.mesh.material as THREE.MeshPhysicalMaterial[];
            mats[0].opacity = fade;
            mats[1].opacity = fade;
            if (p.progress >= 1) p.pivot.visible = false;
          }
        } else {
          const tHov = this.hoveredPeel === p ? 1 : 0;
          p.hover += (tHov - p.hover) * Math.min(1, dt * 12);
          const flipAxis = new THREE.Vector3(-Math.sin(p.angle), 0, Math.cos(p.angle));
          p.pivot.setRotationFromAxisAngle(flipAxis, p.hover * 0.16);
        }
      }

      const targetOpen = this.state.stageIndex >= 4 && this.state.isSplitOpen ? 1 : 0;
      this.animStage4 += (targetOpen - this.animStage4) * Math.min(1, dt * 6);
      if (this.orangePithGroup) {
        this.orangePithGroup.visible = this.animStage4 < 0.5;
        this.orangePithGroup.scale.setScalar(1 + this.animStage4 * 0.18);
      }
      for (const seg of this.orangeSegments) {
        const tiltAxis = new THREE.Vector3(-Math.sin(seg.angle), 0, Math.cos(seg.angle));
        seg.pivot.setRotationFromAxisAngle(tiltAxis, this.animStage4 * 0.56);
      }
    }

    if (this.itemId === 'walnut') {
      const targetCrack = this.state.stageIndex === 1 ? 0.14 : this.state.stageIndex >= 2 && this.state.isSplitOpen ? 1 : 0;
      this.animStage2 += (targetCrack - this.animStage2) * Math.min(1, dt * 6.5);
      if (this.walnutLeftShell && this.walnutRightShell) {
        this.walnutLeftShell.position.x = -this.animStage2 * 0.92;
        this.walnutLeftShell.rotation.z = this.animStage2 * 0.52;
        this.walnutRightShell.position.x = this.animStage2 * 0.92;
        this.walnutRightShell.rotation.z = -this.animStage2 * 0.52;
      }

      const targetSep = this.state.stageIndex >= 3 ? 1 : 0;
      this.animStage3 += (targetSep - this.animStage3) * Math.min(1, dt * 6);
      if (this.walnutSeptum) {
        this.walnutSeptum.position.y = this.animStage3 * 1.45;
        (this.walnutSeptum.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - this.animStage3 * 1.1);
        this.walnutSeptum.visible = this.animStage3 < 0.95;
      }
    }

    if (this.itemId === 'apple') {
      const targetPeel = this.state.stageIndex >= 1 ? 1 : 0;
      this.animStage1 += (targetPeel - this.animStage1) * Math.min(1, dt * 5.2);
      const useScan = Boolean(this.appleScanGroup) && this.state.stageIndex === 0 && !this.state.xrayMode;
      if (this.appleScanGroup) {
        this.appleScanGroup.visible = useScan;
      }
      if (this.appleWholeSkinMesh) {
        const mat = this.appleWholeSkinMesh.material as THREE.MeshPhysicalMaterial;
        mat.opacity = this.state.xrayMode ? 0.24 : Math.max(0, 1 - this.animStage1 * 1.05);
        this.appleWholeSkinMesh.visible = !useScan && (this.animStage1 < 0.96 || this.state.xrayMode);
      }
      if (this.applePeelRibbon && this.applePeelRibbon.visible) {
        this.applePeelRibbon.rotation.y += dt * 1.8;
        this.applePeelRibbon.position.y = -this.animStage1 * 0.6;
        (this.applePeelRibbon.material as THREE.MeshPhysicalMaterial).opacity = Math.sin(
          Math.min(1, this.animStage1) * Math.PI
        );
      }

      const targetSlice = this.state.stageIndex >= 2 && this.state.isSplitOpen ? 1 : 0;
      this.animStage2 += (targetSlice - this.animStage2) * Math.min(1, dt * 6);
      if (this.appleTopHalf) {
        this.appleTopHalf.position.set(0, this.animStage2 * 0.78, -this.animStage2 * 0.48);
        this.appleTopHalf.rotation.x = -this.animStage2 * 0.76;
      }
    }

    if (this.itemId === 'tooth') {
      for (const spot of this.toothPlaques) {
        if (spot.cleaned && spot.scale > 0) {
          spot.scale = Math.max(0, spot.scale - dt * 5.5);
          spot.mesh.scale.setScalar(Math.max(0.001, spot.scale));
          if (spot.scale <= 0.01) spot.mesh.visible = false;
        }
      }

      const targetSection = this.state.stageIndex >= 3 && this.state.isSplitOpen ? 1 : 0;
      this.animStage3 += (targetSection - this.animStage3) * Math.min(1, dt * 6);
      if (this.toothFrontCrown) {
        this.toothFrontCrown.position.set(-this.animStage3 * 1.18, this.animStage3 * 0.14, this.animStage3 * 0.52);
        this.toothFrontCrown.rotation.y = -this.animStage3 * 0.58;
      }
      if (this.toothFrontGum) {
        this.toothFrontGum.position.set(-this.animStage3 * 1.18, 0, this.animStage3 * 0.52);
        this.toothFrontGum.rotation.y = -this.animStage3 * 0.58;
      }
    }

    this.updateHotspots();
  }

  public dispose(): void {
    this.disposed = true;
    this.active = false;
    this.runtime.scene.remove(this.root);
  }
}
