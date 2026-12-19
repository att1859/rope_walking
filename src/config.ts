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
  ANGULAR_DAMPING: 0.88,
  TAP_IMPULSE: 0.54,
  TAP_COOLDOWN_S: 0.095,
  HOLD_TORQUE: 4.9,
  ROPE_MAX_X: 48,
  ROPE_K_Y: 165,
  ROPE_C_Y: 11.5,
  STEP_DIP_IMPULSE: 165,
  FALL_DURATION_S: 0.78,
  SNAPSHOT_DELAY_S: 0.13,
  RESTART_GUARD_MS: 260,
} as const;

export interface DifficultyProfile {
  zoneName: string;
  gravityMult: number;
  ropeK: number;
  ropeC: number;
  ropeLoad: number;
  ropeFeedback: number;
  baseStepRate: number;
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

  if (d < 10) {
    const t = d / 10;
    return {
      zoneName: '출발선 · 팽팽한 줄',
      gravityMult: lerp(0.95, 1.08, t),
      ropeK: lerp(95, 72, t),
      ropeC: lerp(8.5, 6.8, t),
      ropeLoad: lerp(140, 220, t),
      ropeFeedback: lerp(0.0012, 0.0022, t),
      baseStepRate: lerp(1.55, 1.72, t),
      stepKick: lerp(0.12, 0.17, t),
      windBase: 0,
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  if (d < 25) {
    const t = (d - 10) / 15;
    return {
      zoneName: '슬랙라인 탄성 구간',
      gravityMult: lerp(1.08, 1.24, t),
      ropeK: lerp(72, 48, t),
      ropeC: lerp(6.8, 4.8, t),
      ropeLoad: lerp(220, 340, t),
      ropeFeedback: lerp(0.0022, 0.0038, t),
      baseStepRate: lerp(1.72, 1.88, t),
      stepKick: lerp(0.17, 0.23, t),
      windBase: 0,
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  if (d < 50) {
    const t = (d - 25) / 25;
    return {
      zoneName: '협곡 산바람 구간',
      gravityMult: lerp(1.24, 1.4, t),
      ropeK: lerp(48, 38, t),
      ropeC: lerp(4.8, 3.8, t),
      ropeLoad: lerp(340, 420, t),
      ropeFeedback: lerp(0.0038, 0.0046, t),
      baseStepRate: lerp(1.88, 2.02, t),
      stepKick: lerp(0.23, 0.27, t),
      windBase: lerp(0.32, 0.72, t),
      gustEnabled: false,
      crossGust: false,
      tremorStrength: 0,
    };
  }

  if (d < 80) {
    const t = (d - 50) / 30;
    return {
      zoneName: '돌풍 주의보',
      gravityMult: lerp(1.4, 1.58, t),
      ropeK: lerp(38, 32, t),
      ropeC: lerp(3.8, 3.2, t),
      ropeLoad: lerp(420, 490, t),
      ropeFeedback: lerp(0.0046, 0.0054, t),
      baseStepRate: lerp(2.02, 2.18, t),
      stepKick: lerp(0.27, 0.31, t),
      windBase: lerp(0.72, 0.9, t),
      gustEnabled: true,
      crossGust: false,
      tremorStrength: lerp(0, 12, t),
    };
  }

  const t = Math.min(1, (d - 80) / 60);
  return {
    zoneName: '전설의 어름사니 구간',
    gravityMult: lerp(1.58, 1.84, t),
    ropeK: lerp(32, 27, t),
    ropeC: lerp(3.2, 2.7, t),
    ropeLoad: lerp(490, 560, t),
    ropeFeedback: lerp(0.0054, 0.0062, t),
    baseStepRate: lerp(2.18, 2.38, t),
    stepKick: lerp(0.31, 0.36, t),
    windBase: lerp(0.9, 1.15, t),
    gustEnabled: true,
    crossGust: true,
    tremorStrength: lerp(14, 30, t),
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
      comment: '첫 발 떼자마자 절벽 바람과 하나가 되었습니다.',
      tag: '출발하자마자 덜그럭!',
    };
  }
  if (distanceM < 8.0) {
    return {
      title: '놀이터 평균대 연습생',
      comment: '부채는 폼으로 들고 계신 건가요?',
      tag: '부채질이 조금 늦었어요!',
    };
  }
  if (distanceM < 20.0) {
    return {
      title: '동네 약수터 줄꾼',
      comment: '팔꿈치와 무릎이 제법 덜그럭거리기 시작합니다!',
      tag: '아슬아슬 균형 붕괴!',
    };
  }
  if (distanceM < 40.0) {
    return {
      title: '장터 마당놀이 에이스',
      comment: '구경꾼들이 박수를 치기 시작했습니다.',
      tag: '마당놀이 명장면!',
    };
  }
  if (distanceM < 70.0) {
    return {
      title: '바람을 타는 인간 오뚝이',
      comment: '넘어질 듯 말 듯 절대 안 넘어가는 묘기!',
      tag: '산바람에 덜그럭!',
    };
  }
  if (distanceM < 100.0) {
    return {
      title: '구름 위의 외줄 도사',
      comment: '산바람도 부채질 한 번으로 제압했습니다.',
      tag: '도사님도 깜짝!',
    };
  }
  return {
    title: '국보급 전설의 어름사니',
    comment: '중력을 거스른 외줄의 신!',
    tag: '전설의 명예로운 추락!',
  };
}
