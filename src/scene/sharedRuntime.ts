import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createToothAndStandTextures } from './extraTextures';

export type FrameTickCallback = (dt: number) => void;

/**
 * 全局常驻单 WebGL 渲染引擎（全生命周期只创建 1 次上下文、1 次 PMREM 环境与 1 次展台）
 * 彻底消除切换物品时重建 WebGLRenderer、烘焙环境贴图与重编 Shader 造成的卡顿
 */
export class SharedStageRuntime {
  public readonly container: HTMLElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: OrbitControls;
  public readonly standGroup: THREE.Group;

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
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    const aspect = (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600);
    this.camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 40);
    this.camera.position.copy(this.getDefaultCameraPos());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.85;
    this.controls.maxDistance = 8.4;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI - 0.28;
    this.controls.target.set(0, -0.04, 0);

    this.renderer.domElement.addEventListener('pointerdown', () => {
      this.cameraTween = null;
    });

    this.setupLighting();

    this.standGroup = new THREE.Group();
    this.scene.add(this.standGroup);
    this.buildWoodenStand();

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
    return new THREE.Vector3(0.38 * s, 0.88 * s, 5.12 * s);
  }

  public setStandHeight(y: number): void {
    this.standGroup.position.y = y;
  }

  public setActiveTick(cb: FrameTickCallback | null): void {
    this.activeTick = cb;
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
    this.controls.target.set(0, -0.04, 0);
    this.controls.update();
  }

  public rotateBy(deltaAzimuth: number, deltaPolar: number): void {
    this.cameraTween = null;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += deltaAzimuth;
    sph.phi = Math.max(0.22, Math.min(Math.PI - 0.3, sph.phi + deltaPolar));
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
    this.scene.add(new THREE.HemisphereLight(0xf6faff, 0xd8cbb8, 0.68));

    // 1024x1024 柔影在移动/iPad 近景静物上清晰度极佳且 GPU 占用仅为 2048 的 1/4
    const key = new THREE.DirectionalLight(0xfff7ed, 1.95);
    key.position.set(4.2, 6.4, 4.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 16;
    key.shadow.camera.left = -3.3;
    key.shadow.camera.right = 3.3;
    key.shadow.camera.top = 3.3;
    key.shadow.camera.bottom = -3.3;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 3.5;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xdbeafe, 0.75);
    fill.position.set(-4.6, 2.2, 2.5);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xfde68a, 0.88);
    rim.position.set(-1.2, 2.8, -5.2);
    this.scene.add(rim);
  }

  private buildWoodenStand(): void {
    const tex = createToothAndStandTextures();
    const standPts = [
      new THREE.Vector2(0.01, -0.24),
      new THREE.Vector2(1.5, -0.24),
      new THREE.Vector2(1.58, -0.19),
      new THREE.Vector2(1.58, -0.07),
      new THREE.Vector2(1.44, -0.02),
      new THREE.Vector2(0.86, -0.02),
      new THREE.Vector2(0.55, -0.1),
      new THREE.Vector2(0.01, -0.12),
    ];
    const geo = new THREE.LatheGeometry(standPts, 56);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: tex.woodAlbedo,
      normalMap: tex.woodNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.68,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.standGroup.add(mesh);

    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(5.5, 40),
      new THREE.ShadowMaterial({ opacity: 0.14 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.245;
    shadowPlane.receiveShadow = true;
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
      this.animateCameraTo(this.getDefaultCameraPos(), new THREE.Vector3(0, -0.04, 0));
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
