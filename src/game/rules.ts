/**
 * Pure gameplay rules, physics math, collision detection, and fair wave generation
 * for Railpulse: Skyline Run. Decoupled from Three.js and DOM for deterministic testing.
 */

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type LaneIndex = 0 | 1 | 2;

export const LANE_WIDTH = 3.0;
export const LANE_POSITIONS: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];

export const PLAYER_HALF_W = 0.36;
export const PLAYER_HALF_D = 0.38;
export const PLAYER_STAND_HEIGHT = 1.72;
export const PLAYER_SLIDE_HEIGHT = 0.82;

export const JUMP_VELOCITY = 14.5;
export const GRAVITY = 38.0;
export const FAST_FALL_VELOCITY = -22.0;
export const SLIDE_DURATION = 0.72;
export const COYOTE_TIME = 0.1;
export const INPUT_BUFFER_TIME = 0.14;

export const BASE_SPEED = 11.5;
export const MAX_SPEED = 21.5;
export const SPEED_RAMP_PER_METER = 0.002;
export const COIN_SPEED_BOOST = 0.16;

export type ObstacleKind =
  | 'LOW_BARRIER'
  | 'HIGH_OVERHEAD'
  | 'ROADBLOCK'
  | 'PARKED_CAR'
  | 'MOVING_TRAIN';

export interface ObstacleSpec {
  kind: ObstacleKind;
  minY: number;
  maxY: number;
  halfW: number;
  halfD: number;
  extraSpeed: number;
  passableBy: 'jump' | 'slide' | 'lane';
}

export const OBSTACLE_SPECS: Record<ObstacleKind, ObstacleSpec> = {
  LOW_BARRIER: {
    kind: 'LOW_BARRIER',
    minY: 0,
    maxY: 1.02,
    halfW: 1.05,
    halfD: 0.34,
    extraSpeed: 0,
    passableBy: 'jump',
  },
  HIGH_OVERHEAD: {
    kind: 'HIGH_OVERHEAD',
    minY: 1.06,
    maxY: 3.1,
    halfW: 1.15,
    halfD: 0.38,
    extraSpeed: 0,
    passableBy: 'slide',
  },
  ROADBLOCK: {
    kind: 'ROADBLOCK',
    minY: 0,
    maxY: 2.35,
    halfW: 1.08,
    halfD: 0.65,
    extraSpeed: 0,
    passableBy: 'lane',
  },
  PARKED_CAR: {
    kind: 'PARKED_CAR',
    minY: 0,
    maxY: 3.1,
    halfW: 1.14,
    halfD: 4.4,
    extraSpeed: 0,
    passableBy: 'lane',
  },
  MOVING_TRAIN: {
    kind: 'MOVING_TRAIN',
    minY: 0,
    maxY: 3.25,
    halfW: 1.14,
    halfD: 5.4,
    extraSpeed: 12.5,
    passableBy: 'lane',
  },
};

export interface PlayerState {
  lane: LaneIndex;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  slideBufferTimer: number;
  slideTimer: number;
  isSliding: boolean;
  staggerTimer: number;
}

export interface PlayerInputEdge {
  moveLeft?: boolean;
  moveRight?: boolean;
  jump?: boolean;
  slide?: boolean;
}

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: LaneIndex;
  x: number;
  z: number;
  active: boolean;
}

export interface CoinEntity {
  id: number;
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface WaveSpawnItem {
  kind: ObstacleKind;
  lane: LaneIndex;
  zOffset: number;
}

export interface WaveCoinItem {
  lane: LaneIndex;
  y: number;
  zOffset: number;
}

export interface WavePlan {
  obstacles: WaveSpawnItem[];
  coins: WaveCoinItem[];
  nextWaveSpacing: number;
}

export function createInitialPlayerState(): PlayerState {
  return {
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    slideBufferTimer: 0,
    slideTimer: 0,
    isSliding: false,
    staggerTimer: 0,
  };
}

export function clampLane(lane: number): LaneIndex {
  if (lane <= 0) return 0;
  if (lane >= 2) return 2;
  return 1;
}

export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * factor;
}

