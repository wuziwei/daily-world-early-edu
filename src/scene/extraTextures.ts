import * as THREE from 'three';

function hash2(x: number, y: number, seed: number): number {
  let h =
    (Math.imul((x * 1024) | 0, 374761393) +
      Math.imul((y * 1024) | 0, 668265263) +
      Math.imul((seed * 1024) | 0, 1442695041)) |
    0;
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

function toNormalMap(height: Float32Array, size: number, strength: number, wrap = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const at = (x: number, y: number) => {
    const sy = Math.max(0, Math.min(size - 1, y));
    const sx = wrap ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    return height[sy * size + sx];
  };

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
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 8;
  return tex;
}

function toGrayscaleMap(values: Float32Array, size: number, wrap = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < size * size; i++) {
    const c = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const p = i * 4;
    data[p] = c;
    data[p + 1] = c;
    data[p + 2] = c;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 8;
  return tex;
}

/**
 * 512px 真实蜜橘 PBR（4200 个油胞凹孔法线 + 蜡质粗糙度差异贴图 + 白色海绵中果皮 + 512px 汁胞果瓣，带单例缓存）
 */
let cachedOrangeTex: ReturnType<typeof buildOrangeTextures> | null = null;
export function createOrangeTextures() {
  if (!cachedOrangeTex) cachedOrangeTex = buildOrangeTextures();
  return cachedOrangeTex;
}

function buildOrangeTextures() {
  const size = 512;
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const ctx = albedoC.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // 真实蜜橘顶部果蒂处常带一丝自然青黄过渡，腰部与底部为饱满暖橘橙
    const stemGreen = Math.max(0, 1 - v * 6.8);
    const botTint = Math.max(0, (v - 0.85) * 6.6);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbm(u, v, 5, 5, 3, 19);
      const mid = fbm(u, v, 14, 14, 3, 41);
      const micro = fbm(u, v, 42, 42, 2, 57);
      const idx = y * size + x;
      height[idx] = macro * 0.25 + mid * 0.35 + micro * 0.4;
      rough[idx] = 0.34 + (1 - micro) * 0.14;

      const i = idx * 4;
      const shift = (macro - 0.5) * 28 + (mid - 0.5) * 16 + (micro - 0.5) * 10;
      const baseR = 238 * (1 - stemGreen * 0.36) + 142 * (stemGreen * 0.36) - botTint * 12;
      const baseG = 112 * (1 - stemGreen * 0.38) + 166 * (stemGreen * 0.38) - botTint * 16;
      const baseB = 12 * (1 - stemGreen * 0.25) + 34 * (stemGreen * 0.25);
      img.data[i] = Math.max(0, Math.min(255, Math.round(baseR + shift * 0.55)));
      img.data[i + 1] = Math.max(0, Math.min(255, Math.round(baseG + shift * 1.05)));
      img.data[i + 2] = Math.max(0, Math.min(255, Math.round(baseB + shift * 0.42)));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // 4200 个柑橘标志性下凹油胞毛孔（凹心更深色、更哑光，孔壁带柔和蜡质高光）
  for (let k = 0; k < 4200; k++) {
    const px = Math.floor(hash2(k, 2.3, 105) * size);
    const py = Math.floor(hash2(k, 8.7, 105) * size);
    const rad = 1.6 + hash2(k, 13.1, 105) * 2.2;
    const rInt = Math.ceil(rad + 1);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const d = Math.hypot(dx, dy);
        if (d < rad) {
          const sx = ((px + dx) % size + size) % size;
          const sy = Math.max(0, Math.min(size - 1, py + dy));
          const f = 1 - d / rad;
          const idx = sy * size + sx;
          height[idx] -= 0.62 * f * f;
          rough[idx] = Math.min(0.82, rough[idx] + 0.3 * f);
        }
      }
    }
    ctx.fillStyle = 'rgba(182, 62, 6, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, rad * 0.68, 0, Math.PI * 2);
    ctx.fill();
  }

  const peelAlbedo = new THREE.CanvasTexture(albedoC);
  peelAlbedo.colorSpace = THREE.SRGBColorSpace;
  peelAlbedo.wrapS = THREE.RepeatWrapping;
  peelAlbedo.anisotropy = 8;
  const peelNormal = toNormalMap(height, size, 3.1, true);
  const peelRoughness = toGrayscaleMap(rough, size, true);

  // 橘皮内侧白色海绵中果皮（256px 纤维絮状凹凸）
  const innerSize = 256;
  const innerC = document.createElement('canvas');
  innerC.width = innerSize;
  innerC.height = innerSize;
  const iCtx = innerC.getContext('2d')!;
  const iImg = iCtx.createImageData(innerSize, innerSize);
  const iH = new Float32Array(innerSize * innerSize);
  for (let y = 0; y < innerSize; y++) {
    for (let x = 0; x < innerSize; x++) {
      const n1 = fbm(x / innerSize, y / innerSize, 14, 14, 3, 223);
      const n2 = fbm(x / innerSize, y / innerSize, 36, 36, 2, 241);
      const n = n1 * 0.65 + n2 * 0.35;
      iH[y * innerSize + x] = n;
      const i = (y * innerSize + x) * 4;
      const t = Math.round(246 + (n - 0.5) * 20);
      iImg.data[i] = Math.min(255, t);
      iImg.data[i + 1] = Math.min(255, t - 5);
      iImg.data[i + 2] = Math.min(255, t - 16);
      iImg.data[i + 3] = 255;
    }
  }
  iCtx.putImageData(iImg, 0, 0);
  const innerAlbedo = new THREE.CanvasTexture(innerC);
  innerAlbedo.colorSpace = THREE.SRGBColorSpace;
  innerAlbedo.anisotropy = 8;
  const innerNormal = toNormalMap(iH, innerSize, 2.5, true);

  // 512px 真实橘子果瓣贴图：饱满透亮梭形汁胞底纹 + 乳白色网状细橘络脉络
  const segSize = 512;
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
      // 细密饱满纺锤汁胞颗粒纹
      const cell = fbm(u, v, 24, 38, 3, 317);
      const gloss = fbm(u, v, 8, 10, 2, 349);
      // 边缘半透明薄白囊衣
      const edgeMembrane = Math.pow(Math.abs(u - 0.5) * 2, 2.2) * 0.48;
      segH[y * segSize + x] = cell * 0.72 + gloss * 0.28;
      const idx = (y * segSize + x) * 4;
      const r = Math.round((248 + (cell - 0.5) * 26) * (1 - edgeMembrane) + 253 * edgeMembrane);
      const g = Math.round((138 + (cell - 0.5) * 36) * (1 - edgeMembrane) + 245 * edgeMembrane);
      const b = Math.round((18 + (cell - 0.5) * 18) * (1 - edgeMembrane) + 226 * edgeMembrane);
      sImg.data[idx] = Math.max(0, Math.min(255, r));
      sImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      sImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      sImg.data[idx + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);

  // 纤细自然分叉白色橘络维管束脉络
  for (let i = 0; i < 28; i++) {
    let cx = hash2(i, 1.3, 411) * segSize;
    let cy = 0;
    sCtx.strokeStyle = `rgba(255, 250, 238, ${0.34 + hash2(i, 5.1, 411) * 0.3})`;
    sCtx.lineWidth = 1.0 + hash2(i, 2.9, 411) * 1.8;
    sCtx.beginPath();
    sCtx.moveTo(cx, cy);
    for (let step = 1; step <= 18; step++) {
      cy = (step / 18) * segSize;
      cx += (hash2(i * 7 + step, step, 431) - 0.5) * 24;
      sCtx.lineTo(cx, cy);
    }
    sCtx.stroke();
  }

  const segmentAlbedo = new THREE.CanvasTexture(segC);
  segmentAlbedo.colorSpace = THREE.SRGBColorSpace;
  segmentAlbedo.wrapS = THREE.RepeatWrapping;
  segmentAlbedo.anisotropy = 8;
  const segmentNormal = toNormalMap(segH, segSize, 1.9, true);

  return {
    peelAlbedo,
    peelNormal,
    peelRoughness,
    innerAlbedo,
    innerNormal,
    segmentAlbedo,
    segmentNormal,
    dispose: () => {
      peelAlbedo.dispose();
      peelNormal.dispose();
      peelRoughness.dispose();
      innerAlbedo.dispose();
      innerNormal.dispose();
      segmentAlbedo.dispose();
      segmentNormal.dispose();
    },
  };
}

