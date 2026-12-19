import { BALANCE, getDifficulty, SKELETON, type DifficultyProfile } from '../config';
import type { InputDir } from '../input';

export type WindPhase = 'NONE' | 'STEADY' | 'GUST_WARNING' | 'GUST_ACTIVE';

export interface BalanceStepEvents {
  stepped: boolean;
  stepSide: -1 | 1; // -1 = left foot landed, +1 = right foot landed
  fell: boolean;
  creaking: boolean;
  gustWarningStarted: boolean;
  milestone10m: boolean;
  biomeChanged: boolean;
}

export class BalancePhysics {
  // Core inverted pendulum
  public theta = 0;
  public omega = 0;
  public alpha = 0;

  // Rope contact offsets (px)
  public ropeX = 0;
  public ropeVx = 0;
  public ropeY = 0;
  public ropeVy = 0;
  public ropeVibration = 0;

  // Forward walking progression (tap-powered!)
  public distanceM = 0;
  public steps = 0;
  public stepPhase = 0; // 0..1
  public stanceFoot: -1 | 1 = -1; // -1 = left foot on rope, +1 = right foot on rope
  public walkEnergy = 0; // Pumped by tapping; 0 when idle
  public currentStepRate = 0;

  // Wind simulation
  public windForce = 0; // rad/s^2 torque
  public windDir: -1 | 1 = 1;
  public windPhase: WindPhase = 'NONE';
  private gustTimer = 4.0;
  private windTime = 0;

  // Input tracking
  private tapCooldown = 0;
  private lastTapDir: InputDir = 0;
  private timeSinceTap = 0;
  private lastMilestoneBucket = 0;
  private lastBiomeId = 'DIRT';
  private elapsed = 0;

  public difficulty: DifficultyProfile = getDifficulty(0);

  public reset(): void {
    this.theta = 0;
    this.omega = 0;
    this.alpha = 0;
    this.ropeX = 0;
    this.ropeVx = 0;
    this.ropeY = 0;
    this.ropeVy = 0;
    this.ropeVibration = 0;
    this.distanceM = 0;
    this.steps = 0;
    this.stepPhase = 0;
    this.stanceFoot = -1;
    this.walkEnergy = 0;
    this.currentStepRate = 0;
    this.windForce = 0;
    this.windDir = Math.random() < 0.5 ? -1 : 1;
    this.windPhase = 'NONE';
    this.gustTimer = 3.5;
    this.windTime = 0;
    this.tapCooldown = 0;
    this.lastTapDir = 0;
    this.timeSinceTap = 0;
    this.lastMilestoneBucket = 0;
    this.lastBiomeId = 'DIRT';
    this.elapsed = 0;
    this.difficulty = getDifficulty(0);
  }

  public updateReady(dt: number): void {
    this.elapsed += dt;
    this.theta = Math.sin(this.elapsed * 1.9) * 0.038 + Math.sin(this.elapsed * 3.7) * 0.012;
    this.omega = Math.cos(this.elapsed * 1.9) * 0.07;
    this.alpha = 0;
    this.ropeX = Math.sin(this.elapsed * 1.9 - 0.5) * 2.2;
    this.ropeY = Math.sin(this.elapsed * 3.2) * 1.2;
    this.ropeVibration = 0;
  }

  /**
   * Every tap BOTH balances the stickman AND pumps forward walking energy!
   * Alternating L <-> R taps pump the strongest forward speed; rapid tapping goes faster.
   */
  public applyTapImpulse(dir: -1 | 1, isFirstStart: boolean): boolean {
    this.timeSinceTap = 0;
    const isAlternating = this.lastTapDir !== 0 && this.lastTapDir !== dir;
    this.lastTapDir = dir;

    if (isFirstStart) {
      this.walkEnergy = 0.62;
      this.omega = dir * BALANCE.TAP_IMPULSE * 0.55;
      this.ropeVy += BALANCE.STEP_DIP_IMPULSE * 0.5;
      this.ropeVx += -dir * 22;
      this.ropeVibration = Math.min(1, this.ropeVibration + 0.42);
      this.tapCooldown = BALANCE.TAP_COOLDOWN_S;
      return true;
    }

    // Pump forward stride momentum — more taps = faster walking!
    const boost = isAlternating ? BALANCE.TAP_WALK_BOOST_ALT : BALANCE.TAP_WALK_BOOST_SAME;
    this.walkEnergy = Math.min(BALANCE.WALK_ENERGY_MAX, this.walkEnergy + boost);

    if (this.tapCooldown > 0) {
      this.omega += dir * BALANCE.TAP_IMPULSE * 0.36;
      this.ropeVx += -dir * 11;
      return false;
    }

    this.omega += dir * BALANCE.TAP_IMPULSE;
    this.ropeVx += -dir * 20;
    this.ropeVibration = Math.min(1, this.ropeVibration + 0.24);
    this.tapCooldown = BALANCE.TAP_COOLDOWN_S;
    return true;
  }

