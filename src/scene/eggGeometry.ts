import * as THREE from 'three';

/** 鸡蛋基准物理比例：高 2.76（半高 1.38），最大径约 2.04（长宽比 1.35:1） */
export const EGG_HALF_HEIGHT = 1.38;
export const EGG_BASE_RADIUS = 1.03;

/**
 * 真实鸟卵轮廓方程（钝端在下 y < 0，尖端在上 y > 0）
 * t ∈ [-1, 1] 对应从钝端极点到尖端极点
 */
export function eggProfileRadius(t: number): number {
  const clamped = Math.max(-1, Math.min(1, t));
  const circle = Math.sqrt(Math.max(0, 1 - clamped * clamped));
  // 钝端饱满圆润，尖端自然微收，贴合真实鸡蛋摄影轮廓
  const asymmetry = 1 - 0.145 * clamped - 0.038 * clamped * clamped;
  return EGG_BASE_RADIUS * circle * asymmetry;
}

/** 采样卵形表面三维点与近似外法线 */
export function sampleEggSurface(
  t: number,
  theta: number,
  scale = 1,
  bluntFlattening = 0
): THREE.Vector3 {
  let y = t * EGG_HALF_HEIGHT * scale;
  let r = eggProfileRadius(t) * scale;

  // 真实水煮蛋钝端气室压痕：底部略微平缓微凹，剥壳后肉眼极其逼真
  if (bluntFlattening > 0 && t < -0.78) {
    const k = Math.min(1, (-0.78 - t) / 0.22);
    const smoothK = k * k * (3 - 2 * k);
    y += smoothK * 0.16 * bluntFlattening * scale;
    r *= 1 - smoothK * 0.06 * bluntFlattening;
  }

  return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
}

