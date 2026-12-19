export const WORLD = {
  WIDTH: 450,
  HEIGHT: 800,
  CX: 225,
  ROPE_BASE_Y: 610,
  FIXED_DT: 1 / 120,
  MAX_FRAME_DT: 0.05,
  BEST_STORAGE_KEY: 'rope_walking_best_m',
} as const;

export const SKELETON = {
  SPINE: 78,
  NECK: 12,
  HEAD_R: 17,
  SHOULDER_HALF: 17,
  UPPER_ARM: 46,
  FOREARM: 44,
  FAN_RADIUS: 40,
  FAN_SPREAD_RAD: (130 * Math.PI) / 180,
  FAN_RIBS: 9,
  HIP_HALF: 8,
  THIGH: 54,
  SHIN: 54,
  BASE_HIP_HEIGHT: 103,
  STEP_Z_Y_OFFSET: 18,
  STEP_DISTANCE_M: 0.5,
} as const;

export const BALANCE = {
  FALL_ANGLE_RAD: 1.15, // ~66 deg
  DANGER_ANGLE_RAD: 0.68, // ~39 deg
  CREAK_ANGLE_RAD: 0.78, // ~45 deg
  BASE_GRAVITY: 2.65,
  ANGULAR_DAMPING: 0.86,
  TAP_IMPULSE: 0.48,
  TAP_COOLDOWN_S: 0.06,
  HOLD_TORQUE: 4.75,
  // Tap-driven walking energy parameters
  TAP_WALK_BOOST_ALT: 0.46, // Alternating L <-> R taps give strong forward stride
  TAP_WALK_BOOST_SAME: 0.30, // Rapid same-side taps still push forward
  WALK_ENERGY_MAX: 2.15,
  WALK_DECAY_BASE: 0.74,
  WALK_DECAY_LINEAR: 0.56,
  WALK_STEP_SPEED_MULT: 1.92,
  ROPE_MAX_X: 48,
  ROPE_K_Y: 165,
  ROPE_C_Y: 11.5,
  STEP_DIP_IMPULSE: 165,
  FALL_DURATION_S: 0.78,
  SNAPSHOT_DELAY_S: 0.13,
  RESTART_GUARD_MS: 260,
} as const;

export type BiomeId = 'DIRT' | 'CITY' | 'OCEAN' | 'LAVA' | 'CROCODILE' | 'SPACE';

export interface BiomeThreshold {
  id: BiomeId;
  startM: number;
  label: string;
}

export const BIOME_STAGES: readonly BiomeThreshold[] = [
  { id: 'DIRT', startM: 0, label: '흙절벽 협곡' },
  { id: 'CITY', startM: 15, label: '아찔한 빌딩숲' },
  { id: 'OCEAN', startM: 30, label: '망망대해 바다' },
  { id: 'LAVA', startM: 50, label: '용암 흐르는 계곡' },
  { id: 'CROCODILE', startM: 70, label: '악어 떼 늪지대' },
  { id: 'SPACE', startM: 95, label: '은하수 우주 외줄' },
] as const;

export function getBiomeForDistance(distanceM: number): BiomeThreshold {
  for (let i = BIOME_STAGES.length - 1; i >= 0; i--) {
    if (distanceM >= BIOME_STAGES[i].startM) {
      return BIOME_STAGES[i];
    }
  }
  return BIOME_STAGES[0];
}

export interface DifficultyProfile {
  zoneName: string;
  biomeId: BiomeId;
  gravityMult: number;
  ropeK: number;
  ropeC: number;
  ropeLoad: number;
  ropeFeedback: number;
  stepKick: number;
  windBase: number;
  gustEnabled: boolean;
  crossGust: boolean;
  tremorStrength: number;
}

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return a + (b - a) * c;
}

