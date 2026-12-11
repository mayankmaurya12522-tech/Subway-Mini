import * as THREE from 'three';
import type { MaterialPalette } from './models';
import { LANE_POSITIONS } from './rules';

export const CHUNK_LENGTH = 36;
export const CHUNK_COUNT = 6;

export interface TrackChunk {
  group: THREE.Group;
  z: number;
}

export interface SkyShuttle {
  group: THREE.Group;
  speed: number;
  dir: 1 | -1;
}

/**
 * Builds a 36m futuristic elevated railway viaduct segment with 3 tracks, sleepers,
 * parapets, streetlights, station canopy (on selected chunks), boulevard trees, and skyscrapers.
 */
function buildTrackChunk(
  index: number,
  mats: MaterialPalette,
  hasStation: boolean,
): THREE.Group {
  const chunk = new THREE.Group();

  // Elevated concrete viaduct deck (top surface at y = 0)
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 0.8, CHUNK_LENGTH),
    mats.viaductConcrete,
  );
  deck.position.set(0, -0.4, 0);
  deck.receiveShadow = true;
  chunk.add(deck);

  // Under-viaduct girder spine for depth
  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.8, CHUNK_LENGTH),
    mats.buildingConcrete,
  );
  spine.position.set(0, -1.7, 0);
  chunk.add(spine);

  // Support piers every chunk
  const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, 16, 2.2), mats.sleeperConcrete);
  pier.position.set(0, -10, 0);
  chunk.add(pier);

  // Side concrete safety parapets + neon trim rail
  for (const sx of [-5.55, 5.55]) {
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.85, CHUNK_LENGTH),
      mats.sleeperConcrete,
    );
    parapet.position.set(sx, 0.425, 0);
    parapet.receiveShadow = true;
    chunk.add(parapet);

    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.1, CHUNK_LENGTH),
      mats.cyanGlow,
    );
    glowStrip.position.set(sx > 0 ? sx - 0.28 : sx + 0.28, 0.72, 0);
    chunk.add(glowStrip);
  }

  // 3 lanes: 2 steel rails per lane + sleepers
  const railGeo = new THREE.BoxGeometry(0.12, 0.12, CHUNK_LENGTH);
  for (const lx of LANE_POSITIONS) {
    for (const rx of [-0.72, 0.72]) {
      const rail = new THREE.Mesh(railGeo, mats.railSteel);
      rail.position.set(lx + rx, 0.06, 0);
      rail.receiveShadow = true;
      chunk.add(rail);
    }
  }

  // Instanced sleepers across all 3 lanes inside this chunk (12 rows * 3 lanes = 36)
  const sleeperGeo = new THREE.BoxGeometry(2.05, 0.06, 0.34);
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, mats.sleeperConcrete, 36);
  const dummy = new THREE.Object3D();
  let sIdx = 0;
  for (let row = 0; row < 12; row++) {
    const sz = -CHUNK_LENGTH * 0.5 + 1.5 + row * 3.0;
    for (const lx of LANE_POSITIONS) {
      dummy.position.set(lx, 0.02, sz);
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  chunk.add(sleeperInst);

  // Street lights along parapets
  for (const sz of [-12, 6]) {
    for (const sx of [-5.75, 5.75]) {
      const sign = sx > 0 ? -1 : 1;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8),
        mats.metalDark,
      );
      pole.position.set(sx, 2.6, sz);
      chunk.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.12), mats.metalChrome);
      arm.position.set(sx + sign * 0.55, 5.15, sz);
      chunk.add(arm);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.24), mats.amberGlow);
      lamp.position.set(sx + sign * 1.05, 5.06, sz);
      chunk.add(lamp);
    }
  }

  // Optional futuristic railway station canopy flanking the tracks
  if (hasStation) {
    for (const side of [-1, 1]) {
      const platX = side * 8.2;
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 1.2, CHUNK_LENGTH * 0.88),
        mats.sleeperConcrete,
      );
      platform.position.set(platX, 0.35, 0);
      platform.receiveShadow = true;
      chunk.add(platform);

      for (const pz of [-10, 0, 10]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.26, 4.6, 10),
          mats.metalChrome,
        );
        pillar.position.set(platX + side * 0.6, 2.9, pz);
        chunk.add(pillar);
      }

      const canopyRoof = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.28, CHUNK_LENGTH * 0.9),
        mats.trainTrim,
      );
      canopyRoof.position.set(platX - side * 0.3, 5.2, 0);
      canopyRoof.rotation.z = side * 0.08;
      chunk.add(canopyRoof);

      const stationSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.65, 9.5),
        mats.cyanGlow,
      );
      stationSign.position.set(platX - side * 2.2, 4.4, 0);
      chunk.add(stationSign);
    }
  }

  // Boulevard trees & planters outside viaduct
  for (const side of [-1, 1]) {
    if (hasStation && side === 1) continue;
    const tx = side * (hasStation ? 12.2 : 8.2);
    for (const tz of [-14, 14]) {
      const planter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 2.2), mats.sleeperConcrete);
      planter.position.set(tx, -0.5, tz);
      chunk.add(planter);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.26, 2.2, 8),
        mats.treeTrunk,
      );
      trunk.position.set(tx, 1.1, tz);
      chunk.add(trunk);

      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.1, 8), mats.treeFoliage);
      crown1.position.set(tx, 2.7, tz);
      chunk.add(crown1);

      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.7, 8), mats.treeFoliage);
      crown2.position.set(tx, 3.85, tz);
      chunk.add(crown2);
    }
  }

  // City skyscrapers on both left and right skyline flanks
  for (const side of [-1, 1]) {
    for (let b = 0; b < 2; b++) {
      const seed = (index * 17 + b * 7 + (side > 0 ? 3 : 11)) % 13;
      const width = 9 + (seed % 5) * 1.4;
      const depth = 11 + (seed % 4) * 1.5;
      const height = 22 + ((seed * 5) % 28);
      const bx = side * (17 + width * 0.5 + (seed % 3) * 2.5);
      const bz = b === 0 ? -9 : 9;

      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        mats.buildingFacade,
      );
      tower.position.set(bx, height * 0.5 - 12, bz);
      chunk.add(tower);

      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.65, 3.2, depth * 0.65),
        mats.buildingConcrete,
      );
      crown.position.set(bx, height - 12 + 1.6, bz);
      chunk.add(crown);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 4.5, 8),
        seed % 2 === 0 ? mats.cyanGlow : mats.amberGlow,
      );
      beacon.position.set(bx, height - 12 + 5.2, bz);
      chunk.add(beacon);
    }
  }

  return chunk;
}