/** 构造完整卵形几何体（用于蛋壳膜、剖面透视外壳等） */
export function createEggLatheGeometry(
  scale = 1,
  bluntFlattening = 0,
  latSegments = 64,
  radialSegments = 72
): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= latSegments; i++) {
    const t = -1 + (2 * i) / latSegments;
    const p = sampleEggSurface(t, 0, scale, bluntFlattening);
    // 防止极点半径完全为 0 引发法线退化
    const rx = i === 0 || i === latSegments ? 0.0008 : Math.max(0.0008, p.x);
    points.push(new THREE.Vector2(rx, p.y));
  }
  const geo = new THREE.LatheGeometry(points, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

export interface ShellShardData {
  id: number;
  geometry: THREE.BufferGeometry;
  centroid: THREE.Vector3;
  normal: THREE.Vector3;
  peelOrder: number;
}

/** 确定性碎壳边界噪声，产生真实自然锯齿边缘而非直切多边形 */
function shardNoise(p: THREE.Vector3, seed: number): number {
  return (
    Math.sin(p.x * 7.3 + seed * 1.7) * Math.cos(p.y * 6.9 - seed * 2.1) * 0.095 +
    Math.sin(p.z * 11.1 + p.y * 8.4 + seed) * 0.05
  );
}

/**
 * 生成 18 块不规则 Voronoi 自然破碎的 3D 蛋壳片
 * 每块蛋壳具备真实厚度：
 * - materialIndex 0: 蛋壳外壁（棕色/白色微孔 PBR）
 * - materialIndex 1: 蛋壳内壁与碳酸钙断裂侧壁（乳白粉质 PBR）
 */
export function createVoronoiShellShards(
  outerScale = 1.0,
  thickness = 0.036
): ShellShardData[] {
  const latSteps = 44;
  const lonSteps = 56;

  // 18 个自然错落种子点（包含钝端气室区、腰部碎片与尖端帽片）
  const seeds: THREE.Vector3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const seedCount = 18;
  for (let i = 0; i < seedCount; i++) {
    const t = -0.9 + (1.8 * i) / (seedCount - 1);
    const theta = i * goldenAngle + (i % 3) * 0.24;
    seeds.push(sampleEggSurface(t, theta, outerScale, 0));
  }

  // 预计算卵形网格点（外表面与内表面）
  const outerGrid: THREE.Vector3[][] = [];
  const innerGrid: THREE.Vector3[][] = [];
  const uvGrid: THREE.Vector2[][] = [];

  for (let iy = 0; iy <= latSteps; iy++) {
    const t = -1 + (2 * iy) / latSteps;
    const v = (t + 1) * 0.5;
    outerGrid[iy] = [];
    innerGrid[iy] = [];
    uvGrid[iy] = [];

    for (let ix = 0; ix <= lonSteps; ix++) {
      const u = ix / lonSteps;
      const theta = u * Math.PI * 2;
      const pOut = sampleEggSurface(t, theta, outerScale, 0);

      // 沿曲面法线向内偏移 thickness 形成真实蛋壳壳壁厚度
      const dt = 0.004;
      const pUp = sampleEggSurface(Math.min(1, t + dt), theta, outerScale, 0);
      const pDn = sampleEggSurface(Math.max(-1, t - dt), theta, outerScale, 0);
      const tangentV = new THREE.Vector3().subVectors(pUp, pDn);
      const tangentU = new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta));
      let n = new THREE.Vector3().crossVectors(tangentV, tangentU);
      if (n.lengthSq() < 1e-6) {
        n = new THREE.Vector3(0, t >= 0 ? 1 : -1, 0);
      } else {
        n.normalize();
      }
      const pIn = pOut.clone().addScaledVector(n, -thickness);

      outerGrid[iy][ix] = pOut;
      innerGrid[iy][ix] = pIn;
      uvGrid[iy][ix] = new THREE.Vector2(u, v);
    }
  }

  // 记录每个三角形归属的碎片 ID
  interface TriRef {
    a: [number, number];
    b: [number, number];
    c: [number, number];
  }
  const shardTris: TriRef[][] = Array.from({ length: seedCount }, () => []);

  const assignShard = (p: THREE.Vector3): number => {
    let bestId = 0;
    let bestDist = Infinity;
    for (let s = 0; s < seedCount; s++) {
      const d = p.distanceTo(seeds[s]) + shardNoise(p, s * 3.7 + 1.1);
      if (d < bestDist) {
        bestDist = d;
        bestId = s;
      }
    }
    return bestId;
  };

  for (let iy = 0; iy < latSteps; iy++) {
    for (let ix = 0; ix < lonSteps; ix++) {
      const a: [number, number] = [iy, ix];
      const b: [number, number] = [iy, ix + 1];
      const c: [number, number] = [iy + 1, ix + 1];
      const d: [number, number] = [iy + 1, ix];

      if (iy > 0) {
        const cent1 = new THREE.Vector3()
          .add(outerGrid[a[0]][a[1]])
          .add(outerGrid[b[0]][b[1]])
          .add(outerGrid[c[0]][c[1]])
          .multiplyScalar(1 / 3);
        shardTris[assignShard(cent1)].push({ a, b, c });
      }
      if (iy < latSteps - 1) {
        const cent2 = new THREE.Vector3()
          .add(outerGrid[a[0]][a[1]])
          .add(outerGrid[c[0]][c[1]])
          .add(outerGrid[d[0]][d[1]])
          .multiplyScalar(1 / 3);
        shardTris[assignShard(cent2)].push({ a, b: c, c: d });
      }
    }
  }

  const keyOf = (iy: number, ix: number): string => `${iy}:${ix % lonSteps}`;

  const results: ShellShardData[] = [];
  for (let s = 0; s < seedCount; s++) {
    const tris = shardTris[s];
    if (tris.length === 0) continue;

    // 统计边出现次数以识别外轮廓断口边界，用来生成真实厚度断裂侧壁
    const edgeCount = new Map<string, { p0: [number, number]; p1: [number, number]; count: number }>();
    const registerEdge = (u: [number, number], v: [number, number]) => {
      const ku = keyOf(u[0], u[1]);
      const kv = keyOf(v[0], v[1]);
      const pairKey = ku < kv ? `${ku}|${kv}` : `${kv}|${ku}`;
      const existing = edgeCount.get(pairKey);
      if (existing) {
        existing.count += 1;
      } else {
        edgeCount.set(pairKey, { p0: u, p1: v, count: 1 });
      }
    };

    const centroid = new THREE.Vector3();
    for (const tri of tris) {
      registerEdge(tri.a, tri.b);
      registerEdge(tri.b, tri.c);
      registerEdge(tri.c, tri.a);
      centroid.add(outerGrid[tri.a[0]][tri.a[1]]);
      centroid.add(outerGrid[tri.b[0]][tri.b[1]]);
      centroid.add(outerGrid[tri.c[0]][tri.c[1]]);
    }
    centroid.divideScalar(tris.length * 3);

    const outerPos: number[] = [];
    const outerUV: number[] = [];
    const innerPos: number[] = [];
    const innerUV: number[] = [];

    const pushVert = (arr: number[], uvArr: number[], v: THREE.Vector3, uv: THREE.Vector2) => {
      // 相对碎片质心局部坐标存储，方便剥壳旋转与飞行物理动画
      arr.push(v.x - centroid.x, v.y - centroid.y, v.z - centroid.z);
      uvArr.push(uv.x, uv.y);
    };

    for (const tri of tris) {
      // 外表面（绕序朝外）
      pushVert(outerPos, outerUV, outerGrid[tri.a[0]][tri.a[1]], uvGrid[tri.a[0]][tri.a[1]]);
      pushVert(outerPos, outerUV, outerGrid[tri.c[0]][tri.c[1]], uvGrid[tri.c[0]][tri.c[1]]);
      pushVert(outerPos, outerUV, outerGrid[tri.b[0]][tri.b[1]], uvGrid[tri.b[0]][tri.b[1]]);

      // 内表面（反向绕序朝蛋心）
      pushVert(innerPos, innerUV, innerGrid[tri.a[0]][tri.a[1]], uvGrid[tri.a[0]][tri.a[1]]);
      pushVert(innerPos, innerUV, innerGrid[tri.b[0]][tri.b[1]], uvGrid[tri.b[0]][tri.b[1]]);
      pushVert(innerPos, innerUV, innerGrid[tri.c[0]][tri.c[1]], uvGrid[tri.c[0]][tri.c[1]]);
    }

    // 碳酸钙断裂侧壁（闭合内外表面边界）
    for (const edge of edgeCount.values()) {
      if (edge.count !== 1) continue;
      const o0 = outerGrid[edge.p0[0]][edge.p0[1]];
      const o1 = outerGrid[edge.p1[0]][edge.p1[1]];
      const i0 = innerGrid[edge.p0[0]][edge.p0[1]];
      const i1 = innerGrid[edge.p1[0]][edge.p1[1]];
      const uv0 = uvGrid[edge.p0[0]][edge.p0[1]];
      const uv1 = uvGrid[edge.p1[0]][edge.p1[1]];

      pushVert(innerPos, innerUV, o0, uv0);
      pushVert(innerPos, innerUV, o1, uv1);
      pushVert(innerPos, innerUV, i1, uv1);

      pushVert(innerPos, innerUV, o0, uv0);
      pushVert(innerPos, innerUV, i1, uv1);
      pushVert(innerPos, innerUV, i0, uv0);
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

    const normal = centroid.clone().normalize();
    results.push({
      id: s,
      geometry: geo,
      centroid,
      normal,
      // 优先从钝端与正面开始剥，顺手直观
      peelOrder: centroid.y * 0.7 - centroid.z * 0.45,
    });
  }

  results.sort((a, b) => a.peelOrder - b.peelOrder);
  return results;
}

