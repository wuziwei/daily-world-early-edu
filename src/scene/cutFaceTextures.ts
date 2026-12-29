import * as THREE from 'three';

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
  | 'croissant';

export interface CutFacePBR {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: number;
  clearcoat: number;
}

const cache = new Map<CutFaceKind, CutFacePBR>();

function fastHash(x: number, y: number, s: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function heightToNormal(h: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x: number, y: number) => h[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1))) * strength;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))) * strength;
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
 * 512px 微距摄影级真实内部剖面 PBR（含真实纤维/汁胞/同心圆/蜂窝气孔漫反射与切线法线）
 * 彻底告别扁平贴纸感，与真实棚拍照片扫描外壳无缝衔接
 */
export function getHighResCutFacePBR(kind: CutFaceKind): CutFacePBR {
  const hit = cache.get(kind);
  if (hit) return hit;

  const size = 512;
  const half = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const hBuf = new Float32Array(size * size);

  // 基础像素微纤维与细胞湿润纹理
  const addFleshGrain = (seed: number, amp = 0.08, radialBias = 0.35) => {
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x - half) / half;
        const dy = (y - half) / half;
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const ray = Math.sin(ang * 36 + r * 6) * 0.5 + 0.5;
        const n = fastHash(x >> 1, y >> 1, seed) * 0.65 + fastHash(x, y, seed + 17) * 0.35;
        const micro = n * (1 - radialBias) + ray * radialBias;
        hBuf[y * size + x] += micro * 0.55;
        const delta = (micro - 0.5) * 255 * amp;
        const i = (y * size + x) * 4;
        d[i] = Math.max(0, Math.min(255, Math.round(d[i] + delta)));
        d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] + delta * 0.92)));
        d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] + delta * 0.78)));
      }
    }
    ctx.putImageData(img, 0, 0);
  };

  let roughness = 0.24;
  let clearcoat = 0.72;
  let normalStrength = 1.6;

  if (kind === 'apple') {
    const g = ctx.createRadialGradient(half, half, 14, half, half, half);
    g.addColorStop(0, '#E9D69B');
    g.addColorStop(0.24, '#F5ECCB');
    g.addColorStop(0.56, '#FAF6E3');
    g.addColorStop(0.88, '#F6EFC9');
    g.addColorStop(0.95, '#D7A36B');
    g.addColorStop(0.975, '#B82520');
    g.addColorStop(1, '#8C1714');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(101, 0.065, 0.32);

    // 真实苹果横切面 10 束淡淡青绿维管束环与细胞放射细纹
    ctx.strokeStyle = 'rgba(154, 178, 92, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.46, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.fillStyle = 'rgba(128, 156, 68, 0.58)';
      ctx.beginPath();
      ctx.arc(half + Math.cos(a) * half * 0.46, half + Math.sin(a) * half * 0.46, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 柔和真实的五角星革质果室（带深浅内阴影层次）
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? half * 0.31 : half * 0.115;
      const px = half + Math.cos(a) * rad;
      const py = half + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const coreGrad = ctx.createRadialGradient(half, half, 4, half, half, half * 0.31);
    coreGrad.addColorStop(0, '#B99252');
    coreGrad.addColorStop(0.55, '#DFC486');
    coreGrad.addColorStop(1, '#C5A260');
    ctx.fillStyle = coreGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(138, 102, 46, 0.72)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // 五角星果室深度刻入高度场形成真实微凹阴影
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x - half) / half;
        const dy = (y - half) / half;
        const r = Math.hypot(dx, dy);
        if (r < 0.32) {
          const ang = Math.atan2(dy, dx) + Math.PI / 2;
          const star = 0.16 + 0.14 * Math.pow(Math.cos(ang * 2.5), 2);
          if (r < star) hBuf[y * size + x] -= (star - r) * 3.8;
        }
      }
    }
    roughness = 0.2;
    clearcoat = 0.82;
    normalStrength = 2.0;
  } else if (kind === 'avocado') {
    const g = ctx.createRadialGradient(half, half + 28, 22, half, half, half);
    g.addColorStop(0, '#EAEF9E');
    g.addColorStop(0.45, '#DAE77E');
    g.addColorStop(0.76, '#A8CA48');
    g.addColorStop(0.9, '#5A8D28');
    g.addColorStop(0.96, '#2D471B');
    g.addColorStop(1, '#1A2B11');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(202, 0.055, 0.12);
    // 中心果核圆窝柔和投影
    const pitShadow = ctx.createRadialGradient(half, half + 38, 28, half, half + 38, 108);
    pitShadow.addColorStop(0, 'rgba(92, 62, 26, 0.65)');
    pitShadow.addColorStop(0.72, 'rgba(128, 92, 38, 0.35)');
    pitShadow.addColorStop(1, 'rgba(128, 92, 38, 0)');
    ctx.fillStyle = pitShadow;
    ctx.beginPath();
    ctx.arc(half, half + 38, 108, 0, Math.PI * 2);
    ctx.fill();
    roughness = 0.36;
    clearcoat = 0.45;
  } else if (kind === 'kiwi') {
    const g = ctx.createRadialGradient(half, half, 12, half, half, half);
    g.addColorStop(0, '#F6F7DE');
    g.addColorStop(0.22, '#E2F0A8');
    g.addColorStop(0.38, '#7AC229');
    g.addColorStop(0.84, '#4F9A18');
    g.addColorStop(0.94, '#704B28');
    g.addColorStop(1, '#4C3016');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(303, 0.08, 0.55);

    ctx.strokeStyle = 'rgba(248, 252, 222, 0.52)';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(half + Math.cos(a) * 28, half + Math.sin(a) * 28);
      ctx.lineTo(half + Math.cos(a) * 214, half + Math.sin(a) * 214);
      ctx.stroke();
    }
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2 + (i % 2) * 0.06;
      const rad = 84 + (i % 3) * 18;
      const sx = half + Math.cos(a) * rad;
      const sy = half + Math.sin(a) * rad;
      ctx.fillStyle = '#181412';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6.8, 3.6, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(sx - 1.5, sy - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    roughness = 0.14;
    clearcoat = 0.92;
    normalStrength = 2.2;
  } else if (kind === 'pomegranate') {
    const g = ctx.createRadialGradient(half, half, 16, half, half, half);
    g.addColorStop(0, '#F4DFB4');
    g.addColorStop(0.84, '#EED3A1');
    g.addColorStop(0.93, '#BF1F2B');
    g.addColorStop(1, '#84121B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(404, 0.08, 0.15);

    for (let k = 0; k < 92; k++) {
      const ang = k * 2.39996;
      const r = 24 + Math.sqrt(k) * 20.5;
      if (r > 205) continue;
      // 留出 5 条自然淡黄海绵隔膜通道
      const sector = Math.abs(Math.sin(ang * 2.5));
      if (sector < 0.16 && r > 42) continue;
      const x = half + Math.cos(ang) * r;
      const y = half + Math.sin(ang) * r;
      const rg = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, 15);
      rg.addColorStop(0, '#FF7A88');
      rg.addColorStop(0.45, '#CE0C2B');
      rg.addColorStop(1, '#6C0416');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.beginPath();
      ctx.arc(x - 4, y - 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    roughness = 0.16;
    clearcoat = 0.9;
    normalStrength = 2.4;
  } else if (kind === 'lemon' || kind === 'lime') {
    const isLime = kind === 'lime';
    const g = ctx.createRadialGradient(half, half, 10, half, half, half);
    g.addColorStop(0, '#FFFDF2');
    g.addColorStop(0.14, isLime ? '#ECFCCB' : '#FEF9C3');
    g.addColorStop(0.84, isLime ? '#84CC16' : '#FACC15');
    g.addColorStop(0.92, '#FFFDF5');
    g.addColorStop(1, isLime ? '#3F6212' : '#CA8A04');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(isLime ? 506 : 505, 0.1, 0.65);

    ctx.strokeStyle = 'rgba(255, 253, 240, 0.92)';
    ctx.lineWidth = 7;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.lineTo(half + Math.cos(a) * 230, half + Math.sin(a) * 230);
      ctx.stroke();
    }
    roughness = 0.14;
    clearcoat = 0.94;
    normalStrength = 2.1;
  } else if (kind === 'pear') {
    const g = ctx.createRadialGradient(half, half, 12, half, half, half);
    g.addColorStop(0, '#E8DCAC');
    g.addColorStop(0.28, '#FAF7E8');
    g.addColorStop(0.89, '#FDFBF0');
    g.addColorStop(0.96, '#C89E4A');
    g.addColorStop(1, '#9E772C');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // 亚洲雪梨标志性细微沙脆石细胞颗粒
    addFleshGrain(606, 0.085, 0.25);
    roughness = 0.22;
    clearcoat = 0.85;
  } else if (kind === 'lychee') {
    const g = ctx.createRadialGradient(half, half, 16, half, half, half);
    g.addColorStop(0, '#4E2414');
    g.addColorStop(0.32, '#6E361E');
    g.addColorStop(0.36, '#F4F7FA');
    g.addColorStop(0.84, '#E8EFF5');
    g.addColorStop(0.93, '#F1D4C8');
    g.addColorStop(1, '#A62328');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(707, 0.045, 0.2);
    roughness = 0.12;
    clearcoat = 0.96;
  } else if (kind === 'onion') {
    // 洋葱最震撼的层层紫白湿润同心圆鳞叶！
    ctx.fillStyle = '#F6F3EB';
    ctx.fillRect(0, 0, size, size);
    for (let r = 246; r >= 14; r -= 21) {
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.fillStyle = r > 224 ? '#C28A42' : r % 42 === 0 ? '#FAF7EE' : '#F0ECDC';
      ctx.fill();
      ctx.lineWidth = r > 224 ? 6 : 3.2;
      ctx.strokeStyle = r > 224 ? '#8A561E' : 'rgba(182, 164, 134, 0.72)';
      ctx.stroke();
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dist = Math.hypot(x - half, y - half);
        hBuf[y * size + x] = Math.sin(dist * 0.3) * 0.65;
      }
    }
    addFleshGrain(808, 0.05, 0.2);
    roughness = 0.16;
    clearcoat = 0.9;
    normalStrength = 2.6;
  } else if (kind === 'sweet_potato') {
    const g = ctx.createRadialGradient(half, half, 14, half, half, half);
    g.addColorStop(0, '#F59E0B');
    g.addColorStop(0.65, '#FBBF24');
    g.addColorStop(0.88, '#FDE68A');
    g.addColorStop(0.95, '#9F2B3F');
    g.addColorStop(1, '#701A29');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(909, 0.09, 0.2);
    roughness = 0.42;
    clearcoat = 0.35;
  } else if (kind === 'ginger') {
    const g = ctx.createRadialGradient(half, half, 10, half, half, half);
    g.addColorStop(0, '#F5DE7A');
    g.addColorStop(0.72, '#F7E79C');
    g.addColorStop(0.9, '#E2C97D');
    g.addColorStop(0.96, '#B59261');
    g.addColorStop(1, '#8C6B3F');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(919, 0.11, 0.4);
    roughness = 0.38;
    clearcoat = 0.45;
  } else {
    // 牛角包蓬松金黄千层起酥蜂窝气孔切面
    const g = ctx.createRadialGradient(half, half, 12, half, half, half);
    g.addColorStop(0, '#FBE5A2');
    g.addColorStop(0.84, '#F5D47A');
    g.addColorStop(0.94, '#C67B28');
    g.addColorStop(1, '#8D4E13');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    addFleshGrain(929, 0.1, 0.1);
    for (let k = 0; k < 85; k++) {
      const a = k * 2.399;
      const r = 18 + Math.sqrt(k) * 21;
      if (r > 205) continue;
      const x = half + Math.cos(a) * r;
      const y = half + Math.sin(a) * r;
      const rx = 6 + fastHash(k, 1, 931) * 14;
      const ry = 4 + fastHash(k, 2, 931) * 9;
      ctx.fillStyle = 'rgba(176, 124, 42, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
      ctx.fill();
    }
    roughness = 0.78;
    clearcoat = 0.08;
    normalStrength = 2.8;
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 8;
  const normal = heightToNormal(hBuf, size, normalStrength);

  const result: CutFacePBR = { albedo, normal, roughness, clearcoat };
  cache.set(kind, result);
  return result;
}