  public step(dt: number, holdDir: InputDir): BalanceStepEvents {
    this.elapsed += dt;
    this.windTime += dt;
    this.timeSinceTap += dt;
    this.tapCooldown = Math.max(0, this.tapCooldown - dt);

    const nextDiff = getDifficulty(this.distanceM);
    const biomeChanged = nextDiff.biomeId !== this.lastBiomeId;
    if (biomeChanged) {
      this.lastBiomeId = nextDiff.biomeId;
    }
    this.difficulty = nextDiff;

    const events: BalanceStepEvents = {
      stepped: false,
      stepSide: this.stanceFoot,
      fell: false,
      creaking: false,
      gustWarningStarted: false,
      milestone10m: false,
      biomeChanged,
    };

    // 1. Wind & Gust Update
    this.updateWind(dt, events);

    // 2. Tap-Driven Walking Energy Decay & Step Cadence
    // No tapping -> walkEnergy decays quickly to 0 -> stickman stops advancing!
    const decayRate = BALANCE.WALK_DECAY_BASE + this.walkEnergy * BALANCE.WALK_DECAY_LINEAR;
    this.walkEnergy = Math.max(0, this.walkEnergy - decayRate * dt);

    const absTheta = Math.abs(this.theta);
    const stabilityFactor =
      absTheta < 0.35
        ? 1.0
        : absTheta > 0.78
          ? 0.28
          : 1.0 - ((absTheta - 0.35) / 0.43) * 0.72;

    this.currentStepRate =
      this.walkEnergy > 0.025
        ? this.walkEnergy * BALANCE.WALK_STEP_SPEED_MULT * stabilityFactor
        : 0;

    const phaseDelta = this.currentStepRate * dt;
    this.stepPhase += phaseDelta;

    const prevDist = this.distanceM;
    if (this.stepPhase >= 1.0) {
      this.stepPhase -= 1.0;
      this.steps += 1;
      this.stanceFoot = this.stanceFoot === -1 ? 1 : -1;
      events.stepped = true;
      events.stepSide = this.stanceFoot;

      // Landing jolt: faster striding = livelier bounce & weight transfer!
      const speedScale = Math.min(1.45, 0.8 + this.walkEnergy * 0.35);
      this.ropeVy += BALANCE.STEP_DIP_IMPULSE * (0.85 + Math.random() * 0.25) * speedScale;
      this.ropeVibration = Math.min(1, this.ropeVibration + 0.65);

      const naturalSide =
        this.stanceFoot * this.difficulty.stepKick * (0.65 + Math.random() * 0.5) * speedScale;
      const jitter = (Math.random() - 0.5) * this.difficulty.stepKick * 0.65;
      this.omega += naturalSide + jitter;
      this.ropeVx += -this.stanceFoot * (16 + this.difficulty.stepKick * 58);
    }

    // Distance only increases while actively stepping forward
    this.distanceM = Math.max(prevDist, (this.steps + this.stepPhase) * SKELETON.STEP_DISTANCE_M);

    // Detect 10m milestone crossing
    const currentBucket = Math.floor(this.distanceM / 10);
    if (currentBucket > this.lastMilestoneBucket && currentBucket > 0) {
      this.lastMilestoneBucket = currentBucket;
      events.milestone10m = true;
    }

    // 3. Rope lateral & vertical dynamics
    let tremorForce = 0;
    if (this.difficulty.tremorStrength > 0) {
      tremorForce =
        Math.sin(this.elapsed * 21.5) *
        Math.sin(this.elapsed * 3.1) *
        this.difficulty.tremorStrength;
    }

    const ropeAccelX =
      -this.difficulty.ropeK * this.ropeX -
      this.difficulty.ropeC * this.ropeVx +
      this.difficulty.ropeLoad * Math.sin(this.theta) +
      tremorForce;

    this.ropeVx += ropeAccelX * dt;
    this.ropeX += this.ropeVx * dt;
    if (Math.abs(this.ropeX) > BALANCE.ROPE_MAX_X) {
      this.ropeX = Math.sign(this.ropeX) * BALANCE.ROPE_MAX_X;
      this.ropeVx *= -0.35;
    }

    const ropeAccelY = -BALANCE.ROPE_K_Y * this.ropeY - BALANCE.ROPE_C_Y * this.ropeVy;
    this.ropeVy += ropeAccelY * dt;
    this.ropeY += this.ropeVy * dt;
    this.ropeY = Math.max(-16, Math.min(28, this.ropeY));
    this.ropeVibration = Math.max(0, this.ropeVibration - dt * 2.4);

    // 4. Inverted Pendulum Balance Equation
    const gEff = BALANCE.BASE_GRAVITY * this.difficulty.gravityMult;
    const alphaGrav = gEff * Math.sin(this.theta) * (1 + 0.35 * this.theta * this.theta);
    const alphaHold = holdDir * BALANCE.HOLD_TORQUE;
    const clampedRopeAccel = Math.max(-420, Math.min(420, ropeAccelX));
    const alphaRope = -this.difficulty.ropeFeedback * clampedRopeAccel;

    // Stall instability: if the player stops touching for >0.45s, gravity & wobble tip them off!
    let stallWobble = 0;
    if (this.timeSinceTap > 0.42 && holdDir === 0) {
      const tipDir =
        Math.abs(this.theta) > 0.025
          ? Math.sign(this.theta)
          : Math.sin(this.elapsed * 2.9) >= 0
            ? 1
            : -1;
      const ramp = Math.min(1.3, (this.timeSinceTap - 0.42) * 1.15);
      stallWobble = tipDir * (0.55 + ramp * 0.85);
    }

    this.alpha =
      alphaGrav +
      alphaHold +
      alphaRope +
      this.windForce +
      stallWobble -
      BALANCE.ANGULAR_DAMPING * this.omega;

    this.omega += this.alpha * dt;
    this.theta += this.omega * dt;

    // 5. Danger & Fall check
    if (Math.abs(this.theta) > BALANCE.CREAK_ANGLE_RAD) {
      events.creaking = true;
    }
    if (Math.abs(this.theta) > BALANCE.FALL_ANGLE_RAD) {
      events.fell = true;
    }

    return events;
  }

