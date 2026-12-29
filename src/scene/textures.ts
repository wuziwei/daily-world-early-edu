import * as THREE from 'three';

export type ShellVariety = 'brown' | 'white';

export interface ShellPBRSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  innerAlbedo: THREE.CanvasTexture;
  innerNormal: THREE.CanvasTexture;
  updateCracks: (crackLevel: number, impactUVs: Array<{ u: number; v: number }>) => void;
  dispose: () => void;
}

export interface EggPBRBundle {
  shell: ShellPBRSet;
  membraneAlbedo: THREE.CanvasTexture;
  membraneNormal: THREE.CanvasTexture;
  albumenOuterNormal: THREE.CanvasTexture;
  albumenCutNormal: THREE.CanvasTexture;
  yolkCookedAlbedo: THREE.CanvasTexture;
  yolkCookedNormal: THREE.CanvasTexture;
  yolkRawAlbedo: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  disposeAll: () => void;
}

/** 超高速整数位运算哈希（比 Math.sin 快 4 倍以上，显著加快 iPad 首帧构图） */
function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul((x * 1024) | 0, 374761393) + Math.imul((y * 1024) | 0, 668265263) + Math.imul((seed * 1024) | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 平滑周期值噪声（支持无缝环绕 UV） */
function valueNoise2D(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

/** 多八度分形噪声（Seamless fBm） */
function fbmSeamless(u: number, v: number, baseFreqX: number, baseFreqY: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freqX = baseFreqX;
  let freqY = baseFreqY;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(u * freqX, v * freqY, freqX, freqY, seed + i * 19.3);
    norm += amp;
    amp *= 0.5;
    freqX *= 2;
    freqY *= 2;
  }
  return sum / norm;
}

/** 将浮点高度场通过 Sobel 算子转为切线空间 NormalMap CanvasTexture */
function heightToNormalTexture(height: Float32Array, size: number, strength: number, wrapX = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const sample = (x: number, y: number): number => {
    const sx = wrapX ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    const sy = Math.max(0, Math.min(size - 1, y));
    return height[sy * size + sx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * 构建真实鸡蛋壳多通道 PBR 贴图（微孔高度场、钙质粗糙度、自然原卟啉斑点、动态分叉裂纹）
 */
export function createShellPBRTextures(variety: ShellVariety): ShellPBRSet {
  const size = 384;

  const baseAlbedoCanvas = document.createElement('canvas');
  baseAlbedoCanvas.width = size;
  baseAlbedoCanvas.height = size;
  const baseAlbedoCtx = baseAlbedoCanvas.getContext('2d')!;

  const liveAlbedoCanvas = document.createElement('canvas');
  liveAlbedoCanvas.width = size;
  liveAlbedoCanvas.height = size;
  const liveAlbedoCtx = liveAlbedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;

  const baseHeight = new Float32Array(size * size);
  const liveHeight = new Float32Array(size * size);

  const albedoImg = baseAlbedoCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);

  const isBrown = variety === 'brown';
  // 土鸡蛋自然暖褐原卟啉色调 vs 白壳蛋温润象牙白
  const baseR = isBrown ? 214 : 242;
  const baseG = isBrown ? 173 : 237;
  const baseB = isBrown ? 136 : 228;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // 真实鸡蛋两端与腰部会有极其微妙的色素浓度渐变
    const latShade = Math.sin(v * Math.PI);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmSeamless(u, v, 4, 4, 3, isBrown ? 11 : 41);
      const grain = fbmSeamless(u, v, 28, 28, 2, isBrown ? 77 : 91);
      const micro = hash2(x, y, 131);

      // 细腻钙质砂砾起伏
      const h = macro * 0.28 + grain * 0.52 + micro * 0.2;
      baseHeight[y * size + x] = h;

      // 颜色自然起伏（绝非纯色）
      const colorShift = (macro - 0.5) * (isBrown ? 26 : 10) + (grain - 0.5) * (isBrown ? 14 : 6);
      const poleTone = (latShade - 0.65) * (isBrown ? 10 : 4);

      const idx = (y * size + x) * 4;
      albedoImg.data[idx] = Math.max(0, Math.min(255, Math.round(baseR + colorShift + poleTone)));
      albedoImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG + colorShift * 0.88 + poleTone * 0.8)));
      albedoImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB + colorShift * 0.72 + poleTone * 0.6)));
      albedoImg.data[idx + 3] = 255;

      // 粗糙度贴图：表层角质膜微光泽与钙质微粒哑光交错（0.52 ~ 0.78）
      const rVal = Math.max(125, Math.min(212, Math.round(156 + (grain - 0.5) * 44 + (micro - 0.5) * 20)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  baseAlbedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // 叠加数千个微米级蛋壳气孔（pores）与天然原卟啉小雀斑
  const poreCount = 2600;
  for (let i = 0; i < poreCount; i++) {
    const px = Math.floor(hash2(i, 3.1, 202) * size);
    const py = Math.floor(hash2(i, 7.7, 202) * size);
    const radius = 0.7 + hash2(i, 11.3, 202) * 1.25;
    const depth = 0.22 + hash2(i, 15.9, 202) * 0.25;

    // 高度场压出气孔微凹
    const rInt = Math.ceil(radius + 1);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= radius) {
          const sx = ((px + dx) % size + size) % size;
          const sy = Math.max(0, Math.min(size - 1, py + dy));
          const falloff = 1 - dist / radius;
          baseHeight[sy * size + sx] -= depth * falloff * falloff;
        }
      }
    }

    // 视觉上极微弱的气孔暗点
    baseAlbedoCtx.fillStyle = isBrown ? 'rgba(122, 82, 50, 0.16)' : 'rgba(176, 168, 156, 0.15)';
    baseAlbedoCtx.beginPath();
    baseAlbedoCtx.arc(px, py, radius * 0.85, 0, Math.PI * 2);
    baseAlbedoCtx.fill();
  }

  // 土鸡蛋天然深褐微斑点与极少数钙质小白点
  const speckleCount = isBrown ? 420 : 120;
  for (let i = 0; i < speckleCount; i++) {
    const sx = hash2(i, 1.9, 509) * size;
    const sy = hash2(i, 5.3, 509) * size;
    const sr = 0.7 + hash2(i, 9.7, 509) * (isBrown ? 2.1 : 1.3);
    const isCalciumSpot = hash2(i, 17.1, 509) > 0.78;
    if (isCalciumSpot) {
      baseAlbedoCtx.fillStyle = isBrown ? 'rgba(246, 236, 224, 0.24)' : 'rgba(255, 255, 255, 0.35)';
    } else {
      baseAlbedoCtx.fillStyle = isBrown ? 'rgba(116, 68, 36, 0.28)' : 'rgba(182, 170, 154, 0.14)';
    }
    baseAlbedoCtx.beginPath();
    baseAlbedoCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    baseAlbedoCtx.fill();
  }

  // 初始化动态贴图
  liveAlbedoCtx.drawImage(baseAlbedoCanvas, 0, 0);
  liveHeight.set(baseHeight);

  const albedo = new THREE.CanvasTexture(liveAlbedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.anisotropy = 8;

  const normal = heightToNormalTexture(liveHeight, size, 1.85, true);
  // 缓存未裂纹的基础法线图像，重置鸡蛋时零开销恢复
  const baseNormalCanvas = document.createElement('canvas');
  baseNormalCanvas.width = size;
  baseNormalCanvas.height = size;
  baseNormalCanvas.getContext('2d')!.drawImage(normal.image as HTMLCanvasElement, 0, 0);

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.ClampToEdgeWrapping;
  roughness.anisotropy = 8;

  // 蛋壳内壁贴图（粗糙乳白色碳酸钙粉质）
  const innerSize = 256;
  const innerCanvas = document.createElement('canvas');
  innerCanvas.width = innerSize;
  innerCanvas.height = innerSize;
  const innerCtx = innerCanvas.getContext('2d')!;
  const innerImg = innerCtx.createImageData(innerSize, innerSize);
  const innerHeight = new Float32Array(innerSize * innerSize);
  for (let y = 0; y < innerSize; y++) {
    for (let x = 0; x < innerSize; x++) {
      const n = fbmSeamless(x / innerSize, y / innerSize, 12, 12, 3, 613);
      const grit = hash2(x, y, 701);
      innerHeight[y * innerSize + x] = n * 0.6 + grit * 0.4;
      const idx = (y * innerSize + x) * 4;
      const tone = Math.round(238 + (n - 0.5) * 16 + (grit - 0.5) * 8);
      innerImg.data[idx] = Math.min(255, tone);
      innerImg.data[idx + 1] = Math.min(255, tone - 4);
      innerImg.data[idx + 2] = Math.min(255, tone - 11);
      innerImg.data[idx + 3] = 255;
    }
  }
  innerCtx.putImageData(innerImg, 0, 0);
  const innerAlbedo = new THREE.CanvasTexture(innerCanvas);
  innerAlbedo.colorSpace = THREE.SRGBColorSpace;
  innerAlbedo.wrapS = THREE.RepeatWrapping;
  innerAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  const innerNormal = heightToNormalTexture(innerHeight, innerSize, 2.2, true);

  // 动态绘制真实分叉蛋壳裂纹（同时影响颜色与法线凹凸）
  const drawBranchCrack = (
    ctx: CanvasRenderingContext2D,
    hBuf: Float32Array,
    startX: number,
    startY: number,
    angle: number,
    length: number,
    width: number,
    depth: number,
    seed: number
  ) => {
    let cx = startX;
    let cy = startY;
    let curAngle = angle;
    const steps = Math.max(8, Math.floor(length / 4));

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let s = 0; s < steps; s++) {
      const jitter = (hash2(s, seed, 881) - 0.5) * 0.52;
      curAngle += jitter;
      const stepLen = length / steps;
      const nx = cx + Math.cos(curAngle) * stepLen;
      const ny = cy + Math.sin(curAngle) * stepLen;

      // 白色碳酸钙微崩裂亮边
      ctx.strokeStyle = 'rgba(252, 246, 236, 0.55)';
      ctx.lineWidth = width + 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + 0.6, cy + 0.6);
      ctx.lineTo(nx + 0.6, ny + 0.6);
      ctx.stroke();

      // 深色主裂缝
      ctx.strokeStyle = 'rgba(56, 36, 22, 0.88)';
      ctx.lineWidth = Math.max(0.6, width * (1 - (s / steps) * 0.55));
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      // 同步刻入高度场形成真实法线裂谷
      const px = ((Math.round(nx) % size) + size) % size;
      const py = Math.max(0, Math.min(size - 1, Math.round(ny)));
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const hx = ((px + ox) % size + size) % size;
          const hy = Math.max(0, Math.min(size - 1, py + oy));
          hBuf[hy * size + hx] -= 0.55 * (1 - Math.hypot(ox, oy) * 0.35);
        }
      }

      // 分支子裂纹
      if (depth > 0 && s > 2 && s < steps - 2 && hash2(s * 3.1, seed, 919) > 0.72) {
        const branchDir = hash2(s, seed + 5, 919) > 0.5 ? 1 : -1;
        drawBranchCrack(
          ctx,
          hBuf,
          nx,
          ny,
          curAngle + branchDir * (0.45 + hash2(s, seed, 941) * 0.45),
          length * 0.55,
          width * 0.65,
          depth - 1,
          seed + s * 17.3
        );
      }

      cx = nx;
      cy = ny;
    }
  };

  const updateCracks = (crackLevel: number, impactUVs: Array<{ u: number; v: number }>) => {
    liveAlbedoCtx.drawImage(baseAlbedoCanvas, 0, 0);
    liveHeight.set(baseHeight);

    if (crackLevel > 0) {
      const points =
        impactUVs.length > 0
          ? impactUVs
          : [
              { u: 0.28, v: 0.46 },
              { u: 0.62, v: 0.54 },
              { u: 0.44, v: 0.36 },
            ];
      const activeCount = Math.min(points.length, crackLevel);
      for (let p = 0; p < activeCount; p++) {
        const pt = points[p];
        const cx = pt.u * size;
        const cy = (1 - pt.v) * size;
        const rays = 5 + crackLevel * 2;
        for (let r = 0; r < rays; r++) {
          const baseAngle = (r / rays) * Math.PI * 2 + hash2(p, r, 333) * 0.5;
          const len = 36 + crackLevel * 26 + hash2(p, r, 444) * 34;
          drawBranchCrack(
            liveAlbedoCtx,
            liveHeight,
            cx,
            cy,
            baseAngle,
            len,
            1.2 + crackLevel * 0.25,
            crackLevel >= 2 ? 2 : 1,
            p * 97 + r * 13 + 7
          );
        }
        // 敲击中心微小星状塌陷印
        liveAlbedoCtx.fillStyle = 'rgba(246, 238, 224, 0.72)';
        liveAlbedoCtx.beginPath();
        liveAlbedoCtx.arc(cx, cy, 2.8 + crackLevel * 0.8, 0, Math.PI * 2);
        liveAlbedoCtx.fill();
      }
    }

    albedo.needsUpdate = true;

    // 无裂纹时直接还原缓存法线，避免无谓重算 Sobel
    const nCtx = (normal.image as HTMLCanvasElement).getContext('2d')!;
    if (crackLevel === 0) {
      nCtx.drawImage(baseNormalCanvas, 0, 0);
    } else {
      const freshNormal = heightToNormalTexture(liveHeight, size, 1.9, true);
      nCtx.drawImage(freshNormal.image as HTMLCanvasElement, 0, 0);
      freshNormal.dispose();
    }
    normal.needsUpdate = true;
  };

  return {
    shell: {
      albedo,
      normal,
      roughness,
      innerAlbedo,
      innerNormal,
      updateCracks,
      dispose: () => {
        albedo.dispose();
        normal.dispose();
        roughness.dispose();
        innerAlbedo.dispose();
        innerNormal.dispose();
      },
    },
  }.shell;
}

