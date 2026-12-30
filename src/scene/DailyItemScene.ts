import * as THREE from 'three';
export type ProceduralItemId = 'orange' | 'walnut' | 'tooth';
import {
  createOrangeTextures,
  createToothTextures,
  createWalnutTextures,
} from './extraTextures';
import { applySilhouetteToGroup, SharedStageRuntime } from './sharedRuntime';

export interface GenericHotspot {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface GenericSceneState {
  itemId: string;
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
  private savedSilhouetteMats = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private disposed = false;

  constructor(runtime: SharedStageRuntime, itemId: ProceduralItemId, callbacks: GenericSceneCallbacks) {
    this.runtime = runtime;
    this.itemId = itemId;
    this.callbacks = callbacks;

    const firstPart = itemId === 'orange' ? 'peel' : itemId === 'walnut' ? 'huskShell' : 'enamel';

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
    else this.buildTooth();

    this.bindPointerEvents();
  }

  /** 0ms 瞬切激活或休眠，彻底复用 GPU 资源 */
  public setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
    if (active) {
      // 无托盘棚拍接影地面：贴合每个程序化实物最底点下方（shadowPlane 位于 standGroup.y - 0.02）
      const standY = this.itemId === 'orange' ? -0.84 : this.itemId === 'walnut' ? -1.3 : -1.16;
      this.runtime.setStandHeight(standY);
      this.runtime.setActiveTick((dt) => this.tick(dt));
      this.runtime.snapCameraDefault();
      this.emitState();
    }
  }