export interface StepResult {
  jumped: boolean;
  landed: boolean;
  startedSlide: boolean;
  switchedLane: boolean;
}

export function stepPlayerPhysics(
  player: PlayerState,
  input: PlayerInputEdge,
  dt: number,
): StepResult {
  const result: StepResult = {
    jumped: false,
    landed: false,
    startedSlide: false,
    switchedLane: false,
  };

  if (input.moveLeft && player.lane > 0) {
    player.lane = clampLane(player.lane - 1);
    result.switchedLane = true;
  }
  if (input.moveRight && player.lane < 2) {
    player.lane = clampLane(player.lane + 1);
    result.switchedLane = true;
  }

  const targetX = LANE_POSITIONS[player.lane];
  player.x = dampValue(player.x, targetX, 16, dt);
  if (Math.abs(player.x - targetX) < 0.002) {
    player.x = targetX;
  }

  if (input.jump) {
    player.jumpBufferTimer = INPUT_BUFFER_TIME;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  if (input.slide) {
    player.slideBufferTimer = INPUT_BUFFER_TIME;
  } else {
    player.slideBufferTimer = Math.max(0, player.slideBufferTimer - dt);
  }

  if (player.grounded) {
    player.coyoteTimer = COYOTE_TIME;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  // Trigger jump if buffered and grounded/coyote
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.isSliding = false;
    player.slideTimer = 0;
    result.jumped = true;
  }

  // Trigger slide or fast-fall
  if (player.slideBufferTimer > 0) {
    if (player.grounded) {
      if (!player.isSliding || player.slideTimer < SLIDE_DURATION * 0.65) {
        player.isSliding = true;
        player.slideTimer = SLIDE_DURATION;
        result.startedSlide = true;
      }
      player.slideBufferTimer = 0;
    } else if (player.vy > FAST_FALL_VELOCITY) {
      // Fast-fall straight into a slide upon landing
      player.vy = FAST_FALL_VELOCITY;
    }
  }

  // Advance slide timer
  if (player.isSliding) {
    player.slideTimer -= dt;
    if (player.slideTimer <= 0) {
      player.isSliding = false;
      player.slideTimer = 0;
    }
  }

  // Vertical integration
  if (!player.grounded) {
    const wasAboveGround = player.y > 0;
    player.vy -= GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.grounded = true;
      if (wasAboveGround) {
        result.landed = true;
      }
      if (player.slideBufferTimer > 0) {
        player.isSliding = true;
        player.slideTimer = SLIDE_DURATION;
        player.slideBufferTimer = 0;
        result.startedSlide = true;
      }
    }
  }

  return result;
}

export function getPlayerBounds(player: PlayerState) {
  const height = player.isSliding ? PLAYER_SLIDE_HEIGHT : PLAYER_STAND_HEIGHT;
  return {
    minX: player.x - PLAYER_HALF_W,
    maxX: player.x + PLAYER_HALF_W,
    minY: player.y,
    maxY: player.y + height,
    minZ: -PLAYER_HALF_D,
    maxZ: PLAYER_HALF_D,
  };
}

export function checkObstacleCollision(player: PlayerState, obstacle: ObstacleEntity): boolean {
  if (!obstacle.active) return false;
  const spec = OBSTACLE_SPECS[obstacle.kind];
  const pb = getPlayerBounds(player);

  const obMinX = obstacle.x - spec.halfW;
  const obMaxX = obstacle.x + spec.halfW;
  const obMinY = spec.minY;
  const obMaxY = spec.maxY;
  const obMinZ = obstacle.z - spec.halfD;
  const obMaxZ = obstacle.z + spec.halfD;

  // Forgiving 5cm margin on edges so near-misses feel fair
  const margin = 0.04;
  return (
    pb.maxX - margin > obMinX &&
    pb.minX + margin < obMaxX &&
    pb.maxY - margin > obMinY &&
    pb.minY + margin < obMaxY &&
    pb.maxZ - margin > obMinZ &&
    pb.minZ + margin < obMaxZ
  );
}