export function getDifficulty(distanceM: number): DifficultyProfile {
  const d = Math.max(0, distanceM);

  // Stage 1: 0 ~ 15m (흙절벽 협곡)
  if (d < 15) {
    const t = d / 15;
    return {
      zoneName: '흙절벽 협곡',
      biomeId: 'DIRT',
      gravityMult: lerp(0.98, 1.12, t),
      ropeK: lerp(92, 68, t),
      ropeC: lerp(8.2, 6.4, t),
      ropeLoad: lerp(155, 240, t),
      ropeFeedback: lerp(0.0014, 0.0024, t),
      stepKick: lerp(0.14, 0.19, t),
      windBase: 0,
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  // Stage 2: 15 ~ 30m (빌딩숲)
  if (d < 30) {
    const t = (d - 15) / 15;
    return {
      zoneName: '아찔한 빌딩숲',
      biomeId: 'CITY',
      gravityMult: lerp(1.12, 1.26, t),
      ropeK: lerp(68, 48, t),
      ropeC: lerp(6.4, 4.7, t),
      ropeLoad: lerp(240, 345, t),
      ropeFeedback: lerp(0.0024, 0.0038, t),
      stepKick: lerp(0.19, 0.24, t),
      windBase: lerp(0.18, 0.42, t), // Building draft wind!
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  // Stage 3: 30 ~ 50m (바다)
  if (d < 50) {
    const t = (d - 30) / 20;
    return {
      zoneName: '망망대해 바다',
      biomeId: 'OCEAN',
      gravityMult: lerp(1.26, 1.4, t),
      ropeK: lerp(48, 38, t),
      ropeC: lerp(4.7, 3.8, t),
      ropeLoad: lerp(345, 425, t),
      ropeFeedback: lerp(0.0038, 0.0046, t),
      stepKick: lerp(0.24, 0.28, t),
      windBase: lerp(0.42, 0.74, t), // Sea breeze
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  // Stage 4: 50 ~ 70m (용암 계곡)
  if (d < 70) {
    const t = (d - 50) / 20;
    return {
      zoneName: '용암 흐르는 계곡',
      biomeId: 'LAVA',
      gravityMult: lerp(1.4, 1.54, t),
      ropeK: lerp(38, 33, t),
      ropeC: lerp(3.8, 3.3, t),
      ropeLoad: lerp(425, 485, t),
      ropeFeedback: lerp(0.0046, 0.0053, t),
      stepKick: lerp(0.28, 0.31, t),
      windBase: lerp(0.74, 0.88, t),
      gustEnabled: true, // Hot thermal gusts!
      crossGust: false,
      tremorStrength: lerp(6, 16, t),
    };
  }

  // Stage 5: 70 ~ 95m (악어숲)
  if (d < 95) {
    const t = (d - 70) / 25;
    return {
      zoneName: '악어 떼 늪지대',
      biomeId: 'CROCODILE',
      gravityMult: lerp(1.54, 1.7, t),
      ropeK: lerp(33, 29, t),
      ropeC: lerp(3.3, 2.9, t),
      ropeLoad: lerp(485, 535, t),
      ropeFeedback: lerp(0.0053, 0.0058, t),
      stepKick: lerp(0.31, 0.34, t),
      windBase: lerp(0.88, 1.04, t),
      gustEnabled: true,
      crossGust: true,
      tremorStrength: lerp(16, 24, t),
    };
  }

  // Stage 6: 95m+ (우주)
  const t = Math.min(1, (d - 95) / 60);
  return {
    zoneName: '은하수 우주 외줄',
    biomeId: 'SPACE',
    gravityMult: lerp(1.7, 1.92, t),
    ropeK: lerp(29, 25, t),
    ropeC: lerp(2.9, 2.5, t),
    ropeLoad: lerp(535, 580, t),
    ropeFeedback: lerp(0.0058, 0.0064, t),
    stepKick: lerp(0.34, 0.38, t),
    windBase: lerp(1.04, 1.22, t), // Solar wind!
    gustEnabled: true,
    crossGust: true,
    tremorStrength: lerp(24, 34, t),
  };
}

export interface RankInfo {
  title: string;
  comment: string;
  tag: string;
}

export function getRankInfo(distanceM: number): RankInfo {
  if (distanceM < 2.0) {
    return {
      title: '출발선 다이빙 선수',
      comment: '첫 발 떼자마자 흙절벽 바람과 하나가 되었습니다.',
      tag: '출발하자마자 덜그럭!',
    };
  }
  if (distanceM < 15.0) {
    return {
      title: '흙절벽 연습생',
      comment: '부채를 더 힘차게 털어 빌딩숲까지 가보세요!',
      tag: '흙먼지 속으로 덜그럭!',
    };
  }
  if (distanceM < 30.0) {
    return {
      title: '빌딩숲 옥상 줄꾼',
      comment: '마천루 사이 칼바람을 뚫고 걸었습니다!',
      tag: '빌딩 사이로 추락!',
    };
  }
  if (distanceM < 50.0) {
    return {
      title: '바다 위 파도타기꾼',
      comment: '망망대해 바닷바람도 부채질로 버텨냈습니다.',
      tag: '시원하게 입수!',
    };
  }
  if (distanceM < 70.0) {
    return {
      title: '용암 협곡 불사조',
      comment: '펄펄 끓는 용암 위에서도 관절이 멈추지 않네요!',
      tag: '앗 뜨거! 덜그럭!',
    };
  }
  if (distanceM < 95.0) {
    return {
      title: '악어숲 간 큰 곡예사',
      comment: '배고픈 악어 떼 위를 부채 하나로 건넜습니다!',
      tag: '악어 밥 될 뻔!',
    };
  }
  return {
    title: '우주 정복 전설의 어름사니',
    comment: '지구 중력을 넘어 은하수 외줄까지 도달했습니다!',
    tag: '우주 미아 덜그럭!',
  };
}