/**
 * 512px 真实核桃木质深沟壑外壳 + 纹理木质内壁 + 琥珀薄皮脑回核桃仁 PBR（带单例缓存）
 */
let cachedWalnutTex: ReturnType<typeof buildWalnutTextures> | null = null;
export function createWalnutTextures() {
  if (!cachedWalnutTex) cachedWalnutTex = buildWalnutTextures();
  return cachedWalnutTex;
}

function buildWalnutTextures() {
  const size = 512;
  const shellC = document.createElement('canvas');
  shellC.width = size;
  shellC.height = size;
  const sCtx = shellC.getContext('2d')!;
  const sImg = sCtx.createImageData(size, size);
  const sH = new Float32Array(size * size);
  const sRough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // 脊状扭曲噪声 + 深坑木质微孔，模拟核桃壳标志性干木立体深沟壑
      const warpX = fbm(u, v, 6, 6, 3, 31) * 0.24;
      const warpY = fbm(u, v, 6, 6, 3, 73) * 0.24;
      const ridgeRaw = fbm(u + warpX, v + warpY, 10, 8, 4, 149);
      const ridge = 1 - Math.abs(ridgeRaw * 2 - 1);
      const secondary = fbm(u * 1.4 - warpY * 0.6, v * 1.2 + warpX * 0.6, 18, 16, 3, 193);
      const pore = fbm(u, v, 48, 48, 2, 211);
      const h = ridge * ridge * 0.62 + secondary * 0.22 + pore * 0.16;
      const idx = y * size + x;
      sH[idx] = h;
      // 凸脊温润微光(0.62)，深沟哑光暗影(0.95)
      sRough[idx] = 0.96 - h * 0.34;

      const pi = idx * 4;
      const ao = 0.56 + h * 0.58;
      sImg.data[pi] = Math.max(0, Math.min(255, Math.round((152 + h * 54) * ao)));
      sImg.data[pi + 1] = Math.max(0, Math.min(255, Math.round((108 + h * 46) * ao)));
      sImg.data[pi + 2] = Math.max(0, Math.min(255, Math.round((66 + h * 34) * ao)));
      sImg.data[pi + 3] = 255;
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  const shellAlbedo = new THREE.CanvasTexture(shellC);
  shellAlbedo.colorSpace = THREE.SRGBColorSpace;
  shellAlbedo.wrapS = THREE.RepeatWrapping;
  shellAlbedo.anisotropy = 8;
  const shellNormal = toNormalMap(sH, size, 4.8, true);
  const shellRoughness = toGrayscaleMap(sRough, size, true);

  // 核桃内壁与壳壁断口纹理（温暖纤维木质内衬，告别纯色塑料内壳）
  const inSize = 256;
  const inC = document.createElement('canvas');
  inC.width = inSize;
  inC.height = inSize;
  const inCtx = inC.getContext('2d')!;
  const inImg = inCtx.createImageData(inSize, inSize);
  const inH = new Float32Array(inSize * inSize);
  for (let y = 0; y < inSize; y++) {
    const v = y / inSize;
    for (let x = 0; x < inSize; x++) {
      const u = x / inSize;
      const grain = fbm(u, v, 8, 22, 3, 277);
      const speck = fbm(u, v, 32, 32, 2, 293);
      const h = grain * 0.65 + speck * 0.35;
      inH[y * inSize + x] = h;
      const i = (y * inSize + x) * 4;
      inImg.data[i] = Math.round(186 + (h - 0.5) * 46);
      inImg.data[i + 1] = Math.round(146 + (h - 0.5) * 42);
      inImg.data[i + 2] = Math.round(102 + (h - 0.5) * 34);
      inImg.data[i + 3] = 255;
    }
  }
  inCtx.putImageData(inImg, 0, 0);
  const shellInnerAlbedo = new THREE.CanvasTexture(inC);
  shellInnerAlbedo.colorSpace = THREE.SRGBColorSpace;
  shellInnerAlbedo.wrapS = THREE.RepeatWrapping;
  shellInnerAlbedo.wrapT = THREE.RepeatWrapping;
  shellInnerAlbedo.anisotropy = 8;
  const shellInnerNormal = toNormalMap(inH, inSize, 2.2, true);

  // 512px 核桃仁琥珀薄种皮与细腻脑回脉纹
  const kSize = 512;
  const kC = document.createElement('canvas');
  kC.width = kSize;
  kC.height = kSize;
  const kCtx = kC.getContext('2d')!;
  const kImg = kCtx.createImageData(kSize, kSize);
  const kH = new Float32Array(kSize * kSize);
  const kRough = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    const v = y / kSize;
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const w = fbm(u, v, 6, 6, 3, 401);
      const fold = Math.sin((u * 12 + w * 5.2) * Math.PI) * 0.5 + 0.5;
      const vein = Math.pow(1 - Math.abs(fbm(u, v, 18, 18, 2, 421) * 2 - 1), 4);
      const fine = fbm(u, v, 34, 34, 2, 433);
      const h = fold * 0.58 + fine * 0.3 + vein * 0.12;
      const idx = y * kSize + x;
      kH[idx] = h;
      // 核桃仁薄皮带淡淡油脂光泽(0.46)，褶皱沟底偏哑光(0.78)
      kRough[idx] = 0.78 - h * 0.3;
      const i = idx * 4;
      const veinDark = vein * 28;
      // 更饱满温润的焦糖琥珀核桃仁薄种皮，与浅色干木外壳形成自然食欲对比
      kImg.data[i] = Math.max(0, Math.min(255, Math.round(164 + h * 62 - veinDark)));
      kImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(104 + h * 54 - veinDark * 0.85)));
      kImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(44 + h * 40 - veinDark * 0.55)));
      kImg.data[i + 3] = 255;
    }
  }
  kCtx.putImageData(kImg, 0, 0);
  const kernelAlbedo = new THREE.CanvasTexture(kC);
  kernelAlbedo.colorSpace = THREE.SRGBColorSpace;
  kernelAlbedo.wrapS = THREE.RepeatWrapping;
  kernelAlbedo.anisotropy = 8;
  const kernelNormal = toNormalMap(kH, kSize, 3.6, true);
  const kernelRoughness = toGrayscaleMap(kRough, kSize, true);

  return {
    shellAlbedo,
    shellNormal,
    shellRoughness,
    shellInnerAlbedo,
    shellInnerNormal,
    kernelAlbedo,
    kernelNormal,
    kernelRoughness,
    dispose: () => {
      shellAlbedo.dispose();
      shellNormal.dispose();
      shellRoughness.dispose();
      shellInnerAlbedo.dispose();
      shellInnerNormal.dispose();
      kernelAlbedo.dispose();
      kernelNormal.dispose();
      kernelRoughness.dispose();
    },
  };
}