export function checkCoinCollection(player: PlayerState, coin: CoinEntity): boolean {
  if (coin.collected) return false;
  const height = player.isSliding ? PLAYER_SLIDE_HEIGHT : PLAYER_STAND_HEIGHT;
  const playerCenterY = player.y + height * 0.5;
  const dx = Math.abs(player.x - coin.x);
  const dy = Math.abs(playerCenterY - coin.y);
  const dz = Math.abs(coin.z);
  return dx < 0.95 && dy < 1.05 && dz < 0.95;
}

export function computeSpeed(distance: number, coins = 0): number {
  const speed = BASE_SPEED + coins * COIN_SPEED_BOOST + distance * SPEED_RAMP_PER_METER;
  return Math.min(MAX_SPEED, speed);
}

export function computeScore(distance: number, coins: number): number {
  return Math.floor(distance) + coins * 15;
}

/**
 * Generates a fair 3-lane wave of obstacles and coin lines.
 * Always guarantees at least one passable lane (open, jumpable barrier, or slideable gantry).
 */
export function generateWave(
  distance: number,
  speed: number,
  rng: () => number = Math.random,
): WavePlan {
  const obstacles: WaveSpawnItem[] = [];
  const coins: WaveCoinItem[] = [];

  const difficulty = Math.min(1, distance / 900);
  const lanes: LaneIndex[] = [0, 1, 2];

  // Shuffle lanes deterministically using provided rng
  const shuffled = [...lanes];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const safeLane = shuffled[0];
  const otherA = shuffled[1];
  const otherB = shuffled[2];

  // Early game (first ~60m): simple single-lane obstacle + inviting coin line
  if (distance < 55) {
    const firstKind: ObstacleKind = rng() < 0.55 ? 'LOW_BARRIER' : 'HIGH_OVERHEAD';
    obstacles.push({ kind: firstKind, lane: otherA, zOffset: 0 });
    for (let k = 0; k < 4; k++) {
      coins.push({ lane: safeLane, y: 0.9, zOffset: -k * 2.2 });
    }
    return {
      obstacles,
      coins,
      nextWaveSpacing: Math.max(24, speed * 1.18),
    };
  }

  // Choose obstacle count (1 or 2 hard blockers, or 3 with at least 1 jump/slide passable)
  const roll = rng();

  if (roll < 0.28) {
    // Pattern A: 2 hard blockers + 1 open lane with coins
    const kindA: ObstacleKind = rng() < 0.45 ? 'MOVING_TRAIN' : rng() < 0.7 ? 'PARKED_CAR' : 'ROADBLOCK';
    const kindB: ObstacleKind = rng() < 0.5 ? 'ROADBLOCK' : 'PARKED_CAR';
    obstacles.push({ kind: kindA, lane: otherA, zOffset: 0 });
    obstacles.push({ kind: kindB, lane: otherB, zOffset: kindA === 'MOVING_TRAIN' ? -4 : 0 });

    for (let k = 0; k < 5; k++) {
      coins.push({ lane: safeLane, y: 0.9, zOffset: -k * 2.1 + 3 });
    }
  } else if (roll < 0.58) {
    // Pattern B: Jump barrier or slide gantry on safeLane + blockers on others
    const passKind: ObstacleKind = rng() < 0.5 ? 'LOW_BARRIER' : 'HIGH_OVERHEAD';
    obstacles.push({ kind: passKind, lane: safeLane, zOffset: 0 });

    if (difficulty > 0.2 || rng() < 0.65) {
      obstacles.push({
        kind: rng() < 0.5 ? 'ROADBLOCK' : 'PARKED_CAR',
        lane: otherA,
        zOffset: 0,
      });
    }
    if (difficulty > 0.45 && rng() < 0.6) {
      obstacles.push({
        kind: rng() < 0.4 ? 'MOVING_TRAIN' : 'ROADBLOCK',
        lane: otherB,
        zOffset: 0,
      });
    }

    if (passKind === 'LOW_BARRIER') {
      // Coin arc guiding jump over the barrier
      coins.push({ lane: safeLane, y: 1.1, zOffset: 2.2 });
      coins.push({ lane: safeLane, y: 2.05, zOffset: 0 });
      coins.push({ lane: safeLane, y: 1.1, zOffset: -2.2 });
    } else {
      // Low coin trail guiding slide under the gantry
      for (let k = -1; k <= 1; k++) {
        coins.push({ lane: safeLane, y: 0.55, zOffset: k * 2.0 });
      }
    }
  } else if (roll < 0.82) {
    // Pattern C: Express moving train + staggered low barrier + clear lane
    obstacles.push({ kind: 'MOVING_TRAIN', lane: otherA, zOffset: -5 });
    obstacles.push({ kind: 'LOW_BARRIER', lane: otherB, zOffset: 2 });
    for (let k = 0; k < 4; k++) {
      coins.push({ lane: safeLane, y: 0.9, zOffset: -k * 2.3 + 2 });
    }
  } else {
    // Pattern D: Triple challenge — 1 train, 1 roadblock, 1 jump/slide lane (always passable!)
    const passKind: ObstacleKind = rng() < 0.5 ? 'LOW_BARRIER' : 'HIGH_OVERHEAD';
    obstacles.push({ kind: passKind, lane: safeLane, zOffset: 0 });
    obstacles.push({ kind: 'ROADBLOCK', lane: otherA, zOffset: 0 });
    obstacles.push({
      kind: difficulty > 0.3 ? 'MOVING_TRAIN' : 'PARKED_CAR',
      lane: otherB,
      zOffset: -2,
    });
    coins.push({
      lane: safeLane,
      y: passKind === 'LOW_BARRIER' ? 2.0 : 0.55,
      zOffset: 0,
    });
  }

  const minSpacing = Math.max(20, speed * (0.98 - difficulty * 0.22));
  const maxSpacing = minSpacing + 7;
  const nextWaveSpacing = minSpacing + rng() * (maxSpacing - minSpacing);

  return {
    obstacles,
    coins,
    nextWaveSpacing,
  };
}

