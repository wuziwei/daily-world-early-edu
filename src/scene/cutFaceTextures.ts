import * as THREE from 'three';
import { ExactSliceData, rasterizeSliceContour } from './sliceContour';

export type CutFaceKind =
  | 'apple'
  | 'avocado'
  | 'kiwi'
  | 'pomegranate'
  | 'lemon'
  | 'lime'
  | 'pear'
  | 'lychee'
  | 'onion'
  | 'sweet_potato'
  | 'ginger'
  | 'croissant'
  | 'burger_bun'
  | 'strawberry'
  | 'dragon_fruit'
  | 'mango'
  | 'peach'
  | 'tomato'
  | 'carrot'
  | 'bell_pepper'
  | 'eggplant'
  | 'cucumber'
  | 'mushroom'
  | 'pumpkin'
  | 'baguette'
  | 'tangerine'
  | 'bitter_melon'
  | 'zucchini'
  | 'butternut_squash'
  | 'cheese'
  | 'bagel'
  | 'brioche'
  | 'potato'
  | 'green_apple'
  | 'salmon'
  | 'garlic'
  | 'corn'
  | 'banana'
  | 'grape'
  | 'broccoli'
  | 'bok_choy'
  | 'steak'
  | 'cupcake'
  | 'donut'
  | 'chocolate_cake'
  | 'carrot_cake'
  | 'strawberry_cake'
  | 'berry_tart';

export interface CutFacePBR {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  roughness: number;
  clearcoat: number;
  /** 截面最厚实中心在切平面世界坐标 (u, v) 中的精确位置与最大内切半径（归一化） */
  coreU: number;
  coreV: number;
  coreRadiusWorld: number;
}

export interface OrganicPitPBR {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: number;
  clearcoat: number;
}

const cache = new Map<string, CutFacePBR>();
const pitCache = new Map<'avocado' | 'lychee' | 'peach' | 'mango', OrganicPitPBR>();

