import * as THREE from 'three';
import type { ObstacleKind } from './rules';

export interface ProceduralTextures {
  trackBed: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  building: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Track bed & ballast texture
  const trackCanvas = document.createElement('canvas');
  trackCanvas.width = 256;
  trackCanvas.height = 256;
  const tctx = trackCanvas.getContext('2d')!;
  tctx.fillStyle = '#242b38';
  tctx.fillRect(0, 0, 256, 256);
  // Subtle concrete/ballast grain
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    tctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
    tctx.fillRect(x, y, 3, 3);
  }
  // Lane divider lines
  tctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
  tctx.fillRect(84, 0, 4, 256);
  tctx.fillRect(168, 0, 4, 256);
  const trackBed = new THREE.CanvasTexture(trackCanvas);
  trackBed.colorSpace = THREE.SRGBColorSpace;
  trackBed.wrapS = THREE.RepeatWrapping;
  trackBed.wrapT = THREE.RepeatWrapping;
  trackBed.repeat.set(1, 6);
  trackBed.anisotropy = maxAnisotropy;

  // 2. Diagonal hazard stripe texture
  const hazCanvas = document.createElement('canvas');
  hazCanvas.width = 128;
  hazCanvas.height = 128;
  const hctx = hazCanvas.getContext('2d')!;
  hctx.fillStyle = '#f59e0b';
  hctx.fillRect(0, 0, 128, 128);
  hctx.fillStyle = '#18181b';
  for (let i = -128; i < 256; i += 32) {
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + 16, 0);
    hctx.lineTo(i - 48, 128);
    hctx.lineTo(i - 64, 128);
    hctx.closePath();
    hctx.fill();
  }
  const hazard = new THREE.CanvasTexture(hazCanvas);
  hazard.colorSpace = THREE.SRGBColorSpace;
  hazard.wrapS = THREE.RepeatWrapping;
  hazard.wrapT = THREE.RepeatWrapping;
  hazard.anisotropy = maxAnisotropy;

  // 3. Skyscraper lit window grid texture
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 512;
  const bctx = bCanvas.getContext('2d')!;
  bctx.fillStyle = '#1a233a';
  bctx.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 12; col++) {
      const hash = (row * 31 + col * 17) % 11;
      if (hash < 4) {
        bctx.fillStyle = '#38bdf8';
      } else if (hash < 7) {
        bctx.fillStyle = '#fde68a';
      } else if (hash < 9) {
        bctx.fillStyle = '#283556';
      } else {
        bctx.fillStyle = '#1e2942';
      }
      bctx.fillRect(10 + col * 20, 8 + row * 16, 12, 9);
    }
  }
  const building = new THREE.CanvasTexture(bCanvas);
  building.colorSpace = THREE.SRGBColorSpace;
  building.wrapS = THREE.RepeatWrapping;
  building.wrapT = THREE.RepeatWrapping;
  building.anisotropy = maxAnisotropy;

  // 4. Radial contact shadow disc texture
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sctx = sCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 10, 20, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 20, 0.34)');
  grad.addColorStop(1, 'rgba(6, 10, 20, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return { trackBed, hazard, building, contactShadow };
}

export interface MaterialPalette {
  jacket: THREE.MeshStandardMaterial;
  jacketAccent: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  shoe: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  helmet: THREE.MeshStandardMaterial;
  visor: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalChrome: THREE.MeshStandardMaterial;
  railSteel: THREE.MeshStandardMaterial;
  viaductConcrete: THREE.MeshStandardMaterial;
  sleeperConcrete: THREE.MeshStandardMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  barrierPost: THREE.MeshStandardMaterial;
  gantryBeam: THREE.MeshStandardMaterial;
  roadblockRed: THREE.MeshStandardMaterial;
  trainBody: THREE.MeshStandardMaterial;
  trainTrim: THREE.MeshStandardMaterial;
  trainGlass: THREE.MeshStandardMaterial;
  headlightGlow: THREE.MeshStandardMaterial;
  cyanGlow: THREE.MeshStandardMaterial;
  amberGlow: THREE.MeshStandardMaterial;
  coinGold: THREE.MeshStandardMaterial;
  buildingFacade: THREE.MeshStandardMaterial;
  buildingConcrete: THREE.MeshStandardMaterial;
  treeTrunk: THREE.MeshStandardMaterial;
  treeFoliage: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
}

