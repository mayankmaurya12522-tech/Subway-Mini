import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import {
  createCoinModel,
  createMaterials,
  createObstacleModel,
  createProceduralTextures,
  createRunnerModel,
} from './models';
import {
  BASE_SPEED,
  LANE_POSITIONS,
  MAX_SPEED,
  OBSTACLE_SPECS,
  checkCoinCollection,
  checkObstacleCollision,
  computeScore,
  computeSpeed,
  createInitialPlayerState,
  dampValue,
  generateWave,
  loadProgress,
  saveMutedState,
  saveRunProgress,
  stepPlayerPhysics,
  type CoinEntity,
  type GamePhase,
  type ObstacleEntity,
  type ObstacleKind,
  type PlayerInputEdge,
} from './rules';
import { createWorldEnvironment } from './world';

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  distance: number;
  coins: number;
  bestScore: number;
  totalCoins: number;
  speed: number;
  isNewBest: boolean;
  muted: boolean;
}

interface ActiveObstacle extends ObstacleEntity {
  mesh: THREE.Group;
}

interface ActiveCoin extends CoinEntity {
  mesh: THREE.Group;
}

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

const PARTICLE_POOL_SIZE = 120;
const SPAWN_HORIZON_Z = -138;
const DESPAWN_Z = 18;

