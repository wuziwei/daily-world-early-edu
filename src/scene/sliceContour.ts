import * as THREE from 'three';

export interface SliceSegment2D {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/**
 * 真实 3D 扫描网格与剖切平面（x=0 / y=0 / z=0）的精确交线与 2D 截面特征数据
 */
export interface ExactSliceData {
  axis: 'x' | 'y' | 'z';
  /** 含少量余量的映射包围盒（x 切: u=z, v=y; y 切: u=x, v=z; z 切: u=x, v=y） */
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
  centerU: number;
  centerV: number;
  widthU: number;
  heightV: number;
  /** 原始紧密截面中心（无余量） */
  tightCenterU: number;
  tightCenterV: number;
  tightWidthU: number;
  tightHeightV: number;
  segments: SliceSegment2D[];
}

/**
 * 栅格化后的精确截面轮廓距离场（供 512px 微距切面 PBR 与精准边缘遮罩使用）
 */
export interface RasterizedContourField {
  size: number;
  /** 1 = 截面内部, 0 = 截面外部 */
  inside: Uint8Array;
  /** 每个像素到最近外壳轮廓线的欧氏像素距离（外部为 0） */
  distToEdge: Float32Array;
  /** 最大内切圆半径（像素）与最饱满中心（如牛油果果核天然落点） */
  maxInnerDist: number;
  corePx: number;
  corePy: number;
}

/**
 * 遍历 3D 模型全部三角形，求与切平面（x=0 / y=0 / z=0）的精确交线段集合。
 * 算法复杂度 O(T)，1 万面扫描模型在浏览器内仅需 ~2-4ms。
 */
export function extractExactSliceData(root: THREE.Object3D, axis: 'x' | 'y' | 'z'): ExactSliceData | null {
  root.updateMatrixWorld(true);

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const segments: SliceSegment2D[] = [];

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;

  const coord = (v: THREE.Vector3) => (axis === 'x' ? v.x : axis === 'y' ? v.y : v.z);
  const toU = (v: THREE.Vector3) => (axis === 'x' ? v.z : v.x);
  const toV = (v: THREE.Vector3) => (axis === 'y' ? v.z : v.y);

  const intersectEdge = (a: THREE.Vector3, b: THREE.Vector3, da: number, db: number, out: THREE.Vector3): boolean => {
    // 严格一侧 >= 0 且另一侧 < 0，避免顶点正好落在平面上时重复产生退化零长边
    if ((da >= 0 && db < 0) || (da < 0 && db >= 0)) {
      const t = da / (da - db);
      out.lerpVectors(a, b, t);
      return true;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh || !obj.visible) return;
    const mesh = obj as THREE.Mesh;
    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) return;

    const mat = mesh.matrixWorld;
    const index = geom.getIndex();
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);

      const dA = coord(vA);
      const dB = coord(vB);
      const dC = coord(vC);

      if ((dA >= 0 && dB >= 0 && dC >= 0) || (dA < 0 && dB < 0 && dC < 0)) {
        continue;
      }

      let found = 0;
      if (intersectEdge(vA, vB, dA, dB, found === 0 ? p0 : p1)) found++;
      if (intersectEdge(vB, vC, dB, dC, found === 0 ? p0 : p1)) found++;
      if (found < 2 && intersectEdge(vC, vA, dC, dA, found === 0 ? p0 : p1)) found++;

      if (found === 2) {
        const u0 = toU(p0);
        const v0 = toV(p0);
        const u1 = toU(p1);
        const v1 = toV(p1);
        if (Math.hypot(u1 - u0, v1 - v0) < 1e-6) continue;
        segments.push({ u0, v0, u1, v1 });
        if (u0 < minU) minU = u0;
        if (u0 > maxU) maxU = u0;
        if (u1 < minU) minU = u1;
        if (u1 > maxU) maxU = u1;
        if (v0 < minV) minV = v0;
        if (v0 > maxV) maxV = v0;
        if (v1 < minV) minV = v1;
        if (v1 > maxV) maxV = v1;
      }
    }
  });

  if (segments.length < 3 || !Number.isFinite(minU)) return null;

  const tightWidthU = Math.max(0.05, maxU - minU);
  const tightHeightV = Math.max(0.05, maxV - minV);
  const tightCenterU = (minU + maxU) * 0.5;
  const tightCenterV = (minV + maxV) * 0.5;

  // 四周预留 5% 安全边距，保证 Stencil 裁切区域 100% 完整覆盖真实截面最边缘
  const padU = tightWidthU * 0.05;
  const padV = tightHeightV * 0.05;
  const pMinU = minU - padU;
  const pMaxU = maxU + padU;
  const pMinV = minV - padV;
  const pMaxV = maxV + padV;

  return {
    axis,
    minU: pMinU,
    maxU: pMaxU,
    minV: pMinV,
    maxV: pMaxV,
    centerU: (pMinU + pMaxU) * 0.5,
    centerV: (pMinV + pMaxV) * 0.5,
    widthU: pMaxU - pMinU,
    heightV: pMaxV - pMinV,
    tightCenterU,
    tightCenterV,
    tightWidthU,
    tightHeightV,
    segments,
  };
}