export function createMaterials(tex: ProceduralTextures): MaterialPalette {
  return {
    jacket: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65, metalness: 0.12 }),
    jacketAccent: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.15 }),
    pants: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.78, metalness: 0.06 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.1 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65, metalness: 0.02 }),
    helmet: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55, metalness: 0.08 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.82, metalness: 0.02 }),
    metalDark: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }),
    metalChrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 }),
    railSteel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.86 }),
    viaductConcrete: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.trackBed,
      roughness: 0.84,
      metalness: 0.06,
    }),
    sleeperConcrete: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.05 }),
    hazardStripe: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.hazard,
      roughness: 0.48,
      metalness: 0.15,
    }),
    barrierPost: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.6 }),
    gantryBeam: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 }),
    roadblockRed: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.52, metalness: 0.15 }),
    trainBody: new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28, metalness: 0.42 }),
    trainTrim: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.55 }),
    trainGlass: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 }),
    headlightGlow: new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
    cyanGlow: new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
    amberGlow: new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xf97316,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
    coinGold: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.92,
    }),
    buildingFacade: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.building,
      roughness: 0.45,
      metalness: 0.35,
    }),
    buildingConcrete: new THREE.MeshStandardMaterial({ color: 0x263148, roughness: 0.75, metalness: 0.2 }),
    treeTrunk: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88, metalness: 0.02 }),
    treeFoliage: new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.72, metalness: 0.04 }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  };
}

export interface RunnerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shadowDisc: THREE.Mesh;
}

/**
 * Builds an articulated 12-part 3D Boy Street Runner pivoted at bottom-center.
 * Features baseball cap, sculpted hair, hoodie & vest, sporty backpack, denim joggers, and high-top sneakers.
 */
