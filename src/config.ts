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
  BASE_GRAVITY: 2.55,
  ANGULAR_DAMPING: 0.9,
  TAP_IMPULSE: 0.42,
  TAP_COOLDOWN_S: 0.05,
  HOLD_TORQUE: 4.6,
  // 1-tap = 1-step discrete walking parameters
  STEP_BASE_SPEED: 3.1, // 1 tap completes 1 crisp step in ~0.32s
  STEP_RUSH_SPEED: 5.2, // Rapid tapping accelerates smoothly up to ~5.2 steps/s
  MAX_BUFFERED_STEPS: 1, // Max 1 queued step ahead of the current step (zero runaway autopilot)
  ROPE_MAX_X: 48,
  ROPE_K_Y: 165,
  ROPE_C_Y: 11.5,
  STEP_DIP_IMPULSE: 165,
  FALL_DURATION_S: 0.78,
  SNAPSHOT_DELAY_S: 0.13,
  RESTART_GUARD_MS: 260,
} as const;

export type BiomeId =
  | 'FOREST'
  | 'CROCODILE'
  | 'DESERT'
  | 'OCEAN'
  | 'CITY'
  | 'LAVA'
  | 'SPACE';

export interface BiomeThreshold {
  id: BiomeId;
  startM: number;
  label: string;
}