  // =========================================================================
  // 1. 重塑级高拟真 3D 蜜橘（512px 油胞与蜡质粗糙度贴图 + 8 瓣厚白海绵可翻剥橘皮 + 10 瓣月牙橘肉 + 细白橘络 + 汁胞橘籽）
  // =========================================================================
  private buildOrange(): void {
    const tex = createOrangeTextures();

    const peelOuterMat = new THREE.MeshPhysicalMaterial({
      map: tex.peelAlbedo,
      normalMap: tex.peelNormal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: tex.peelRoughness,
      roughness: 1.0,
      clearcoat: 0.48,
      clearcoatRoughness: 0.28,
      sheen: 0.14,
      sheenColor: new THREE.Color(0xfff1d6),
      transparent: false,
      opacity: 1,
    });
    const peelInnerMat = new THREE.MeshStandardMaterial({
      map: tex.innerAlbedo,
      normalMap: tex.innerNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.94,
      side: THREE.DoubleSide,
      transparent: false,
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

    // 极细腻贴合橘瓣表面的轻纱状白色橘络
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

    // 10 瓣精确拼接的真实月牙楔形果瓣（披覆 512px 半透明白络 + 晶莹汁胞复合 PBR 纹理）
    const segCount = 10;
    const segSector = (Math.PI * 2) / segCount;
    const segGeo = createCitrusSegmentGeometry(segSector);
    const segMat = new THREE.MeshPhysicalMaterial({
      map: tex.segmentAlbedo,
      normalMap: tex.segmentNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.28,
      clearcoat: 0.62,
      clearcoatRoughness: 0.22,
      sheen: 0.55,
      sheenColor: new THREE.Color(0xfff9eb),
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
  // 2. 重塑级高拟真 3D 核桃（512px 木质沟壑外壳 + 轮廓贴合真壳壁断口 + 分心木 + 双翼连续脑回核桃仁）
  // =========================================================================
  private buildWalnut(): void {
    const tex = createWalnutTextures();

    const shellOuterMat = new THREE.MeshPhysicalMaterial({
      map: tex.shellAlbedo,
      normalMap: tex.shellNormal,
      normalScale: new THREE.Vector2(1.65, 1.65),
      roughnessMap: tex.shellRoughness,
      roughness: 1.0,
      metalness: 0,
      transparent: false,
      opacity: 1,
    });
    const shellInnerMat = new THREE.MeshStandardMaterial({
      map: tex.shellInnerAlbedo,
      normalMap: tex.shellInnerNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.92,
      side: THREE.BackSide,
    });
    const shellRimMat = new THREE.MeshStandardMaterial({
      map: tex.shellInnerAlbedo,
      normalMap: tex.shellInnerNormal,
      color: new THREE.Color(0xd2a878),
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    this.xrayOuterMaterials.push(shellOuterMat);

    const wSeg = 36;
    const hSeg = 34;

    /** 直接沿半球壳 x=0 子午线边界桥接外轮廓与内轮廓，生成 100% 吻合核桃起伏轮廓的真实木质厚壳壁断口 */
    const buildContouredShellRim = (outerGeo: THREE.BufferGeometry, innerGeo: THREE.BufferGeometry): THREE.BufferGeometry => {
      const oPos = outerGeo.attributes.position;
      const iPos = innerGeo.attributes.position;
      const stride = wSeg + 1;
      const ringIdx: number[] = [];
      for (let iy = 0; iy <= hSeg; iy++) ringIdx.push(iy * stride + 0);
      for (let iy = hSeg; iy >= 0; iy--) ringIdx.push(iy * stride + wSeg);

      const verts: number[] = [];
      const uvs: number[] = [];
      const n = ringIdx.length;
      for (let k = 0; k < n - 1; k++) {
        const a = ringIdx[k];
        const b = ringIdx[k + 1];
        const v0 = k / (n - 1);
        const v1 = (k + 1) / (n - 1);

        const ox0 = oPos.getX(a), oy0 = oPos.getY(a), oz0 = oPos.getZ(a);
        const ox1 = oPos.getX(b), oy1 = oPos.getY(b), oz1 = oPos.getZ(b);
        const ix0 = iPos.getX(a), iy0 = iPos.getY(a), iz0 = iPos.getZ(a);
        const ix1 = iPos.getX(b), iy1 = iPos.getY(b), iz1 = iPos.getZ(b);

        verts.push(
          ox0, oy0, oz0,
          ox1, oy1, oz1,
          ix1, iy1, iz1,
          ox0, oy0, oz0,
          ix1, iy1, iz1,
          ix0, iy0, iz0
        );
        uvs.push(0, v0 * 4, 0, v1 * 4, 1, v1 * 4, 0, v0 * 4, 1, v1 * 4, 1, v0 * 4);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const buildWalnutHalf = (side: -1 | 1): THREE.Group => {
      const grp = new THREE.Group();
      // 修正半球朝向：side=-1 对应 x<=0 左半壳，side=+1 对应 x>=0 右半壳，掰开时内腔自然朝向核桃仁！
      const phiStart = side === -1 ? -Math.PI / 2 : Math.PI / 2;
      const outerGeo = new THREE.SphereGeometry(1.14, wSeg, hSeg, phiStart, Math.PI);
      const pos = outerGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const topTaper = y > 0 ? 1 - y * 0.19 : 1 - Math.abs(y) * 0.04;
        // 真实核桃木质深纵沟 + 不规则天然坑洼轮廓
        const furrows =
          1 +
          Math.sin(y * 8.5 + z * 6.2) * 0.04 +
          Math.cos(x * 11.0 - y * 7.8) * 0.03 -
          Math.abs(Math.sin(z * 13.5 + y * 9.1)) * 0.026;
        // 沿合缝线自然凸起的薄木质合缝脊
        const seamBoost = Math.exp(-x * x * 28) * 0.068;
        x = x * 0.93 * topTaper * furrows;
        y = y * 1.14 * furrows;
        z = z * (0.97 * topTaper * furrows + seamBoost);
        pos.setXYZ(i, x, y, z);
      }
      outerGeo.computeVertexNormals();

      const innerGeo = outerGeo.clone();
      innerGeo.scale(0.875, 0.89, 0.885);

      const outerMesh = new THREE.Mesh(outerGeo, shellOuterMat);
      outerMesh.castShadow = true;
      outerMesh.receiveShadow = true;
      outerMesh.userData = { partId: 'huskShell' };

      const innerMesh = new THREE.Mesh(innerGeo, shellInnerMat);
      innerMesh.receiveShadow = true;
      innerMesh.userData = { partId: 'huskShell' };

      // 轮廓 100% 吻合的真实核桃壳厚壁断口（彻底替代笨重假圆环）
      const rimGeo = buildContouredShellRim(outerGeo, innerGeo);
      const rimMesh = new THREE.Mesh(rimGeo, shellRimMat);
      rimMesh.receiveShadow = true;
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

    // 真实连续蝴蝶双翼脑回褶皱 3D 核桃仁（512px 琥珀种皮与油脂微光粗糙度贴图）
    this.walnutKernelGroup = new THREE.Group();
    const kernelMat = new THREE.MeshPhysicalMaterial({
      map: tex.kernelAlbedo,
      normalMap: tex.kernelNormal,
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughnessMap: tex.kernelRoughness,
      roughness: 1.0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.58,
    });

    const buildBrainWing = (side: -1 | 1): THREE.Mesh => {
      const geo = new THREE.SphereGeometry(0.68, 38, 32);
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
        if (x * side < 0) x *= 0.52;
        x = x * 0.68 * waist * gyri + side * 0.19;
        y = y * 1.12 * gyri;
        z = z * 0.82 * waist * gyri;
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
    // 蝴蝶双翼中央连接桥，还原真实完整核桃仁的连体结构
    const bridgeGeo = new THREE.SphereGeometry(0.24, 18, 14);
    bridgeGeo.scale(1.15, 0.85, 0.95);
    const bridgeMesh = new THREE.Mesh(bridgeGeo, kernelMat);
    bridgeMesh.position.set(0, 0.04, 0);
    bridgeMesh.castShadow = true;
    bridgeMesh.receiveShadow = true;
    bridgeMesh.userData = { partId: 'kernel' };

    this.walnutKernelGroup.add(leftWing, rightWing, bridgeMesh);
    this.interactiveMeshes.push(leftWing, rightWing, bridgeMesh);
    this.root.add(this.walnutKernelGroup);

    this.partAnchors.set('huskShell', new THREE.Vector3(1.12, 0.25, 0.25));
    this.partAnchors.set('seam', new THREE.Vector3(0.0, 0.35, 1.12));
    this.partAnchors.set('septum', new THREE.Vector3(0.0, 0.65, 0.08));
    this.partAnchors.set('skin', new THREE.Vector3(-0.56, 0.28, 0.28));
    this.partAnchors.set('kernel', new THREE.Vector3(0.52, -0.15, 0.35));
  }

  // =========================================================================
  // 3. 重塑级高拟真 3D 磨牙（珍珠象牙釉质 + 点彩波浪牙龈 + 四尖咬合窝沟 + 100% 轮廓吻合三层解剖纵剖面）
  // =========================================================================
  private buildTooth(): void {
    const tex = createToothTextures();

    const enamelMat = new THREE.MeshPhysicalMaterial({
      map: tex.enamelAlbedo,
      normalMap: tex.enamelNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.14,
      clearcoat: 0.94,
      clearcoatRoughness: 0.08,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xffffff),
      transparent: false,
      opacity: 1,
    });
    const enamelSectionMat = new THREE.MeshPhysicalMaterial({
      color: 0xf9f7f2,
      normalMap: tex.enamelNormal,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      side: THREE.DoubleSide,
    });
    const dentinCutMat = new THREE.MeshPhysicalMaterial({
      map: tex.dentinCutAlbedo,
      normalMap: tex.dentinCutNormal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughness: 0.42,
      clearcoat: 0.24,
      clearcoatRoughness: 0.32,
      side: THREE.DoubleSide,
    });
    const pulpMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      emissive: new THREE.Color(0x9f1239),
      emissiveIntensity: 0.16,
      roughness: 0.28,
      clearcoat: 0.72,
    });
    const gumMat = new THREE.MeshPhysicalMaterial({
      map: tex.gumAlbedo,
      normalMap: tex.gumNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.34,
      clearcoat: 0.62,
      clearcoatRoughness: 0.24,
      transparent: false,
      opacity: 1,
      side: THREE.DoubleSide,
    });
    const rootMat = new THREE.MeshStandardMaterial({ color: 0xece1c7, roughness: 0.56 });
    this.xrayOuterMaterials.push(enamelMat, gumMat);

    const crownWSeg = 36;
    const crownHSeg = 28;

    const deformCrownPoint = (x0: number, y0: number, z0: number): [number, number, number] => {
      const neck = y0 < 0 ? 1 + y0 * 0.28 : 1;
      const x = x0 * 1.12 * neck;
      const z = z0 * 0.96 * neck;
      let y = y0;
      if (y0 > 0.12) {
        // 真实磨牙四尖咬合丘 + 中央窝沟 + 近远中边缘嵴（保证 z=0 纵剖轮廓清晰呈现双磨牙尖与窝沟！）
        const cx = Math.abs(x) - 0.44;
        const cz = Math.abs(z) - 0.34;
        const fourCusps = Math.exp(-(cx * cx * 5.2 + cz * cz * 5.6)) * 0.22;
        const sectionCusps = Math.exp(-(cx * cx * 5.8)) * Math.exp(-(z * z * 2.2)) * 0.14;
        const centralFissure = Math.exp(-(x * x * 13)) * 0.13 + Math.exp(-(z * z * 13)) * 0.05;
        y = y0 * 0.84 + fourCusps + sectionCusps - centralFissure;
      } else {
        y = y0 * 0.72;
      }
      return [x, y + 0.56, z];
    };

    const createCrownHalf = (isFront: boolean): THREE.BufferGeometry => {
      const geo = new THREE.SphereGeometry(0.88, crownWSeg, crownHSeg, isFront ? 0 : Math.PI, Math.PI);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = deformCrownPoint(pos.getX(i), pos.getY(i), pos.getZ(i));
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      return geo;
    };

    /**
     * 基于 z=0 处牙冠精确边界点，构建 100% 严丝合缝的解剖纵剖面：
     * - 外圈珍珠白牙釉质护甲带（咬合面最厚、向牙颈部自然收薄，严格贴合牙冠外轮廓！）
     * - 内芯 512px 放射状牙本质小管纵剖面（严格填满牙釉质内缘）
     */
    const buildAnatomicalCrownCap = (crownGeo: THREE.BufferGeometry, zOffset: number): THREE.Group => {
      const grp = new THREE.Group();
      const pos = crownGeo.attributes.position;
      const stride = crownWSeg + 1;

      // 提取 z=0 完整闭合轮廓环（逆时针沿牙冠外缘一周）
      const outerPts: Array<[number, number]> = [];
      for (let iy = 0; iy <= crownHSeg; iy++) {
        const idx = iy * stride + 0;
        outerPts.push([pos.getX(idx), pos.getY(idx)]);
      }
      for (let iy = crownHSeg - 1; iy >= 1; iy--) {
        const idx = iy * stride + crownWSeg;
        outerPts.push([pos.getX(idx), pos.getY(idx)]);
      }

      // 依真实口腔解剖规律计算内圈釉牙本质界（DEJ）：顶部咀嚼尖釉质最厚(~0.16)，牙颈部收薄至 ~0.03
      const centerX = 0;
      const centerY = 0.36;
      const innerPts: Array<[number, number]> = outerPts.map(([ox, oy]) => {
        const dx = ox - centerX;
        const dy = oy - centerY;
        const len = Math.hypot(dx, dy) || 1;
        const crownRatio = THREE.MathUtils.clamp((oy - 0.0) / 1.15, 0, 1);
        const thickness = 0.032 + Math.pow(crownRatio, 0.72) * 0.145;
        const shrink = Math.max(0.18, len - thickness) / len;
        return [centerX + dx * shrink, centerY + dy * shrink];
      });

      // 1. 外圈珍珠白牙釉质断面带（直接共享 outerPts 与 innerPts，零缝隙、零外溢）
      const bandVerts: number[] = [];
      const bandUVs: number[] = [];
      const n = outerPts.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [ox0, oy0] = outerPts[i];
        const [ox1, oy1] = outerPts[j];
        const [ix0, iy0] = innerPts[i];
        const [ix1, iy1] = innerPts[j];
        bandVerts.push(
          ox0, oy0, zOffset,
          ox1, oy1, zOffset,
          ix1, iy1, zOffset,
          ox0, oy0, zOffset,
          ix1, iy1, zOffset,
          ix0, iy0, zOffset
        );
        const u0 = i / n;
        const u1 = (i + 1) / n;
        bandUVs.push(0, u0, 0, u1, 1, u1, 0, u0, 1, u1, 1, u0);
      }
      const bandGeo = new THREE.BufferGeometry();
      bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(bandVerts, 3));
      bandGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bandUVs, 2));
      bandGeo.computeVertexNormals();
      const bandMesh = new THREE.Mesh(bandGeo, enamelSectionMat);
      bandMesh.userData = { partId: 'enamel' };

      // 2. 内芯牙本质放射小管剖面（由 innerPts 精确三角化，UV 映射至 512px 放射小管纹理）
      const dentinShape = new THREE.Shape();
      innerPts.forEach(([x, y], idx) => {
        if (idx === 0) dentinShape.moveTo(x, y);
        else dentinShape.lineTo(x, y);
      });
      dentinShape.closePath();

      const dentinGeo = new THREE.ShapeGeometry(dentinShape, 1);
      dentinGeo.computeBoundingBox();
      const dBox = dentinGeo.boundingBox!;
      const dW = Math.max(0.01, dBox.max.x - dBox.min.x);
      const dH = Math.max(0.01, dBox.max.y - dBox.min.y);
      const dPos = dentinGeo.attributes.position;
      const dUv = dentinGeo.attributes.uv;
      for (let i = 0; i < dPos.count; i++) {
        dPos.setZ(i, zOffset);
        dUv.setXY(i, (dPos.getX(i) - dBox.min.x) / dW, (dPos.getY(i) - dBox.min.y) / dH);
      }
      dPos.needsUpdate = true;
      dUv.needsUpdate = true;
      dentinGeo.computeVertexNormals();

      const dentinMesh = new THREE.Mesh(dentinGeo, dentinCutMat);
      dentinMesh.userData = { partId: 'dentin' };

      grp.add(bandMesh, dentinMesh);
      this.interactiveMeshes.push(bandMesh, dentinMesh);
      return grp;
    };

    /** 自然波浪贴合牙颈的实心厚壁解剖牙龈袖口（带闭合 z=0 剖切软组织断面，绝不空心！） */
    const createScallopedGumHalf = (isFront: boolean): THREE.BufferGeometry => {
      const uSeg = 32;
      const vSeg = 12;
      const startAng = isFront ? 0 : Math.PI;
      const sampleGum = (u: number, v: number, isInner: boolean): [number, number, number] => {
        const ang = startAng + u * Math.PI; // isFront: 0..PI (z>=0), back: PI..2PI (z<=0)
        const baseY = 0.27 - v * 0.54; // top +0.27 -> bottom -0.27
        const scallop = v < 0.3 ? Math.cos(ang * 2) * 0.085 * (1 - v / 0.3) : 0;
        const bulge = Math.sin(v * Math.PI) * 0.075;
        const baseRad = isInner ? 0.56 + v * 0.1 : 0.84 + v * 0.22;
        const rx = baseRad * (1.06 + (isInner ? 0 : bulge));
        const rz = baseRad * (0.94 + (isInner ? 0 : bulge));
        return [Math.cos(ang) * rx, baseY + scallop - 0.16, Math.sin(ang) * rz];
      };

      const verts: number[] = [];
      const uvs: number[] = [];
      const pushQuad = (
        a: [number, number, number],
        b: [number, number, number],
        c: [number, number, number],
        d: [number, number, number],
        ua: [number, number],
        ub: [number, number],
        uc: [number, number],
        ud: [number, number]
      ) => {
        verts.push(...a, ...b, ...c, ...a, ...c, ...d);
        uvs.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
      };

      // 外壁与内壁
      for (let iv = 0; iv < vSeg; iv++) {
        const v0 = iv / vSeg;
        const v1 = (iv + 1) / vSeg;
        for (let iu = 0; iu < uSeg; iu++) {
          const u0 = iu / uSeg;
          const u1 = (iu + 1) / uSeg;
          pushQuad(
            sampleGum(u0, v0, false),
            sampleGum(u1, v0, false),
            sampleGum(u1, v1, false),
            sampleGum(u0, v1, false),
            [u0, v0],
            [u1, v0],
            [u1, v1],
            [u0, v1]
          );
          pushQuad(
            sampleGum(u0, v0, true),
            sampleGum(u0, v1, true),
            sampleGum(u1, v1, true),
            sampleGum(u1, v0, true),
            [u0, v0],
            [u0, v1],
            [u1, v1],
            [u1, v0]
          );
        }
      }
      // 顶部龈缘封口 + 底部封口
      for (let iu = 0; iu < uSeg; iu++) {
        const u0 = iu / uSeg;
        const u1 = (iu + 1) / uSeg;
        pushQuad(
          sampleGum(u0, 0, true),
          sampleGum(u1, 0, true),
          sampleGum(u1, 0, false),
          sampleGum(u0, 0, false),
          [u0, 0],
          [u1, 0],
          [u1, 0.2],
          [u0, 0.2]
        );
        pushQuad(
          sampleGum(u0, 1, false),
          sampleGum(u1, 1, false),
          sampleGum(u1, 1, true),
          sampleGum(u0, 1, true),
          [u0, 0.8],
          [u1, 0.8],
          [u1, 1],
          [u0, 1]
        );
      }
      // 左右两侧 z=0 剖切厚断面封口
      for (let iv = 0; iv < vSeg; iv++) {
        const v0 = iv / vSeg;
        const v1 = (iv + 1) / vSeg;
        pushQuad(
          sampleGum(0, v0, false),
          sampleGum(0, v1, false),
          sampleGum(0, v1, true),
          sampleGum(0, v0, true),
          [0, v0],
          [0, v1],
          [0.3, v1],
          [0.3, v0]
        );
        pushQuad(
          sampleGum(1, v0, true),
          sampleGum(1, v1, true),
          sampleGum(1, v1, false),
          sampleGum(1, v0, false),
          [0.7, v0],
          [0.7, v1],
          [1, v1],
          [1, v0]
        );
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      return geo;
    };

    const backCrownGeo = createCrownHalf(false);
    const backCrown = new THREE.Mesh(backCrownGeo, enamelMat);
    backCrown.castShadow = true;
    backCrown.receiveShadow = true;
    backCrown.userData = { partId: 'enamel' };
    this.root.add(backCrown);
    this.interactiveMeshes.push(backCrown);

    // 后半牙冠的 100% 轮廓吻合解剖切面（牙釉质白边 + 牙本质小管芯）
    const backCap = buildAnatomicalCrownCap(backCrownGeo, 0.002);
    this.root.add(backCap);

    // 前半可滑开牙冠 + 配套背面解剖封口（滑开后也是实心精美解剖半牙，绝不空壳！）
    this.toothFrontCrown = new THREE.Group();
    const frontCrownGeo = createCrownHalf(true);
    const frontCrownMesh = new THREE.Mesh(frontCrownGeo, enamelMat);
    frontCrownMesh.castShadow = true;
    frontCrownMesh.receiveShadow = true;
    frontCrownMesh.userData = { partId: 'enamel' };
    const frontCap = buildAnatomicalCrownCap(frontCrownGeo, -0.002);
    this.toothFrontCrown.add(frontCrownMesh, frontCap);
    this.interactiveMeshes.push(frontCrownMesh);
    this.root.add(this.toothFrontCrown);

    const plaqueMat = new THREE.MeshStandardMaterial({ color: 0xd9a426, roughness: 0.78 });
    const plaquePos: Array<[number, number, number, number]> = [
      [-0.22, 1.18, 0.14, 0.14],
      [0.24, 1.17, 0.18, 0.13],
      [0.0, 1.14, 0.02, 0.15],
      [-0.18, 1.17, -0.18, 0.13],
      [0.2, 1.16, -0.16, 0.14],
      [0.04, 0.36, 0.74, 0.15],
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
    const pulpChamber = new THREE.Mesh(new THREE.SphereGeometry(0.27, 22, 18), pulpMat);
    pulpChamber.position.set(0, 0.48, 0.032);
    pulpChamber.scale.set(1.26, 0.86, 0.42);
    pulpChamber.userData = { partId: 'pulp' };

    const leftCanal = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.18, 0.4, 0.03),
          new THREE.Vector3(-0.32, -0.25, 0.02),
          new THREE.Vector3(-0.42, -0.96, 0),
        ]),
        18,
        0.052,
        10,
        false
      ),
      pulpMat
    );
    const rightCanal = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.4, 0.03),
          new THREE.Vector3(0.32, -0.25, 0.02),
          new THREE.Vector3(0.42, -0.96, 0),
        ]),
        18,
        0.052,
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
      mats[0].transparent = this.state.xrayMode;
      mats[0].opacity = this.state.xrayMode ? 0.24 : 1;
      mats[0].depthWrite = !this.state.xrayMode;
      mats[0].needsUpdate = true;
      mats[1].transparent = this.state.xrayMode;
      mats[1].opacity = this.state.xrayMode ? 0.18 : 1;
      mats[1].depthWrite = !this.state.xrayMode;
      mats[1].needsUpdate = true;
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
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.24 : 1.0;
      mat.depthWrite = !enabled;
      mat.needsUpdate = true;
    }
    if (this.orangeJuiceGroup && enabled) this.orangeJuiceGroup.visible = true;
    this.emitState();
  }

  /** 切换 3D 剪影模式（自动复原至初始未剥皮/未剖开状态，保证剪影轮廓精准无剧透） */
  public setSilhouetteMode(enabled: boolean): void {
    if (enabled) {
      if (this.state.xrayMode) this.setXrayMode(false);
      this.jumpToStage(0, false);
      this.animStage1 = 0;
      this.animStage2 = 0;
      this.animStage3 = 0;
      this.animStage4 = 0;
    }
    applySilhouetteToGroup(this.root, enabled, this.savedSilhouetteMats);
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
      if (!this.active || this.runtime.interactionLocked) return;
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
      if (!this.active || this.runtime.interactionLocked) return;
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
            if (fade < 0.99 && !mats[0].transparent) {
              mats[0].transparent = true;
              mats[1].transparent = true;
              mats[0].needsUpdate = true;
              mats[1].needsUpdate = true;
            }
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
        this.walnutLeftShell.position.x = -this.animStage2 * 0.8;
        this.walnutLeftShell.rotation.z = this.animStage2 * 0.44;
        this.walnutRightShell.position.x = this.animStage2 * 0.8;
        this.walnutRightShell.rotation.z = -this.animStage2 * 0.44;
      }

      const targetSep = this.state.stageIndex >= 3 ? 1 : 0;
      this.animStage3 += (targetSep - this.animStage3) * Math.min(1, dt * 6);
      if (this.walnutSeptum) {
        this.walnutSeptum.position.y = this.animStage3 * 1.45;
        (this.walnutSeptum.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - this.animStage3 * 1.1);
        this.walnutSeptum.visible = this.animStage3 < 0.95;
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