/** 创建整套鸡蛋内部结构（蛋壳膜、熟蛋白外皮/切面、熟/生蛋黄、展台榉木）PBR 贴图 */
export function createEggPBRBundle(variety: ShellVariety): EggPBRBundle {
  const shell = createShellPBRTextures(variety);

  // 1. 蛋壳膜交织纤维纹理
  const memSize = 192;
  const memCanvas = document.createElement('canvas');
  memCanvas.width = memSize;
  memCanvas.height = memSize;
  const memCtx = memCanvas.getContext('2d')!;
  memCtx.fillStyle = '#F6F4EE';
  memCtx.fillRect(0, 0, memSize, memSize);
  const memHeight = new Float32Array(memSize * memSize);

  for (let i = 0; i < 420; i++) {
    const x1 = hash2(i, 1.2, 31) * memSize;
    const y1 = hash2(i, 2.7, 31) * memSize;
    const angle = hash2(i, 4.9, 31) * Math.PI * 2;
    const len = 18 + hash2(i, 8.1, 31) * 44;
    memCtx.strokeStyle = 'rgba(224, 222, 214, 0.36)';
    memCtx.lineWidth = 0.8 + hash2(i, 9.4, 31) * 0.9;
    memCtx.beginPath();
    memCtx.moveTo(x1, y1);
    memCtx.lineTo(x1 + Math.cos(angle) * len, y1 + Math.sin(angle) * len);
    memCtx.stroke();
  }
  for (let y = 0; y < memSize; y++) {
    for (let x = 0; x < memSize; x++) {
      memHeight[y * memSize + x] = fbmSeamless(x / memSize, y / memSize, 14, 14, 4, 211);
    }
  }
  const membraneAlbedo = new THREE.CanvasTexture(memCanvas);
  membraneAlbedo.colorSpace = THREE.SRGBColorSpace;
  membraneAlbedo.wrapS = THREE.RepeatWrapping;
  membraneAlbedo.wrapT = THREE.RepeatWrapping;
  const membraneNormal = heightToNormalTexture(memHeight, memSize, 1.35, true);

  // 2. 熟蛋白外表面极细湿润起伏法线 & 掰开截面蛋白微胶质法线
  const albSize = 192;
  const albOuterH = new Float32Array(albSize * albSize);
  const albCutH = new Float32Array(albSize * albSize);
  for (let y = 0; y < albSize; y++) {
    for (let x = 0; x < albSize; x++) {
      albOuterH[y * albSize + x] = fbmSeamless(x / albSize, y / albSize, 6, 6, 3, 307);
      albCutH[y * albSize + x] =
        fbmSeamless(x / albSize, y / albSize, 10, 10, 4, 353) * 0.72 + hash2(x, y, 389) * 0.28;
    }
  }
  const albumenOuterNormal = heightToNormalTexture(albOuterH, albSize, 0.42, true);
  const albumenCutNormal = heightToNormalTexture(albCutH, albSize, 1.25, true);

  // 3. 熟蛋黄真实沙软颗粒纹理 + 生蛋黄澄澈温润纹理
  const yolkSize = 256;
  const yolkCookedCanvas = document.createElement('canvas');
  yolkCookedCanvas.width = yolkSize;
  yolkCookedCanvas.height = yolkSize;
  const ycCtx = yolkCookedCanvas.getContext('2d')!;
  const ycImg = ycCtx.createImageData(yolkSize, yolkSize);
  const yolkHeight = new Float32Array(yolkSize * yolkSize);

  const yolkRawCanvas = document.createElement('canvas');
  yolkRawCanvas.width = yolkSize;
  yolkRawCanvas.height = yolkSize;
  const yrCtx = yolkRawCanvas.getContext('2d')!;
  const yrImg = yrCtx.createImageData(yolkSize, yolkSize);

  for (let y = 0; y < yolkSize; y++) {
    const v = y / yolkSize;
    for (let x = 0; x < yolkSize; x++) {
      const u = x / yolkSize;
      const cloud = fbmSeamless(u, v, 5, 5, 4, 419);
      const crumb = fbmSeamless(u, v, 28, 28, 3, 461);
      const fine = hash2(x, y, 499);

      // 熟蛋黄典型沙绵微粒起伏
      yolkHeight[y * yolkSize + x] = cloud * 0.25 + crumb * 0.45 + fine * 0.3;

      const idx = (y * yolkSize + x) * 4;
      // 真实土鸡蛋熟蛋黄：温润金黄偏暖橘（非刺眼荧光黄）
      const shift = (cloud - 0.5) * 20 + (crumb - 0.5) * 18 + (fine - 0.5) * 10;
      ycImg.data[idx] = Math.max(0, Math.min(255, Math.round(244 + shift * 0.55)));
      ycImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(182 + shift * 0.85)));
      ycImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(46 + shift * 0.6)));
      ycImg.data[idx + 3] = 255;

      // 生蛋黄：更深邃油润的琥珀橙黄
      const rShift = (cloud - 0.5) * 16;
      yrImg.data[idx] = Math.max(0, Math.min(255, Math.round(246 + rShift * 0.4)));
      yrImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(154 + rShift * 0.9)));
      yrImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(22 + rShift * 0.5)));
      yrImg.data[idx + 3] = 255;
    }
  }
  ycCtx.putImageData(ycImg, 0, 0);
  yrCtx.putImageData(yrImg, 0, 0);

  const yolkCookedAlbedo = new THREE.CanvasTexture(yolkCookedCanvas);
  yolkCookedAlbedo.colorSpace = THREE.SRGBColorSpace;
  yolkCookedAlbedo.wrapS = THREE.RepeatWrapping;
  yolkCookedAlbedo.anisotropy = 8;

  const yolkCookedNormal = heightToNormalTexture(yolkHeight, yolkSize, 2.35, true);

  const yolkRawAlbedo = new THREE.CanvasTexture(yolkRawCanvas);
  yolkRawAlbedo.colorSpace = THREE.SRGBColorSpace;
  yolkRawAlbedo.wrapS = THREE.RepeatWrapping;
  yolkRawAlbedo.anisotropy = 8;

  // 4. 展台浅色天然榉木纹理（烘托真实世界器物感）
  const woodSize = 192;
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = woodSize;
  woodCanvas.height = woodSize;
  const wCtx = woodCanvas.getContext('2d')!;
  const wImg = wCtx.createImageData(woodSize, woodSize);
  const woodH = new Float32Array(woodSize * woodSize);
  for (let y = 0; y < woodSize; y++) {
    for (let x = 0; x < woodSize; x++) {
      const u = x / woodSize;
      const v = y / woodSize;
      const warp = fbmSeamless(u, v, 3, 3, 3, 811) * 0.25;
      const ring = Math.sin((u * 9 + warp * 5) * Math.PI * 2) * 0.5 + 0.5;
      const grain = fbmSeamless(u, v, 24, 4, 2, 829);
      const val = ring * 0.65 + grain * 0.35;
      woodH[y * woodSize + x] = val;
      const idx = (y * woodSize + x) * 4;
      wImg.data[idx] = Math.round(218 + (val - 0.5) * 26);
      wImg.data[idx + 1] = Math.round(194 + (val - 0.5) * 24);
      wImg.data[idx + 2] = Math.round(162 + (val - 0.5) * 22);
      wImg.data[idx + 3] = 255;
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  const woodAlbedo = new THREE.CanvasTexture(woodCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  const woodNormal = heightToNormalTexture(woodH, woodSize, 0.75, true);

  return {
    shell,
    membraneAlbedo,
    membraneNormal,
    albumenOuterNormal,
    albumenCutNormal,
    yolkCookedAlbedo,
    yolkCookedNormal,
    yolkRawAlbedo,
    woodAlbedo,
    woodNormal,
    disposeAll: () => {
      shell.dispose();
      membraneAlbedo.dispose();
      membraneNormal.dispose();
      albumenOuterNormal.dispose();
      albumenCutNormal.dispose();
      yolkCookedAlbedo.dispose();
      yolkCookedNormal.dispose();
      yolkRawAlbedo.dispose();
      woodAlbedo.dispose();
      woodNormal.dispose();
    },
  };
}