export function createRunnerModel(mats: MaterialPalette): RunnerRig {
  const root = new THREE.Group();

  const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.68, 24), mats.contactShadow);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.82;
  root.add(bodyPivot);

  // Torso group (hoodie, puffer vest, hood fold, sporty backpack)
  const torso = new THREE.Group();
  bodyPivot.add(torso);

  const hoodie = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.29), mats.jacket);
  hoodie.position.y = 0.26;
  hoodie.castShadow = true;
  torso.add(hoodie);

  // Warm orange-amber vest panels flanking the front/sides
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.44, 0.32), mats.jacketAccent);
  vest.position.set(0, 0.29, 0.01);
  vest.castShadow = true;
  torso.add(vest);

  // Folded hood collar around neck
  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 8, 16), mats.jacket);
  hoodCollar.rotation.x = Math.PI / 2 + 0.18;
  hoodCollar.position.set(0, 0.54, 0.05);
  torso.add(hoodCollar);

  // Sporty backpack on back (+Z faces camera)
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), mats.metalDark);
  backpack.position.set(0, 0.29, 0.22);
  backpack.castShadow = true;
  torso.add(backpack);

  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.06), mats.helmet);
  packPocket.position.set(0, 0.2, 0.32);
  torso.add(packPocket);

  const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.07), mats.cyanGlow);
  packStripe.position.set(0, 0.38, 0.31);
  torso.add(packStripe);

  // Boy Head: Neck + Face + Eyes + Hair + Baseball Cap
  const head = new THREE.Group();
  head.position.set(0, 0.58, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.1, 10), mats.skin);
  neck.position.y = 0.03;
  head.add(neck);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), mats.skin);
  face.position.y = 0.18;
  face.castShadow = true;
  head.add(face);

  // Expressive eyes facing forward (-Z)
  const eyeGeo = new THREE.SphereGeometry(0.025, 8, 8);
  for (const sx of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(eyeGeo, mats.visor);
    eye.position.set(sx, 0.19, -0.165);
    head.add(eye);
  }

  // Dark hair tufts at back & sides under cap
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.16, 0.2), mats.visor);
  hairBack.position.set(0, 0.17, 0.09);
  head.add(hairBack);

  const hairBang = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), mats.visor);
  hairBang.position.set(0, 0.27, -0.14);
  hairBang.rotation.x = 0.15;
  head.add(hairBang);

  // Baseball Cap Crown (vibrant red) + White Front Panel + Curved Brim
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.192, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mats.helmet,
  );
  capCrown.position.y = 0.21;
  capCrown.rotation.x = 0.12;
  capCrown.castShadow = true;
  head.add(capCrown);

  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), mats.shoe);
  capButton.position.set(0, 0.4, 0.02);
  head.add(capButton);

  // Cap brim facing backward/upward stylishly or forward-angled; forward (-Z) reads clearly in profile
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.19), mats.helmet);
  capBrim.position.set(0, 0.25, -0.19);
  capBrim.rotation.x = 0.14;
  head.add(capBrim);

  // Articulated Arms (hoodie sleeves + skin forearms + sporty wristbands)
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32, 0.45, 0);

    const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.066, 0.22, 10), mats.jacket);
    upperSleeve.position.y = -0.11;
    upperSleeve.castShadow = true;
    arm.add(upperSleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.18, 10), mats.skin);
    forearm.position.y = -0.29;
    forearm.castShadow = true;
    arm.add(forearm);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 10), mats.helmet);
    band.position.y = -0.32;
    arm.add(band);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 10), mats.skin);
    hand.position.y = -0.4;
    arm.add(hand);

    torso.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Articulated Legs + Denim Joggers + High-Top Street Sneakers
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.135, 0, 0);

    const pantLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.56, 12), mats.pants);
    pantLeg.position.y = -0.28;
    pantLeg.castShadow = true;
    leg.add(pantLeg);

    const sneakerUpper = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.31), mats.helmet);
    sneakerUpper.position.set(0, -0.61, -0.04);
    sneakerUpper.castShadow = true;
    leg.add(sneakerUpper);

    const sneakerToe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.1), mats.shoe);
    sneakerToe.position.set(0, -0.63, -0.18);
    leg.add(sneakerToe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.34), mats.shoe);
    sole.position.set(0, -0.69, -0.05);
    leg.add(sole);

    bodyPivot.add(leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  return {
    root,
    bodyPivot,
    torso,
    head,
    armL,
    armR,
    legL,
    legR,
    shadowDisc,
  };
}

/**
 * Builds composite 3D coin mesh (outer rim + core disc + raised diamond emblem).
 */
export function createCoinModel(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 10, 22), mats.coinGold);
  g.add(rim);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 20), mats.coinGold);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);

  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), mats.amberGlow);
  emblem.scale.set(0.8, 1.1, 0.45);
  g.add(emblem);

  return g;
}

/**
 * Builds composite 3D obstacles grounded at y = 0.
 */
