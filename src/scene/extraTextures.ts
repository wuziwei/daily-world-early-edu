import * as THREE from 'three';

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul((x * 1024) | 0, 374761393) + Math.imul((y * 1024) | 0, 668265263) + Math.imul((seed * 1024) | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, y: number, px: number, py: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px;
  const x1 = (x0 + 1) % px;
  const y0 = ((yi % py) + py) % py;
  const y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(u: number, v: number, fx: number, fy: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let cx = fx;
  let cy = fy;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(u * cx, v * cy, cx, cy, seed + i * 23.1);
    norm += amp;
    amp *= 0.5;
    cx *= 2;
    cy *= 2;
  }
  return sum / norm;
}

function toNormalMap(height: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const at = (x: number, y: number) => height[Math.max(0, Math.min(size - 1, y)) * size + (((x % size) + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1))) * strength;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * size + x) * 4;
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** 真实橘皮 PBR（数千油胞凹点法线 + 鲜亮自然蜜橘渐变 + 白色海绵中果皮，带单例缓存） */
let cachedOrangeTex: ReturnType<typeof buildOrangeTextures> | null = null;
export function createOrangeTextures() {
  if (!cachedOrangeTex) cachedOrangeTex = buildOrangeTextures();
  return cachedOrangeTex;
}
function buildOrangeTextures() {
  const size = 256;
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // 真实蜜橘顶部果蒂处常带一丝自然青黄过渡，腰部与底部为饱满红橘橙
    const stemGreen = Math.max(0, 1 - v * 6.5);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbm(u, v, 4, 4, 3, 19);
      const micro = fbm(u, v, 24, 24, 2, 57);
      height[y * size + x] = macro * 0.32 + micro * 0.68;
      const i = (y * size + x) * 4;
      const shift = (macro - 0.5) * 26 + (micro - 0.5) * 14;
      const baseR = 236 * (1 - stemGreen * 0.32) + 148 * (stemGreen * 0.32);
      const baseG = 114 * (1 - stemGreen * 0.35) + 168 * (stemGreen * 0.35);
      const baseB = 14 * (1 - stemGreen * 0.25) + 34 * (stemGreen * 0.25);
      img.data[i] = Math.max(0, Math.min(255, Math.round(baseR + shift * 0.55)));
      img.data[i + 1] = Math.max(0, Math.min(255, Math.round(baseG + shift * 1.05)));
      img.data[i + 2] = Math.max(0, Math.min(255, Math.round(baseB + shift * 0.45)));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // 1400 个柑橘标志性下凹油胞毛孔
  for (let k = 0; k < 1400; k++) {
    const px = Math.floor(hash2(k, 2.3, 105) * size);
    const py = Math.floor(hash2(k, 8.7, 105) * size);
    const rad = 1.2 + hash2(k, 13.1, 105) * 1.5;
    const rInt = Math.ceil(rad + 1);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const d = Math.hypot(dx, dy);
        if (d < rad) {
          const sx = ((px + dx) % size + size) % size;
          const sy = Math.max(0, Math.min(size - 1, py + dy));
          const f = 1 - d / rad;
          height[sy * size + sx] -= 0.58 * f * f;
        }
      }
    }
    ctx.fillStyle = 'rgba(194, 72, 10, 0.24)';
    ctx.beginPath();
    ctx.arc(px, py, rad * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  const peelAlbedo = new THREE.CanvasTexture(albedoC);
  peelAlbedo.colorSpace = THREE.SRGBColorSpace;
  peelAlbedo.wrapS = THREE.RepeatWrapping;
  peelAlbedo.anisotropy = 8;
  const peelNormal = toNormalMap(height, size, 2.7);

  // 橘皮内侧白色海绵中果皮
  const innerSize = 192;
  const innerC = document.createElement('canvas');
  innerC.width = innerSize;
  innerC.height = innerSize;
  const iCtx = innerC.getContext('2d')!;
  const iImg = iCtx.createImageData(innerSize, innerSize);
  const iH = new Float32Array(innerSize * innerSize);
  for (let y = 0; y < innerSize; y++) {
    for (let x = 0; x < innerSize; x++) {
      const n = fbm(x / innerSize, y / innerSize, 16, 16, 3, 223);
      iH[y * innerSize + x] = n;
      const i = (y * innerSize + x) * 4;
      const t = Math.round(244 + (n - 0.5) * 18);
      iImg.data[i] = Math.min(255, t);
      iImg.data[i + 1] = Math.min(255, t - 5);
      iImg.data[i + 2] = Math.min(255, t - 16);
      iImg.data[i + 3] = 255;
    }
  }
  iCtx.putImageData(iImg, 0, 0);
  const innerAlbedo = new THREE.CanvasTexture(innerC);
  innerAlbedo.colorSpace = THREE.SRGBColorSpace;
  const innerNormal = toNormalMap(iH, innerSize, 2.2);

  // 真实橘子果瓣贴图：透亮饱满的橙色汁胞底纹 + 半透明乳白色网状橘络纤维脉络
  const segSize = 256;
  const segC = document.createElement('canvas');
  segC.width = segSize;
  segC.height = segSize;
  const sCtx = segC.getContext('2d')!;
  const sImg = sCtx.createImageData(segSize, segSize);
  const segH = new Float32Array(segSize * segSize);

  for (let y = 0; y < segSize; y++) {
    const v = y / segSize;
    for (let x = 0; x < segSize; x++) {
      const u = x / segSize;
      // 细密纺锤形汁胞颗粒纹
      const cell = fbm(u, v, 18, 28, 2, 317);
      const gloss = fbm(u, v, 6, 8, 2, 349);
      // 边缘泛起薄薄白膜（橘瓣天然的半透明白囊衣质感）
      const edgeMembrane = Math.pow(Math.abs(u - 0.5) * 2, 2.4) * 0.45;
      segH[y * segSize + x] = cell * 0.7 + gloss * 0.3;
      const idx = (y * segSize + x) * 4;
      const r = Math.round((248 + (cell - 0.5) * 22) * (1 - edgeMembrane) + 252 * edgeMembrane);
      const g = Math.round((142 + (cell - 0.5) * 32) * (1 - edgeMembrane) + 244 * edgeMembrane);
      const b = Math.round((22 + (cell - 0.5) * 18) * (1 - edgeMembrane) + 228 * edgeMembrane);
      sImg.data[idx] = Math.max(0, Math.min(255, r));
      sImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      sImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      sImg.data[idx + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);

  // 在橘瓣表面绘制自然纤细的分叉白色橘络脉络（非塑料粗管！）
  sCtx.strokeStyle = 'rgba(255, 251, 240, 0.56)';
  for (let i = 0; i < 16; i++) {
    let cx = hash2(i, 1.3, 411) * segSize;
    let cy = 0;
    sCtx.lineWidth = 0.8 + hash2(i, 2.9, 411) * 1.4;
    sCtx.beginPath();
    sCtx.moveTo(cx, cy);
    for (let step = 1; step <= 14; step++) {
      cy = (step / 14) * segSize;
      cx += (hash2(i * 7 + step, step, 431) - 0.5) * 16;
      sCtx.lineTo(cx, cy);
    }
    sCtx.stroke();
  }

  const segmentAlbedo = new THREE.CanvasTexture(segC);
  segmentAlbedo.colorSpace = THREE.SRGBColorSpace;
  segmentAlbedo.wrapS = THREE.RepeatWrapping;
  segmentAlbedo.anisotropy = 8;
  const segmentNormal = toNormalMap(segH, segSize, 1.65);

  return {
    peelAlbedo,
    peelNormal,
    innerAlbedo,
    innerNormal,
    segmentAlbedo,
    segmentNormal,
    dispose: () => {
      peelAlbedo.dispose();
      peelNormal.dispose();
      innerAlbedo.dispose();
      innerNormal.dispose();
      segmentAlbedo.dispose();
      segmentNormal.dispose();
    },
  };
}

/** 真实核桃木质沟壑外壳 + 脑回核桃仁 PBR（带单例缓存） */
let cachedWalnutTex: ReturnType<typeof buildWalnutTextures> | null = null;
export function createWalnutTextures() {
  if (!cachedWalnutTex) cachedWalnutTex = buildWalnutTextures();
  return cachedWalnutTex;
}
function buildWalnutTextures() {
  const size = 256;
  const shellC = document.createElement('canvas');
  shellC.width = size;
  shellC.height = size;
  const sCtx = shellC.getContext('2d')!;
  const sImg = sCtx.createImageData(size, size);
  const sH = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // 脊状扭曲噪声模拟核桃壳标志性木质深沟壑
      const warpX = fbm(u, v, 5, 5, 3, 31) * 0.25;
      const warpY = fbm(u, v, 5, 5, 3, 73) * 0.25;
      const ridgeRaw = fbm(u + warpX, v + warpY, 9, 7, 3, 149);
      const ridge = 1 - Math.abs(ridgeRaw * 2 - 1);
      const pit = fbm(u, v, 24, 24, 2, 211);
      const h = ridge * ridge * 0.72 + pit * 0.28;
      sH[y * size + x] = h;

      const idx = (y * size + x) * 4;
      // 凸脊浅棕温暖，凹沟深褐有天然立体影
      sImg.data[idx] = Math.round(124 + h * 76);
      sImg.data[idx + 1] = Math.round(86 + h * 62);
      sImg.data[idx + 2] = Math.round(52 + h * 42);
      sImg.data[idx + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  const shellAlbedo = new THREE.CanvasTexture(shellC);
  shellAlbedo.colorSpace = THREE.SRGBColorSpace;
  shellAlbedo.wrapS = THREE.RepeatWrapping;
  shellAlbedo.anisotropy = 8;
  const shellNormal = toNormalMap(sH, size, 4.2);

  // 核桃仁琥珀薄种皮与脑回沟壑纹理
  const kSize = 256;
  const kC = document.createElement('canvas');
  kC.width = kSize;
  kC.height = kSize;
  const kCtx = kC.getContext('2d')!;
  const kImg = kCtx.createImageData(kSize, kSize);
  const kH = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    const v = y / kSize;
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const w = fbm(u, v, 6, 6, 3, 401);
      const fold = Math.sin((u * 10 + w * 4.5) * Math.PI) * 0.5 + 0.5;
      const fine = fbm(u, v, 20, 20, 2, 433);
      const h = fold * 0.65 + fine * 0.35;
      kH[y * kSize + x] = h;
      const i = (y * kSize + x) * 4;
      kImg.data[i] = Math.round(176 + h * 54);
      kImg.data[i + 1] = Math.round(126 + h * 50);
      kImg.data[i + 2] = Math.round(68 + h * 38);
      kImg.data[i + 3] = 255;
    }
  }
  kCtx.putImageData(kImg, 0, 0);
  const kernelAlbedo = new THREE.CanvasTexture(kC);
  kernelAlbedo.colorSpace = THREE.SRGBColorSpace;
  kernelAlbedo.wrapS = THREE.RepeatWrapping;
  const kernelNormal = toNormalMap(kH, kSize, 3.1);

  return {
    shellAlbedo,
    shellNormal,
    kernelAlbedo,
    kernelNormal,
    dispose: () => {
      shellAlbedo.dispose();
      shellNormal.dispose();
      kernelAlbedo.dispose();
      kernelNormal.dispose();
    },
  };
}

/** 真实红富士苹果条纹果皮（含果点）+ 五角星果心横切面 PBR（带单例缓存） */
let cachedAppleTex: ReturnType<typeof buildAppleTextures> | null = null;
export function createAppleTextures() {
  if (!cachedAppleTex) cachedAppleTex = buildAppleTextures();
  return cachedAppleTex;
}
function buildAppleTextures() {
  const size = 256;
  const skinC = document.createElement('canvas');
  skinC.width = size;
  skinC.height = size;
  const ctx = skinC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // 顶部果洼和底部略泛自然嫩黄绿底色
    const poleGreen = Math.pow(Math.abs(v * 2 - 1), 3.6);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // 红富士标志性纵向红黄细条纹
      const stripe = fbm(u, v * 0.18, 28, 3, 3, 521);
      const blush = fbm(u, v, 3, 3, 2, 577);
      const redAmt = Math.max(0, Math.min(1, 0.35 + stripe * 0.55 + blush * 0.35 - poleGreen * 0.72));
      h[y * size + x] = fbm(u, v, 18, 18, 2, 601) * 0.5;

      const i = (y * size + x) * 4;
      const r = Math.round(224 * (1 - redAmt) + 194 * redAmt);
      const g = Math.round(202 * (1 - redAmt) + 34 * redAmt);
      const b = Math.round(108 * (1 - redAmt) + 32 * redAmt);
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // 数百个真实苹果表皮呼吸果点（Lenticels）
  for (let k = 0; k < 560; k++) {
    const px = hash2(k, 1.7, 641) * size;
    const py = (0.1 + hash2(k, 5.9, 641) * 0.8) * size;
    const rad = 0.8 + hash2(k, 9.3, 641) * 1.1;
    ctx.fillStyle = 'rgba(248, 232, 178, 0.58)';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const skinAlbedo = new THREE.CanvasTexture(skinC);
  skinAlbedo.colorSpace = THREE.SRGBColorSpace;
  skinAlbedo.wrapS = THREE.RepeatWrapping;
  skinAlbedo.anisotropy = 8;
  const skinNormal = toNormalMap(h, size, 0.75);

  // 苹果横切面（细腻乳白果肉 + 10 个维管束微点 + 中心五角星果心轮廓）
  const cutSize = 384;
  const cutC = document.createElement('canvas');
  cutC.width = cutSize;
  cutC.height = cutSize;
  const cCtx = cutC.getContext('2d')!;
  const half = cutSize / 2;

  const grad = cCtx.createRadialGradient(half, half, 12, half, half, half);
  grad.addColorStop(0, '#F5E7B8');
  grad.addColorStop(0.26, '#FAF4DC');
  grad.addColorStop(0.86, '#FEFCEB');
  grad.addColorStop(0.96, '#F4E5BF');
  grad.addColorStop(1, '#C42B24');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, cutSize, cutSize);

  // 外围 10 个淡淡维管束环点
  cCtx.strokeStyle = 'rgba(182, 198, 122, 0.35)';
  cCtx.lineWidth = 2;
  cCtx.beginPath();
  cCtx.arc(half, half, half * 0.44, 0, Math.PI * 2);
  cCtx.stroke();

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    cCtx.fillStyle = 'rgba(154, 172, 92, 0.55)';
    cCtx.beginPath();
    cCtx.arc(half + Math.cos(a) * half * 0.44, half + Math.sin(a) * half * 0.44, 3.2, 0, Math.PI * 2);
    cCtx.fill();
  }

  // 清晰柔美的五角星果室轮廓
  cCtx.fillStyle = 'rgba(218, 192, 126, 0.48)';
  cCtx.strokeStyle = 'rgba(168, 134, 68, 0.72)';
  cCtx.lineWidth = 2.4;
  cCtx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? half * 0.3 : half * 0.12;
    const x = half + Math.cos(a) * rad;
    const y = half + Math.sin(a) * rad;
    if (i === 0) cCtx.moveTo(x, y);
    else cCtx.lineTo(x, y);
  }
  cCtx.closePath();
  cCtx.fill();
  cCtx.stroke();

  const cutAlbedo = new THREE.CanvasTexture(cutC);
  cutAlbedo.colorSpace = THREE.SRGBColorSpace;
  cutAlbedo.anisotropy = 8;

  return {
    skinAlbedo,
    skinNormal,
    cutAlbedo,
    dispose: () => {
      skinAlbedo.dispose();
      skinNormal.dispose();
      cutAlbedo.dispose();
    },
  };
}

