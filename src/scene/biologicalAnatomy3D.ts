import * as THREE from 'three';
import { createOrganicPitPBR, CutFacePBR } from './cutFaceTextures';

export interface AnatomyOrganRig {
  /** 挂载到 splitContainer（中心世界系，随拆解滑块自由飞出展示） */
  centerGroup: THREE.Group;
  /** 挂载到 halfB（随半块果肉嵌入，如核果在切开态半嵌于右半果肉） */
  embeddedGroup: THREE.Group;
  /** 所有可供 Raycaster 点击触发微音效与讲解的 3D 器官子网格 */
  pickables: THREE.Object3D[];
  /**
   * 随拆解进度实时驱动 3D 生物器官分离与微呼吸动画
   * @param splitAnim 0..1 两半切开进度
   * @param extractAnim 0..1 核心生物器官立体拆出进度（0=贴合切面，1=完整立体分离）
   * @param elapsed 累计秒数（轻微呼吸浮动）
   * @param pulseAmount 点击器官时的弹性脉冲幅度（0..1）
   */
  update(splitAnim: number, extractAnim: number, elapsed: number, pulseAmount: number): void;
}

interface BuildRigOptions {
  itemId: string;
  axis: 'x' | 'y' | 'z';
  pbrB: CutFacePBR;
  scaledSize: THREE.Vector3;
  partOrder: [string, string, string];
}

function tagPickable(obj: THREE.Object3D, partId: string, list: THREE.Object3D[]): void {
  obj.userData = { ...obj.userData, anatomyPartId: partId };
  obj.traverse((child) => {
    child.userData = { ...child.userData, anatomyPartId: partId };
  });
  list.push(obj);
}

/**
 * 构建真实 3D 生物解剖内部器官（果核、五角星籽群、柑橘心皮瓣、石榴晶粒、大蒜瓣、玉米粒、胡萝卜木质部、三文鱼鱼鳔+脊椎+鳃弓等）
 * - 切开态（50%）：忠实嵌于切面或隐于内部
 * - 拆解态（100%）：优雅平滑立体移出/放射展开，支持 360° 旋转观察与直接点击交互！
 */