/**
 * 利用 Scanline Even-Odd 扫描线填充 + 两遍 Chamfer 2D 距离变换，
 * 直接从无序交线段构建精确截面内部掩码与每像素到真实轮廓边缘的欧氏距离场。
 * 原生支持凹多边形、带孔洞与多连通岛屿截面（如分叉生姜）。
 */
export function rasterizeSliceContour(slice: ExactSliceData, size: number): RasterizedContourField {
  const inside = new Uint8Array(size * size);

  // 将世界 2D 坐标映射到 Canvas 像素坐标
  // x 切: px 对应 z (minU -> maxU), py 对应 y (maxV -> minV，上为 0)
  // y 切: px 对应 x (minU -> maxU), py 对应 z (minV -> maxV)
  // z 切: px 对应 x (minU -> maxU), py 对应 y (maxV -> minV，上为 0)
  const mapX = (u: number) => ((u - slice.minU) / slice.widthU) * (size - 1);
  const mapY = (v: number) =>
    slice.axis === 'y'
      ? ((v - slice.minV) / slice.heightV) * (size - 1)
      : ((slice.maxV - v) / slice.heightV) * (size - 1);

  const pxSegs = slice.segments.map((s) => ({
    x0: mapX(s.u0),
    y0: mapY(s.v0),
    x1: mapX(s.u1),
    y1: mapY(s.v1),
  }));

  // 1. Scanline Even-Odd 精确填充截面内部
  const xs: number[] = [];
  for (let y = 0; y < size; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let k = 0; k < pxSegs.length; k++) {
      const s = pxSegs[k];
      if ((s.y0 <= sy && s.y1 > sy) || (s.y1 <= sy && s.y0 > sy)) {
        const t = (sy - s.y0) / (s.y1 - s.y0);
        xs.push(s.x0 + t * (s.x1 - s.x0));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const rowOff = y * size;
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xStart = Math.max(0, Math.floor(xs[i]));
      const xEnd = Math.min(size - 1, Math.ceil(xs[i + 1]));
      for (let x = xStart; x <= xEnd; x++) {
        inside[rowOff + x] = 1;
      }
    }
  }

  // 2. 两遍 3-4 Chamfer 近似欧氏距离变换：求每像素到最近外部边界的精确像素距离
  const dist = new Float32Array(size * size);
  const INF = size * 2;
  for (let i = 0; i < size * size; i++) {
    dist[i] = inside[i] ? INF : 0;
  }

  const D1 = 1.0;
  const D2 = 1.41421356;

  // 正向扫描
  for (let y = 0; y < size; y++) {
    const row = y * size;
    for (let x = 0; x < size; x++) {
      let d = dist[row + x];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[row + x - 1] + D1);
      if (y > 0) {
        const prev = (y - 1) * size;
        d = Math.min(d, dist[prev + x] + D1);
        if (x > 0) d = Math.min(d, dist[prev + x - 1] + D2);
        if (x + 1 < size) d = Math.min(d, dist[prev + x + 1] + D2);
      }
      dist[row + x] = d;
    }
  }

  // 反向扫描并同步记录最大内切圆中心（用于精准落位果核/果心）
  let maxInnerDist = 0;
  let corePx = size * 0.5;
  let corePy = size * 0.5;

  for (let y = size - 1; y >= 0; y--) {
    const row = y * size;
    for (let x = size - 1; x >= 0; x--) {
      let d = dist[row + x];
      if (d === 0) continue;
      if (x + 1 < size) d = Math.min(d, dist[row + x + 1] + D1);
      if (y + 1 < size) {
        const next = (y + 1) * size;
        d = Math.min(d, dist[next + x] + D1);
        if (x > 0) d = Math.min(d, dist[next + x - 1] + D2);
        if (x + 1 < size) d = Math.min(d, dist[next + x + 1] + D2);
      }
      dist[row + x] = d;
      if (d > maxInnerDist) {
        maxInnerDist = d;
        corePx = x;
        corePy = y;
      }
    }
  }

  return {
    size,
    inside,
    distToEdge: dist,
    maxInnerDist: Math.max(1, maxInnerDist),
    corePx,
    corePy,
  };
}