export const BIOME_STAGES: readonly BiomeThreshold[] = [
  { id: 'FOREST', startM: 0, label: '울창한 숲' },
  { id: 'CROCODILE', startM: 15, label: '악어 떼 늪지대' },
  { id: 'DESERT', startM: 30, label: '모래바람 사막' },
  { id: 'OCEAN', startM: 45, label: '망망대해 바다' },
  { id: 'CITY', startM: 60, label: '아찔한 빌딩숲' },
  { id: 'LAVA', startM: 75, label: '붉은 용암 협곡' },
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

  // Stage 1: 0 ~ 15m (울창한 숲)
  if (d < 15) {
    const t = d / 15;
    return {
      zoneName: '울창한 숲',
      biomeId: 'FOREST',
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

  // Stage 2: 15 ~ 30m (악어 떼 늪지대)
  if (d < 30) {
    const t = (d - 15) / 15;
    return {
      zoneName: '악어 떼 늪지대',
      biomeId: 'CROCODILE',
      gravityMult: lerp(1.12, 1.25, t),
      ropeK: lerp(68, 52, t),
      ropeC: lerp(6.4, 5.0, t),
      ropeLoad: lerp(240, 325, t),
      ropeFeedback: lerp(0.0024, 0.0034, t),
      stepKick: lerp(0.19, 0.23, t),
      windBase: lerp(0.16, 0.38, t),
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  // Stage 3: 30 ~ 45m (모래바람 사막)
  if (d < 45) {
    const t = (d - 30) / 15;
    return {
      zoneName: '모래바람 사막',
      biomeId: 'DESERT',
      gravityMult: lerp(1.25, 1.38, t),
      ropeK: lerp(52, 42, t),
      ropeC: lerp(5.0, 4.1, t),
      ropeLoad: lerp(325, 395, t),
      ropeFeedback: lerp(0.0034, 0.0042, t),
      stepKick: lerp(0.23, 0.27, t),
      windBase: lerp(0.38, 0.62, t), // Desert sand wind
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  // Stage 4: 45 ~ 60m (망망대해 바다)
  if (d < 60) {
    const t = (d - 45) / 15;
    return {
      zoneName: '망망대해 바다',
      biomeId: 'OCEAN',
      gravityMult: lerp(1.38, 1.5, t),
      ropeK: lerp(42, 36, t),
      ropeC: lerp(4.1, 3.6, t),
      ropeLoad: lerp(395, 450, t),
      ropeFeedback: lerp(0.0042, 0.0049, t),
      stepKick: lerp(0.27, 0.3, t),
      windBase: lerp(0.62, 0.78, t), // Sea breeze & gusts
      gustEnabled: true,
      crossGust: false,
      tremorStrength: lerp(0, 8, t),
    };
  }

  // Stage 5: 60 ~ 75m (아찔한 빌딩숲)
  if (d < 75) {
    const t = (d - 60) / 15;
    return {
      zoneName: '아찔한 빌딩숲',
      biomeId: 'CITY',
      gravityMult: lerp(1.5, 1.62, t),
      ropeK: lerp(36, 32, t),
      ropeC: lerp(3.6, 3.2, t),
      ropeLoad: lerp(450, 495, t),
      ropeFeedback: lerp(0.0049, 0.0054, t),
      stepKick: lerp(0.3, 0.32, t),
      windBase: lerp(0.78, 0.92, t), // Building canyon wind
      gustEnabled: true,
      crossGust: false,
      tremorStrength: lerp(8, 16, t),
    };
  }

  // Stage 6: 75 ~ 95m (붉은 용암 협곡)
  if (d < 95) {
    const t = (d - 75) / 20;
    return {
      zoneName: '붉은 용암 협곡',
      biomeId: 'LAVA',
      gravityMult: lerp(1.62, 1.74, t),
      ropeK: lerp(32, 29, t),
      ropeC: lerp(3.2, 2.9, t),
      ropeLoad: lerp(495, 535, t),
      ropeFeedback: lerp(0.0054, 0.0058, t),
      stepKick: lerp(0.32, 0.34, t),
      windBase: lerp(0.92, 1.06, t), // Volcanic thermal cross-gusts
      gustEnabled: true,
      crossGust: true,
      tremorStrength: lerp(16, 24, t),
    };
  }

  // Stage 7: 95m+ (우주)
  const t = Math.min(1, (d - 95) / 60);
  return {
    zoneName: '은하수 우주 외줄',
    biomeId: 'SPACE',
    gravityMult: lerp(1.74, 1.92, t),
    ropeK: lerp(29, 25, t),
    ropeC: lerp(2.9, 2.5, t),
    ropeLoad: lerp(535, 580, t),
    ropeFeedback: lerp(0.0058, 0.0064, t),
    stepKick: lerp(0.34, 0.38, t),
    windBase: lerp(1.06, 1.22, t), // Solar wind!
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
      comment: '첫 발 떼자마자 숲바람과 하나가 되었습니다.',
      tag: '출발하자마자 덜그럭!',
    };
  }
  if (distanceM < 15.0) {
    return {
      title: '울창한 숲 연습생',
      comment: '부채를 더 힘차게 털어 악어 늪지대까지 가보세요!',
      tag: '나뭇잎 속으로 덜그럭!',
    };
  }
  if (distanceM < 30.0) {
    return {
      title: '악어숲 간 큰 곡예사',
      comment: '배고픈 악어 떼 위를 부채 하나로 건넜습니다!',
      tag: '악어 밥 될 뻔!',
    };
  }
  if (distanceM < 45.0) {
    return {
      title: '사막의 모래바람 줄꾼',
      comment: '피라미드 너머 거센 모래바람을 뚫고 걸었습니다!',
      tag: '모래 언덕으로 추락!',
    };
  }
  if (distanceM < 60.0) {
    return {
      title: '바다 위 파도타기꾼',
      comment: '돌고래와 상어가 지켜보는 바다도 버텨냈습니다.',
      tag: '시원하게 입수!',
    };
  }
  if (distanceM < 75.0) {
    return {
      title: '빌딩숲 옥상 줄꾼',
      comment: '마천루 사이 칼바람을 뚫고 걸었습니다!',
      tag: '빌딩 사이로 추락!',
    };
  }
  if (distanceM < 95.0) {
    return {
      title: '용암 협곡 불사조',
      comment: '펄펄 끓는 붉은 용암 강 위에서도 관절이 멈추지 않네요!',
      tag: '앗 뜨거! 덜그럭!',
    };
  }
  return {
    title: '우주 정복 전설의 어름사니',
    comment: '지구 중력을 넘어 은하수 외줄까지 도달했습니다!',
    tag: '우주 미아 덜그럭!',
  };
}