export function createObstacleModel(kind: ObstacleKind, mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'LOW_BARRIER') {
    // 5-part railway jump barrier
    const postGeo = new THREE.BoxGeometry(0.16, 0.96, 0.18);
    const footGeo = new THREE.BoxGeometry(0.32, 0.1, 0.48);
    for (const sx of [-0.95, 0.95]) {
      const post = new THREE.Mesh(postGeo, mats.barrierPost);
      post.position.set(sx, 0.48, 0);
      post.castShadow = true;
      g.add(post);

      const foot = new THREE.Mesh(footGeo, mats.metalDark);
      foot.position.set(sx, 0.05, 0);
      g.add(foot);

      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 10), mats.amberGlow);
      beacon.position.set(sx, 1.0, 0);
      g.add(beacon);
    }

    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.44, 0.16), mats.hazardStripe);
    rail.position.y = 0.72;
    rail.castShadow = true;
    g.add(rail);
  } else if (kind === 'HIGH_OVERHEAD') {
    // 7-part overhead gantry requiring a slide underneath (open y=0..1.08)
    const colGeo = new THREE.BoxGeometry(0.22, 3.05, 0.26);
    const baseGeo = new THREE.BoxGeometry(0.42, 0.14, 0.46);
    for (const sx of [-1.18, 1.18]) {
      const col = new THREE.Mesh(colGeo, mats.gantryBeam);
      col.position.set(sx, 1.525, 0);
      col.castShadow = true;
      g.add(col);

      const base = new THREE.Mesh(baseGeo, mats.metalDark);
      base.position.set(sx, 0.07, 0);
      g.add(base);
    }

    const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.56, 0.42), mats.hazardStripe);
    lowerBar.position.y = 1.38;
    lowerBar.castShadow = true;
    g.add(lowerBar);

    const upperPanel = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.18, 0.36), mats.gantryBeam);
    upperPanel.position.y = 2.26;
    upperPanel.castShadow = true;
    g.add(upperPanel);

    const neonSign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.4), mats.amberGlow);
    neonSign.position.y = 2.26;
    g.add(neonSign);
  } else if (kind === 'ROADBLOCK') {
    // 6-part tall concrete & steel transit roadblock (requires lane switch)
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.7, 1.24), mats.sleeperConcrete);
    base.position.y = 0.35;
    base.castShadow = true;
    g.add(base);

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.35, 0.96), mats.roadblockRed);
    body.position.y = 1.36;
    body.castShadow = true;
    g.add(body);

    const stripeBar = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.42, 1.02), mats.hazardStripe);
    stripeBar.position.y = 1.68;
    g.add(stripeBar);

    for (const sx of [-0.72, 0.72]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 10), mats.amberGlow);
      pod.position.set(sx, 2.15, 0);
      g.add(pod);
    }
  } else {
    // PARKED_CAR or MOVING_TRAIN: 9-part articulated cyber-metro carriage
    const isMoving = kind === 'MOVING_TRAIN';
    const length = isMoving ? 10.8 : 8.8;

    // Bogies / wheels
    const bogieGeo = new THREE.BoxGeometry(2.1, 0.42, 1.6);
    for (const sz of [-length * 0.3, length * 0.3]) {
      const bogie = new THREE.Mesh(bogieGeo, mats.metalDark);
      bogie.position.set(0, 0.21, sz);
      g.add(bogie);
    }

    // Main hull
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(2.28, 2.52, length - 0.8),
      isMoving ? mats.trainBody : mats.metalDark,
    );
    hull.position.set(0, 1.68, -0.2);
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    // Roof fairing & HVAC pods
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, length - 1.2), mats.trainTrim);
    roof.position.set(0, 3.04, -0.2);
    g.add(roof);

    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 2.2), mats.metalChrome);
    hvac.position.set(0, 3.2, -0.6);
    g.add(hvac);

    // Aerodynamic front nose facing +Z (toward oncoming player)
    const nose = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 1.15, 1.6, 8),
      isMoving ? mats.trainTrim : mats.hazardStripe,
    );
    nose.rotation.x = Math.PI / 2;
    nose.scale.set(1.0, 1.0, 1.45);
    nose.position.set(0, 1.38, length * 0.5 - 0.65);
    nose.castShadow = true;
    g.add(nose);

    // Front cockpit windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 0.36), mats.trainGlass);
    windshield.position.set(0, 2.28, length * 0.5 - 0.48);
    windshield.rotation.x = -0.22;
    g.add(windshield);

    // Side trim stripes
    const trimBand = new THREE.Mesh(
      new THREE.BoxGeometry(2.34, 0.22, length - 0.9),
      isMoving ? mats.cyanGlow : mats.jacketAccent,
    );
    trimBand.position.set(0, 1.35, -0.2);
    g.add(trimBand);

    // Twin glowing headlights on front (+Z)
    const lightMat = isMoving ? mats.headlightGlow : mats.amberGlow;
    for (const sx of [-0.68, 0.68]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.14, 12), lightMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(sx, 0.96, length * 0.5 + 0.12);
      g.add(lamp);
    }
  }

  return g;
}