/** 真实牙齿牙釉质珍珠质感 + 榉木展台贴图（带单例缓存） */
let cachedToothStandTex: ReturnType<typeof buildToothAndStandTextures> | null = null;
export function createToothAndStandTextures() {
  if (!cachedToothStandTex) cachedToothStandTex = buildToothAndStandTextures();
  return cachedToothStandTex;
}
function buildToothAndStandTextures() {
  const size = 192;
  const enamelH = new Float32Array(size * size);
  const woodC = document.createElement('canvas');
  woodC.width = size;
  woodC.height = size;
  const wCtx = woodC.getContext('2d')!;
  const wImg = wCtx.createImageData(size, size);
  const woodH = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      enamelH[y * size + x] = fbm(u, v, 8, 22, 2, 711) * 0.45;
      const warp = fbm(u, v, 3, 3, 2, 811) * 0.25;
      const ring = Math.sin((u * 9 + warp * 5) * Math.PI * 2) * 0.5 + 0.5;
      const grain = fbm(u, v, 20, 4, 2, 829);
      const val = ring * 0.65 + grain * 0.35;
      woodH[y * size + x] = val;
      const i = (y * size + x) * 4;
      wImg.data[i] = Math.round(218 + (val - 0.5) * 26);
      wImg.data[i + 1] = Math.round(194 + (val - 0.5) * 24);
      wImg.data[i + 2] = Math.round(162 + (val - 0.5) * 22);
      wImg.data[i + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);

  const enamelNormal = toNormalMap(enamelH, size, 0.35);
  const woodAlbedo = new THREE.CanvasTexture(woodC);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  const woodNormal = toNormalMap(woodH, size, 0.75);

  return {
    enamelNormal,
    woodAlbedo,
    woodNormal,
    dispose: () => {
      enamelNormal.dispose();
      woodAlbedo.dispose();
      woodNormal.dispose();
    },
  };
}
