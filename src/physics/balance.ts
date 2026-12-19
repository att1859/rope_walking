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

  // Forward walking progression
  public distanceM = 0;
  public steps = 0;
  public stepPhase = 0; // 0..1
  public stanceFoot: -1 | 1 = -1; // -1 = left foot on rope, +1 = right foot on rope

  // Wind simulation
  public windForce = 0; // rad/s^2 torque
  public windDir: -1 | 1 = 1;
  public windPhase: WindPhase = 'NONE';
  private gustTimer = 4.0;
  private windTime = 0;

  // Input tap cooldown
  private tapCooldown = 0;
  private lastMilestoneBucket = 0;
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
    this.windForce = 0;
    this.windDir = Math.random() < 0.5 ? -1 : 1;
    this.windPhase = 'NONE';
    this.gustTimer = 3.5;
    this.windTime = 0;
    this.tapCooldown = 0;
    this.lastMilestoneBucket = 0;
    this.elapsed = 0;
    this.difficulty = getDifficulty(0);
  }

  public updateReady(dt: number): void {
    this.elapsed += dt;
    // Gentle alive idle sway while waiting on the rope
    this.theta = Math.sin(this.elapsed * 1.9) * 0.038 + Math.sin(this.elapsed * 3.7) * 0.012;
    this.omega = Math.cos(this.elapsed * 1.9) * 0.07;
    this.alpha = 0;
    this.ropeX = Math.sin(this.elapsed * 1.9 - 0.5) * 2.2;
    this.ropeY = Math.sin(this.elapsed * 3.2) * 1.2;
    this.ropeVibration = 0;
  }

  public applyTapImpulse(dir: -1 | 1, isFirstStart: boolean): boolean {
    if (isFirstStart) {
      // Give a clean lively kickoff nudge on the very first touch
      this.omega = dir * BALANCE.TAP_IMPULSE * 0.65;
      this.ropeVy += BALANCE.STEP_DIP_IMPULSE * 0.55;
      this.ropeVx += -dir * 26;
      this.ropeVibration = Math.min(1, this.ropeVibration + 0.45);
      this.tapCooldown = BALANCE.TAP_COOLDOWN_S;
      return true;
    }

    if (this.tapCooldown > 0) {
      // Softened rapid-tap impulse so frantic mashing still feels responsive without teleporting
      this.omega += dir * BALANCE.TAP_IMPULSE * 0.35;
      this.ropeVx += -dir * 12;
      return false;
    }

    this.omega += dir * BALANCE.TAP_IMPULSE;
    this.ropeVx += -dir * 22;
    this.ropeVibration = Math.min(1, this.ropeVibration + 0.25);
    this.tapCooldown = BALANCE.TAP_COOLDOWN_S;
    return true;
  }

  public step(dt: number, holdDir: InputDir): BalanceStepEvents {
    this.elapsed += dt;
    this.windTime += dt;
    this.tapCooldown = Math.max(0, this.tapCooldown - dt);
    this.difficulty = getDifficulty(this.distanceM);

    const events: BalanceStepEvents = {
      stepped: false,
      stepSide: this.stanceFoot,
      fell: false,
      creaking: false,
      gustWarningStarted: false,
      milestone10m: false,
    };

    // 1. Wind & Gust Update
    this.updateWind(dt, events);

    // 2. Walking Cadence (slows down when fighting a dangerous lean!)
    const absTheta = Math.abs(this.theta);
    const stabilityFactor =
      absTheta < 0.32
        ? 1.0
        : absTheta > 0.72
          ? 0.24
          : 1.0 - ((absTheta - 0.32) / 0.4) * 0.76;

    const prevPhase = this.stepPhase;
    const phaseDelta = this.difficulty.baseStepRate * stabilityFactor * dt;
    this.stepPhase += phaseDelta;

    // Continuous smooth distance interpolation within the step
    const prevDist = this.distanceM;
    if (this.stepPhase >= 1.0) {
      this.stepPhase -= 1.0;
      this.steps += 1;
      this.stanceFoot = this.stanceFoot === -1 ? 1 : -1;
      events.stepped = true;
      events.stepSide = this.stanceFoot;

      // Landing jolt: vertical rope bounce + lateral weight shift perturbation
      this.ropeVy += BALANCE.STEP_DIP_IMPULSE * (0.9 + Math.random() * 0.25);
      this.ropeVibration = Math.min(1, this.ropeVibration + 0.72);

      // Weight shifts slightly toward the newly planted foot, plus small organic imbalance
      const naturalSide = this.stanceFoot * this.difficulty.stepKick * (0.7 + Math.random() * 0.55);
      const jitter = (Math.random() - 0.5) * this.difficulty.stepKick * 0.65;
      this.omega += naturalSide + jitter;
      this.ropeVx += -this.stanceFoot * (18 + this.difficulty.stepKick * 65);
    }

    // Distance increases smoothly with phase progress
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

    // Tiny micro-instability near 0 so standing hands-off still starts tipping organically
    const microDrift =
      Math.abs(this.theta) < 0.04 && Math.abs(this.omega) < 0.05 && prevPhase > 0.05
        ? Math.sin(this.elapsed * 4.7) * 0.22
        : 0;

    this.alpha =
      alphaGrav +
      alphaHold +
      alphaRope +
      this.windForce +
      microDrift -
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
        this.gustTimer = 1.05; // 1.05s telegraph warning
        events.gustWarningStarted = true;
      }
    } else if (this.windPhase === 'GUST_WARNING') {
      // Subtle pre-gust flutter
      this.windForce = steadyWind * 1.15 + Math.sin(this.windTime * 28) * 0.08;
      if (this.gustTimer <= 0) {
        this.windPhase = 'GUST_ACTIVE';
        this.gustTimer = 1.55; // 1.55s strong gust
      }
    } else if (this.windPhase === 'GUST_ACTIVE') {
      // Smooth bell curve gust envelope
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