// Pre-allocated math helpers (Zero-GC in animation loop)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class RailpulseGame {
  private readonly container: HTMLElement;
  private readonly onHudChange: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly audio: GameAudio;

  private readonly mats: ReturnType<typeof createMaterials>;
  private readonly textures: ReturnType<typeof createProceduralTextures>;
  private readonly envTexture: THREE.Texture;
  private readonly runner: ReturnType<typeof createRunnerModel>;
  private readonly world: ReturnType<typeof createWorldEnvironment>;

  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private readonly obstaclePool: Record<ObstacleKind, THREE.Group[]> = {
    LOW_BARRIER: [],
    HIGH_OVERHEAD: [],
    ROADBLOCK: [],
    PARKED_CAR: [],
    MOVING_TRAIN: [],
  };
  private readonly coinPool: THREE.Group[] = [];

  private activeObstacles: ActiveObstacle[] = [];
  private activeCoins: ActiveCoin[] = [];
  private nextEntityId = 1;

  private phase: GamePhase = 'title';
  private player = createInitialPlayerState();
  private distance = 0;
  private runCoins = 0;
  private coinCombo = 0;
  private coinComboTimer = 0;
  private speed = BASE_SPEED;
  private nextWaveDist = 18;
  private bestScore = 0;
  private totalCoins = 0;
  private isNewBest = false;

  // Game feel & feedback timers
  private hitstopTimer = 0;
  private trauma = 0;
  private crashBeatTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private lastBankX = 0;
  private elapsed = 0;
  private lastHudEmit = 0;
  private lastDispatchedScore = -1;

  // Input buffering & touch swipe state
  private pendingInput: PlayerInputEdge = {};
  private touchStartX = 0;
  private touchStartY = 0;
  private touchConsumed = false;

  private frameId = 0;
  private lastTime = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onHudChange: (snapshot: HudSnapshot) => void,
    autostart = false,
  ) {
    this.container = container;
    this.onHudChange = onHudChange;

    const progress = loadProgress(window.localStorage);
    this.bestScore = progress.bestScore;
    this.totalCoins = progress.totalCoins;
    this.audio = new GameAudio(progress.muted);

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x2a5696);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(0x3767a6, 55, 165);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    const baseFov = aspect < 0.78 ? 74 : 62;
    this.camera = new THREE.PerspectiveCamera(baseFov, aspect, 0.1, 220);
    this.camera.position.set(2.4, 3.6, 8.2);
    this.camera.lookAt(0, 1.5, -14);

    // Studio environment reflection for brushed metals and golden coins
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Warm/cool 3-point lighting rig (max 1 shadow caster)
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x334155, 1.15);
    this.scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xfff1d0, 2.2);
    sunKey.position.set(16, 28, 14);
    sunKey.castShadow = !this.isSoftwareGl;
    sunKey.shadow.mapSize.width = 1024;
    sunKey.shadow.mapSize.height = 1024;
    sunKey.shadow.camera.near = 2;
    sunKey.shadow.camera.far = 90;
    sunKey.shadow.camera.left = -18;
    sunKey.shadow.camera.right = 18;
    sunKey.shadow.camera.top = 24;
    sunKey.shadow.camera.bottom = -24;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.02;
    this.scene.add(sunKey);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-14, 12, -22);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.mats = createMaterials(this.textures);

    this.world = createWorldEnvironment(this.scene, this.mats);
    this.runner = createRunnerModel(this.mats);
    this.scene.add(this.runner.root);

    // Pooled InstancedMesh particle ring buffer
    const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        age: 0,
        life: 0.4,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        color: new THREE.Color(0xfbbf24),
      });
      _scale.set(0, 0, 0);
      _pos.set(0, -50, 0);
      _mat4.compose(_pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, new THREE.Color(0xfbbf24));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Pre-warm coin & obstacle pools
    for (let i = 0; i < 36; i++) {
      const c = createCoinModel(this.mats);
      c.visible = false;
      this.scene.add(c);
      this.coinPool.push(c);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();

    if (autostart) {
      this.startRun();
    } else {
      this.setPhase('title');
      this.emitHud(true);
    }

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
    this.audio.setMusicPlaying(next === 'playing');
  }

  public startRun(): void {
    this.audio.unlock();
    this.clearEntities();
    this.player = createInitialPlayerState();
    this.distance = 0;
    this.runCoins = 0;
    this.coinCombo = 0;
    this.coinComboTimer = 0;
    this.speed = BASE_SPEED;
    this.nextWaveDist = 16;
    this.isNewBest = false;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.crashBeatTimer = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.lastBankX = 0;
    this.pendingInput = {};

    this.runner.root.position.set(0, 0, 0);
    this.runner.root.rotation.set(0, 0, 0);
    this.runner.root.scale.set(1, 1, 1);

    // Seed immediate welcoming coin trail and opening obstacles so gameplay engages right away
    for (let i = 0; i < 5; i++) {
      this.spawnCoin(1, 0.9, -15 - i * 2.2);
    }
    this.spawnObstacle('LOW_BARRIER', 1, -40);
    this.spawnCoin(1, 2.0, -40);
    this.spawnCoin(0, 0.9, -38);
    this.spawnCoin(0, 0.9, -42);

    this.spawnObstacle('HIGH_OVERHEAD', 2, -72);
    this.spawnObstacle('ROADBLOCK', 0, -72);
    this.spawnCoin(2, 0.55, -70);
    this.spawnCoin(2, 0.55, -74);

    this.nextWaveDist = 12;

    this.setPhase('playing');
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing' && this.crashBeatTimer <= 0) {
      this.setPhase('paused');
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.lastTime = performance.now();
      this.pendingInput = {};
      this.setPhase('playing');
      this.emitHud(true);
    }
  }

  public returnToTitle(): void {
    this.clearEntities();
    this.player = createInitialPlayerState();
    this.distance = 0;
    this.runCoins = 0;
    this.speed = BASE_SPEED;
    this.crashBeatTimer = 0;
    this.trauma = 0;
    this.runner.root.position.set(0, 0, 0);
    this.runner.root.rotation.set(0, 0, 0);
    this.setPhase('title');
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const nextMuted = !this.audio.isMuted();
    this.audio.setMuted(nextMuted);
    saveMutedState(nextMuted, window.localStorage);
    this.emitHud(true);
  }

  public triggerAction(action: 'left' | 'right' | 'jump' | 'slide'): void {
    if (this.phase !== 'playing' || this.crashBeatTimer > 0) return;
    this.audio.unlock();
    if (action === 'left') this.pendingInput.moveLeft = true;
    if (action === 'right') this.pendingInput.moveRight = true;
    if (action === 'jump') this.pendingInput.jump = true;
    if (action === 'slide') this.pendingInput.slide = true;
  }

  private acquireObstacleMesh(kind: ObstacleKind): THREE.Group {
    const pool = this.obstaclePool[kind];
    if (pool.length > 0) {
      const m = pool.pop()!;
      m.visible = true;
      return m;
    }
    const created = createObstacleModel(kind, this.mats);
    this.scene.add(created);
    return created;
  }

  private releaseObstacleMesh(kind: ObstacleKind, mesh: THREE.Group): void {
    mesh.visible = false;
    this.obstaclePool[kind].push(mesh);
  }

  private acquireCoinMesh(): THREE.Group {
    if (this.coinPool.length > 0) {
      const c = this.coinPool.pop()!;
      c.visible = true;
      return c;
    }
    const created = createCoinModel(this.mats);
    this.scene.add(created);
    return created;
  }

  private releaseCoinMesh(mesh: THREE.Group): void {
    mesh.visible = false;
    this.coinPool.push(mesh);
  }

  private spawnCoin(lane: 0 | 1 | 2, y: number, z: number): void {
    const mesh = this.acquireCoinMesh();
    const x = LANE_POSITIONS[lane];
    mesh.position.set(x, y, z);
    this.activeCoins.push({
      id: this.nextEntityId++,
      lane,
      x,
      y,
      z,
      collected: false,
      mesh,
    });
  }

  private spawnObstacle(kind: ObstacleKind, lane: 0 | 1 | 2, z: number): void {
    const mesh = this.acquireObstacleMesh(kind);
    const x = LANE_POSITIONS[lane];
    mesh.position.set(x, 0, z);
    this.activeObstacles.push({
      id: this.nextEntityId++,
      kind,
      lane,
      x,
      z,
      active: true,
      mesh,
    });
  }

  private clearEntities(): void {
    for (const ob of this.activeObstacles) {
      this.releaseObstacleMesh(ob.kind, ob.mesh);
    }
    this.activeObstacles = [];

    for (const c of this.activeCoins) {
      this.releaseCoinMesh(c.mesh);
    }
    this.activeCoins = [];
  }

  private emitParticles(
    count: number,
    x: number,
    y: number,
    z: number,
    hexColor: number,
    speedSpread: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      slot.active = true;
      slot.age = 0;
      slot.life = 0.28 + Math.random() * 0.25;
      slot.x = x + (Math.random() - 0.5) * 0.35;
      slot.y = y + (Math.random() - 0.5) * 0.35;
      slot.z = z + (Math.random() - 0.5) * 0.35;
      slot.vx = (Math.random() - 0.5) * speedSpread;
      slot.vy = 1.8 + Math.random() * speedSpread * 0.85;
      slot.vz = (Math.random() - 0.5) * speedSpread;
      slot.scale = 0.7 + Math.random() * 0.9;
      slot.color.setHex(hexColor);
    }
  }

  private updateParticles(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _scale.set(0, 0, 0);
        _pos.set(0, -50, 0);
        _mat4.compose(_pos, _quat, _scale);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = 1 - p.age / p.life;
      const s = p.scale * t;
      _pos.set(p.x, p.y, p.z);
      _euler.set(p.age * 7, p.age * 5, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    if (e.repeat) return;

    this.audio.unlock();

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startRun();
      }
      return;
    }

    if (this.phase === 'gameover') {
      if (code === 'Enter' || code === 'KeyR' || code === 'Space') {
        this.startRun();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.togglePause();
      return;
    }

    if (this.phase === 'paused') {
      if (code === 'Enter' || code === 'KeyR') {
        this.startRun();
      }
      return;
    }

    if (this.phase === 'playing') {
      if (code === 'ArrowLeft' || code === 'KeyA') this.triggerAction('left');
      else if (code === 'ArrowRight' || code === 'KeyD') this.triggerAction('right');
      else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') this.triggerAction('jump');
      else if (code === 'ArrowDown' || code === 'KeyS') this.triggerAction('slide');
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length === 0) return;
    this.audio.unlock();
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
    this.touchConsumed = false;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (this.phase !== 'playing' || this.touchConsumed || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - this.touchStartX;
    const dy = e.touches[0].clientY - this.touchStartY;
    const threshold = 26;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    this.touchConsumed = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.triggerAction(dx < 0 ? 'left' : 'right');
    } else {
      this.triggerAction(dy < 0 ? 'jump' : 'slide');
    }
  };

  private handleTouchEnd = (): void => {
    this.touchConsumed = false;
  };

  private handleBlur = (): void => {
    this.pendingInput = {};
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    const baseFov = this.camera.aspect < 0.78 ? 74 : 62;
    this.camera.fov = baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    const el = this.renderer.domElement;
    el.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    el.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    el.addEventListener('touchend', this.handleTouchEnd, { passive: true });
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    const el = this.renderer.domElement;
    el.removeEventListener('touchstart', this.handleTouchStart);
    el.removeEventListener('touchmove', this.handleTouchMove);
    el.removeEventListener('touchend', this.handleTouchEnd);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.phase === 'title') {
      // Atmospheric live world pan + idle jog on the viaduct
      this.world.update(dt, 9.5);
      this.distance += 9.5 * dt;
      this.animateRunner(dt, 9.5, false);

      const camTargetX = Math.sin(this.elapsed * 0.45) * 2.2 + 2.6;
      const camTargetY = 3.2 + Math.sin(this.elapsed * 0.65) * 0.25;
      this.camera.position.x = dampValue(this.camera.position.x, camTargetX, 4, dt);
      this.camera.position.y = dampValue(this.camera.position.y, camTargetY, 4, dt);
      this.camera.position.z = dampValue(this.camera.position.z, 7.6, 4, dt);
      this.camera.lookAt(-0.8, 1.65, -14);
      this.updateParticles(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.updateParticles(dt);
      return;
    }

    // Playing phase
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
      this.updateParticles(dt);
      this.updateCamera(dt);
      return;
    }

    if (this.crashBeatTimer > 0) {
      this.crashBeatTimer -= dt;
      this.trauma = Math.max(0, this.trauma - dt * 1.5);
      this.animateRunnerCrash(dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
      if (this.crashBeatTimer <= 0) {
        const finalScore = computeScore(this.distance, this.runCoins);
        const saved = saveRunProgress(finalScore, this.runCoins, window.localStorage);
        this.bestScore = saved.bestScore;
        this.totalCoins = saved.totalCoins;
        this.isNewBest = saved.isNewBest;
        this.audio.playGameOver();
        this.setPhase('gameover');
        this.emitHud(true);
      }
      return;
    }

    // Consume buffered edge inputs
    const edge = this.pendingInput;
    this.pendingInput = {};

    const stepResult = stepPlayerPhysics(this.player, edge, dt);
    if (stepResult.switchedLane) {
      this.audio.playLaneSwitch();
      this.emitParticles(4, this.player.x, this.player.y + 0.4, 0.2, 0x38bdf8, 3.2);
    }
    if (stepResult.jumped) {
      this.audio.playJump();
      this.squashX = 0.82;
      this.squashY = 1.22;
      this.emitParticles(6, this.player.x, 0.15, 0.2, 0x67e8f9, 3.5);
    }
    if (stepResult.landed) {
      this.squashX = 1.24;
      this.squashY = 0.78;
      this.emitParticles(5, this.player.x, 0.1, 0.1, 0xe2e8f0, 3.0);
    }
    if (stepResult.startedSlide) {
      this.audio.playSlide();
      this.squashX = 1.18;
      this.squashY = 0.82;
      this.emitParticles(6, this.player.x, 0.2, 0.3, 0xfbbf24, 3.5);
    }

    // Advance forward distance & ramp speed (increases noticeably as coins are collected)
    this.speed = computeSpeed(this.distance, this.runCoins);
    const moveDelta = this.speed * dt;
    this.distance += moveDelta;

    if (this.coinComboTimer > 0) {
      this.coinComboTimer -= dt;
      if (this.coinComboTimer <= 0) this.coinCombo = 0;
    }

    // Scroll world viaduct & city
    this.world.update(dt, this.speed);

    // Spawn new obstacle + coin waves
    if (this.distance >= this.nextWaveDist) {
      const wave = generateWave(this.distance, this.speed);
      for (const ob of wave.obstacles) {
        this.spawnObstacle(ob.kind, ob.lane, SPAWN_HORIZON_Z + ob.zOffset);
      }
      for (const c of wave.coins) {
        this.spawnCoin(c.lane, c.y, SPAWN_HORIZON_Z + c.zOffset);
      }
      this.nextWaveDist = this.distance + wave.nextWaveSpacing;
    }

    // Update obstacles & check collisions
    for (let i = this.activeObstacles.length - 1; i >= 0; i--) {
      const ob = this.activeObstacles[i];
      const spec = OBSTACLE_SPECS[ob.kind];
      ob.z += (this.speed + spec.extraSpeed) * dt;
      ob.mesh.position.z = ob.z;

      if (checkObstacleCollision(this.player, ob)) {
        // Trigger heavy crash juice: hitstop, trauma camera shake, impact burst, stagger beat
        this.hitstopTimer = 0.055;
        this.crashBeatTimer = 0.48;
        this.trauma = 0.85;
        this.audio.playCollision();
        this.emitParticles(24, this.player.x, this.player.y + 0.9, 0, 0xf97316, 8.5);
        this.emitParticles(14, this.player.x, this.player.y + 1.0, 0, 0xfef08a, 6.5);
        break;
      }

      if (ob.z > DESPAWN_Z) {
        this.releaseObstacleMesh(ob.kind, ob.mesh);
        this.activeObstacles.splice(i, 1);
      }
    }

    // Update coins & check collection
    for (let i = this.activeCoins.length - 1; i >= 0; i--) {
      const c = this.activeCoins[i];
      c.z += this.speed * dt;
      c.mesh.position.z = c.z;
      c.mesh.position.y = c.y + Math.sin(this.elapsed * 5 + c.id) * 0.1;
      c.mesh.rotation.y += dt * 4.2;

      if (checkCoinCollection(this.player, c)) {
        c.collected = true;
        this.runCoins += 1;
        this.coinCombo += 1;
        this.coinComboTimer = 1.4;
        this.audio.playCoin(this.coinCombo);
        this.emitParticles(8, c.x, c.y, 0, 0xfbbf24, 4.5);
        this.releaseCoinMesh(c.mesh);
        this.activeCoins.splice(i, 1);
        this.emitHud(true);
        continue;
      }

      if (c.z > DESPAWN_Z) {
        this.releaseCoinMesh(c.mesh);
        this.activeCoins.splice(i, 1);
      }
    }

    // Update runner animation, particles, camera, and throttled HUD
    this.animateRunner(dt, this.speed, true);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.emitHud(false);
  }

  private animateRunner(dt: number, runSpeed: number, allowSlideSpark: boolean): void {
    this.runner.root.position.set(this.player.x, this.player.y, 0);

    // Squash & stretch recovery
    this.squashX = dampValue(this.squashX, 1, 14, dt);
    this.squashY = dampValue(this.squashY, 1, 14, dt);
    this.runner.root.scale.set(this.squashX, this.squashY, this.squashX);

    // Contact shadow stays on ground y=0.02 and shrinks gently during jumps
    const shadowScale = Math.max(0.42, 1 - this.player.y * 0.22);
    this.runner.shadowDisc.position.y = -this.player.y + 0.02;
    this.runner.shadowDisc.scale.setScalar(shadowScale);
    this.mats.contactShadow.opacity = 0.72 * shadowScale;

    // Lateral banking into lane switches
    const vx = (this.player.x - this.lastBankX) / Math.max(dt, 0.001);
    this.lastBankX = this.player.x;
    const bankRoll = THREE.MathUtils.clamp(-vx * 0.035, -0.32, 0.32);
    this.runner.root.rotation.z = dampValue(this.runner.root.rotation.z, bankRoll, 16, dt);

    if (this.player.isSliding) {
      this.runner.bodyPivot.position.y = dampValue(this.runner.bodyPivot.position.y, 0.42, 20, dt);
      this.runner.torso.rotation.x = dampValue(this.runner.torso.rotation.x, 0.88, 20, dt);
      this.runner.legL.rotation.x = dampValue(this.runner.legL.rotation.x, -1.35, 20, dt);
      this.runner.legR.rotation.x = dampValue(this.runner.legR.rotation.x, -1.05, 20, dt);
      this.runner.armL.rotation.x = dampValue(this.runner.armL.rotation.x, 0.9, 18, dt);
      this.runner.armR.rotation.x = dampValue(this.runner.armR.rotation.x, -0.7, 18, dt);
      if (allowSlideSpark && Math.random() < 0.45) {
        this.emitParticles(1, this.player.x, 0.12, 0.35, 0xfbbf24, 2.2);
      }
      return;
    }

    this.runner.bodyPivot.position.y = dampValue(this.runner.bodyPivot.position.y, 0.82, 18, dt);

    if (!this.player.grounded) {
      // Dynamic mid-air jump tuck
      const pitch = THREE.MathUtils.clamp(-this.player.vy * 0.025, -0.35, 0.3);
      this.runner.torso.rotation.x = dampValue(this.runner.torso.rotation.x, pitch, 14, dt);
      this.runner.legL.rotation.x = dampValue(this.runner.legL.rotation.x, 0.55, 14, dt);
      this.runner.legR.rotation.x = dampValue(this.runner.legR.rotation.x, -0.65, 14, dt);
      this.runner.armL.rotation.x = dampValue(this.runner.armL.rotation.x, -1.1, 14, dt);
      this.runner.armR.rotation.x = dampValue(this.runner.armR.rotation.x, -0.8, 14, dt);
      return;
    }

    // Distance-synced running stride (no foot skating)
    const phase = this.distance * (0.95 + runSpeed * 0.015);
    const swing = Math.sin(phase);
    const bob = Math.abs(Math.cos(phase)) * 0.09;

    this.runner.bodyPivot.position.y = 0.82 + bob;
    this.runner.torso.rotation.x = dampValue(this.runner.torso.rotation.x, -0.18, 16, dt);
    this.runner.legL.rotation.x = swing * 0.92;
    this.runner.legR.rotation.x = -swing * 0.92;
    this.runner.armL.rotation.x = -swing * 0.85;
    this.runner.armR.rotation.x = swing * 0.85;
  }

  private animateRunnerCrash(dt: number): void {
    this.runner.torso.rotation.x = dampValue(this.runner.torso.rotation.x, 0.65, 12, dt);
    this.runner.root.position.z = dampValue(this.runner.root.position.z, 0.65, 10, dt);
    this.runner.armL.rotation.x = -1.4;
    this.runner.armR.rotation.x = -1.1;
  }

  private updateCamera(dt: number): void {
    const targetX = this.player.x * 0.52;
    const targetY = 3.55 + this.player.y * 0.42;
    const targetZ = 7.4;

    this.camera.position.x = dampValue(this.camera.position.x, targetX, 10, dt);
    this.camera.position.y = dampValue(this.camera.position.y, targetY, 9, dt);
    this.camera.position.z = dampValue(this.camera.position.z, targetZ, 8, dt);

    // Subtle speed FOV kick (preserving wider portrait FOV on mobile)
    const baseFov = this.camera.aspect < 0.78 ? 74 : 62;
    const speedFrac = (this.speed - BASE_SPEED) / Math.max(1, MAX_SPEED - BASE_SPEED);
    const targetFov = baseFov + speedFrac * 5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = dampValue(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shake = this.trauma * this.trauma;
    const shakeX = (Math.random() * 2 - 1) * 0.35 * shake;
    const shakeY = (Math.random() * 2 - 1) * 0.25 * shake;

    this.camera.lookAt(
      this.player.x * 0.35 + shakeX,
      1.35 + this.player.y * 0.25 + shakeY,
      -15,
    );
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    const score = computeScore(this.distance, this.runCoins);
    if (!force && now - this.lastHudEmit < 90 && score === this.lastDispatchedScore) {
      return;
    }
    this.lastHudEmit = now;
    this.lastDispatchedScore = score;
    this.onHudChange({
      phase: this.phase,
      score,
      distance: Math.floor(this.distance),
      coins: this.runCoins,
      bestScore: Math.max(this.bestScore, score),
      totalCoins: this.totalCoins,
      speed: Math.round(this.speed),
      isNewBest: this.isNewBest || (this.phase === 'playing' && score > this.bestScore && this.bestScore > 0),
      muted: this.audio.isMuted(),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else if (obj.material) {
          obj.material.dispose();
        }
      }
    });

    this.textures.trackBed.dispose();
    this.textures.hazard.dispose();
    this.textures.building.dispose();
    this.textures.contactShadow.dispose();
    this.envTexture.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
