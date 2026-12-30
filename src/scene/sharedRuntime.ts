import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type FrameTickCallback = (dt: number) => void;

/**
 * 3D 影子猜猜乐专用深靛蓝哑光雕塑剪影材质（保留柔和棚拍轮廓光立体感，彻底隐去原色与贴图）
 */
const SILHOUETTE_MATERIAL = new THREE.MeshStandardMaterial({
  name: '__silhouette_mystery__',
  color: new THREE.Color(0x1b2b46),
  roughness: 0.56,
  metalness: 0.08,
  envMapIntensity: 0.55,
  side: THREE.DoubleSide,
});

/**
 * 在不破坏原始材质引用的前提下，安全切换任意 3D 节点树的剪影模式
 * - 自动跳过 WebGL Stencil 辅助写入网格（colorWrite === false）
 * - 关闭剪影时 100% 还原原始 PBR / 光学玻璃 / 多材质数组
 */
export function applySilhouetteToGroup(
  root: THREE.Object3D,
  enabled: boolean,
  savedMaterials: WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>
): void {
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;

    if (enabled) {
      if (savedMaterials.has(mesh)) return;
      const cur = mesh.material;
      const mats = Array.isArray(cur) ? cur : [cur];
      // 跳过 Stencil 隐形通道网格
      if (mats.every((m) => m && m.colorWrite === false)) return;
      savedMaterials.set(mesh, cur);
      mesh.material = Array.isArray(cur) ? mats.map(() => SILHOUETTE_MATERIAL) : SILHOUETTE_MATERIAL;
    } else {
      const orig = savedMaterials.get(mesh);
      if (orig !== undefined) {
        mesh.material = orig;
        savedMaterials.delete(mesh);
      }
    }
  });
}

/**
 * 全局常驻单 WebGL 渲染引擎（全生命周期只创建 1 次上下文、1 次 PMREM 环境与 1 次无界棚拍接影地面）
 * - 开启 stencil: true 支持硬件模板缓冲像素级精准剖切封口
 * - 去除多余木托盘干扰，采用影棚级三点柔光 + 柔和落地投影，100% 聚焦真实 3D 实物本体
 */
export class SharedStageRuntime {
  public readonly container: HTMLElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;
  public readonly standGroup: THREE.Group;
  /** 游戏互动期间锁定点击剖切/敲蛋操作，但保留 360° 自由拖拽旋转观察 */
  public interactionLocked = false;

  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private activeTick: FrameTickCallback | null = null;
  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private lastTime = performance.now();
  private disposed = false;

  private cameraTween: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    t: number;
  } | null = null;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      stencil: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.88;

    const aspect = (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600);
    this.camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 40);
    this.camera.position.copy(this.getDefaultCameraPos());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.75;
    this.controls.maxDistance = 8.8;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI - 0.24;
    this.controls.target.set(0, -0.02, 0);

    this.renderer.domElement.addEventListener('pointerdown', () => {
      this.cameraTween = null;
    });

    this.setupLighting();

    this.standGroup = new THREE.Group();
    this.scene.add(this.standGroup);
    this.buildStudioShadowFloor();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public getResponsiveDistanceScale(): number {
    const aspect = this.camera.aspect || 1;
    if (aspect < 0.72) return 1.34;
    if (aspect < 0.92) return 1.18;
    return 1.0;
  }

  public getDefaultCameraPos(): THREE.Vector3 {
    const s = this.getResponsiveDistanceScale();
    return new THREE.Vector3(0.36 * s, 0.84 * s, 5.25 * s);
  }

  /** 将无形接影地面精准对齐至当前实物底面，保留真实落地影但绝无托盘遮挡 */
  public setStandHeight(y: number): void {
    this.standGroup.position.y = y;
  }

  public setActiveTick(cb: FrameTickCallback | null): void {
    this.activeTick = cb;
  }

  /** 开启/关闭 360° 轻柔自动旋转（供 3D 影子猜猜乐与分类互动展示，用户手指拖动时可自然接管） */
  public setAutoSpin(enabled: boolean, speed = 2.0): void {
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = speed;
  }

  public animateCameraTo(endPos: THREE.Vector3, endTarget: THREE.Vector3): void {
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos: endPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: endTarget.clone(),
      t: 0,
    };
  }

  public snapCameraDefault(): void {
    this.cameraTween = null;
    this.camera.position.copy(this.getDefaultCameraPos());
    this.controls.target.set(0, -0.02, 0);
    this.controls.update();
  }

  public rotateBy(deltaAzimuth: number, deltaPolar: number): void {
    this.cameraTween = null;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += deltaAzimuth;
    sph.phi = Math.max(0.2, Math.min(Math.PI - 0.26, sph.phi + deltaPolar));
    offset.setFromSpherical(sph);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  public zoomBy(factor: number): void {
    this.cameraTween = null;
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.setLength(
      THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance)
    );
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  private setupLighting(): void {
    // 影棚天光漫反射：柔和干净，避免暗部死黑
    this.scene.add(new THREE.HemisphereLight(0xf8fbff, 0xe2e8f0, 0.78));

    // 主棚拍柔光灯（紧致视锥 1024 柔影，兼顾高密度阴影锐度与移动端/弱 GPU 流畅帧率）
    const key = new THREE.DirectionalLight(0xfffaf2, 2.05);
    key.position.set(4.0, 6.8, 4.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1.5;
    key.shadow.camera.far = 16;
    key.shadow.camera.left = -2.4;
    key.shadow.camera.right = 2.4;
    key.shadow.camera.top = 2.4;
    key.shadow.camera.bottom = -2.4;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.014;
    key.shadow.radius = 3.2;
    this.scene.add(key);

    // 侧方柔冷补光，提亮剖面纤维与凹凸微距质感
    const fill = new THREE.DirectionalLight(0xe0efff, 0.88);
    fill.position.set(-4.8, 2.6, 3.2);
    this.scene.add(fill);

    // 温暖轮廓背光，勾勒实物边缘立体空气感
    const rim = new THREE.DirectionalLight(0xfef0c7, 0.92);
    rim.position.set(-1.0, 3.2, -5.2);
    this.scene.add(rim);
  }

  /** 无形棚拍接影地面（彻底去除木托盘，保留自然柔和落地投影与接触阴影） */
  private buildStudioShadowFloor(): void {
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.ShadowMaterial({ opacity: 0.16, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    shadowPlane.receiveShadow = true;
    shadowPlane.renderOrder = -1;
    this.standGroup.add(shadowPlane);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;
    const prev = this.getResponsiveDistanceScale();
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (Math.abs(this.getResponsiveDistanceScale() - prev) > 0.05) {
      this.animateCameraTo(this.getDefaultCameraPos(), new THREE.Vector3(0, -0.02, 0));
    }
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.activeTick) {
      this.activeTick(dt);
    }

    if (this.cameraTween) {
      this.cameraTween.t = Math.min(1, this.cameraTween.t + dt * 2.3);
      const e = 1 - Math.pow(1 - this.cameraTween.t, 3);
      this.camera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, e);
      this.controls.target.lerpVectors(this.cameraTween.startTarget, this.cameraTween.endTarget, e);
      if (this.cameraTween.t >= 1) this.cameraTween = null;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