export interface StoredProgress {
  bestScore: number;
  totalCoins: number;
  muted: boolean;
}

const STORAGE_KEYS = {
  bestScore: 'railpulse_best_score',
  totalCoins: 'railpulse_total_coins',
  muted: 'railpulse_muted',
} as const;

export function loadProgress(storage?: Pick<Storage, 'getItem'>): StoredProgress {
  if (!storage) {
    return { bestScore: 0, totalCoins: 0, muted: false };
  }
  const rawBest = Number(storage.getItem(STORAGE_KEYS.bestScore) ?? '0');
  const rawCoins = Number(storage.getItem(STORAGE_KEYS.totalCoins) ?? '0');
  const rawMuted = storage.getItem(STORAGE_KEYS.muted) === 'true';
  return {
    bestScore: Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0,
    totalCoins: Number.isFinite(rawCoins) && rawCoins > 0 ? Math.floor(rawCoins) : 0,
    muted: rawMuted,
  };
}

export function saveRunProgress(
  score: number,
  runCoins: number,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): { bestScore: number; totalCoins: number; isNewBest: boolean } {
  const prev = loadProgress(storage);
  const finalScore = Math.max(0, Math.floor(score));
  const isNewBest = finalScore > prev.bestScore;
  const bestScore = Math.max(prev.bestScore, finalScore);
  const totalCoins = prev.totalCoins + Math.max(0, Math.floor(runCoins));

  if (storage) {
    storage.setItem(STORAGE_KEYS.bestScore, String(bestScore));
    storage.setItem(STORAGE_KEYS.totalCoins, String(totalCoins));
  }

  return { bestScore, totalCoins, isNewBest };
}

export function saveMutedState(muted: boolean, storage?: Pick<Storage, 'setItem'>): void {
  if (storage) {
    storage.setItem(STORAGE_KEYS.muted, muted ? 'true' : 'false');
  }
}