/**
 * 构建左右两瓣可真实掰开的熟蛋白几何体：
 * - 外壳带钝端气室微凹
 * - 切面平整且内挖真实球形蛋黄凹槽（yolk pocket）
 * - materialIndex 0: 光滑湿润熟蛋白外表皮
 * - materialIndex 1: 掰开后的内部蛋白截面与蛋黄凹槽
 */
export function createAlbumenHalfGeometry(
  side: 'left' | 'right',
  scale = 0.945,
  yolkCenterY = -0.06,
  yolkRadius = 0.565
): THREE.BufferGeometry {
  const latSteps = 56;
  const lonSteps = 40;
  // left: x <= 0 (theta ∈ [PI/2, 3*PI/2]), right: x >= 0 (theta ∈ [-PI/2, PI/2])
  const startTheta = side === 'right' ? -Math.PI / 2 : Math.PI / 2;
  const endTheta = side === 'right' ? Math.PI / 2 : (Math.PI * 3) / 2;

  const outerPos: number[] = [];
  const outerUV: number[] = [];
  const cutPos: number[] = [];
  const cutUV: number[] = [];

  const pushTri = (
    posArr: number[],
    uvArr: number[],
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    uv1: THREE.Vector2,
    uv2: THREE.Vector2,
    uv3: THREE.Vector2
  ) => {
    posArr.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    uvArr.push(uv1.x, uv1.y, uv2.x, uv2.y, uv3.x, uv3.y);
  };

  // 1. 外曲面（带钝端气室真实微扁压痕）
  const grid: THREE.Vector3[][] = [];
  const uvs: THREE.Vector2[][] = [];
  for (let iy = 0; iy <= latSteps; iy++) {
    const t = -1 + (2 * iy) / latSteps;
    grid[iy] = [];
    uvs[iy] = [];
    for (let ix = 0; ix <= lonSteps; ix++) {
      const f = ix / lonSteps;
      const theta = startTheta + (endTheta - startTheta) * f;
      grid[iy][ix] = sampleEggSurface(t, theta, scale, 0.85);
      uvs[iy][ix] = new THREE.Vector2(f, (t + 1) * 0.5);
    }
  }

  for (let iy = 0; iy < latSteps; iy++) {
    for (let ix = 0; ix < lonSteps; ix++) {
      const a = grid[iy][ix];
      const b = grid[iy][ix + 1];
      const c = grid[iy + 1][ix + 1];
      const d = grid[iy + 1][ix];
      const ua = uvs[iy][ix];
      const ub = uvs[iy][ix + 1];
      const uc = uvs[iy + 1][ix + 1];
      const ud = uvs[iy + 1][ix];

      if (iy > 0) {
        pushTri(outerPos, outerUV, a, c, b, ua, uc, ub);
      }
      if (iy < latSteps - 1) {
        pushTri(outerPos, outerUV, a, d, c, ua, ud, uc);
      }
    }
  }

  // 2. 平面切面（x = 0 截面，环绕蛋黄凹槽外缘）
  // 沿着 YZ 平面极角 α ∈ [0, 2π] 扫描：外缘是蛋白轮廓，内缘是蛋黄凹槽圆
  const radialSlices = 64;
  const ringSteps = 6;
  const cutNormalSign = side === 'right' ? -1 : 1; // right 瓣切面朝 -X，left 瓣切面朝 +X

  // 预计算外轮廓在 x=0 平面上的点（z, y）
  const profilePoints: Array<{ y: number; z: number }> = [];
  for (let i = 0; i <= radialSlices; i++) {
    const angle = (i / radialSlices) * Math.PI * 2; // 0 在 +Z，PI/2 在 +Y
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    // 用 t = sinA 映射到卵形纵向，z 方向符号由 cosA 决定
    const p = sampleEggSurface(sinA, cosA >= 0 ? Math.PI / 2 : -Math.PI / 2, scale, 0.85);
    // 确保绕序连续平滑
    const zCoord = Math.abs(p.z) * (cosA >= 0 ? 1 : -1);
    profilePoints.push({ y: p.y, z: zCoord });
  }

  const pocketR = yolkRadius + 0.015;
  for (let i = 0; i < radialSlices; i++) {
    const a0 = (i / radialSlices) * Math.PI * 2;
    const a1 = ((i + 1) / radialSlices) * Math.PI * 2;

    const out0 = new THREE.Vector3(0, profilePoints[i].y, profilePoints[i].z);
    const out1 = new THREE.Vector3(0, profilePoints[i + 1].y, profilePoints[i + 1].z);

    const in0 = new THREE.Vector3(0, yolkCenterY + Math.sin(a0) * pocketR, Math.cos(a0) * pocketR);
    const in1 = new THREE.Vector3(0, yolkCenterY + Math.sin(a1) * pocketR, Math.cos(a1) * pocketR);

    for (let r = 0; r < ringSteps; r++) {
      const f0 = r / ringSteps;
      const f1 = (r + 1) / ringSteps;
      const p00 = new THREE.Vector3().lerpVectors(in0, out0, f0);
      const p01 = new THREE.Vector3().lerpVectors(in0, out0, f1);
      const p11 = new THREE.Vector3().lerpVectors(in1, out1, f1);
      const p10 = new THREE.Vector3().lerpVectors(in1, out1, f0);

      const u00 = new THREE.Vector2(p00.z * 0.5 + 0.5, p00.y * 0.4 + 0.5);
      const u01 = new THREE.Vector2(p01.z * 0.5 + 0.5, p01.y * 0.4 + 0.5);
      const u11 = new THREE.Vector2(p11.z * 0.5 + 0.5, p11.y * 0.4 + 0.5);
      const u10 = new THREE.Vector2(p10.z * 0.5 + 0.5, p10.y * 0.4 + 0.5);

      if (cutNormalSign < 0) {
        // right 瓣切面法线朝 -X
        pushTri(cutPos, cutUV, p00, p11, p10, u00, u11, u10);
        pushTri(cutPos, cutUV, p00, p01, p11, u00, u01, u11);
      } else {
        // left 瓣切面法线朝 +X
        pushTri(cutPos, cutUV, p00, p10, p11, u00, u10, u11);
        pushTri(cutPos, cutUV, p00, p11, p01, u00, u11, u01);
      }
    }
  }

  // 3. 内部半球形蛋黄凹槽（内凹面朝向蛋黄中心）
  const bowlLat = 20;
  const bowlLon = radialSlices;
  const bowlGrid: THREE.Vector3[][] = [];
  for (let il = 0; il <= bowlLat; il++) {
    const phi = (il / bowlLat) * (Math.PI / 2); // 0 在赤道（切面边沿），PI/2 在凹槽最深处
    bowlGrid[il] = [];
    for (let ir = 0; ir <= bowlLon; ir++) {
      const a = (ir / bowlLon) * Math.PI * 2;
      const xDepth = Math.sin(phi) * pocketR * (side === 'right' ? 1 : -1);
      const ringRad = Math.cos(phi) * pocketR;
      bowlGrid[il][ir] = new THREE.Vector3(
        xDepth,
        yolkCenterY + Math.sin(a) * ringRad,
        Math.cos(a) * ringRad
      );
    }
  }

  for (let il = 0; il < bowlLat; il++) {
    for (let ir = 0; ir < bowlLon; ir++) {
      const p00 = bowlGrid[il][ir];
      const p10 = bowlGrid[il][ir + 1];
      const p11 = bowlGrid[il + 1][ir + 1];
      const p01 = bowlGrid[il + 1][ir];
      const u00 = new THREE.Vector2(ir / bowlLon, il / bowlLat);
      const u10 = new THREE.Vector2((ir + 1) / bowlLon, il / bowlLat);
      const u11 = new THREE.Vector2((ir + 1) / bowlLon, (il + 1) / bowlLat);
      const u01 = new THREE.Vector2(ir / bowlLon, (il + 1) / bowlLat);

      if (side === 'right') {
        // right 瓣蛋黄凹槽内表面法线朝 -X（朝向蛋黄中心）
        pushTri(cutPos, cutUV, p00, p11, p01, u00, u11, u01);
        pushTri(cutPos, cutUV, p00, p10, p11, u00, u10, u11);
      } else {
        // left 瓣蛋黄凹槽内表面法线朝 +X（朝向蛋黄中心）
        pushTri(cutPos, cutUV, p00, p01, p11, u00, u01, u11);
        pushTri(cutPos, cutUV, p00, p11, p10, u00, u11, u10);
      }
    }
  }

  const totalPos = new Float32Array(outerPos.length + cutPos.length);
  totalPos.set(outerPos, 0);
  totalPos.set(cutPos, outerPos.length);

  const totalUV = new Float32Array(outerUV.length + cutUV.length);
  totalUV.set(outerUV, 0);
  totalUV.set(cutUV, outerUV.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(totalPos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(totalUV, 2));
  geo.addGroup(0, outerPos.length / 3, 0);
  geo.addGroup(outerPos.length / 3, cutPos.length / 3, 1);
  geo.computeVertexNormals();
  return geo;
}

/** 创建真实螺旋绞合状的鸡蛋系带（Chalaza）几何体 */
export function createChalazaGeometry(direction: 1 | -1): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const segments = 32;
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const y = -0.06 + direction * (0.56 + f * 0.56);
    const spiralRadius = 0.055 * (1 - f * 0.45);
    const angle = f * Math.PI * 5.2 * direction;
    pts.push(new THREE.Vector3(Math.cos(angle) * spiralRadius, y, Math.sin(angle) * spiralRadius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 36, 0.036, 10, false);
}
