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
  | 'burger_bun';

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
const pitCache = new Map<'avocado' | 'lychee', OrganicPitPBR>();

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
 * - 同步输出精确轮廓 Alpha 遮罩，配合 WebGL Stencil Buffer 实现 100% 像素级零穿帮封口
 */
export function getContourAwareCutFacePBR(
  kind: CutFaceKind,
  slice: ExactSliceData | null,
  variant: 'A' | 'B' = 'B'
): CutFacePBR {
  const cacheKey = `${kind}:${variant}:${slice ? `${slice.segments.length}:${slice.widthU.toFixed(3)}` : 'fallback'}`;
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

      if (kind === 'apple') {
        const ray = Math.sin(ang * 42 + nMed * 2.5) * 0.5 + 0.5;
        if (dEdge < 6) {
          rgb = lerpRGB([148, 24, 20], [214, 165, 110], dEdge / 6);
        } else if (dEdge < 16) {
          rgb = lerpRGB([236, 224, 178], [249, 245, 224], (dEdge - 6) / 10);
        } else {
          rgb = lerpRGB([249, 245, 224], [238, 226, 178], Math.max(0, 1 - rCore * 1.4));
        }
        const grain = (nFine * 0.65 + ray * 0.35 - 0.5) * 14;
        rgb = [rgb[0] + grain, rgb[1] + grain * 0.95, rgb[2] + grain * 0.8];
        h = nFine * 0.45 + ray * 0.2;
        // 五角星果室深度刻入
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
        roughness = 0.19;
        clearcoat = 0.84;
        normalStrength = 2.0;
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
        // 沿真实外轮廓逐层向内缩进的湿润同心圆鳞叶环！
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

  // 叠加高精细节特征（苹果维管束、猕猴桃黑芝麻籽环、石榴密布红宝石晶粒、牛角包立体蜂窝气孔）
  if (kind === 'apple') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const vx = corePx + Math.cos(a) * maxD * 0.52;
      const vy = corePy + Math.sin(a) * maxD * 0.52;
      ctx.fillStyle = 'rgba(134, 162, 74, 0.55)';
      ctx.beginPath();
      ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
      ctx.fill();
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
  } else if (kind === 'croissant') {
    // 真实法式牛角包大小交错的深邃蜂窝气孔（同时刻入暗部投影与负高度场）
    for (let k = 0; k < 120; k++) {
      const a = k * 2.39996;
      const r = 10 + Math.sqrt(k) * (maxD * 0.088);
      const px = Math.round(corePx + Math.cos(a) * r);
      const py = Math.round(corePy + Math.sin(a) * r);
      if (px < 12 || px >= size - 12 || py < 12 || py >= size - 12) continue;
      if (field && field.distToEdge[py * size + px] < 20) continue;

      const rx = 5 + fastHash(k, 1, 931) * 14;
      const ry = 3.5 + fastHash(k, 2, 931) * 9;
      const rot = a + fastHash(k, 5, 931);

      const cg = ctx.createRadialGradient(px, py, 1, px, py, Math.max(rx, ry));
      cg.addColorStop(0, 'rgba(136, 86, 26, 0.72)');
      cg.addColorStop(0.65, 'rgba(182, 128, 46, 0.45)');
      cg.addColorStop(1, 'rgba(220, 174, 88, 0.0)');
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
  } else if (kind === 'burger_bun') {
    // 汉堡面包细密松软发酵气孔（大量小而匀的云朵微孔 + 少量大气泡）
    for (let k = 0; k < 240; k++) {
      const a = k * 2.39996;
      const r = 6 + Math.sqrt(k) * (maxD * 0.068);
      const px = Math.round(corePx + Math.cos(a) * r);
      const py = Math.round(corePy + Math.sin(a) * r);
      if (px < 10 || px >= size - 10 || py < 10 || py >= size - 10) continue;
      if (field && field.distToEdge[py * size + px] < 16) continue;

      const rx = 2.2 + fastHash(k, 1, 967) * 5.8;
      const ry = 2.0 + fastHash(k, 2, 967) * 4.8;
      const rot = a + fastHash(k, 5, 967);

      const cg = ctx.createRadialGradient(px, py, 0.5, px, py, Math.max(rx, ry));
      cg.addColorStop(0, 'rgba(176, 138, 86, 0.58)');
      cg.addColorStop(0.7, 'rgba(210, 178, 126, 0.28)');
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
            hBuf[ny * size + nx] -= (1 - d * d) * 1.4;
          }
        }
      }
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
    ? slice.axis === 'x'
      ? slice.maxV - (corePy / (size - 1)) * slice.heightV
      : slice.minV + (corePy / (size - 1)) * slice.heightV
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
 * 真实有机木质果核 PBR（牛油果木质纤维核 / 荔枝温润深棕核），彻底告别反光塑料球感！
 */
export function createOrganicPitPBR(kind: 'avocado' | 'lychee'): OrganicPitPBR {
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
      const streak = smoothNoise(x * 2.8, y * 0.5, 10, kind === 'avocado' ? 701 : 733);
      const blotch = fbm2(x, y, 28, kind === 'avocado' ? 719 : 751);
      const fine = fbm2(x, y, 6, 761);
      const h = streak * 0.5 + blotch * 0.3 + fine * 0.2;
      hBuf[idx] = h;

      if (kind === 'avocado') {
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
      img.data[pi + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;

  const normal = heightToNormal(hBuf, size, kind === 'avocado' ? 2.4 : 1.1);
  const res: OrganicPitPBR = {
    albedo,
    normal,
    roughness: kind === 'avocado' ? 0.68 : 0.24,
    clearcoat: kind === 'avocado' ? 0.14 : 0.72,
  };
  pitCache.set(kind, res);
  return res;
}