function fastHash(x: number, y: number, s: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, scale: number, seed: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = fastHash(ix, iy, seed);
  const b = fastHash(ix + 1, iy, seed);
  const c = fastHash(ix, iy + 1, seed);
  const d = fastHash(ix + 1, iy + 1, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

function fbm2(x: number, y: number, baseScale: number, seed: number): number {
  return (
    smoothNoise(x, y, baseScale, seed) * 0.56 +
    smoothNoise(x, y, baseScale * 0.5, seed + 19) * 0.28 +
    smoothNoise(x, y, baseScale * 0.25, seed + 47) * 0.16
  );
}

function lerpRGB(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function heightToNormal(h: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x: number, y: number) =>
    h[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        (at(x + 1, y - 1) +
          2 * at(x + 1, y) +
          at(x + 1, y + 1) -
          (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1))) *
        strength;
      const dy =
        (at(x - 1, y + 1) +
          2 * at(x, y + 1) +
          at(x + 1, y + 1) -
          (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))) *
        strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * size + x) * 4;
      d[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  return tex;
}

/**
 * 轮廓自适应 512px 微距摄影级真实剖面 PBR 生成器
 * - 基于真实 3D 网格与剖切面的交线段构建精确距离场：外皮厚度与果肉渐变严格贴合实际不规则轮廓
 * - 支持横切（y）与纵切（x）/ 矢状切（z）差异化真实生物学解剖表现
 * - 同步输出精确轮廓 Alpha 遮罩，配合 WebGL Stencil Buffer 实现 100% 像素级零穿帮封口
 */
export function getContourAwareCutFacePBR(
  kind: CutFaceKind,
  slice: ExactSliceData | null,
  variant: 'A' | 'B' = 'B'
): CutFacePBR {
  const axisTag = slice ? slice.axis : 'x';
  const cacheKey = `${kind}:${axisTag}:${variant}:${slice ? `${slice.segments.length}:${slice.widthU.toFixed(3)}` : 'fallback'}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  const size = 512;
  const half = size / 2;

  // 若能从真实 3D 网格拿到精确截面，则使用真实轮廓距离场；否则回退圆形距离场
  const field = slice ? rasterizeSliceContour(slice, size) : null;
  const corePx = field ? field.corePx : half;
  const corePy = field ? field.corePy : half;
  const maxD = field ? field.maxInnerDist : half * 0.92;

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const hBuf = new Float32Array(size * size);

  // 抗锯齿轮廓 Alpha 遮罩（内部 255，边缘适度外延 2px 交给 Stencil 锐利裁切，远外部 0 防穿帮）
  const alphaC = document.createElement('canvas');
  alphaC.width = size;
  alphaC.height = size;
  const aCtx = alphaC.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const aData = aImg.data;

  // 计算外部像素到轮廓的近似距离（用于做 2px 外扩抗锯齿边界，避免极细微黑线）
  const nearEdge = new Uint8Array(size * size);
  if (field) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (field.inside[y * size + x]) {
          nearEdge[y * size + x] = 255;
        } else {
          let hitIn = false;
          for (let dy = -2; dy <= 2 && !hitIn; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= size) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              if (nx >= 0 && nx < size && field.inside[ny * size + nx]) {
                hitIn = true;
                break;
              }
            }
          }
          nearEdge[y * size + x] = hitIn ? 255 : 0;
        }
      }
    }
  } else {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = Math.hypot(x - half, y - half);
        nearEdge[y * size + x] = r <= half * 0.96 ? 255 : 0;
      }
    }
  }

  let roughness = 0.24;
  let clearcoat = 0.72;
  let normalStrength = 1.8;

  // 逐像素结合“到真实外皮边界的距离 edgeDist”与“到最厚中心的极坐标 (rc, ang)”着色
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const alpha = nearEdge[idx];
      const pi = idx * 4;
      aData[pi] = alpha;
      aData[pi + 1] = alpha;
      aData[pi + 2] = alpha;
      aData[pi + 3] = 255;

      const dEdge = field
        ? field.distToEdge[idx]
        : Math.max(0, half * 0.94 - Math.hypot(x - half, y - half));
      const edgeNorm = Math.min(1, dEdge / maxD); // 0 = 紧贴真实外皮，1 = 截面最深中心

      const dx = x - corePx;
      const dy = y - corePy;
      const rCore = Math.hypot(dx, dy) / maxD;
      const ang = Math.atan2(dy, dx);

      const nFine = fbm2(x, y, 10, 101);
      const nMed = fbm2(x, y, 36, 211);
      let rgb: [number, number, number] = [245, 240, 220];
      let h = nFine * 0.45 + nMed * 0.25;

      if (kind === 'apple' || kind === 'green_apple') {
        const isGreen = kind === 'green_apple';
        const ray = Math.sin(ang * 42 + nMed * 2.5) * 0.5 + 0.5;
        if (dEdge < 6) {
          rgb = lerpRGB(isGreen ? [92, 168, 32] : [148, 24, 20], isGreen ? [196, 224, 134] : [214, 165, 110], dEdge / 6);
        } else if (dEdge < 16) {
          rgb = lerpRGB(isGreen ? [228, 240, 194] : [236, 224, 178], isGreen ? [246, 250, 232] : [249, 245, 224], (dEdge - 6) / 10);
        } else {
          rgb = lerpRGB(
            isGreen ? [246, 250, 232] : [249, 245, 224],
            isGreen ? [232, 240, 196] : [238, 226, 178],
            Math.max(0, 1 - rCore * 1.4)
          );
        }
        const grain = (nFine * 0.65 + ray * 0.35 - 0.5) * 14;
        rgb = [rgb[0] + grain, rgb[1] + grain * 0.95, rgb[2] + grain * 0.8];
        h = nFine * 0.45 + ray * 0.2;
        if (axisTag === 'y') {
          // 水平横切：对称五角星五心皮果室深度刻入
          if (rCore < 0.38) {
            const starAng = ang + Math.PI / 2;
            const starRad = 0.16 + 0.17 * Math.pow(Math.cos(starAng * 2.5), 2);
            if (rCore < starRad) {
              const depth = (starRad - rCore) / starRad;
              rgb = lerpRGB([212, 184, 122], [176, 138, 76], depth * 0.85);
              h -= depth * 2.6;
            } else if (rCore < starRad + 0.025) {
              rgb = lerpRGB(rgb, [156, 118, 60], 0.55);
            }
          }
        } else {
          // 垂直纵切：心形维管束弧线 + 中轴双瓣纸质心皮果室（贯通果柄洼至花萼洼）
          const uN = dx / maxD;
          const vN = dy / maxD;
          const vascR = Math.hypot(uN / 0.56, vN / 0.72);
          if (Math.abs(vascR - 1) < 0.045) {
            rgb = lerpRGB(rgb, [146, 174, 86], 0.52);
          }
          const coreEll = Math.hypot(uN / 0.22, vN / 0.34);
          if (coreEll < 1) {
            const depth = 1 - coreEll;
            rgb = lerpRGB([224, 198, 136], [186, 146, 82], depth * 0.8);
            h -= depth * 2.1;
          }
          if (Math.abs(uN) < 0.035 && Math.abs(vN) > 0.3) {
            rgb = lerpRGB(rgb, [142, 108, 62], 0.45);
          }
        }
        roughness = 0.19;
        clearcoat = 0.84;
        normalStrength = 2.0;
      } else if (kind === 'potato') {
        // 马铃薯：薄浅褐薯皮 + 外圈皮层维管束浅纹 + 细腻微湿淀粉奶黄薯肉
        if (dEdge < 6) {
          rgb = lerpRGB([154, 116, 62], [222, 198, 134], dEdge / 6);
        } else {
          const ring = dEdge > 18 && dEdge < 24 ? 0.22 : 0;
          const starch = fbm2(x, y, 24, 947);
          rgb = lerpRGB([246, 234, 178], [253, 246, 208], starch * 0.6 + nFine * 0.4);
          if (ring > 0) rgb = lerpRGB(rgb, [218, 196, 134], ring);
          h = starch * 0.35 + nFine * 0.25;
        }
        roughness = 0.28;
        clearcoat = 0.56;
        normalStrength = 1.5;
      } else if (kind === 'avocado') {
        // 严格沿真实梨形外皮边缘向内渐变：墨绿厚皮 -> 深绿 -> 嫩绿 -> 绵密奶黄
        if (dEdge < 8) {
          rgb = lerpRGB([28, 46, 18], [52, 92, 26], dEdge / 8);
        } else if (edgeNorm < 0.22) {
          rgb = lerpRGB([74, 128, 34], [156, 198, 68], (edgeNorm - 8 / maxD) / Math.max(0.05, 0.22 - 8 / maxD));
        } else if (edgeNorm < 0.55) {
          rgb = lerpRGB([156, 198, 68], [224, 232, 126], (edgeNorm - 0.22) / 0.33);
        } else {
          rgb = lerpRGB([224, 232, 126], [242, 241, 168], (edgeNorm - 0.55) / 0.45);
        }
        const butter = (nFine - 0.5) * 11 + (nMed - 0.5) * 9;
        rgb = [rgb[0] + butter, rgb[1] + butter, rgb[2] + butter * 0.75];
        h = nFine * 0.28 + nMed * 0.22;

        // 真实果核凹窝（左半 A 为完整空窝带褐色种皮残纹，右半 B 由立体木质果核半嵌覆盖边缘柔影）
        if (rCore < 0.56) {
          const pitT = Math.max(0, 1 - rCore / 0.54);
          const bowl = Math.sqrt(pitT);
          const speck = (nFine - 0.5) * 28;
          if (variant === 'A') {
            // 左半果肉空窝：平滑深凹暖黄绿，内壁沾着薄薄棕褐种皮微纹
            const cavityColor: [number, number, number] = [
              168 - bowl * 54 + speck * 0.5,
              152 - bowl * 66 + speck * 0.4,
              78 - bowl * 36 + speck * 0.25,
            ];
            rgb = lerpRGB(rgb, cavityColor, Math.min(1, bowl * 0.92));
            h -= bowl * 3.8;
          } else {
            // 右半果肉：环绕立体果核根部的自然接触阴影圈
            rgb = lerpRGB(rgb, [118, 92, 42], bowl * 0.45);
            h -= bowl * 1.4;
          }
        }
        roughness = 0.38;
        clearcoat = 0.34;
        normalStrength = 1.65;
      } else if (kind === 'kiwi') {
        const ray = Math.pow(Math.sin(ang * 26) * 0.5 + 0.5, 1.5);
        if (dEdge < 9) {
          rgb = lerpRGB([96, 62, 32], [122, 168, 42], dEdge / 9);
        } else if (rCore < 0.22) {
          rgb = lerpRGB([246, 248, 224], [220, 236, 152], rCore / 0.22);
        } else if (rCore < 0.34) {
          rgb = lerpRGB([220, 236, 152], [110, 186, 36], (rCore - 0.22) / 0.12);
        } else {
          rgb = lerpRGB([110, 186, 36], [76, 150, 22], Math.min(1, (rCore - 0.34) / 0.66));
          rgb = lerpRGB(rgb, [238, 246, 198], ray * 0.26 * Math.max(0, 1 - rCore * 0.85));
        }
        const gNoise = (nFine - 0.5) * 16;
        rgb = [rgb[0] + gNoise, rgb[1] + gNoise, rgb[2] + gNoise * 0.6];
        h = nFine * 0.55 + ray * 0.4;
        roughness = 0.14;
        clearcoat = 0.92;
        normalStrength = 2.2;
      } else if (kind === 'pomegranate') {
        // 真实厚革质红皮 + 乳黄海绵隔膜 + 饱满密布多边形晶莹红宝石籽室
        if (dEdge < 12) {
          rgb = lerpRGB([148, 24, 32], [218, 178, 128], dEdge / 12);
        } else if (dEdge < 24) {
          rgb = lerpRGB([236, 214, 166], [244, 228, 184], (dEdge - 12) / 12);
        } else {
          rgb = [238, 218, 172];
        }
        const spg = (nFine - 0.5) * 18;
        rgb = [rgb[0] + spg, rgb[1] + spg * 0.9, rgb[2] + spg * 0.75];
        h = nFine * 0.4;
        roughness = 0.15;
        clearcoat = 0.92;
        normalStrength = 2.6;
      } else if (kind === 'lemon' || kind === 'lime') {
        const isLime = kind === 'lime';
        const pithColor: [number, number, number] = [252, 250, 238];
        const rindColor: [number, number, number] = isLime ? [56, 102, 22] : [220, 168, 12];
        const pulpA: [number, number, number] = isLime ? [168, 220, 62] : [254, 236, 122];
        const pulpB: [number, number, number] = isLime ? [118, 182, 26] : [244, 204, 42];
        if (dEdge < 7) {
          rgb = lerpRGB(rindColor, pithColor, dEdge / 7);
        } else if (dEdge < 20) {
          rgb = pithColor;
        } else if (rCore < 0.12) {
          rgb = pithColor;
        } else {
          // 10 瓣清晰白色辐射囊膜 + 纺锤水润汁胞颗粒
          const segWave = Math.abs(Math.sin(ang * 5));
          if (segWave < 0.085) {
            rgb = lerpRGB(pithColor, pulpA, segWave / 0.085);
            h = 0.85;
          } else {
            const vesicle = smoothNoise(rCore * 44, ang * 14, 1.4, 511);
            rgb = lerpRGB(pulpB, pulpA, vesicle * 0.75 + nFine * 0.25);
            h = vesicle * 0.9 + nFine * 0.3;
          }
        }
        roughness = 0.13;
        clearcoat = 0.94;
        normalStrength = 2.3;
      } else if (kind === 'pear') {
        if (dEdge < 6) {
          rgb = lerpRGB([158, 118, 44], [218, 188, 112], dEdge / 6);
        } else if (dEdge < 14) {
          rgb = lerpRGB([238, 228, 194], [250, 248, 232], (dEdge - 6) / 8);
        } else {
          // 砂梨微细石细胞颗粒感与中心微淡黄果心
          const stoneCell = (fastHash(x >> 1, y >> 1, 619) - 0.5) * 16;
          rgb = lerpRGB([250, 247, 230], [234, 222, 178], Math.max(0, 1 - rCore * 2.2));
          rgb = [rgb[0] + stoneCell, rgb[1] + stoneCell * 0.95, rgb[2] + stoneCell * 0.8];
          h = nFine * 0.5 + stoneCell * 0.03;
        }
        roughness = 0.21;
        clearcoat = 0.85;
        normalStrength = 1.9;
      } else if (kind === 'lychee') {
        if (dEdge < 11) {
          rgb = lerpRGB([154, 34, 36], [232, 196, 178], dEdge / 11);
        } else if (rCore < 0.38) {
          const pitDepth = Math.sqrt(Math.max(0, 1 - rCore / 0.38));
          if (variant === 'A') {
            rgb = lerpRGB([224, 228, 234], [148, 108, 86], pitDepth * 0.72);
            h -= pitDepth * 3.2;
          } else {
            rgb = lerpRGB([232, 238, 246], [110, 62, 42], pitDepth * 0.4);
            h -= pitDepth * 1.2;
          }
        } else {
          // 半透明白玉凝脂感果肉
          rgb = lerpRGB([244, 248, 252], [228, 236, 246], (nFine - 0.5) * 0.5 + 0.5);
          h = nFine * 0.25;
        }
        roughness = 0.12;
        clearcoat = 0.96;
        normalStrength = 1.5;
      } else if (kind === 'onion') {
        if (axisTag === 'y') {
          // 水平横切：沿真实外轮廓逐层向内缩进的湿润同心圆鳞叶环！
          if (dEdge < 9) {
            rgb = lerpRGB([154, 96, 36], [214, 168, 102], dEdge / 9);
          } else {
            const ringPeriod = 19.5;
            const phase = (dEdge - 9) % ringPeriod;
            const isSeam = phase < 2.4;
            const layerIdx = Math.floor((dEdge - 9) / ringPeriod);
            const fleshBase: [number, number, number] =
              layerIdx % 2 === 0 ? [248, 245, 234] : [238, 233, 214];
            rgb = isSeam ? [188, 172, 138] : fleshBase;
            const n = (nFine - 0.5) * 10;
            rgb = [rgb[0] + n, rgb[1] + n, rgb[2] + n * 0.85];
            h = Math.sin((phase / ringPeriod) * Math.PI) * 0.95 + nFine * 0.2;
          }
        } else {
          // 垂直纵切：底部木质短缩茎盘 + 拱形套叠肉质鳞叶 + 中心淡翠嫩芽生长点！
          const uN = dx / maxD;
          const vN = dy / maxD;
          if (dEdge < 8) {
            rgb = lerpRGB([154, 96, 36], [214, 168, 102], dEdge / 8);
          } else if (vN > 0.58 && Math.abs(uN) < 0.42) {
            // 底部短缩茎盘（生根座）
            rgb = lerpRGB([204, 174, 118], [166, 132, 76], nFine * 0.65);
            h = 0.65 + nFine * 0.3;
          } else if (Math.abs(uN) < 0.14 && vN < 0.56) {
            // 中心嫩绿芽芯
            rgb = lerpRGB([176, 214, 106], [234, 242, 182], Math.abs(uN) / 0.14);
            h = 0.72 + nFine * 0.2;
          } else {
            const archDist = Math.abs(dx) * 1.1 + Math.max(0, -dy) * 0.28;
            const period = 20.5;
            const phase = archDist % period;
            const isSeam = phase < 2.5;
            rgb = isSeam ? [186, 170, 136] : [247, 244, 232];
            h = Math.sin((phase / period) * Math.PI) * 0.9 + nFine * 0.2;
          }
        }
        roughness = 0.16;
        clearcoat = 0.9;
        normalStrength = 2.6;
      } else if (kind === 'sweet_potato') {
        if (dEdge < 8) {
          rgb = lerpRGB([132, 34, 52], [198, 92, 68], dEdge / 8);
        } else if (dEdge < 18) {
          rgb = lerpRGB([248, 224, 152], [244, 178, 52], (dEdge - 8) / 10);
        } else {
          // 金黄蜜薯肉带维管束浅色细纹
          const streak = smoothNoise(x * 0.8, y * 2.2, 12, 907);
          rgb = lerpRGB([242, 156, 22], [252, 206, 86], streak * 0.65 + nFine * 0.35);
          h = streak * 0.6 + nFine * 0.4;
        }
        roughness = 0.42;
        clearcoat = 0.32;
        normalStrength = 1.9;
      } else if (kind === 'ginger') {
        // 严格贴合分叉手掌形轮廓的浅褐薄姜皮 + 内部带维管束圆点与纤维丝的淡黄姜肉
        if (dEdge < 8) {
          rgb = lerpRGB([148, 114, 68], [218, 194, 126], dEdge / 8);
        } else {
          const fiber = smoothNoise(x, y * 1.6, 14, 919);
          const ring = dEdge > 24 && dEdge < 30 ? 0.22 : 0;
          rgb = lerpRGB([246, 228, 142], [234, 206, 108], fiber * 0.6 + ring);
          const speck = fastHash(x >> 2, y >> 2, 923) > 0.94 ? -18 : 0;
          rgb = [rgb[0] + speck, rgb[1] + speck, rgb[2] + speck * 0.7];
          h = fiber * 0.75 + nFine * 0.35;
        }
        roughness = 0.36;
        clearcoat = 0.45;
        normalStrength = 2.1;
      } else if (kind === 'strawberry') {
        // 草莓纵切：鲜红多汁外肉 -> 奶白微粉辐射维管束 -> 淡粉心髓
        const ray = Math.pow(Math.sin(ang * 14 + nMed * 2.2) * 0.5 + 0.5, 1.4);
        if (dEdge < 7) {
          rgb = lerpRGB([168, 16, 26], [224, 34, 46], dEdge / 7);
        } else if (edgeNorm < 0.34) {
          rgb = lerpRGB([224, 34, 46], [242, 74, 84], (edgeNorm - 7 / maxD) / Math.max(0.05, 0.34 - 7 / maxD));
        } else if (rCore < 0.24) {
          rgb = lerpRGB([252, 232, 228], [248, 168, 168], rCore / 0.24);
          h -= (0.24 - rCore) * 1.6;
        } else {
          rgb = lerpRGB([246, 108, 114], [252, 212, 208], ray * 0.62 * Math.max(0, 1 - rCore * 0.72));
        }
        const grain = (nFine - 0.5) * 14;
        rgb = [rgb[0] + grain, rgb[1] + grain * 0.8, rgb[2] + grain * 0.8];
        h += nFine * 0.42 + ray * 0.25;
        roughness = 0.14;
        clearcoat = 0.92;
        normalStrength = 2.0;
      } else if (kind === 'dragon_fruit') {
        // 火龙果：鲜艳玫红厚皮 -> 淡粉皮内边 -> 雪白半透明多汁果肉（后续叠加黑芝麻籽）
        if (dEdge < 13) {
          rgb = lerpRGB([188, 18, 86], [228, 42, 114], dEdge / 13);
        } else if (dEdge < 22) {
          rgb = lerpRGB([242, 146, 182], [244, 245, 248], (dEdge - 13) / 9);
        } else {
          const moist = (nFine - 0.5) * 10 + (nMed - 0.5) * 8;
          rgb = [244 + moist, 245 + moist, 247 + moist];
        }
        h = nFine * 0.3 + nMed * 0.2;
        roughness = 0.15;
        clearcoat = 0.92;
        normalStrength = 1.9;
      } else if (kind === 'mango') {
        // 芒果纵切：青橙外皮 -> 丝滑金黄橙熟果肉（细密纵向纤维）-> 中央扁椭圆形果核凹窝
        const fiber = smoothNoise(x * 0.5, y * 2.4, 14, 773);
        if (dEdge < 7) {
          rgb = lerpRGB([206, 112, 24], [248, 178, 22], dEdge / 7);
        } else {
          rgb = lerpRGB([250, 178, 20], [254, 208, 56], fiber * 0.55 + edgeNorm * 0.35);
        }
        const pitDist = Math.hypot(dx / (maxD * 0.34), dy / (maxD * 0.62));
        if (pitDist < 1) {
          const pitEdge = Math.max(0, 1 - pitDist);
          const pitFib = smoothNoise(x * 0.8, y * 3.0, 9, 787);
          const pitCol =
            variant === 'A'
              ? lerpRGB([214, 144, 24], [182, 116, 18], pitFib)
              : lerpRGB([242, 224, 168], [224, 198, 128], pitFib);
          rgb = lerpRGB(rgb, pitCol, Math.min(1, pitEdge * 2.2));
          h += variant === 'A' ? -pitEdge * 2.6 : pitEdge * 0.6;
        } else {
          h = fiber * 0.45 + nFine * 0.25;
        }
        roughness = 0.16;
        clearcoat = 0.88;
        normalStrength = 1.7;
      } else if (kind === 'peach') {
        // 水蜜桃：淡粉绒皮 -> 奶白泛嫩粉多汁果肉 -> 靠近桃核的经典绯红辐射纹与空核窝
        const ray = Math.sin(ang * 24 + nMed * 3.0) * 0.5 + 0.5;
        if (dEdge < 7) {
          rgb = lerpRGB([214, 88, 92], [248, 186, 172], dEdge / 7);
        } else if (edgeNorm < 0.26) {
          rgb = lerpRGB([248, 202, 184], [252, 238, 212], (edgeNorm - 7 / maxD) / Math.max(0.05, 0.26 - 7 / maxD));
        } else {
          rgb = lerpRGB([252, 238, 212], [248, 222, 186], nMed * 0.6);
        }
        // 桃核周围经典的绯红沁色辐射纹
        if (rCore < 0.66) {
          const blush = Math.max(0, 1 - rCore / 0.66);
          rgb = lerpRGB(rgb, [204, 34, 62], blush * blush * (0.48 + ray * 0.38));
        }
        if (rCore < 0.48) {
          const bowl = Math.sqrt(Math.max(0, 1 - rCore / 0.48));
          if (variant === 'A') {
            rgb = lerpRGB(rgb, [142, 34, 46], Math.min(1, bowl * 0.88));
            h -= bowl * 3.6;
          } else {
            rgb = lerpRGB(rgb, [122, 26, 38], bowl * 0.48);
            h -= bowl * 1.4;
          }
        } else {
          h = nFine * 0.35 + ray * 0.18;
        }
        roughness = 0.16;
        clearcoat = 0.9;
        normalStrength = 1.9;
      } else if (kind === 'tomato') {
        if (axisTag === 'y') {
          // 西红柿横切：亮红薄皮 + 肥厚粉红肉壁 + 中心肉柱 + 4 室深红透明籽冻腔
          if (dEdge < 6) {
            rgb = lerpRGB([176, 18, 16], [228, 42, 34], dEdge / 6);
          } else if (dEdge < 28 || rCore < 0.24) {
            rgb = lerpRGB([236, 62, 52], [246, 114, 102], nFine * 0.45 + nMed * 0.3);
            h = 0.7 + nFine * 0.25;
          } else {
            const wall = Math.abs(Math.sin(ang * 2));
            if (wall < 0.24) {
              rgb = lerpRGB([236, 68, 56], [246, 126, 112], 1 - wall / 0.24);
              h = 0.75;
            } else {
              const gel = smoothNoise(x, y, 14, 809);
              rgb = lerpRGB([172, 24, 18], [218, 54, 34], gel * 0.7 + nFine * 0.3);
              h = -1.1 + gel * 0.6;
            }
          }
        } else {
          // 西红柿纵切：中轴肥厚胎座肉柱 + 左右两瓣深红水润籽冻腔
          const uN = dx / maxD;
          const vN = dy / maxD;
          if (dEdge < 6) {
            rgb = lerpRGB([176, 18, 16], [228, 42, 34], dEdge / 6);
          } else if (dEdge < 24 || Math.abs(uN) < 0.24 || vN < -0.52) {
            rgb = lerpRGB([236, 64, 54], [248, 126, 112], nFine * 0.5 + (vN < -0.45 ? 0.3 : 0));
            h = 0.7 + nFine * 0.25;
          } else {
            const gel = smoothNoise(x, y, 14, 809);
            rgb = lerpRGB([170, 22, 16], [220, 56, 34], gel * 0.7 + nFine * 0.3);
            h = -1.1 + gel * 0.6;
          }
        }
        roughness = 0.11;
        clearcoat = 0.96;
        normalStrength = 2.4;
      } else if (kind === 'carrot') {
        if (axisTag === 'y') {
          // 胡萝卜横切：深橙外皮 -> 饱满鲜橙韧皮部（放射微纹）-> 浅橙木质部中心柱
          const ray = Math.sin(ang * 32) * 0.5 + 0.5;
          if (dEdge < 7) {
            rgb = lerpRGB([194, 72, 12], [238, 108, 18], dEdge / 7);
          } else if (rCore < 0.44) {
            const cambium = Math.abs(rCore - 0.42) < 0.03 ? 0.35 : 0;
            rgb = lerpRGB([250, 152, 46], [232, 118, 22], cambium + nFine * 0.22);
            h = 0.35 + nFine * 0.25;
          } else {
            rgb = lerpRGB([242, 102, 14], [250, 128, 28], ray * 0.35 + nFine * 0.35);
            h = 0.55 + ray * 0.22;
          }
        } else {
          // 胡萝卜纵切：贯通根尖的浅金橙木质部中柱 + 外侧形成层分界线 + 深橙韧皮部
          const uN = Math.abs(dx) / Math.max(24, maxD);
          const streak = smoothNoise(x * 2.2, y * 0.4, 12, 821);
          if (dEdge < 7) {
            rgb = lerpRGB([194, 72, 12], [238, 108, 18], dEdge / 7);
          } else if (edgeNorm > 0.54) {
            const cambium = edgeNorm < 0.6 ? 0.38 : 0;
            rgb = lerpRGB([252, 166, 56], [232, 120, 22], cambium + streak * 0.24);
            h = 0.35 + streak * 0.25;
          } else {
            rgb = lerpRGB([242, 98, 12], [250, 130, 30], streak * 0.45 + (1 - uN * 0.2) * 0.2);
            h = 0.58 + streak * 0.2;
          }
        }
        roughness = 0.24;
        clearcoat = 0.74;
        normalStrength = 1.8;
      } else if (kind === 'bell_pepper') {
        // 红甜椒纵切：亮红肥厚果肉壁 + 中空红腔 + 中心乳白胎座棱与小籽
        if (dEdge < 7) {
          rgb = lerpRGB([164, 14, 16], [224, 24, 24], dEdge / 7);
        } else if (dEdge < 34) {
          // 肥厚清脆甜椒肉壁
          rgb = lerpRGB([232, 34, 28], [244, 78, 66], (dEdge - 7) / 27);
          h = 1.2 + nFine * 0.25;
        } else if (rCore < 0.34) {
          // 中央白色胎座轴柱
          rgb = lerpRGB([250, 246, 232], [238, 226, 198], nFine * 0.5);
          h = 0.4 + nFine * 0.3;
        } else {
          // 光泽暗红中空内壁
          const rib = Math.abs(Math.sin(ang * 2)) < 0.14;
          rgb = rib ? [246, 212, 198] : lerpRGB([148, 20, 18], [186, 36, 30], nMed);
          h = rib ? 0.2 : -2.2 + nMed * 0.4;
        }
        roughness = 0.16;
        clearcoat = 0.9;
        normalStrength = 2.5;
      } else if (kind === 'eggplant') {
        // 紫茄子：深邃黑紫薄皮 -> 淡青绿皮下边 -> 乳白海绵绵密果肉
        if (dEdge < 9) {
          rgb = lerpRGB([46, 16, 62], [116, 152, 76], dEdge / 9);
        } else if (dEdge < 18) {
          rgb = lerpRGB([194, 212, 152], [242, 238, 212], (dEdge - 9) / 9);
        } else {
          const sponge = fbm2(x, y, 14, 823);
          rgb = lerpRGB([236, 230, 198], [248, 244, 224], sponge);
          h = sponge * 0.65;
        }
        roughness = 0.52;
        clearcoat = 0.2;
        normalStrength = 1.8;
      } else if (kind === 'cucumber') {
        // 黄瓜横切：翠绿深皮 -> 淡绿脆肉 -> 三室半透明水润淡白籽心
        if (dEdge < 9) {
          rgb = lerpRGB([24, 86, 28], [112, 178, 72], dEdge / 9);
        } else if (rCore < 0.54) {
          const lobe = Math.abs(Math.sin(ang * 1.5));
          const watery = smoothNoise(x, y, 12, 839);
          rgb = lerpRGB([212, 236, 182], [238, 248, 218], watery * 0.6 + (1 - lobe) * 0.35);
          h = -0.35 + watery * 0.45;
        } else {
          rgb = lerpRGB([192, 226, 152], [218, 238, 186], (edgeNorm - 0.1) * 0.8 + nFine * 0.2);
          h = 0.4 + nFine * 0.25;
        }
        roughness = 0.13;
        clearcoat = 0.94;
        normalStrength = 1.9;
      } else if (kind === 'mushroom') {
        // 香菇纵切：深棕菌盖表皮 -> 象牙白厚实菌肉 + 下方淡棕放射菌褶质感
        if (dEdge < 9) {
          rgb = lerpRGB([92, 62, 38], [176, 144, 108], dEdge / 9);
        } else {
          const gillZone = dy > 0 && rCore > 0.28;
          const fib = smoothNoise(x * 1.8, y * 0.6, 10, 857);
          if (gillZone) {
            const stripe = Math.sin(x * 0.55) * 0.5 + 0.5;
            rgb = lerpRGB([206, 184, 152], [238, 226, 204], stripe * 0.7 + fib * 0.3);
            h = stripe * 0.9;
          } else {
            rgb = lerpRGB([238, 232, 218], [250, 247, 238], fib * 0.6 + nFine * 0.4);
            h = fib * 0.45;
          }
        }
        roughness = 0.66;
        clearcoat = 0.1;
        normalStrength = 2.0;
      } else if (kind === 'pumpkin') {
        // 南瓜横切：橙红厚皮 -> 肥厚暖金橙瓜肉 -> 橙褐中空瓜瓤纤维腔
        if (dEdge < 10) {
          rgb = lerpRGB([194, 68, 16], [238, 118, 24], dEdge / 10);
        } else if (edgeNorm < 0.48) {
          const fib = smoothNoise(x, y, 18, 877);
          rgb = lerpRGB([246, 144, 24], [252, 178, 52], fib * 0.5 + nFine * 0.3);
          h = 0.85 + fib * 0.35;
        } else {
          // 中空深凹瓜瓤与纤维丝
          const web = smoothNoise(x * 1.4, y * 1.4, 11, 881);
          rgb = lerpRGB([164, 72, 14], [224, 128, 32], web * 0.75);
          h = -2.0 + web * 0.9;
        }
        roughness = 0.32;
        clearcoat = 0.48;
        normalStrength = 2.4;
      } else if (kind === 'baguette') {
        // 法棍面包：焦脆深金烤壳 + 象牙麦香欧包芯（后续叠加大气孔）
        if (dEdge < 13) {
          rgb = lerpRGB([148, 82, 22], [214, 146, 56], dEdge / 13);
        } else if (dEdge < 20) {
          rgb = lerpRGB([224, 172, 92], [244, 232, 198], (dEdge - 13) / 7);
        } else {
          const crumb = fbm2(x, y, 18, 977);
          rgb = lerpRGB([240, 228, 194], [252, 246, 224], crumb * 0.65 + nFine * 0.35);
          h = crumb * 0.55;
        }
        roughness = 0.84;
        clearcoat = 0.04;
        normalStrength = 2.5;
      } else if (kind === 'tangerine') {
        // 橘子：鲜艳橘红油胞薄皮 + 柔韧橘络白膜 + 10 瓣水润晶莹橘子果瓣
        const pith: [number, number, number] = [254, 246, 228];
        if (dEdge < 9) {
          rgb = lerpRGB([236, 98, 12], pith, dEdge / 9);
        } else if (dEdge < 18) {
          rgb = lerpRGB(pith, [252, 168, 34], (dEdge - 9) / 9 * 0.45);
        } else if (rCore < 0.13) {
          rgb = lerpRGB([254, 248, 232], [244, 228, 198], nFine * 0.5);
        } else {
          const segWave = Math.abs(Math.sin(ang * 5));
          if (segWave < 0.088) {
            rgb = lerpRGB(pith, [252, 146, 20], segWave / 0.088);
            h = 0.86;
          } else {
            const vesicle = smoothNoise(rCore * 42, ang * 15, 1.35, 523);
            rgb = lerpRGB([242, 114, 12], [254, 178, 36], vesicle * 0.72 + nFine * 0.28);
            h = vesicle * 0.92 + nFine * 0.25;
          }
        }
        roughness = 0.14;
        clearcoat = 0.94;
        normalStrength = 2.4;
      } else if (kind === 'bitter_melon') {
        // 苦瓜：翠绿凹凸外皮 + 爽脆浅翠瓜壁 + 中心雪白海绵瓜瓤（外加红宝石假种皮籽）
        if (dEdge < 10) {
          rgb = lerpRGB([52, 124, 34], [122, 188, 68], dEdge / 10);
        } else if (dEdge < 34) {
          const t = (dEdge - 10) / 24;
          rgb = lerpRGB([136, 204, 82], [218, 238, 178], t);
          h = nFine * 0.45 + 0.5;
        } else {
          const pith = fbm2(x, y, 16, 773);
          rgb = lerpRGB([236, 242, 222], [250, 250, 240], pith * 0.7 + nFine * 0.3);
          h = pith * 0.35 - 0.8;
        }
        roughness = 0.24;
        clearcoat = 0.72;
        normalStrength = 2.3;
      } else if (kind === 'zucchini') {
        // 西葫芦：深墨绿光滑薄皮 + 浅翡翠边缘 + 奶白清润嫩瓜肉 + 中心柔润籽槽
        if (dEdge < 7) {
          rgb = lerpRGB([24, 78, 26], [134, 188, 86], dEdge / 7);
        } else if (dEdge < 18) {
          rgb = lerpRGB([188, 222, 134], [240, 246, 212], (dEdge - 7) / 11);
        } else if (edgeNorm > 0.62) {
          rgb = lerpRGB([236, 242, 202], [224, 234, 184], nMed * 0.7 + nFine * 0.3);
          h = nFine * 0.35 - 0.35;
        } else {
          rgb = lerpRGB([242, 247, 218], [234, 242, 204], nFine * 0.6 + nMed * 0.4);
          h = nFine * 0.4;
        }
        roughness = 0.19;
        clearcoat = 0.82;
        normalStrength = 1.65;
      } else if (kind === 'butternut_squash') {
        // 奶油南瓜：浅米杏外皮 + 细腻丝滑深橘黄瓜肉 + 下半圆腹纤维瓜瓤腔
        if (dEdge < 9) {
          rgb = lerpRGB([206, 166, 112], [242, 178, 88], dEdge / 9);
        } else if (rCore < 0.46) {
          const fiber = smoothNoise(x * 1.4, y * 1.4, 10, 883);
          rgb = lerpRGB([212, 92, 18], [246, 146, 36], fiber * 0.65 + nFine * 0.35);
          h = fiber * 0.5 - 1.1;
        } else {
          const flesh = fbm2(x, y, 22, 887);
          rgb = lerpRGB([244, 136, 24], [254, 178, 52], flesh * 0.6 + nFine * 0.4);
          h = flesh * 0.45 + nFine * 0.25;
        }
        roughness = 0.28;
        clearcoat = 0.54;
        normalStrength = 1.95;
      } else if (kind === 'cheese') {
        // 奶酪：金褐成熟蜡质外皮 + 温润绵密淡金黄干酪切面（叠加自然发酵微孔）
        if (dEdge < 10) {
          rgb = lerpRGB([176, 128, 46], [234, 198, 92], dEdge / 10);
        } else {
          const cream = fbm2(x, y, 28, 991);
          rgb = lerpRGB([244, 212, 104], [252, 232, 146], cream * 0.6 + nFine * 0.4);
          h = cream * 0.3 + nFine * 0.2;
        }
        roughness = 0.44;
        clearcoat = 0.22;
        normalStrength = 1.7;
      } else if (kind === 'bagel') {
        // 贝果：水煮烘烤焦香金褐外皮 + 紧实富有嚼劲的乳白贝果面芯
        if (dEdge < 11) {
          rgb = lerpRGB([164, 98, 28], [226, 168, 86], dEdge / 11);
        } else {
          const dense = fbm2(x, y, 14, 997);
          rgb = lerpRGB([242, 230, 196], [252, 246, 224], dense * 0.62 + nFine * 0.38);
          h = dense * 0.55;
        }
        roughness = 0.82;
        clearcoat = 0.05;
        normalStrength = 2.2;
      } else if (kind === 'brioche') {
        // 辫子黄油面包：红褐蛋液亮烤皮 + 富含黄油鸡蛋的鹅黄松软拉丝面包芯
        if (dEdge < 10) {
          rgb = lerpRGB([132, 62, 16], [218, 144, 48], dEdge / 10);
        } else if (dEdge < 17) {
          rgb = lerpRGB([232, 178, 82], [252, 224, 134], (dEdge - 10) / 7);
        } else {
          const feather = fbm2(x, y * 1.4, 18, 983);
          rgb = lerpRGB([246, 212, 114], [254, 236, 168], feather * 0.65 + nFine * 0.35);
          h = feather * 0.6 + nFine * 0.3;
        }
        roughness = 0.78;
        clearcoat = 0.06;
        normalStrength = 2.3;
      } else if (kind === 'salmon') {
        // 三文鱼矢状面生物解剖：银蓝鳞皮缘 -> 橘红 W 形肌节鱼肉（白色肌隔）-> 头部鲜红鳃腔 + 脊柱线 + 银白鱼鳔腔！
        const uNorm = x / size; // 0 = 鱼头端(左), 1 = 尾鳍端(右)
        const vNorm = y / size; // 0 = 背部(上), 1 = 腹部(下)
        if (dEdge < 6) {
          rgb = lerpRGB([74, 102, 118], [214, 198, 192], dEdge / 6);
        } else if (uNorm < 0.27 && vNorm > 0.36 && vNorm < 0.72) {
          // 头部鲜红羽毛状鳃弓腔
          const gillArch = Math.sin(uNorm * 88 + vNorm * 14) * 0.5 + 0.5;
          rgb = lerpRGB([154, 18, 28], [228, 52, 62], gillArch * 0.75 + nFine * 0.25);
          h = gillArch * 0.85 - 0.5;
        } else if (uNorm > 0.31 && uNorm < 0.62 && vNorm > 0.44 && vNorm < 0.61) {
          // 上腹部银白珍珠光泽气囊鱼鳔腔
          const distBladder = Math.hypot((uNorm - 0.465) / 0.155, (vNorm - 0.525) / 0.085);
          if (distBladder < 1) {
            const dome = Math.sqrt(Math.max(0, 1 - distBladder * distBladder));
            rgb = lerpRGB([206, 224, 236], [248, 252, 255], dome * 0.85);
            h = dome * 1.4;
          } else {
            rgb = lerpRGB([236, 112, 68], [250, 148, 102], nFine * 0.5);
          }
        } else {
          // 典型硬骨鱼 W 形肌节鱼肉与雪白脂肪肌隔纹（富含天然虾青素橘红）
          const myomere = Math.sin(x * 0.19 - Math.abs(y - corePy) * 0.24 + nMed * 2.2);
          const isSeptum = myomere > 0.76;
          rgb = isSeptum
            ? lerpRGB([252, 236, 222], [246, 212, 192], nFine * 0.5)
            : lerpRGB([232, 96, 52], [248, 134, 84], nFine * 0.55 + nMed * 0.35);
          // 沿脊柱中轴的白骨脊柱带
          if (uNorm > 0.22 && uNorm < 0.88 && Math.abs(vNorm - 0.42) < 0.028) {
            rgb = lerpRGB(rgb, [248, 246, 238], 0.88);
            h = 1.25;
          } else {
            h = isSeptum ? 0.6 : 0.25 + nFine * 0.25;
          }
        }
        roughness = 0.16;
        clearcoat = 0.88;
        normalStrength = 2.2;
      } else if (kind === 'garlic') {
        // 大蒜横切复合鳞茎：纸白蒜皮 -> 中心木质蒜薹轴 -> 7 瓣辐射排列的玉白饱满蒜瓣（瓣间清晰白膜）
        if (dEdge < 8) {
          rgb = lerpRGB([224, 214, 198], [248, 244, 236], dEdge / 8);
        } else if (rCore < 0.16) {
          // 中心木质蒜薹花茎轴
          rgb = lerpRGB([212, 196, 154], [238, 226, 186], nFine * 0.5);
          h = 0.85;
        } else {
          const cloveWave = Math.abs(Math.sin(ang * 3.5));
          if (cloveWave < 0.095) {
            // 蒜瓣之间的淡紫/米白纸质隔膜
            rgb = lerpRGB([196, 178, 166], [236, 228, 214], cloveWave / 0.095);
            h = -0.9;
          } else {
            // 玉白微黄多汁蒜瓣切面（每瓣中央带微小淡绿蒜芯芽眼）
            const lobePhase = (ang * 3.5) % Math.PI;
            const lobeCenter = Math.abs(Math.cos(lobePhase));
            const isGerm = rCore > 0.42 && rCore < 0.62 && lobeCenter < 0.16;
            rgb = isGerm
              ? lerpRGB([214, 232, 168], [246, 244, 214], lobeCenter / 0.16)
              : lerpRGB([246, 242, 214], [253, 250, 234], nFine * 0.5 + edgeNorm * 0.3);
            h = 0.55 + nFine * 0.25;
          }
        }
        roughness = 0.18;
        clearcoat = 0.82;
        normalStrength = 2.3;
      } else if (kind === 'corn') {
        // 甜玉米横切：中心雪白海绵髓心 -> 淡褐木质穗轴环 -> 外圈 14 粒金黄饱满玉米颖果（含淡黄胚芽）
        if (rCore < 0.26) {
          const pith = fbm2(x, y, 12, 839);
          rgb = lerpRGB([248, 244, 232], [234, 224, 198], pith * 0.7);
          h = pith * 0.4 - 0.3;
        } else if (rCore < 0.44) {
          // 致密木质玉米芯环
          rgb = lerpRGB([224, 196, 146], [242, 222, 174], nFine * 0.6);
          h = 0.65;
        } else {
          // 14 排辐射状金黄甜玉米粒
          const kWave = Math.abs(Math.sin(ang * 7));
          if (kWave < 0.11) {
            rgb = lerpRGB([176, 122, 26], [232, 178, 42], kWave / 0.11);
            h = -0.8;
          } else {
            const isGerm = rCore < 0.64;
            rgb = isGerm
              ? lerpRGB([254, 242, 172], [250, 216, 78], (rCore - 0.44) / 0.2)
              : lerpRGB([248, 198, 28], [255, 226, 72], nFine * 0.55 + 0.25);
            h = 0.75 + nFine * 0.25;
          }
        }
        roughness = 0.22;
        clearcoat = 0.78;
        normalStrength = 2.4;
      } else if (kind === 'banana') {
        // 香蕉横/纵切：嫩黄外皮 -> 淡白海绵内皮 -> 奶白粉糯香蕉果肉 + 典型三心皮放射星纹与退化小胚珠
        if (dEdge < 10) {
          rgb = lerpRGB([232, 192, 28], [248, 236, 168], dEdge / 10);
        } else if (dEdge < 18) {
          rgb = lerpRGB([248, 242, 212], [252, 246, 214], (dEdge - 10) / 8);
        } else {
          const starch = fbm2(x, y, 18, 853);
          rgb = lerpRGB([252, 244, 198], [244, 232, 172], starch * 0.55 + nFine * 0.25);
          // 单子叶三心皮 Y 形淡褐缝线
          if (rCore < 0.46) {
            const tri = Math.abs(Math.sin(ang * 1.5));
            if (tri < 0.085) {
              rgb = lerpRGB(rgb, [196, 168, 108], 0.58 * (1 - rCore / 0.46));
              h -= 0.65;
            }
          }
          h += starch * 0.35;
        }
        roughness = 0.38;
        clearcoat = 0.35;
        normalStrength = 1.65;
      } else if (kind === 'grape') {
        // 紫葡萄剖切：带果粉深紫红薄皮 -> 晶莹半透明翠绿琥珀浆果果肉 -> 中央水润籽室
        if (dEdge < 8) {
          rgb = lerpRGB([74, 24, 96], [136, 68, 142], dEdge / 8);
        } else if (dEdge < 16) {
          rgb = lerpRGB([164, 188, 128], [198, 224, 148], (dEdge - 8) / 8);
        } else {
          const pulp = fbm2(x, y, 20, 863);
          rgb = lerpRGB([194, 224, 142], [228, 242, 188], pulp * 0.55 + Math.max(0, 1 - rCore * 1.1) * 0.35);
          h = pulp * 0.35 + nFine * 0.2;
        }
        roughness = 0.09;
        clearcoat = 0.98;
        normalStrength = 1.5;
      } else if (kind === 'broccoli') {
        // 西兰花纵切：底部浅翡翠肉质花茎 -> 树枝状分叉维管束 -> 顶部墨绿密集花蕾冠
        const vNorm = y / size;
        if (vNorm < 0.42) {
          // 顶部密密麻麻未开放小绿花蕾
          const bud = smoothNoise(x, y, 7, 877);
          rgb = lerpRGB([28, 92, 34], [84, 156, 56], bud * 0.72 + nFine * 0.28);
          h = bud * 1.2;
        } else if (dEdge < 8) {
          rgb = lerpRGB([56, 126, 46], [156, 208, 114], dEdge / 8);
        } else {
          // 浅玉绿清脆花茎与分叉维管纤维丝
          const stemFib = smoothNoise(x * 2.4, y * 0.5, 11, 881);
          rgb = lerpRGB([192, 228, 146], [232, 246, 198], stemFib * 0.6 + edgeNorm * 0.3);
          h = stemFib * 0.65;
        }
        roughness = 0.28;
        clearcoat = 0.52;
        normalStrength = 2.1;
      } else if (kind === 'bok_choy') {
        // 小白菜纵切：底座白玉短缩茎盘 -> 层层抱合翡翠白柄 -> 中心鹅黄嫩绿菜心生长点
        const uNorm = Math.abs(dx) / Math.max(24, maxD);
        const layerWave = Math.abs(Math.sin(uNorm * 16 + nMed * 1.6));
        if (dEdge < 7) {
          rgb = lerpRGB([32, 118, 44], [148, 206, 112], dEdge / 7);
        } else if (uNorm < 0.22) {
          rgb = lerpRGB([214, 238, 126], [244, 250, 212], uNorm / 0.22);
          h = 0.75;
        } else {
          const isSeam = layerWave < 0.14;
          rgb = isSeam ? [154, 196, 118] : lerpRGB([236, 248, 228], [202, 234, 178], nFine * 0.5);
          h = isSeam ? -0.6 : 0.55;
        }
        roughness = 0.18;
        clearcoat = 0.85;
        normalStrength = 2.0;
      } else if (kind === 'steak') {
        // 牛排肌理纵切：鲜红富含肌红蛋白骨骼肌纤维束 + 细腻雪白肌间脂大理石雪花纹
        const fascicle = smoothNoise(x * 1.8, y * 0.6, 12, 887);
        const marble = Math.abs(fbm2(x, y, 26, 907) - 0.52);
        if (dEdge < 8) {
          rgb = lerpRGB([134, 24, 24], [186, 36, 36], dEdge / 8);
        } else if (marble < 0.042) {
          rgb = lerpRGB([250, 242, 226], [238, 218, 198], marble / 0.042);
          h = 0.8;
        } else {
          rgb = lerpRGB([152, 22, 24], [206, 44, 44], fascicle * 0.65 + nFine * 0.35);
          h = fascicle * 0.55 + nFine * 0.25;
        }
        roughness = 0.2;
        clearcoat = 0.84;
        normalStrength = 2.1;
      } else if (kind === 'cupcake') {
        // 纸杯蛋糕纵切：顶部粉红奶油霜 + 松软鹅黄金蛋糕胚 + 中心惊喜红莓果酱夹心
        const vNorm = y / size;
        if (vNorm < 0.38) {
          const swirl = smoothNoise(x, y * 2.0, 14, 911);
          rgb = lerpRGB([246, 152, 174], [254, 212, 224], swirl * 0.65 + nFine * 0.35);
          h = swirl * 0.7;
          roughness = 0.36;
          clearcoat = 0.34;
        } else if (Math.hypot(dx / (maxD * 0.28), (y - corePy * 1.05) / (maxD * 0.24)) < 1) {
          rgb = lerpRGB([188, 24, 52], [232, 54, 82], nFine * 0.5);
          h = -0.35;
          roughness = 0.14;
          clearcoat = 0.92;
        } else {
          const sponge = fbm2(x, y, 14, 919);
          rgb = lerpRGB([242, 206, 126], [252, 232, 168], sponge * 0.65 + nFine * 0.35);
          h = sponge * 0.55;
          roughness = 0.8;
          clearcoat = 0.05;
        }
        normalStrength = 2.2;
      } else if (kind === 'donut') {
        // 甜甜圈纵切：顶部深巧克力镜面糖衣 -> 金黄焦香微脆壳 -> 内部雪白蓬松发酵圈芯
        const vNorm = y / size;
        if (dEdge < 9 && vNorm < 0.48) {
          rgb = lerpRGB([68, 32, 14], [116, 58, 24], dEdge / 9);
        } else if (dEdge < 11) {
          rgb = lerpRGB([188, 118, 38], [238, 192, 108], dEdge / 11);
        } else {
          const crumb = fbm2(x, y, 14, 929);
          rgb = lerpRGB([246, 224, 162], [254, 244, 204], crumb * 0.65 + nFine * 0.35);
          h = crumb * 0.55;
        }
        roughness = 0.76;
        clearcoat = 0.08;
        normalStrength = 2.2;
      } else if (kind === 'chocolate_cake') {
        // 巧克力蛋糕纵切：3 层深可可海绵胚 + 2 条丝滑黑巧甘纳许夹心条带
        const vNorm = y / size;
        const isGanache =
          dEdge < 9 || Math.abs(vNorm - 0.38) < 0.045 || Math.abs(vNorm - 0.66) < 0.045;
        if (isGanache) {
          rgb = lerpRGB([52, 22, 10], [88, 42, 18], nFine * 0.5);
          h = 0.65;
          roughness = 0.24;
          clearcoat = 0.68;
        } else {
          const cocoa = fbm2(x, y, 14, 937);
          rgb = lerpRGB([96, 48, 22], [134, 72, 34], cocoa * 0.65 + nFine * 0.35);
          h = cocoa * 0.5;
          roughness = 0.82;
          clearcoat = 0.05;
        }
        normalStrength = 2.2;
      } else if (kind === 'carrot_cake') {
        // 胡萝卜蛋糕纵切：顶部雪白奶酪糖霜 + 肉桂浅棕湿润蛋糕芯（后续叠加亮橙胡萝卜碎与核桃仁）
        const vNorm = y / size;
        if (vNorm < 0.26 || Math.abs(vNorm - 0.58) < 0.04) {
          rgb = lerpRGB([248, 242, 224], [255, 252, 242], nFine * 0.5);
          h = 0.6;
        } else {
          const spice = fbm2(x, y, 14, 941);
          rgb = lerpRGB([176, 104, 42], [212, 138, 66], spice * 0.65 + nFine * 0.35);
          h = spice * 0.55;
        }
        roughness = 0.78;
        clearcoat = 0.06;
        normalStrength = 2.3;
      } else if (kind === 'strawberry_cake') {
        // 草莓奶油蛋糕纵切：白奶油夹层 + 蓬松金黄戚风海绵 + 鲜红草莓切片带
        const vNorm = y / size;
        if (vNorm < 0.24 || Math.abs(vNorm - 0.52) < 0.07) {
          rgb = lerpRGB([250, 246, 238], [255, 253, 248], nFine * 0.45);
          h = 0.5;
        } else {
          const sponge = fbm2(x, y, 15, 947);
          rgb = lerpRGB([244, 212, 136], [253, 234, 174], sponge * 0.65 + nFine * 0.35);
          h = sponge * 0.55;
        }
        roughness = 0.72;
        clearcoat = 0.1;
        normalStrength = 2.1;
      } else if (kind === 'berry_tart') {
        // 树莓水果挞纵切：底与侧缘金黄酥脆饼干挞壳 + 中层香滑鹅黄蛋奶卡仕达 + 顶层红宝石树莓群
        const vNorm = y / size;
        if (vNorm < 0.48) {
          const berry = smoothNoise(x, y, 10, 953);
          rgb = lerpRGB([154, 14, 46], [224, 38, 76], berry * 0.72 + nFine * 0.28);
          h = berry * 1.1;
        } else if (dEdge < 15 || vNorm > 0.84) {
          const crust = fbm2(x, y, 12, 967);
          rgb = lerpRGB([188, 124, 42], [226, 168, 78], crust * 0.65 + nFine * 0.35);
          h = crust * 0.6;
        } else {
          const custard = fbm2(x, y, 22, 971);
          rgb = lerpRGB([248, 224, 144], [254, 238, 176], custard * 0.55 + nFine * 0.25);
          h = custard * 0.35;
        }
        roughness = 0.38;
        clearcoat = 0.44;
        normalStrength = 2.1;
      } else if (kind === 'burger_bun') {
        // 汉堡面包：沿真实圆顶轮廓的焦糖金黄薄烤皮 + 内部奶白温润发酵云朵面包心
        if (dEdge < 9) {
          rgb = lerpRGB([156, 88, 28], [218, 154, 72], dEdge / 9);
        } else if (dEdge < 16) {
          rgb = lerpRGB([224, 174, 102], [248, 236, 204], (dEdge - 9) / 7);
        } else {
          const crumb = fbm2(x, y, 16, 941);
          const micro = smoothNoise(x, y, 5, 953);
          rgb = lerpRGB([246, 233, 198], [254, 248, 228], crumb * 0.65 + micro * 0.35);
          h = crumb * 0.6 + micro * 0.4;
        }
        roughness = 0.84;
        clearcoat = 0.04;
        normalStrength = 2.1;
      } else {
        // 牛角包：沿真实轮廓的金褐酥脆表皮 + 内部层叠奶油金黄面团与蜂窝气孔
        if (dEdge < 10) {
          rgb = lerpRGB([142, 74, 18], [212, 134, 48], dEdge / 10);
        } else if (dEdge < 18) {
          rgb = lerpRGB([222, 152, 62], [248, 222, 146], (dEdge - 10) / 8);
        } else {
          rgb = lerpRGB([250, 228, 156], [240, 206, 118], nMed);
          const crumb = (nFine - 0.5) * 18;
          rgb = [rgb[0] + crumb, rgb[1] + crumb * 0.9, rgb[2] + crumb * 0.7];
        }
        roughness = 0.78;
        clearcoat = 0.06;
        normalStrength = 2.8;
      }

      data[pi] = Math.max(0, Math.min(255, Math.round(rgb[0])));
      data[pi + 1] = Math.max(0, Math.min(255, Math.round(rgb[1])));
      data[pi + 2] = Math.max(0, Math.min(255, Math.round(rgb[2])));
      data[pi + 3] = 255;
      hBuf[idx] = h;
    }
  }
  ctx.putImageData(img, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  // 叠加高精细节特征（苹果维管束/纵切籽、三文鱼骨刺、猕猴桃籽环、火龙果黑芝麻籽、香蕉退化籽、葡萄籽、蛋糕夹心与面包气孔）
  if (kind === 'apple' || kind === 'green_apple') {
    if (axisTag === 'y') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const vx = corePx + Math.cos(a) * maxD * 0.52;
        const vy = corePy + Math.sin(a) * maxD * 0.52;
        ctx.fillStyle = 'rgba(134, 162, 74, 0.55)';
        ctx.beginPath();
        ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 垂直纵切：两瓣心皮室中对称嵌着两颗油亮深棕水滴形苹果籽
      for (const [ox, oy, rot] of [[-14, 4, -0.22], [14, 4, 0.22]] as const) {
        ctx.fillStyle = '#4B230B';
        ctx.beginPath();
        ctx.ellipse(corePx + ox, corePy + oy, 6.2, 11.2, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.46)';
        ctx.beginPath();
        ctx.arc(corePx + ox - 2, corePy + oy - 3, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'kiwi') {
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + (i % 2) * 0.05;
      const rad = maxD * (0.34 + (i % 3) * 0.075);
      const sx = corePx + Math.cos(a) * rad;
      const sy = corePy + Math.sin(a) * rad;
      ctx.fillStyle = '#171311';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6.2, 3.2, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.arc(sx - 1.2, sy - 1.0, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'dragon_fruit') {
    // 190 颗均匀嵌于雪白果肉中的黑芝麻小籽（避开外缘玫红皮）
    for (let k = 0; k < 190; k++) {
      const a = k * 2.39996;
      const r = 8 + Math.sqrt(k) * (maxD * 0.068);
      const sx = Math.round(corePx + Math.cos(a) * r);
      const sy = Math.round(corePy + Math.sin(a) * r);
      if (sx < 18 || sx >= size - 18 || sy < 18 || sy >= size - 18) continue;
      if (field && field.distToEdge[sy * size + sx] < 24) continue;
      const rot = fastHash(k, 7, 613) * Math.PI;
      ctx.fillStyle = '#141218';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.4, 2.3, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(sx - 0.9, sy - 0.7, 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'tomato') {
    // 4 个籽腔内镶嵌晶莹浅黄番茄籽
    for (let q = 0; q < 4; q++) {
      const baseAng = q * (Math.PI / 2) + Math.PI / 4;
      for (let j = 0; j < 7; j++) {
        const a = baseAng + (j - 3) * 0.14;
        const r = maxD * (0.42 + (j % 2) * 0.15);
        const sx = corePx + Math.cos(a) * r;
        const sy = corePy + Math.sin(a) * r;
        ctx.fillStyle = '#F6DE88';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 5.2, 3.0, a, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.beginPath();
        ctx.arc(sx - 1.2, sy - 0.8, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'bell_pepper') {
    // 中心白色胎座周围密布小扁圆象牙白甜椒籽
    for (let k = 0; k < 36; k++) {
      const a = k * 2.39996;
      const r = 6 + Math.sqrt(k) * (maxD * 0.048);
      const sx = corePx + Math.cos(a) * r;
      const sy = corePy + Math.sin(a) * r;
      ctx.fillStyle = '#F5E7B2';
      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,148,78,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (kind === 'cucumber') {
    // 三瓣中心整齐排列淡白水润黄瓜籽
    for (let lobe = 0; lobe < 3; lobe++) {
      const baseAng = lobe * ((Math.PI * 2) / 3) + 0.3;
      for (let j = 0; j < 6; j++) {
        const a = baseAng + (j - 2.5) * 0.18;
        const r = maxD * (0.22 + (j % 2) * 0.14);
        const sx = corePx + Math.cos(a) * r;
        const sy = corePy + Math.sin(a) * r;
        ctx.fillStyle = 'rgba(252, 254, 240, 0.88)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 7.2, 3.6, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'eggplant') {
    // 细小浅褐色嫩茄籽分布于中内层果肉
    for (let k = 0; k < 44; k++) {
      const a = k * 2.39996;
      const r = 18 + Math.sqrt(k) * (maxD * 0.068);
      const sx = Math.round(corePx + Math.cos(a) * r);
      const sy = Math.round(corePy + Math.sin(a) * r);
      if (sx < 18 || sx >= size - 18 || sy < 18 || sy >= size - 18) continue;
      if (field && field.distToEdge[sy * size + sx] < 32) continue;
      ctx.fillStyle = 'rgba(164, 134, 84, 0.68)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 3.2, 2.0, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'pumpkin' || kind === 'butternut_squash') {
    // 中空瓜瓤内饱满扁椭圆形乳白南瓜籽
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + (k % 2) * 0.12;
      const r = maxD * (0.24 + (k % 3) * 0.1);
      const sx = corePx + Math.cos(a) * r;
      const sy = corePy + Math.sin(a) * r;
      ctx.fillStyle = '#F7F0D8';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 9.5, 5.2, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D4B678';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  } else if (kind === 'bitter_melon') {
    // 苦瓜中空雪白瓜瓤内整齐镶嵌淡红/米黄假种皮苦瓜籽
    for (let k = 0; k < 14; k++) {
      const t = (k / 13) * 2 - 1;
      const sx = Math.round(corePx + t * size * 0.34);
      const sy = Math.round(corePy + (k % 2 === 0 ? -1 : 1) * 9);
      if (sx < 24 || sx >= size - 24 || sy < 24 || sy >= size - 24) continue;
      if (field && field.distToEdge[sy * size + sx] < 24) continue;
      ctx.fillStyle = k % 3 === 0 ? '#D83B32' : '#EFE2B8';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 10.5, 5.6, (k % 2 === 0 ? 0.2 : -0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.arc(sx - 2.2, sy - 1.4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'zucchini') {
    // 西葫芦中轴嫩白柔润籽槽与成排扁薄小瓜籽
    for (let k = 0; k < 20; k++) {
      const t = (k / 19) * 2 - 1;
      const sx = Math.round(corePx + t * size * 0.36);
      const sy = Math.round(corePy + (k % 2 === 0 ? -8 : 8));
      if (sx < 20 || sx >= size - 20 || sy < 20 || sy >= size - 20) continue;
      if (field && field.distToEdge[sy * size + sx] < 18) continue;
      ctx.fillStyle = 'rgba(250, 252, 232, 0.9)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 7.2, 3.6, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'cheese') {
    // 干酪切面温润柔和的自然发酵小气孔（刻入负高度场营造真实立体阴影）
    for (let k = 0; k < 26; k++) {
      const a = k * 2.39996;
      const r = 14 + Math.sqrt(k) * (maxD * 0.11);
      const px = Math.round(corePx + Math.cos(a) * r);
      const py = Math.round(corePy + Math.sin(a) * r);
      if (px < 18 || px >= size - 18 || py < 18 || py >= size - 18) continue;
      if (field && field.distToEdge[py * size + px] < 22) continue;
      const rad = 3.5 + fastHash(k, 3, 991) * 7.5;
      const cg = ctx.createRadialGradient(px - rad * 0.2, py - rad * 0.2, 1, px, py, rad);
      cg.addColorStop(0, 'rgba(182, 134, 34, 0.62)');
      cg.addColorStop(0.75, 'rgba(218, 174, 58, 0.32)');
      cg.addColorStop(1, 'rgba(244, 212, 104, 0.0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      const rInt = Math.ceil(rad);
      for (let dy = -rInt; dy <= rInt; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= size) continue;
        for (let dx = -rInt; dx <= rInt; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= size) continue;
          const d = Math.hypot(dx, dy) / rad;
          if (d < 1) hBuf[ny * size + nx] -= (1 - d * d) * 1.9;
        }
      }
    }
  } else if (kind === 'pomegranate') {
    // 在真实截面的内部区域（dEdge > 24）密布饱满多边形红宝石石榴籽，并留出 5 条自然淡黄隔膜
    for (let k = 0; k < 170; k++) {
      const ang = k * 2.39996;
      const r = 14 + Math.sqrt(k) * (maxD * 0.068);
      const px = Math.round(corePx + Math.cos(ang) * r);
      const py = Math.round(corePy + Math.sin(ang) * r);
      if (px < 16 || px >= size - 16 || py < 16 || py >= size - 16) continue;
      if (field && field.distToEdge[py * size + px] < 24) continue;
      // 留出 5 条自然淡黄海绵隔膜通道
      const sector = Math.abs(Math.sin(ang * 2.5));
      if (sector < 0.14 && r > maxD * 0.18) continue;

      const rad = 11 + fastHash(k, 3, 409) * 5.5;
      const rg = ctx.createRadialGradient(px - rad * 0.28, py - rad * 0.28, 1.5, px, py, rad);
      rg.addColorStop(0, '#FF8090');
      rg.addColorStop(0.42, '#C80828');
      rg.addColorStop(0.82, '#7D0418');
      rg.addColorStop(1, '#4C020E');
      ctx.fillStyle = rg;
      ctx.beginPath();
      // 略带不规则压挤的饱满圆润多边形石榴晶粒
      for (let v = 0; v < 7; v++) {
        const va = (v / 7) * Math.PI * 2 + k;
        const vr = rad * (0.86 + fastHash(k * 7 + v, v, 421) * 0.22);
        const vx = px + Math.cos(va) * vr;
        const vy = py + Math.sin(va) * vr;
        if (v === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();

      // 饱满宝石水滴高光
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.ellipse(px - rad * 0.26, py - rad * 0.26, rad * 0.22, rad * 0.14, -0.6, 0, Math.PI * 2);
      ctx.fill();

      // 同步把每粒石榴籽的凸起写入法线高度场
      const rInt = Math.ceil(rad);
      for (let dy = -rInt; dy <= rInt; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= size) continue;
        for (let dx = -rInt; dx <= rInt; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= size) continue;
          const dist = Math.hypot(dx, dy);
          if (dist < rad) {
            const dome = Math.sqrt(1 - (dist / rad) * (dist / rad));
            hBuf[ny * size + nx] = Math.max(hBuf[ny * size + nx], dome * 2.2);
          }
        }
      }
    }
  } else if (kind === 'croissant' || kind === 'baguette') {
    // 真实法式牛角包 / 法棍面包大小交错的深邃发酵蜂窝气孔（同时刻入暗部投影与负高度场）
    const isBaguette = kind === 'baguette';
    for (let k = 0; k < (isBaguette ? 110 : 120); k++) {
      const a = k * 2.39996;
      const r = 10 + Math.sqrt(k) * (maxD * 0.088);
      const px = Math.round(corePx + Math.cos(a) * r);
      const py = Math.round(corePy + Math.sin(a) * r);
      if (px < 12 || px >= size - 12 || py < 12 || py >= size - 12) continue;
      if (field && field.distToEdge[py * size + px] < 20) continue;

      const rx = 5 + fastHash(k, 1, 931) * (isBaguette ? 16 : 14);
      const ry = 3.5 + fastHash(k, 2, 931) * (isBaguette ? 11 : 9);
      const rot = a + fastHash(k, 5, 931);

      const cg = ctx.createRadialGradient(px, py, 1, px, py, Math.max(rx, ry));
      cg.addColorStop(0, isBaguette ? 'rgba(154, 128, 86, 0.72)' : 'rgba(136, 86, 26, 0.72)');
      cg.addColorStop(0.65, isBaguette ? 'rgba(198, 178, 136, 0.42)' : 'rgba(182, 128, 46, 0.45)');
      cg.addColorStop(1, 'rgba(232, 214, 172, 0.0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      const rMax = Math.ceil(Math.max(rx, ry));
      for (let dy = -rMax; dy <= rMax; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= size) continue;
        for (let dx = -rMax; dx <= rMax; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= size) continue;
          const d = Math.hypot(dx / rx, dy / ry);
          if (d < 1) {
            hBuf[ny * size + nx] -= (1 - d * d) * 2.1;
          }
        }
      }
    }
  } else if (
    kind === 'burger_bun' ||
    kind === 'bagel' ||
    kind === 'brioche' ||
    kind === 'donut' ||
    kind === 'cupcake' ||
    kind === 'chocolate_cake' ||
    kind === 'strawberry_cake'
  ) {
    // 面包 / 蛋糕松软发酵细密气孔（大量小而匀的云朵微孔）
    const isBrioche = kind === 'brioche' || kind === 'cupcake' || kind === 'donut';
    const isDark = kind === 'chocolate_cake';
    for (let k = 0; k < 220; k++) {
      const a = k * 2.39996;
      const r = 6 + Math.sqrt(k) * (maxD * 0.068);
      const px = Math.round(corePx + Math.cos(a) * r);
      const py = Math.round(corePy + Math.sin(a) * r);
      if (px < 10 || px >= size - 10 || py < 10 || py >= size - 10) continue;
      if (field && field.distToEdge[py * size + px] < 16) continue;
      if ((kind === 'cupcake' || kind === 'strawberry_cake') && py < size * 0.36) continue;

      const rx = 2.2 + fastHash(k, 1, 967) * (isBrioche ? 6.0 : 5.0);
      const ry = 2.0 + fastHash(k, 2, 967) * (isBrioche ? 4.8 : 4.2);
      const rot = a + fastHash(k, 5, 967);

      const cg = ctx.createRadialGradient(px, py, 0.5, px, py, Math.max(rx, ry));
      cg.addColorStop(0, isDark ? 'rgba(42, 18, 8, 0.62)' : isBrioche ? 'rgba(186, 138, 48, 0.52)' : 'rgba(176, 138, 86, 0.54)');
      cg.addColorStop(0.7, isDark ? 'rgba(72, 34, 16, 0.28)' : 'rgba(218, 182, 118, 0.24)');
      cg.addColorStop(1, 'rgba(244, 228, 196, 0.0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();

      const rMax = Math.ceil(Math.max(rx, ry));
      for (let dy = -rMax; dy <= rMax; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= size) continue;
        for (let dx = -rMax; dx <= rMax; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= size) continue;
          const d = Math.hypot(dx / rx, dy / ry);
          if (d < 1) {
            hBuf[ny * size + nx] -= (1 - d * d) * 1.3;
          }
        }
      }
    }
    if (kind === 'strawberry_cake') {
      // 奶油夹层内鲜红切半草莓切片
      for (let i = 0; i < 4; i++) {
        const sx = size * (0.28 + i * 0.145);
        const sy = size * 0.52;
        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 22, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE4E6';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 10, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'carrot_cake') {
    // 胡萝卜蛋糕切面：亮橙胡萝卜细丝碎与烤香核桃碎粒
    for (let k = 0; k < 140; k++) {
      const a = k * 2.39996;
      const r = 10 + Math.sqrt(k) * (maxD * 0.072);
      const px = Math.round(corePx + Math.cos(a) * r);
      const py = Math.round(corePy + Math.sin(a) * r);
      if (px < 14 || px >= size - 14 || py < size * 0.28 || py >= size - 14) continue;
      if (field && field.distToEdge[py * size + px] < 16) continue;
      ctx.fillStyle = k % 3 === 0 ? '#92400E' : '#F97316';
      ctx.beginPath();
      ctx.ellipse(px, py, k % 3 === 0 ? 5.2 : 8.5, k % 3 === 0 ? 4.2 : 2.6, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'salmon') {
    // 三文鱼矢状面：白色分节脊柱骨刺（向背腹展开的精细鱼肋刺）与鲜红鳃丝细线
    ctx.strokeStyle = 'rgba(252, 250, 242, 0.92)';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 16; i++) {
      const sx = size * (0.24 + i * 0.041);
      const sy = size * 0.42;
      const ribLen = 28 + Math.sin((i / 15) * Math.PI) * 34;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 12, sy - ribLen * 0.58);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 14, sy + ribLen * 0.72);
      ctx.stroke();
    }
  } else if (kind === 'banana') {
    // 单子叶三心皮香蕉中央微小深褐退化胚珠小点（解释为何栽培香蕉无硬核）
    for (let i = 0; i < 9; i++) {
      const a = (i / 3) * ((Math.PI * 2) / 3) + 0.35;
      const rad = maxD * (0.14 + (i % 3) * 0.085);
      const sx = corePx + Math.cos(a) * rad;
      const sy = corePy + Math.sin(a) * rad;
      ctx.fillStyle = 'rgba(92, 62, 28, 0.62)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'grape') {
    // 真浆果紫葡萄中心两颗晶亮深棕水滴葡萄籽
    for (const [ox, oy, rot] of [[-12, 3, -0.22], [12, -2, 0.2]] as const) {
      ctx.fillStyle = '#5C3418';
      ctx.beginPath();
      ctx.ellipse(corePx + ox, corePy + oy, 6.5, 11.5, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.arc(corePx + ox - 2, corePy + oy - 3, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'pear') {
    // 雪梨正中两颗深棕水滴形梨籽与淡褐果室轮廓
    const seedOffsets = [
      [-14, 4, -0.18],
      [14, 4, 0.18],
    ];
    for (const [ox, oy, rot] of seedOffsets) {
      ctx.fillStyle = '#4B2810';
      ctx.beginPath();
      ctx.ellipse(corePx + ox, corePy + oy, 6.5, 11.5, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath();
      ctx.arc(corePx + ox - 2, corePy + oy - 3, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 8;

  const alphaMap = new THREE.CanvasTexture(alphaC);
  alphaMap.anisotropy = 4;

  const normal = heightToNormal(hBuf, size, normalStrength);

  // 将最厚实中心换算回世界切平面坐标 (coreU, coreV)
  const coreU = slice ? slice.minU + (corePx / (size - 1)) * slice.widthU : 0;
  const coreV = slice
    ? slice.axis === 'y'
      ? slice.minV + (corePy / (size - 1)) * slice.heightV
      : slice.maxV - (corePy / (size - 1)) * slice.heightV
    : 0;
  const coreRadiusWorld = slice
    ? (maxD / (size - 1)) * Math.min(slice.widthU, slice.heightV)
    : 0.45;

  const result: CutFacePBR = {
    albedo,
    normal,
    alphaMap,
    roughness,
    clearcoat,
    coreU,
    coreV,
    coreRadiusWorld,
  };
  cache.set(cacheKey, result);
  return result;
}

/**
 * 真实有机木质果核 PBR（牛油果木质纤维核 / 荔枝温润深棕核 / 水蜜桃凹凸深沟木质桃核 / 芒果扁纤维木核），彻底告别反光塑料球感！
 */
export function createOrganicPitPBR(kind: 'avocado' | 'lychee' | 'peach' | 'mango'): OrganicPitPBR {
  const hit = pitCache.get(kind);
  if (hit) return hit;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const hBuf = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const pi = idx * 4;
      // 纵向植物纤维 + 微妙斑驳有机种皮纹理
      const streak = smoothNoise(x * 2.8, y * 0.5, 10, kind === 'avocado' ? 701 : kind === 'peach' ? 743 : kind === 'mango' ? 769 : 733);
      const blotch = fbm2(x, y, 28, kind === 'avocado' ? 719 : kind === 'peach' ? 757 : kind === 'mango' ? 773 : 751);
      const fine = fbm2(x, y, 6, 761);
      let h = streak * 0.5 + blotch * 0.3 + fine * 0.2;

      if (kind === 'peach') {
        // 真实水蜜桃核：深邃蜿蜒凹凸沟壑 + 赤褐木质色
        const furrow = Math.sin(x * 0.22 + blotch * 7.5) * Math.cos(y * 0.14 + streak * 4.2);
        const ridge = furrow > -0.15 ? 1 : 0.15;
        h = ridge * 1.45 + fine * 0.35;
        const r = 92 + ridge * 64 + blotch * 22;
        const g = 34 + ridge * 32 + blotch * 14;
        const b = 22 + ridge * 18 + blotch * 10;
        img.data[pi] = Math.max(0, Math.min(255, Math.round(r)));
        img.data[pi + 1] = Math.max(0, Math.min(255, Math.round(g)));
        img.data[pi + 2] = Math.max(0, Math.min(255, Math.round(b)));
      } else if (kind === 'mango') {
        // 真实芒果核：浅米黄带密集纵向粗糙植物毛纤维的扁肾形木质内果皮
        const fiber = smoothNoise(x * 3.6, y * 0.35, 8, 787);
        h = fiber * 1.15 + fine * 0.35;
        const r = 212 + fiber * 30 + (blotch - 0.5) * 20;
        const g = 184 + fiber * 28 + (blotch - 0.5) * 18;
        const b = 122 + fiber * 24 + (blotch - 0.5) * 16;
        img.data[pi] = Math.max(0, Math.min(255, Math.round(r)));
        img.data[pi + 1] = Math.max(0, Math.min(255, Math.round(g)));
        img.data[pi + 2] = Math.max(0, Math.min(255, Math.round(b)));
      } else if (kind === 'avocado') {
        // 真实牛油果核：温润哑光浅棕到赤褐木质纤维种皮
        const r = 122 + blotch * 44 + (streak - 0.5) * 28;
        const g = 74 + blotch * 28 + (streak - 0.5) * 20;
        const b = 42 + blotch * 18 + (streak - 0.5) * 14;
        img.data[pi] = Math.max(0, Math.min(255, Math.round(r)));
        img.data[pi + 1] = Math.max(0, Math.min(255, Math.round(g)));
        img.data[pi + 2] = Math.max(0, Math.min(255, Math.round(b)));
      } else {
        // 真实荔枝核：深红栗棕微泽光滑种皮
        const r = 74 + blotch * 34 + (streak - 0.5) * 16;
        const g = 32 + blotch * 16 + (streak - 0.5) * 10;
        const b = 18 + blotch * 10 + (streak - 0.5) * 8;
        img.data[pi] = Math.max(0, Math.min(255, Math.round(r)));
        img.data[pi + 1] = Math.max(0, Math.min(255, Math.round(g)));
        img.data[pi + 2] = Math.max(0, Math.min(255, Math.round(b)));
      }
      hBuf[idx] = h;
      img.data[pi + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;

  const normal = heightToNormal(hBuf, size, kind === 'peach' ? 3.2 : kind === 'mango' ? 2.8 : kind === 'avocado' ? 2.4 : 1.1);
  const res: OrganicPitPBR = {
    albedo,
    normal,
    roughness: kind === 'peach' || kind === 'mango' ? 0.78 : kind === 'avocado' ? 0.68 : 0.24,
    clearcoat: kind === 'peach' || kind === 'mango' ? 0.08 : kind === 'avocado' ? 0.14 : 0.72,
  };
  pitCache.set(kind, res);
  return res;
}
