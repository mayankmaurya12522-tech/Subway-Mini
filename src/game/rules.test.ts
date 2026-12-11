import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANE_POSITIONS,
  OBSTACLE_SPECS,
  checkCoinCollection,
  checkObstacleCollision,
  computeScore,
  computeSpeed,
  createInitialPlayerState,
  generateWave,
  loadProgress,
  saveRunProgress,
  stepPlayerPhysics,
  type CoinEntity,
  type ObstacleEntity,
} from './rules';

test('lane switching clamps within 3 lanes and damps smoothly toward lane X', () => {
  const player = createInitialPlayerState();
  assert.equal(player.lane, 1);

  stepPlayerPhysics(player, { moveLeft: true }, 0.016);
  assert.equal(player.lane, 0);

  stepPlayerPhysics(player, { moveLeft: true }, 0.016);
  assert.equal(player.lane, 0);

  stepPlayerPhysics(player, { moveRight: true }, 0.016);
  assert.equal(player.lane, 1);

  stepPlayerPhysics(player, { moveRight: true }, 0.016);
  assert.equal(player.lane, 2);

  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(player, {}, 0.016);
  }
  assert.ok(Math.abs(player.x - LANE_POSITIONS[2]) < 0.01);
});

test('jumping clears low railway barrier and returns cleanly to ground', () => {
  const player = createInitialPlayerState();
  const res = stepPlayerPhysics(player, { jump: true }, 0.016);
  assert.equal(res.jumped, true);
  assert.equal(player.grounded, false);

  let peakY = 0;
  let landed = false;
  for (let i = 0; i < 80; i++) {
    const step = stepPlayerPhysics(player, {}, 0.016);
    if (player.y > peakY) peakY = player.y;
    if (step.landed) landed = true;
  }

  assert.ok(peakY > OBSTACLE_SPECS.LOW_BARRIER.maxY + 0.5);
  assert.equal(landed, true);
  assert.equal(player.y, 0);
  assert.equal(player.grounded, true);
});

test('sliding lowers hitbox under high overhead gantry without colliding', () => {
  const player = createInitialPlayerState();
  const gantry: ObstacleEntity = {
    id: 1,
    kind: 'HIGH_OVERHEAD',
    lane: 1,
    x: 0,
    z: 0,
    active: true,
  };

  // Standing hits the overhead gantry
  assert.equal(checkObstacleCollision(player, gantry), true);

  // Sliding passes cleanly underneath
  const res = stepPlayerPhysics(player, { slide: true }, 0.016);
  assert.equal(res.startedSlide, true);
  assert.equal(player.isSliding, true);
  assert.equal(checkObstacleCollision(player, gantry), false);
});

test('solid obstacles collide when in same lane and miss when switched', () => {
  const player = createInitialPlayerState();
  const train: ObstacleEntity = {
    id: 2,
    kind: 'MOVING_TRAIN',
    lane: 1,
    x: 0,
    z: 0,
    active: true,
  };
  assert.equal(checkObstacleCollision(player, train), true);

  train.lane = 0;
  train.x = LANE_POSITIONS[0];
  assert.equal(checkObstacleCollision(player, train), false);
});

test('coin collection detects proximity in active lane and ignores collected coins', () => {
  const player = createInitialPlayerState();
  const coin: CoinEntity = {
    id: 10,
    lane: 1,
    x: 0,
    y: 0.9,
    z: 0.2,
    collected: false,
  };

  assert.equal(checkCoinCollection(player, coin), true);
  coin.collected = true;
  assert.equal(checkCoinCollection(player, coin), false);
});

test('wave generator always leaves at least one passable lane across 500 waves', () => {
  let seed = 42;
  const deterministicRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 500; i++) {
    const distance = i * 6;
    const speed = computeSpeed(distance);
    const wave = generateWave(distance, speed, deterministicRng);

    const blockedLanes = new Set<number>();
    for (const ob of wave.obstacles) {
      if (OBSTACLE_SPECS[ob.kind].passableBy === 'lane') {
        blockedLanes.add(ob.lane);
      }
    }
    assert.ok(blockedLanes.size < 3, `Impossible wave generated at distance=${distance}`);
    assert.ok(wave.nextWaveSpacing >= 18);
  }
});

test('scoring, speed ramp, and localStorage high score persistence work accurately', () => {
  assert.equal(computeSpeed(0, 0), 11.5);
  assert.ok(computeSpeed(0, 10) > computeSpeed(0, 0));
  assert.ok(computeSpeed(0, 10) < 15);
  assert.equal(computeSpeed(5000, 200), 21.5);
  assert.equal(computeSpeed(10000, 500), 21.5);
  assert.equal(computeScore(120.7, 4), 180);

  const mockStore = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mockStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mockStore.set(k, v);
    },
  };

  const first = saveRunProgress(250, 12, storage);
  assert.equal(first.bestScore, 250);
  assert.equal(first.totalCoins, 12);
  assert.equal(first.isNewBest, true);

  const second = saveRunProgress(190, 5, storage);
  assert.equal(second.bestScore, 250);
  assert.equal(second.totalCoins, 17);
  assert.equal(second.isNewBest, false);

  const loaded = loadProgress(storage);
  assert.equal(loaded.bestScore, 250);
  assert.equal(loaded.totalCoins, 17);
});