export interface WorldEnvironment {
  chunks: TrackChunk[];
  shuttles: SkyShuttle[];
  groundFloor: THREE.Mesh;
  update: (dt: number, forwardSpeed: number) => void;
}

export function createWorldEnvironment(scene: THREE.Scene, mats: MaterialPalette): WorldEnvironment {
  // Lower city ground plane far below viaduct so horizon has continuous depth (no void box)
  const groundFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 420),
    mats.buildingConcrete,
  );
  groundFloor.rotation.x = -Math.PI / 2;
  groundFloor.position.set(0, -12, -80);
  scene.add(groundFloor);

  const chunks: TrackChunk[] = [];
  for (let i = 0; i < CHUNK_COUNT; i++) {
    const z = 18 - i * CHUNK_LENGTH;
    const group = buildTrackChunk(i, mats, i % 3 === 1);
    group.position.z = z;
    scene.add(group);
    chunks.push({ group, z });
  }

  // Animated background hover-shuttles gliding across the futuristic skyline
  const shuttles: SkyShuttle[] = [];
  for (let i = 0; i < 4; i++) {
    const sg = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 1.3), mats.trainTrim);
    sg.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.24, 1.36), mats.cyanGlow);
    sg.add(stripe);
    const engine = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 1.5), mats.amberGlow);
    engine.position.x = -2.0;
    sg.add(engine);

    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    sg.position.set(dir * -55, 11 + i * 4.5, -35 - i * 24);
    if (dir === -1) sg.rotation.y = Math.PI;
    scene.add(sg);
    shuttles.push({ group: sg, speed: 14 + i * 3.5, dir });
  }

  const update = (dt: number, forwardSpeed: number) => {
    const recycleThreshold = CHUNK_LENGTH * 1.15;
    for (const c of chunks) {
      c.z += forwardSpeed * dt;
      c.group.position.z = c.z;
    }
    // Recycle any chunk that has passed behind the camera
    for (const c of chunks) {
      if (c.z > recycleThreshold) {
        let minZ = c.z;
        for (const other of chunks) {
          if (other.z < minZ) minZ = other.z;
        }
        c.z = minZ - CHUNK_LENGTH;
        c.group.position.z = c.z;
      }
    }

    // Move animated background skyline shuttles
    for (const s of shuttles) {
      s.group.position.x += s.dir * s.speed * dt;
      if (s.dir === 1 && s.group.position.x > 65) s.group.position.x = -65;
      if (s.dir === -1 && s.group.position.x < -65) s.group.position.x = 65;
    }
  };

  return { chunks, shuttles, groundFloor, update };
}