  private updateWind(dt: number, events: BalanceStepEvents): void {
    const diff = this.difficulty;

    if (diff.windBase <= 0.01) {
      this.windPhase = 'NONE';
      this.windForce = 0;
      return;
    }

    const baseOsc = 0.8 + 0.25 * Math.sin(this.windTime * 1.15);
    const steadyWind = this.windDir * diff.windBase * baseOsc;

    if (!diff.gustEnabled) {
      this.windPhase = 'STEADY';
      this.windForce = steadyWind;
      return;
    }

    this.gustTimer -= dt;

    if (this.windPhase === 'NONE' || this.windPhase === 'STEADY') {
      this.windPhase = 'STEADY';
      this.windForce = steadyWind;
      if (this.gustTimer <= 0) {
        if (diff.crossGust && Math.random() < 0.65) {
          this.windDir = this.windDir === 1 ? -1 : 1;
        }
        this.windPhase = 'GUST_WARNING';
        this.gustTimer = 1.05;
        events.gustWarningStarted = true;
      }
    } else if (this.windPhase === 'GUST_WARNING') {
      this.windForce = steadyWind * 1.15 + Math.sin(this.windTime * 28) * 0.08;
      if (this.gustTimer <= 0) {
        this.windPhase = 'GUST_ACTIVE';
        this.gustTimer = 1.55;
      }
    } else if (this.windPhase === 'GUST_ACTIVE') {
      const progress = 1 - Math.max(0, this.gustTimer) / 1.55;
      const envelope = Math.sin(progress * Math.PI);
      this.windForce = steadyWind + this.windDir * (0.95 + diff.windBase * 0.45) * envelope;
      if (this.gustTimer <= 0) {
        this.windPhase = 'STEADY';
        this.gustTimer = 3.2 + Math.random() * 2.6;
      }
    }
  }
}