/**
 * 512px 真实牙齿解剖 PBR：珍珠象牙釉质（含颈部暖色过渡与釉面横纹）+ 放射牙本质小管剖面纹理 + 柔润牙龈微纹理
 */
let cachedToothTex: ReturnType<typeof buildToothTextures> | null = null;
export function createToothTextures() {
  if (!cachedToothTex) cachedToothTex = buildToothTextures();
  return cachedToothTex;
}

function buildToothTextures() {
  // 1. 牙釉质珍珠白-象牙暖渐变 + 微弱发育横纹（Perikymata）
  const size = 512;
  const eC = document.createElement('canvas');
  eC.width = size;
  eC.height = size;
  const eCtx = eC.getContext('2d')!;
  const eImg = eCtx.createImageData(size, size);
  const enamelH = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 咬合面尖端 -> 1 牙颈部
    const cervicalWarmth = Math.pow(Math.max(0, v - 0.35) / 0.65, 1.4);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const perikymata = Math.sin(v * Math.PI * 38) * 0.16;
      const fine = fbm(u, v, 10, 26, 3, 711);
      const idx = y * size + x;
      enamelH[idx] = fine * 0.55 + perikymata * 0.45 + 0.5;

      const pi = idx * 4;
      const microTone = (fine - 0.5) * 6;
      // 牙冠顶端偏珍珠乳白微蓝透光，靠近牙龈颈部微泛天然暖象牙黄
      eImg.data[pi] = Math.max(0, Math.min(255, Math.round(252 - cervicalWarmth * 4 + microTone)));
      eImg.data[pi + 1] = Math.max(0, Math.min(255, Math.round(250 - cervicalWarmth * 12 + microTone)));
      eImg.data[pi + 2] = Math.max(0, Math.min(255, Math.round(244 - cervicalWarmth * 28 + microTone)));
      eImg.data[pi + 3] = 255;
    }
  }
  eCtx.putImageData(eImg, 0, 0);
  const enamelAlbedo = new THREE.CanvasTexture(eC);
  enamelAlbedo.colorSpace = THREE.SRGBColorSpace;
  enamelAlbedo.wrapS = THREE.RepeatWrapping;
  enamelAlbedo.anisotropy = 8;
  const enamelNormal = toNormalMap(enamelH, size, 0.38, true);

  // 2. 512px 真实牙本质纵剖面 PBR（从髓腔向外放射的 S 形微细牙本质小管 + 温润淡金象牙质感）
  const dC = document.createElement('canvas');
  dC.width = size;
  dC.height = size;
  const dCtx = dC.getContext('2d')!;
  const dImg = dCtx.createImageData(size, size);
  const dentinH = new Float32Array(size * size);

  const cx = size * 0.5;
  const cy = size * 0.58; // 髓腔中心偏向解剖坐标中下部
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / (size * 0.5);
      const dy = (y - cy) / (size * 0.5);
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 牙本质微细放射状小管（Dentinal Tubules）+ 轻微生长线（Owen's contour lines）
      const tubule = Math.sin(ang * 96 + Math.sin(r * 7) * 1.4) * 0.5 + 0.5;
      const growthBand = Math.sin(r * 22) * 0.5 + 0.5;
      const grain = fbm(x / size, y / size, 16, 16, 3, 761);
      const idx = y * size + x;
      dentinH[idx] = tubule * 0.45 + growthBand * 0.25 + grain * 0.3;

      // 靠近髓腔更温润微暖，向外靠近釉牙本质界偏淡奶黄
      const coreTint = Math.exp(-r * r * 3.8);
      const pi = idx * 4;
      const rCol = 246 - coreTint * 10 + (tubule - 0.5) * 10 + (grain - 0.5) * 8;
      const gCol = 228 - coreTint * 24 + (tubule - 0.5) * 12 + (growthBand - 0.5) * 8;
      const bCol = 166 - coreTint * 26 + (tubule - 0.5) * 10;
      dImg.data[pi] = Math.max(0, Math.min(255, Math.round(rCol)));
      dImg.data[pi + 1] = Math.max(0, Math.min(255, Math.round(gCol)));
      dImg.data[pi + 2] = Math.max(0, Math.min(255, Math.round(bCol)));
      dImg.data[pi + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  const dentinCutAlbedo = new THREE.CanvasTexture(dC);
  dentinCutAlbedo.colorSpace = THREE.SRGBColorSpace;
  dentinCutAlbedo.anisotropy = 8;
  const dentinCutNormal = toNormalMap(dentinH, size, 1.35, false);

  // 3. 256px 柔润健康粉红牙龈微点彩（Gingival Stippling，真实健康牙龈带细腻橘皮状微点彩）
  const gSize = 256;
  const gC = document.createElement('canvas');
  gC.width = gSize;
  gC.height = gSize;
  const gCtx = gC.getContext('2d')!;
  const gImg = gCtx.createImageData(gSize, gSize);
  const gumH = new Float32Array(gSize * gSize);
  for (let y = 0; y < gSize; y++) {
    const v = y / gSize;
    for (let x = 0; x < gSize; x++) {
      const u = x / gSize;
      const stipple = fbm(u, v, 34, 24, 2, 839);
      const vascular = fbm(u, v, 8, 6, 3, 863);
      const idx = y * gSize + x;
      gumH[idx] = stipple * 0.65 + vascular * 0.35;
      const pi = idx * 4;
      // 龈缘偏浅健康珊瑚粉，向牙根下方渐变为稍深的湿润玫瑰粉
      const depth = v * 0.6;
      gImg.data[pi] = Math.max(0, Math.min(255, Math.round(240 - depth * 18 + (vascular - 0.5) * 14)));
      gImg.data[pi + 1] = Math.max(0, Math.min(255, Math.round(136 - depth * 24 + (stipple - 0.5) * 12)));
      gImg.data[pi + 2] = Math.max(0, Math.min(255, Math.round(160 - depth * 20 + (vascular - 0.5) * 12)));
      gImg.data[pi + 3] = 255;
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  const gumAlbedo = new THREE.CanvasTexture(gC);
  gumAlbedo.colorSpace = THREE.SRGBColorSpace;
  gumAlbedo.wrapS = THREE.RepeatWrapping;
  gumAlbedo.anisotropy = 8;
  const gumNormal = toNormalMap(gumH, gSize, 0.72, true);

  return {
    enamelAlbedo,
    enamelNormal,
    dentinCutAlbedo,
    dentinCutNormal,
    gumAlbedo,
    gumNormal,
    dispose: () => {
      enamelAlbedo.dispose();
      enamelNormal.dispose();
      dentinCutAlbedo.dispose();
      dentinCutNormal.dispose();
      gumAlbedo.dispose();
      gumNormal.dispose();
    },
  };
}