export function buildBiologicalOrganRig(opts: BuildRigOptions): AnatomyOrganRig | null {
  const { itemId, axis, pbrB, scaledSize, partOrder } = opts;
  const centerGroup = new THREE.Group();
  const embeddedGroup = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  const corePartId = partOrder[2];
  const midPartId = partOrder[1];
  const firstPartId = partOrder[0];
  const rBase = Math.max(0.18, Math.min(0.68, pbrB.coreRadiusWorld));

  // 1. 核果家族（牛油果 / 荔枝 / 水蜜桃 / 芒果）：半嵌木质内果皮 -> 100% 立体滑出至两半正中悬停旋转！
  if (itemId === 'avocado' || itemId === 'lychee' || itemId === 'peach' || itemId === 'mango') {
    const pitTex = createOrganicPitPBR(itemId);
    const pitRad =
      rBase *
      (itemId === 'avocado' ? 0.52 : itemId === 'peach' ? 0.44 : itemId === 'mango' ? 0.46 : 0.36);
    const pitGeo = new THREE.SphereGeometry(pitRad, 32, 24);
    if (itemId === 'mango') {
      // 芒果扁肾形宽纤维核
      pitGeo.scale(0.36, 1.38, 0.88);
    } else {
      pitGeo.scale(0.76, itemId === 'avocado' ? 1.14 : itemId === 'peach' ? 1.18 : 1.24, 0.92);
    }
    const pitMat = new THREE.MeshPhysicalMaterial({
      map: pitTex.albedo,
      normalMap: pitTex.normal,
      normalScale: new THREE.Vector2(
        itemId === 'peach' ? 2.1 : itemId === 'mango' ? 1.8 : 1.2,
        itemId === 'peach' ? 2.1 : itemId === 'mango' ? 1.8 : 1.2
      ),
      roughness: pitTex.roughness,
      clearcoat: pitTex.clearcoat,
      clearcoatRoughness: 0.28,
    });
    const pitMesh = new THREE.Mesh(pitGeo, pitMat);
    pitMesh.castShadow = true;
    pitMesh.receiveShadow = true;
    pitMesh.renderOrder = 9;
    tagPickable(pitMesh, corePartId, pickables);

    // 拆解态时挂载在 centerGroup（可随 extractAnim 从右半凹窝丝滑抽出到正中央！）
    centerGroup.add(pitMesh);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.04;
        // 在 splitAnim=1, extractAnim=0 时贴近右半切面凹窝；extractAnim->1 时平滑抽出至画面中央稍靠前
        const restX = axis === 'x' ? 0.56 * splitAnim : 0;
        const restY = axis === 'x' ? pbrB.coreV : 0.04;
        const restZ = axis === 'x' ? pbrB.coreU + 0.04 : 0.02;

        const targetX = 0;
        const targetY = axis === 'y' ? 0.44 : pbrB.coreV + 0.04;
        const targetZ = axis === 'y' ? 0.36 : 0.62;

        const bob = extractAnim > 0.05 ? Math.sin(elapsed * 2.4) * 0.032 * extractAnim : 0;
        pitMesh.position.set(
          THREE.MathUtils.lerp(restX, targetX, extractAnim),
          THREE.MathUtils.lerp(restY, targetY, extractAnim) + bob,
          THREE.MathUtils.lerp(restZ, targetZ, extractAnim)
        );
        pitMesh.rotation.set(
          extractAnim * 0.16,
          extractAnim * (0.45 + elapsed * 0.45) + (1 - extractAnim) * 0.62 * splitAnim,
          0
        );
        const s = 1 + pulseAmount * 0.14 + extractAnim * 0.08;
        pitMesh.scale.setScalar(s);
      },
    };
  }

  // 2. 仁果家族（红苹果 / 青苹果 / 雪梨）：五角星 5 颗籽或双心皮 2 颗籽立体浮升拆出！
  if (itemId === 'apple' || itemId === 'green_apple' || itemId === 'pear') {
    const seedMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b1504,
      roughness: 0.18,
      clearcoat: 0.88,
      clearcoatRoughness: 0.09,
    });
    const rSeed = Math.max(0.048, rBase * 0.09);
    const seedGeo = new THREE.SphereGeometry(rSeed, 14, 12);
    seedGeo.scale(0.56, 1.46, 0.44);

    const isStar = (itemId === 'apple' || itemId === 'green_apple') && axis === 'y';
    const count = isStar ? 5 : 2;
    const seeds: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(seedGeo, seedMat);
      m.castShadow = true;
      m.renderOrder = 9;
      tagPickable(m, corePartId, pickables);
      centerGroup.add(m);
      seeds.push(m);
    }

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.04;
        const pulse = 1 + pulseAmount * 0.18;
        if (isStar) {
          const ringRad = rBase * (0.24 + extractAnim * 0.22);
          const liftY = 0.015 + extractAnim * 0.46 + Math.sin(elapsed * 2.6) * 0.025 * extractAnim;
          seeds.forEach((seed, i) => {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + extractAnim * elapsed * 0.35;
            seed.position.set(pbrB.coreU + Math.cos(a) * ringRad, liftY, pbrB.coreV + Math.sin(a) * ringRad);
            seed.rotation.set(Math.PI / 2 - extractAnim * 0.45, 0, -a - Math.PI / 2);
            seed.scale.setScalar((1 + extractAnim * 0.32) * pulse);
          });
        } else {
          // 纵切：双籽向前上方优雅滑出
          seeds.forEach((seed, i) => {
            const side = i === 0 ? -1 : 1;
            const spread = 0.12 + extractAnim * 0.18;
            const zOut = 0.12 + extractAnim * 0.62;
            const bob = Math.sin(elapsed * 2.6 + i) * 0.025 * extractAnim;
            seed.position.set(side * spread, pbrB.coreV + extractAnim * 0.08 + bob, pbrB.coreU + zOut);
            seed.rotation.set(0.25 * extractAnim, side * 0.35 + extractAnim * elapsed * 0.4, side * 0.22);
            seed.scale.setScalar((0.75 + extractAnim * 0.55) * pulse);
          });
        }
      },
    };
  }

  // 3. 三文鱼矢状面生物解剖（3D 鲜红鳃弓 + 银白珍珠气囊鱼鳔 + 雪白分节脊椎骨刺！）
  if (itemId === 'salmon') {
    const fishW = scaledSize.x; // ~2.64
    const fishH = scaledSize.y; // ~1.06（含背鳍）

    // 3a. 头部 4 层弧形鲜红鳃弓（紧凑贴合鳃盖后方腔室，绝不垂落鱼颌下方）
    const gillGroup = new THREE.Group();
    const gillMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      roughness: 0.24,
      clearcoat: 0.78,
    });
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(fishH * (0.072 + i * 0.015), 0.011, 10, 22, Math.PI * 0.72),
        gillMat
      );
      arch.position.set(-fishW * 0.275 + i * 0.026, -fishH * 0.045, i * 0.008);
      arch.rotation.z = -Math.PI * 0.36;
      arch.castShadow = true;
      arch.renderOrder = 10;
      gillGroup.add(arch);
    }
    tagPickable(gillGroup, firstPartId, pickables);

    // 3b. 银白珍珠光泽两室气囊鱼鳔（精致修长双腔气囊，显露周围橘红 W 形肌节）
    const bladderGroup = new THREE.Group();
    const bladderMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f8fc,
      roughness: 0.12,
      metalness: 0.14,
      clearcoat: 0.96,
      clearcoatRoughness: 0.06,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.1,
    });
    const lobeA = new THREE.Mesh(new THREE.SphereGeometry(fishH * 0.074, 24, 18), bladderMat);
    lobeA.scale.set(2.25, 0.72, 0.72);
    lobeA.position.set(-0.08, -fishH * 0.065, 0);
    const lobeB = new THREE.Mesh(new THREE.SphereGeometry(fishH * 0.058, 20, 16), bladderMat);
    lobeB.scale.set(1.75, 0.64, 0.64);
    lobeB.position.set(0.15, -fishH * 0.052, 0);
    bladderGroup.add(lobeA, lobeB);
    bladderGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.renderOrder = 11;
      }
    });
    tagPickable(bladderGroup, midPartId, pickables);

    // 3c. 雪白分节鱼脊椎（14 节椎体骨珠 + 背/腹斜刺，醒目居于鱼鳔正上方背轴线上）
    const spineGroup = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xfdfaf2,
      roughness: 0.36,
      metalness: 0.06,
    });
    const spineLen = fishW * 0.58;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.008, spineLen, 10), boneMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(fishW * 0.06, fishH * 0.045, 0);
    spineGroup.add(rod);
    const vertebraGeo = new THREE.SphereGeometry(0.019, 10, 8);
    const ribGeo = new THREE.CylinderGeometry(0.006, 0.0035, fishH * 0.16, 6);
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const rx = -fishW * 0.21 + t * spineLen * 0.94;
      const ribLenScale = 0.58 + Math.sin(t * Math.PI) * 0.62;

      const bead = new THREE.Mesh(vertebraGeo, boneMat);
      bead.scale.set(1.15, 0.92 - t * 0.28, 0.92 - t * 0.28);
      bead.position.set(rx, fishH * 0.045, 0.004);
      spineGroup.add(bead);

      const dorsal = new THREE.Mesh(ribGeo, boneMat);
      dorsal.scale.set(1, ribLenScale * 0.85, 1);
      dorsal.position.set(rx + 0.025, fishH * 0.045 + fishH * 0.065 * ribLenScale, 0);
      dorsal.rotation.z = -0.48;
      const ventral = new THREE.Mesh(ribGeo, boneMat);
      ventral.scale.set(1, ribLenScale * 0.95, 1);
      ventral.position.set(rx + 0.032, fishH * 0.045 - fishH * 0.072 * ribLenScale, 0);
      ventral.rotation.z = 0.44;
      spineGroup.add(dorsal, ventral);
    }
    spineGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.renderOrder = 10;
      }
    });
    tagPickable(spineGroup, corePartId, pickables);

    centerGroup.add(gillGroup, bladderGroup, spineGroup);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.12 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const s = 0.01 + 0.99 * e;
        const pulse = 1 + pulseAmount * 0.12;
        const bob = Math.sin(elapsed * 2.4) * 0.018 * e;

        gillGroup.position.set(-0.04 * e, 0.01 * e + bob * 0.5, 0.24 * e + 0.05);
        gillGroup.scale.setScalar(s * pulse);

        bladderGroup.position.set(0.01, -0.02 * e + bob, 0.36 * e + 0.07);
        bladderGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.14 * e;
        bladderGroup.scale.setScalar(s * pulse);

        spineGroup.position.set(0.02, 0.05 * e + bob * 0.4, 0.26 * e + 0.05);
        spineGroup.scale.setScalar(s * pulse);
      },
    };
  }

  // 4. 柑橘家族（砂糖橘 / 柠檬 / 青柠）：晶莹半透明 3D 月牙心皮囊瓣立体抽离！
  if (itemId === 'tangerine' || itemId === 'lemon' || itemId === 'lime') {
    const colorMap: Record<string, number> = {
      tangerine: 0xf97316,
      lemon: 0xfacc15,
      lime: 0x84cc16,
    };
    const wedgeShape = new THREE.Shape();
    const wr = rBase * 0.72;
    wedgeShape.moveTo(0, 0);
    wedgeShape.absarc(0, 0, wr, -0.34, 0.34, false);
    wedgeShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: wr * 0.42,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 4,
    });
    wedgeGeo.center();

    const wedgeMat = new THREE.MeshPhysicalMaterial({
      color: colorMap[itemId],
      roughness: 0.14,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      transmission: 0.18,
      transparent: true,
      opacity: 0.94,
    });
    const wedgeMesh = new THREE.Mesh(wedgeGeo, wedgeMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.renderOrder = 10;

    // 柔和白色囊衣镶边
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.55 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wr * 0.48, 0.012, 8, 24, Math.PI * 0.75), rimMat);
    rim.position.set(wr * 0.02, 0, 0);
    rim.rotation.z = -0.38;
    wedgeMesh.add(rim);

    tagPickable(wedgeMesh, midPartId, pickables);
    centerGroup.add(wedgeMesh);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const bob = Math.sin(elapsed * 2.5) * 0.03 * e;
        if (axis === 'y') {
          wedgeMesh.position.set(0.08 * e, 0.34 * e + 0.08 + bob, 0.52 * e + 0.12);
        } else {
          wedgeMesh.position.set(0, 0.08 * e + bob, 0.68 * e + 0.1);
        }
        wedgeMesh.rotation.set(0.32, elapsed * 0.55 * e + 0.4, 0.18);
        wedgeMesh.scale.setScalar((0.05 + 0.95 * e) * (1 + pulseAmount * 0.15));
      },
    };
  }

  // 5. 大蒜复合鳞茎：中心木质蒜薹轴 + 7 瓣玉白立体蒜瓣放射拆解！
  if (itemId === 'garlic') {
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0xd6c79c, roughness: 0.72 });
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, rBase * 1.45, 12), stalkMat);
    stalk.castShadow = true;
    stalk.renderOrder = 9;
    tagPickable(stalk, corePartId, pickables);
    centerGroup.add(stalk);

    const cloveMat = new THREE.MeshPhysicalMaterial({
      color: 0xfefae0,
      roughness: 0.24,
      clearcoat: 0.62,
      clearcoatRoughness: 0.22,
    });
    const cloveGeo = new THREE.SphereGeometry(rBase * 0.28, 18, 14);
    cloveGeo.scale(0.68, 1.42, 0.85);
    const cloves: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(cloveGeo, cloveMat);
      m.castShadow = true;
      m.renderOrder = 10;
      tagPickable(m, midPartId, pickables);
      centerGroup.add(m);
      cloves.push(m);
    }

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const s = 0.02 + 0.98 * e;
        const pulse = 1 + pulseAmount * 0.14;
        const liftY = axis === 'y' ? 0.36 * e + 0.05 : 0.06 * e;
        const zOff = axis === 'y' ? 0.14 * e : 0.54 * e;

        stalk.position.set(0, liftY, zOff);
        stalk.scale.setScalar(s * pulse);

        cloves.forEach((clove, i) => {
          const a = (i / 7) * Math.PI * 2 + elapsed * 0.28 * e;
          const rad = rBase * (0.34 + 0.68 * e);
          const bob = Math.sin(elapsed * 2.4 + i * 0.9) * 0.024 * e;
          clove.position.set(Math.cos(a) * rad, liftY + bob, zOff + Math.sin(a) * rad * (axis === 'y' ? 1 : 0.45));
          clove.rotation.set(Math.sin(a) * 0.35 * e, -a, -Math.cos(a) * 0.35 * e);
          clove.scale.setScalar(s * pulse);
        });
      },
    };
  }

  // 6. 甜玉米颖果穗轴：10 粒金黄饱满 3D 玉米颖果绕髓心放射弹开！
  if (itemId === 'corn') {
    const kernelMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const kernelGeo = new THREE.SphereGeometry(rBase * 0.22, 14, 12);
    kernelGeo.scale(0.85, 0.78, 1.32);
    const kernels: THREE.Mesh[] = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(kernelGeo, kernelMat);
      m.castShadow = true;
      m.renderOrder = 10;
      tagPickable(m, firstPartId, pickables);
      centerGroup.add(m);
      kernels.push(m);
    }
    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const s = 0.02 + 0.98 * e;
        const pulse = 1 + pulseAmount * 0.15;
        const liftY = axis === 'y' ? 0.36 * e + 0.06 : 0.04;
        kernels.forEach((k, i) => {
          const a = (i / 10) * Math.PI * 2 + elapsed * 0.3 * e;
          const rad = rBase * (0.48 + 0.56 * e);
          const bob = Math.sin(elapsed * 2.8 + i) * 0.02 * e;
          k.position.set(Math.cos(a) * rad, liftY + bob, Math.sin(a) * rad);
          k.rotation.set(0, -a + Math.PI / 2, 0);
          k.scale.setScalar(s * pulse);
        });
      },
    };
  }

  // 7. 石榴红宝石假种皮晶粒群（9 颗晶莹剔透立体石榴籽绽放！）
  if (itemId === 'pomegranate') {
    const arilMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc143c,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transmission: 0.25,
      transparent: true,
      opacity: 0.95,
    });
    const arilGeo = new THREE.DodecahedronGeometry(rBase * 0.16, 1);
    const arils: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(arilGeo, arilMat);
      m.castShadow = true;
      m.renderOrder = 10;
      tagPickable(m, corePartId, pickables);
      centerGroup.add(m);
      arils.push(m);
    }
    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const s = 0.02 + 0.98 * e;
        const pulse = 1 + pulseAmount * 0.16;
        arils.forEach((m, i) => {
          const a = (i / 9) * Math.PI * 2 + elapsed * 0.35 * e;
          const ring = i === 0 ? 0 : rBase * (0.28 + 0.38 * e);
          const bob = Math.sin(elapsed * 2.5 + i * 0.7) * 0.028 * e;
          m.position.set(
            Math.cos(a) * ring,
            (axis === 'y' ? 0.36 * e : pbrB.coreV + Math.sin(a) * ring * 0.72) + bob,
            (axis === 'y' ? Math.sin(a) * ring : 0.62 * e + 0.08) + (i % 2) * 0.06 * e
          );
          m.rotation.set(elapsed * 0.4 + i, elapsed * 0.5, i);
          m.scale.setScalar(s * pulse);
        });
      },
    };
  }

  // 8. 胡萝卜直根维管解剖：3D 中心木质部柱（Xylem）从外侧韧皮部（Phloem）套筒抽出！
  if (itemId === 'carrot') {
    const xylemMat = new THREE.MeshPhysicalMaterial({
      color: 0xfdba74,
      roughness: 0.32,
      clearcoat: 0.55,
    });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    const grp = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 0.24, rBase * 0.12, rBase * 2.1, 20), xylemMat);
    const cambiumRing = new THREE.Mesh(new THREE.TorusGeometry(rBase * 0.27, 0.016, 10, 24), ringMat);
    cambiumRing.rotation.x = Math.PI / 2;
    cambiumRing.position.y = rBase * 0.3;
    grp.add(cyl, cambiumRing);
    grp.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.renderOrder = 10;
      }
    });
    tagPickable(grp, midPartId, pickables);
    centerGroup.add(grp);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const bob = Math.sin(elapsed * 2.4) * 0.025 * e;
        if (axis === 'y') {
          grp.position.set(0, 0.42 * e + bob, 0.18 * e);
          grp.rotation.set(0.18 * e, elapsed * 0.4 * e, 0);
        } else {
          grp.position.set(0, 0.06 * e + bob, 0.62 * e + 0.06);
          grp.rotation.set(0.22, elapsed * 0.4 * e, Math.PI / 2);
        }
        grp.scale.setScalar((0.04 + 0.96 * e) * (1 + pulseAmount * 0.15));
      },
    };
  }

  // 9. 洋葱鳞茎套叠分层：3 层乳白鳞叶环 + 中心嫩绿芽芯如俄罗斯套娃向上展开！
  if (itemId === 'onion') {
    const rings: THREE.Mesh[] = [];
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: 0xfaf6ea,
      roughness: 0.2,
      clearcoat: 0.78,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const rad = rBase * (0.58 - i * 0.15);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.92, rad, rBase * 0.34, 28, 1, true),
        ringMat
      );
      mesh.castShadow = true;
      mesh.renderOrder = 9 + i;
      tagPickable(mesh, midPartId, pickables);
      centerGroup.add(mesh);
      rings.push(mesh);
    }
    const shootMat = new THREE.MeshPhysicalMaterial({ color: 0x84cc16, roughness: 0.28, clearcoat: 0.55 });
    const shoot = new THREE.Mesh(new THREE.ConeGeometry(rBase * 0.12, rBase * 0.55, 16), shootMat);
    shoot.castShadow = true;
    shoot.renderOrder = 12;
    tagPickable(shoot, corePartId, pickables);
    centerGroup.add(shoot);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const s = 0.03 + 0.97 * e;
        const pulse = 1 + pulseAmount * 0.14;
        const zFwd = axis === 'y' ? 0.12 * e : 0.56 * e;
        rings.forEach((m, i) => {
          const lift = (0.14 + i * 0.16) * e + Math.sin(elapsed * 2.2 + i) * 0.015 * e;
          m.position.set(0, lift, zFwd);
          m.rotation.set(axis === 'y' ? 0 : 0.25, elapsed * 0.25 * e, 0);
          m.scale.setScalar(s * pulse);
        });
        shoot.position.set(0, 0.58 * e + Math.sin(elapsed * 2.6) * 0.02 * e, zFwd);
        shoot.scale.setScalar(s * pulse);
      },
    };
  }

  // 10. 红甜椒中轴胎座籽锥 + 南瓜/奶油南瓜乳白瓜籽环 + 苦瓜红宝石假种皮籽 + 西红柿籽冻
  if (
    itemId === 'bell_pepper' ||
    itemId === 'pumpkin' ||
    itemId === 'butternut_squash' ||
    itemId === 'tomato' ||
    itemId === 'bitter_melon' ||
    itemId === 'cucumber' ||
    itemId === 'zucchini'
  ) {
    const seedGroup = new THREE.Group();
    if (itemId === 'bell_pepper') {
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.52 });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rBase * 0.24, rBase * 0.72, 18), coneMat);
      cone.rotation.x = Math.PI;
      seedGroup.add(cone);
      const sMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.4 });
      const sGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.014, 10);
      for (let i = 0; i < 14; i++) {
        const a = i * 2.39996;
        const yPos = -rBase * 0.24 + (i / 14) * rBase * 0.48;
        const rad = rBase * (0.1 + ((yPos + rBase * 0.36) / (rBase * 0.72)) * 0.16);
        const sMesh = new THREE.Mesh(sGeo, sMat);
        sMesh.position.set(Math.cos(a) * rad, yPos, Math.sin(a) * rad);
        sMesh.rotation.set(Math.PI / 2, a, 0);
        seedGroup.add(sMesh);
      }
    } else {
      const seedColor =
        itemId === 'bitter_melon'
          ? 0xdc2626
          : itemId === 'tomato'
            ? 0xfacc15
            : itemId === 'cucumber' || itemId === 'zucchini'
              ? 0xecfccb
              : 0xfef3c7;
      const sMat = new THREE.MeshPhysicalMaterial({
        color: seedColor,
        roughness: itemId === 'bitter_melon' || itemId === 'tomato' ? 0.14 : 0.38,
        clearcoat: itemId === 'bitter_melon' || itemId === 'tomato' ? 0.94 : 0.32,
      });
      const sGeo = new THREE.SphereGeometry(rBase * (itemId === 'tomato' ? 0.075 : 0.115), 12, 10);
      sGeo.scale(0.55, 1.4, 0.32);
      const count = itemId === 'tomato' ? 8 : 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const rad = rBase * 0.32;
        const m = new THREE.Mesh(sGeo, sMat);
        m.position.set(Math.cos(a) * rad, Math.sin(a) * rad * 0.72, (i % 2) * 0.03);
        m.rotation.z = a + Math.PI / 2;
        seedGroup.add(m);
      }
    }
    seedGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.renderOrder = 10;
      }
    });
    tagPickable(seedGroup, corePartId, pickables);
    centerGroup.add(seedGroup);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const bob = Math.sin(elapsed * 2.5) * 0.028 * e;
        if (axis === 'y') {
          seedGroup.position.set(0, 0.38 * e + 0.04 + bob, 0.22 * e);
          seedGroup.rotation.set(Math.PI / 2 - 0.38 * e, elapsed * 0.45 * e, 0);
        } else {
          seedGroup.position.set(0, pbrB.coreV + 0.04 * e + bob, 0.62 * e + 0.08);
          seedGroup.rotation.set(0.18 * e, elapsed * 0.45 * e, 0);
        }
        seedGroup.scale.setScalar((0.04 + 0.96 * e) * (1 + pulseAmount * 0.15));
      },
    };
  }

  // 11. 浆果、真菌与花茎核心（猕猴桃 / 火龙果 / 草莓 / 葡萄 / 香蕉 / 香菇菌褶孢子 / 西兰花花蕾 / 小白菜菜心）
  if (
    itemId === 'kiwi' ||
    itemId === 'dragon_fruit' ||
    itemId === 'strawberry' ||
    itemId === 'grape' ||
    itemId === 'banana' ||
    itemId === 'mushroom' ||
    itemId === 'broccoli' ||
    itemId === 'bok_choy'
  ) {
    const coreGroup = new THREE.Group();
    if (itemId === 'mushroom') {
      // 3D 辐射状香菇菌褶环 + 漂浮金色微小孢子珠
      const gillMat = new THREE.MeshStandardMaterial({ color: 0xe7d7b8, roughness: 0.65, side: THREE.DoubleSide });
      const plateGeo = new THREE.BoxGeometry(rBase * 0.56, 0.08, 0.012);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const p = new THREE.Mesh(plateGeo, gillMat);
        p.position.set(Math.cos(a) * rBase * 0.22, 0.04, Math.sin(a) * rBase * 0.22);
        p.rotation.y = -a;
        coreGroup.add(p);
      }
      const sporeMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, roughness: 0.22, clearcoat: 0.7 });
      const spGeo = new THREE.SphereGeometry(0.024, 10, 8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sp = new THREE.Mesh(spGeo, sporeMat);
        sp.position.set(Math.cos(a) * rBase * 0.42, -0.14 - (i % 2) * 0.06, Math.sin(a) * rBase * 0.42);
        coreGroup.add(sp);
      }
    } else if (itemId === 'broccoli' || itemId === 'bok_choy') {
      // 放大 3D 绿花蕾小簇 / 嫩菜心芽尖
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.48 });
      const budMat = new THREE.MeshStandardMaterial({
        color: itemId === 'broccoli' ? 0x15803d : 0xd9f99d,
        roughness: 0.52,
      });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, rBase * 0.7, 12), stemMat);
      coreGroup.add(stem);
      const bGeo = new THREE.SphereGeometry(rBase * 0.14, 12, 10);
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rad = i === 0 ? 0 : rBase * 0.18;
        const b = new THREE.Mesh(bGeo, budMat);
        b.position.set(Math.cos(a) * rad, rBase * 0.34 + (i === 0 ? 0.06 : 0), Math.sin(a) * rad);
        coreGroup.add(b);
      }
    } else if (itemId === 'banana') {
      // 香蕉三心皮奶白果肉圆片 + 3 颗微黑退化胚珠
      const discMat = new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, roughness: 0.36, clearcoat: 0.3 });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(rBase * 0.56, rBase * 0.56, 0.1, 24), discMat);
      disc.rotation.x = Math.PI / 2;
      coreGroup.add(disc);
      const dotMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.4 });
      const dotGeo = new THREE.SphereGeometry(0.022, 8, 8);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(Math.cos(a) * rBase * 0.14, Math.sin(a) * rBase * 0.14, 0.056);
        coreGroup.add(dot);
      }
    } else {
      // 猕猴桃 / 火龙果 / 草莓 / 葡萄：立体光泽小种子放射群
      const seedCol =
        itemId === 'strawberry' ? 0xeab308 : itemId === 'grape' ? 0x5c3418 : 0x18181b;
      const sMat = new THREE.MeshPhysicalMaterial({ color: seedCol, roughness: 0.16, clearcoat: 0.9 });
      const count = itemId === 'grape' ? 2 : itemId === 'strawberry' ? 6 : 10;
      const sGeo = new THREE.SphereGeometry(itemId === 'grape' ? 0.06 : 0.036, 12, 10);
      sGeo.scale(0.6, 1.45, 0.48);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const rad = count === 2 ? 0.14 : rBase * 0.36;
        const m = new THREE.Mesh(sGeo, sMat);
        m.position.set(Math.cos(a) * rad, Math.sin(a) * rad, (i % 2) * 0.04);
        m.rotation.z = a + Math.PI / 2;
        coreGroup.add(m);
      }
    }

    coreGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.renderOrder = 10;
      }
    });
    tagPickable(coreGroup, corePartId, pickables);
    centerGroup.add(coreGroup);

    return {
      centerGroup,
      embeddedGroup,
      pickables,
      update(splitAnim, extractAnim, elapsed, pulseAmount) {
        centerGroup.visible = splitAnim > 0.1 && extractAnim > 0.02;
        const e = THREE.MathUtils.smoothstep(extractAnim, 0, 1);
        const bob = Math.sin(elapsed * 2.5) * 0.028 * e;
        if (axis === 'y') {
          coreGroup.position.set(0, 0.4 * e + 0.04 + bob, 0.18 * e);
        } else {
          coreGroup.position.set(0, pbrB.coreV + 0.05 * e + bob, 0.62 * e + 0.08);
        }
        coreGroup.rotation.set(0.2 * e, elapsed * 0.45 * e, 0);
        coreGroup.scale.setScalar((0.04 + 0.96 * e) * (1 + pulseAmount * 0.16));
      },
    };
  }

  return null;
}
