import { BALANCE, SKELETON, WORLD } from '../config';
import type { InputDir } from '../input';
import type { BalancePhysics } from './balance';

export interface Vec2 {
  x: number;
  y: number;
}

export interface FanTrailSample {
  x: number;
  y: number;
  angle: number;
  radius: number;
  alpha: number;
}

export interface SweatDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface StickmanPose {
  contact: Vec2;
  pelvis: Vec2;
  chest: Vec2;
  head: Vec2;
  headRadius: number;
  headAngle: number;
  shoulderL: Vec2;
  shoulderR: Vec2;
  elbowL: Vec2;
  elbowR: Vec2;
  handL: Vec2;
  handR: Vec2;
  fanAngle: number;
  fanRadius: number;
  hipL: Vec2;
  hipR: Vec2;
  kneeL: Vec2;
  kneeR: Vec2;
  footL: Vec2;
  footR: Vec2;
  stanceSide: -1 | 1;
  leftDepth: number; // < 0 means closer to camera (in front)
  rightDepth: number;
  scale: number;
  dangerRatio: number;
  falling: boolean;
  fallAlpha: number;
}

class ClankySpring {
  public angle: number;
  public vel = 0;

  constructor(
    initialAngle: number,
    public min: number,
    public max: number,
    public k: number,
    public c: number,
    public restitution = 0.38,
    public clackVelThreshold = 2.6,
  ) {
    this.angle = initialAngle;
  }

  public reset(angle: number): void {
    this.angle = angle;
    this.vel = 0;
  }

  /**
   * Returns clack impact intensity (0..1) if a hard joint stop was struck, else 0.
   */
  public step(dt: number, target: number, externalTorque = 0): number {
    const acc = this.k * (target - this.angle) - this.c * this.vel + externalTorque;
    this.vel += acc * dt;
    this.angle += this.vel * dt;

    let clack = 0;
    if (this.angle < this.min) {
      this.angle = this.min;
      if (this.vel < -this.clackVelThreshold) {
        clack = Math.min(1, Math.abs(this.vel) / 14);
      }
      this.vel = -this.vel * this.restitution;
    } else if (this.angle > this.max) {
      this.angle = this.max;
      if (this.vel > this.clackVelThreshold) {
        clack = Math.min(1, Math.abs(this.vel) / 14);
      }
      this.vel = -this.vel * this.restitution;
    }

    return clack;
  }
}

export class StickmanRig {
  // Secondary clanky joint springs (underdamped + hard stops!)
  private readonly waist = new ClankySpring(0, -0.44, 0.44, 92, 4.2, 0.42, 2.2);
  private readonly neck = new ClankySpring(0, -0.58, 0.58, 86, 3.6, 0.45, 2.4);

  // Shoulders relative to torso up vector (-PI/2)
  // Left arm default ~ -1.24 rad (out left & slightly up), Right arm default ~ +1.24 rad
  private readonly shoulderL = new ClankySpring(-1.24, -2.55, -0.25, 78, 3.4, 0.38, 2.8);
  private readonly shoulderR = new ClankySpring(1.24, 0.25, 2.55, 78, 3.4, 0.38, 2.8);

  // Elbows relative to upper arms (natural inward/upward bend)
  private readonly elbowL = new ClankySpring(0.28, -0.22, 2.02, 54, 2.1, 0.44, 2.6);
  private readonly elbowR = new ClankySpring(-0.28, -2.02, 0.22, 54, 2.1, 0.44, 2.6);

  // Folding fan wrist on right hand
  private readonly fanWrist = new ClankySpring(-0.35, -1.35, 1.35, 68, 2.6, 0.46, 3.2);

  // Knees: vertical landing buckle & lateral clanky wobble, plus dangling swing shin
  private readonly kneeBuckle = new ClankySpring(0, 0, 17, 175, 7.2, 0.32, 3.5);
  private readonly kneeWobble = new ClankySpring(0, -14, 14, 110, 4.0, 0.42, 3.8);
  private readonly swingShin = new ClankySpring(0, -0.78, 0.78, 52, 2.2, 0.4, 2.6);

  // Effects
  public readonly fanTrail: FanTrailSample[] = [];
  public readonly sweatDrops: SweatDrop[] = [];
  private trailCooldown = 0;
  private sweatCooldown = 0;
  private panicTime = 0;

  // Ragdoll falling state
  private isFalling = false;
  private fallTime = 0;
  private fallPos: Vec2 = { x: WORLD.CX, y: WORLD.ROPE_BASE_Y };
  private fallVel: Vec2 = { x: 0, y: 0 };
  private fallAngle = 0;
  private fallSpin = 0;

  public pose: StickmanPose;

  constructor() {
    this.pose = this.createEmptyPose();
  }

  private createEmptyPose(): StickmanPose {
    const z = { x: WORLD.CX, y: WORLD.ROPE_BASE_Y };
    return {
      contact: { ...z },
      pelvis: { ...z },
      chest: { ...z },
      head: { ...z },
      headRadius: SKELETON.HEAD_R,
      headAngle: 0,
      shoulderL: { ...z },
      shoulderR: { ...z },
      elbowL: { ...z },
      elbowR: { ...z },
      handL: { ...z },
      handR: { ...z },
      fanAngle: 0,
      fanRadius: SKELETON.FAN_RADIUS,
      hipL: { ...z },
      hipR: { ...z },
      kneeL: { ...z },
      kneeR: { ...z },
      footL: { ...z },
      footR: { ...z },
      stanceSide: -1,
      leftDepth: 0,
      rightDepth: 0,
      scale: 1,
      dangerRatio: 0,
      falling: false,
      fallAlpha: 1,
    };
  }

  public reset(): void {
    this.waist.reset(0);
    this.neck.reset(0);
    this.shoulderL.reset(-1.24);
    this.shoulderR.reset(1.24);
    this.elbowL.reset(0.28);
    this.elbowR.reset(-0.28);
    this.fanWrist.reset(-0.35);
    this.kneeBuckle.reset(0);
    this.kneeWobble.reset(0);
    this.swingShin.reset(0);

    this.fanTrail.length = 0;
    this.sweatDrops.length = 0;
    this.trailCooldown = 0;
    this.sweatCooldown = 0;
    this.panicTime = 0;
    this.isFalling = false;
    this.fallTime = 0;
  }

  public onInputTap(dir: -1 | 1): void {
    // Whip arms, elbows, and fan dramatically for tactile comic feedback
    this.shoulderL.vel += dir * 6.8;
    this.shoulderR.vel += dir * 8.4;
    this.elbowL.vel += -dir * 9.5;
    this.elbowR.vel += -dir * 11.5;
    this.fanWrist.vel += -dir * 19.5;
    this.waist.vel += -dir * 2.4;
    this.neck.vel += dir * 4.2;

    // Push immediate fan trail highlight
    this.fanTrail.push({
      x: this.pose.handR.x,
      y: this.pose.handR.y,
      angle: this.pose.fanAngle,
      radius: this.pose.fanRadius,
      alpha: 0.55,
    });
    if (this.fanTrail.length > 5) this.fanTrail.shift();
  }

  public onStepLanded(side: -1 | 1): void {
    // Crisp knee landing buckle & rattle
    this.kneeBuckle.vel += 135;
    this.kneeWobble.vel += side * 95;
    this.waist.vel += side * 2.1;
    this.neck.vel += -side * 3.0;
    this.swingShin.reset(side * 0.25);
  }

  public triggerFall(balance: BalancePhysics): void {
    this.isFalling = true;
    this.fallTime = 0;
    this.fallPos = { x: this.pose.pelvis.x, y: this.pose.pelvis.y };
    const fallDir = balance.theta >= 0 ? 1 : -1;
    this.fallVel = {
      x: fallDir * (125 + Math.abs(balance.omega) * 48),
      y: -110,
    };
    this.fallAngle = balance.theta;
    this.fallSpin = fallDir * (4.8 + Math.abs(balance.omega) * 1.15);

    // Wildly kick all loose joints for comedic ragdoll collapse
    this.shoulderL.vel += (Math.random() - 0.5) * 24;
    this.shoulderR.vel += (Math.random() - 0.5) * 24;
    this.elbowL.vel += (Math.random() - 0.5) * 32;
    this.elbowR.vel += (Math.random() - 0.5) * 32;
    this.fanWrist.vel += fallDir * 28;
    this.neck.vel += -fallDir * 16;
    this.waist.vel += -fallDir * 12;
  }

  public update(
    dt: number,
    balance: BalancePhysics,
    holdDir: InputDir,
    isPlaying: boolean,
    onClack: (intensity: number) => void,
  ): void {
    this.panicTime += dt;

    // Fade fan trails & update sweat droplets
    for (let i = this.fanTrail.length - 1; i >= 0; i--) {
      this.fanTrail[i].alpha -= dt * 3.4;
      if (this.fanTrail[i].alpha <= 0) this.fanTrail.splice(i, 1);
    }
    for (let i = this.sweatDrops.length - 1; i >= 0; i--) {
      const s = this.sweatDrops[i];
      s.life += dt;
      s.vy += 420 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.life >= s.maxLife) this.sweatDrops.splice(i, 1);
    }

    if (this.isFalling) {
      this.updateFalling(dt, onClack);
      return;
    }

    const theta = balance.theta;
    const absTheta = Math.abs(theta);
    const dangerRatio = Math.max(0, Math.min(1, (absTheta - 0.45) / (BALANCE.FALL_ANGLE_RAD - 0.45)));
    const panicFlutter =
      absTheta > BALANCE.DANGER_ANGLE_RAD ? Math.sin(this.panicTime * 29) * dangerRatio : 0;

    // Target joint poses react to lean + input + panic
    const waistTarget = -theta * 0.24 + holdDir * 0.14;
    const neckTarget = -theta * 0.36 - this.waist.angle * 0.45;

    // Counter-balancing arms: when leaning right (+theta), arms swing left (counter-clockwise)
    const counterSwing = -theta * 0.82 + holdDir * 0.42;
    const breathe = Math.sin(this.panicTime * 2.4) * 0.05;
    const shoulderLTarget = -1.24 + counterSwing * 0.72 + breathe - panicFlutter * 0.48;
    const shoulderRTarget = 1.24 + counterSwing * 0.85 - breathe + panicFlutter * 0.56;

    const elbowLTarget = 0.28 + Math.max(0, -theta * 0.55) + Math.abs(panicFlutter) * 0.45;
    const elbowRTarget = -0.32 - Math.max(0, theta * 0.55) - Math.abs(panicFlutter) * 0.52;

    const fanTarget = -0.38 - holdDir * 0.55 + panicFlutter * 0.95 + Math.sin(this.panicTime * 4.2) * 0.1;

    // Step all clanky springs and track peak stop-impact clack
    let maxClack = 0;
    const inert = balance.alpha;

    maxClack = Math.max(maxClack, this.waist.step(dt, waistTarget, -inert * 0.95));
    maxClack = Math.max(maxClack, this.neck.step(dt, neckTarget, -inert * 1.45));
    maxClack = Math.max(maxClack, this.shoulderL.step(dt, shoulderLTarget, -inert * 1.8));
    maxClack = Math.max(maxClack, this.shoulderR.step(dt, shoulderRTarget, -inert * 1.95));

    // Elbows whip from shoulder acceleration!
    const shLAcc = (shoulderLTarget - this.shoulderL.angle) * 18;
    const shRAcc = (shoulderRTarget - this.shoulderR.angle) * 18;
    maxClack = Math.max(maxClack, this.elbowL.step(dt, elbowLTarget, -shLAcc * 0.55 - inert * 1.2));
    maxClack = Math.max(maxClack, this.elbowR.step(dt, elbowRTarget, -shRAcc * 0.62 - inert * 1.35));
    maxClack = Math.max(
      maxClack,
      this.fanWrist.step(dt, fanTarget, -this.elbowR.vel * 2.2 - inert * 1.8),
    );

    // Knees
    const targetBuckle = absTheta * 7.5;
    const targetWobble = Math.sin(this.panicTime * 16) * dangerRatio * 7.5 + theta * 5.5;
    maxClack = Math.max(maxClack, this.kneeBuckle.step(dt, targetBuckle, 0));
    maxClack = Math.max(maxClack, this.kneeWobble.step(dt, targetWobble, -inert * 16));
    maxClack = Math.max(maxClack, this.swingShin.step(dt, -theta * 0.65, -inert * 1.4));

    if (maxClack > 0.12 && isPlaying) {
      onClack(maxClack);
    }

    // Build 2.5D forward-approaching pose
    this.computeStandingPose(balance, isPlaying, dangerRatio);

    // Record fan trail when fan moves swiftly
    this.trailCooldown -= dt;
    if (Math.abs(this.fanWrist.vel) > 5.5 && this.trailCooldown <= 0) {
      this.trailCooldown = 0.028;
      this.fanTrail.push({
        x: this.pose.handR.x,
        y: this.pose.handR.y,
        angle: this.pose.fanAngle,
        radius: this.pose.fanRadius,
        alpha: 0.36,
      });
      if (this.fanTrail.length > 5) this.fanTrail.shift();
    }

    // Spawn panic sweat drops near head when leaning dangerously
    this.sweatCooldown -= dt;
    if (isPlaying && absTheta > BALANCE.DANGER_ANGLE_RAD && this.sweatCooldown <= 0) {
      this.sweatCooldown = 0.22 - dangerRatio * 0.09;
      const side = Math.random() < 0.5 ? -1 : 1;
      this.sweatDrops.push({
        x: this.pose.head.x + side * (this.pose.headRadius + 4),
        y: this.pose.head.y - 4,
        vx: side * (36 + Math.random() * 34),
        vy: -55 - Math.random() * 40,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.2,
      });
    }
  }

  private computeStandingPose(
    balance: BalancePhysics,
    isPlaying: boolean,
    dangerRatio: number,
  ): void {
    const activelyStepping = isPlaying && balance.isStepping;
    const phi = activelyStepping ? balance.stepPhase : 0;

    // Step Surge & Camera Glide scale pulse (1.00 -> 1.048 as the tapped step swings forward!)
    let surge = 0;
    if (activelyStepping) {
      surge = Math.sin(phi * Math.PI);
    }
    const scale = 1 + surge * 0.048;

    const contactX = WORLD.CX + balance.ropeX;
    const contactY = WORLD.ROPE_BASE_Y + balance.ropeY;

    const theta = balance.theta;
    const hipHeight = (SKELETON.BASE_HIP_HEIGHT - this.kneeBuckle.angle) * scale;
    const pelvisX = contactX + Math.sin(theta) * hipHeight;
    const pelvisY = contactY - Math.cos(theta) * hipHeight;

    // Torso & Head
    const torsoAngle = theta + this.waist.angle;
    const spineLen = SKELETON.SPINE * scale;
    const chestX = pelvisX + Math.sin(torsoAngle) * spineLen;
    const chestY = pelvisY - Math.cos(torsoAngle) * spineLen;

    const headAngle = torsoAngle + this.neck.angle;
    const headDist = (SKELETON.NECK + SKELETON.HEAD_R) * scale;
    const headX = chestX + Math.sin(headAngle) * headDist;
    const headY = chestY - Math.cos(headAngle) * headDist;

    // Shoulders perpendicular to torso
    const shHalf = SKELETON.SHOULDER_HALF * scale;
    const perpX = Math.cos(torsoAngle);
    const perpY = Math.sin(torsoAngle);
    const shoulderL: Vec2 = { x: chestX - perpX * shHalf, y: chestY - perpY * shHalf };
    const shoulderR: Vec2 = { x: chestX + perpX * shHalf, y: chestY + perpY * shHalf };

    // Arms & Elbows
    const upAngle = torsoAngle - Math.PI / 2;
    const upperArmLen = SKELETON.UPPER_ARM * scale;
    const forearmLen = SKELETON.FOREARM * scale;

    const shLWorld = upAngle + this.shoulderL.angle;
    const elbowL: Vec2 = {
      x: shoulderL.x + Math.cos(shLWorld) * upperArmLen,
      y: shoulderL.y + Math.sin(shLWorld) * upperArmLen,
    };
    const elLWorld = shLWorld + this.elbowL.angle;
    const handL: Vec2 = {
      x: elbowL.x + Math.cos(elLWorld) * forearmLen,
      y: elbowL.y + Math.sin(elLWorld) * forearmLen,
    };

    const shRWorld = upAngle + this.shoulderR.angle;
    const elbowR: Vec2 = {
      x: shoulderR.x + Math.cos(shRWorld) * upperArmLen,
      y: shoulderR.y + Math.sin(shRWorld) * upperArmLen,
    };
    const elRWorld = shRWorld + this.elbowR.angle;
    const handR: Vec2 = {
      x: elbowR.x + Math.cos(elRWorld) * forearmLen,
      y: elbowR.y + Math.sin(elRWorld) * forearmLen,
    };

    const fanAngle = elRWorld + this.fanWrist.angle;

    // Hips perpendicular to body tilt theta
    const hipHalf = SKELETON.HIP_HALF * scale;
    const hipPerpX = Math.cos(theta);
    const hipPerpY = Math.sin(theta);
    const hipL: Vec2 = { x: pelvisX - hipPerpX * hipHalf, y: pelvisY - hipPerpY * hipHalf };
    const hipR: Vec2 = { x: pelvisX + hipPerpX * hipHalf, y: pelvisY + hipPerpY * hipHalf };

    // 2.5D Alternating Step Legs (front foot lands lower on screen = closer to camera!)
    const stepYHalf = SKELETON.STEP_Z_Y_OFFSET * 0.5 * scale;
    const stanceSide = balance.stanceFoot;

    // Stance foot starts in front (-1 -> +stepYHalf) and shifts back (+1 -> -stepYHalf) during the step
    const stanceDepth = activelyStepping ? -1 + phi * 2 : -1;
    const stanceFootPos: Vec2 = {
      x: contactX + stanceSide * 2.2,
      y: contactY - stanceDepth * stepYHalf,
    };

    // Swing foot starts behind (+1 -> -stepYHalf) and steps forward to front (-1 -> +stepYHalf)
    const swingSide: -1 | 1 = stanceSide === -1 ? 1 : -1;
    const swingDepth = activelyStepping ? 1 - phi * 2 : 1;
    const liftArc = activelyStepping ? Math.sin(phi * Math.PI) : 0;

    // Solve stance leg with 2-link IK + clanky knee wobble
    const stanceHip = stanceSide === -1 ? hipL : hipR;
    const stanceKnee = this.solveTwoLinkKnee(
      stanceHip,
      stanceFootPos,
      SKELETON.THIGH * scale,
      SKELETON.SHIN * scale,
      stanceSide,
      this.kneeWobble.angle,
    );

    // Solve swing leg: rests cleanly on the rope when paused, lifts seamlessly on each tapped step
    const swingHip = swingSide === -1 ? hipL : hipR;
    let swingKnee: Vec2;
    let swingFootPos: Vec2;

    if (!activelyStepping) {
      swingFootPos = {
        x: contactX + swingSide * 2.5,
        y: contactY - swingDepth * stepYHalf,
      };
      swingKnee = this.solveTwoLinkKnee(
        swingHip,
        swingFootPos,
        SKELETON.THIGH * scale,
        SKELETON.SHIN * scale,
        swingSide,
        this.kneeWobble.angle * 0.65,
      );
    } else {
      // Exact rope-anchored interpolation from start (back) to landing (front)
      const ropeFootX = contactX + swingSide * 2.5 + Math.sin(theta) * 5 * liftArc;
      const ropeFootY = contactY - swingDepth * stepYHalf;

      const restKnee = this.solveTwoLinkKnee(
        swingHip,
        { x: ropeFootX, y: ropeFootY },
        SKELETON.THIGH * scale,
        SKELETON.SHIN * scale,
        swingSide,
        this.kneeWobble.angle * 0.45,
      );

      // Lifted knee & dangling shin blend smoothly with liftArc (0 at start/end -> 1 at peak!)
      const foreshortenedThigh = SKELETON.THIGH * scale * (0.94 - liftArc * 0.42);
      const liftedKneeX = swingHip.x * 0.55 + ropeFootX * 0.45 + swingSide * (8 + liftArc * 10);
      const liftedKneeY = swingHip.y + foreshortenedThigh - liftArc * 14;

      swingKnee = {
        x: restKnee.x + (liftedKneeX - restKnee.x) * liftArc,
        y: restKnee.y + (liftedKneeY - restKnee.y) * liftArc,
      };

      const shinLen = SKELETON.SHIN * scale * (0.95 - liftArc * 0.14);
      const dangleAngle = Math.PI / 2 + this.swingShin.angle + swingSide * 0.08;
      const dangleFootX = swingKnee.x + Math.cos(dangleAngle) * shinLen;
      const dangleFootY = swingKnee.y + Math.sin(dangleAngle) * shinLen - liftArc * 24;

      const dangleWeight = Math.pow(liftArc, 0.8);
      swingFootPos = {
        x: ropeFootX + (dangleFootX - ropeFootX) * dangleWeight,
        y: ropeFootY + (dangleFootY - ropeFootY) * dangleWeight,
      };
    }

    const leftIsStance = stanceSide === -1;

    this.pose = {
      contact: { x: contactX, y: contactY },
      pelvis: { x: pelvisX, y: pelvisY },
      chest: { x: chestX, y: chestY },
      head: { x: headX, y: headY },
      headRadius: SKELETON.HEAD_R * scale,
      headAngle,
      shoulderL,
      shoulderR,
      elbowL,
      elbowR,
      handL,
      handR,
      fanAngle,
      fanRadius: SKELETON.FAN_RADIUS * scale,
      hipL,
      hipR,
      kneeL: leftIsStance ? stanceKnee : swingKnee,
      kneeR: leftIsStance ? swingKnee : stanceKnee,
      footL: leftIsStance ? stanceFootPos : swingFootPos,
      footR: leftIsStance ? swingFootPos : stanceFootPos,
      stanceSide,
      leftDepth: leftIsStance ? stanceDepth : swingDepth,
      rightDepth: leftIsStance ? swingDepth : stanceDepth,
      scale,
      dangerRatio,
      falling: false,
      fallAlpha: 1,
    };
  }

  private updateFalling(dt: number, onClack: (intensity: number) => void): void {
    this.fallTime += dt;
    this.fallVel.y += 1260 * dt;
    this.fallPos.x += this.fallVel.x * dt;
    this.fallPos.y += this.fallVel.y * dt;
    this.fallAngle += this.fallSpin * dt;

    // Loose ragdoll joint flail
    let maxClack = 0;
    maxClack = Math.max(maxClack, this.waist.step(dt, 0, this.fallSpin * 3.5));
    maxClack = Math.max(maxClack, this.neck.step(dt, 0, -this.fallSpin * 5));
    maxClack = Math.max(maxClack, this.shoulderL.step(dt, -1.5, -this.fallSpin * 5.2));
    maxClack = Math.max(maxClack, this.shoulderR.step(dt, 1.5, this.fallSpin * 5.2));
    maxClack = Math.max(maxClack, this.elbowL.step(dt, 0.8, this.fallSpin * 8));
    maxClack = Math.max(maxClack, this.elbowR.step(dt, -0.8, -this.fallSpin * 8));
    maxClack = Math.max(maxClack, this.fanWrist.step(dt, 0, this.fallSpin * 11));
    maxClack = Math.max(maxClack, this.swingShin.step(dt, 0, this.fallSpin * 7));

    if (maxClack > 0.15) {
      onClack(maxClack * 0.8);
    }

    const fallProgress = Math.min(1, this.fallTime / BALANCE.FALL_DURATION_S);
    const scale = Math.max(0.45, 1.0 - fallProgress * 0.48);
    const fallAlpha = fallProgress < 0.72 ? 1 : Math.max(0, 1 - (fallProgress - 0.72) / 0.28);

    const pelvis = { x: this.fallPos.x, y: this.fallPos.y };
    const torsoAngle = this.fallAngle + this.waist.angle;
    const spineLen = SKELETON.SPINE * scale;
    const chest = {
      x: pelvis.x + Math.sin(torsoAngle) * spineLen,
      y: pelvis.y - Math.cos(torsoAngle) * spineLen,
    };

    const headAngle = torsoAngle + this.neck.angle;
    const headDist = (SKELETON.NECK + SKELETON.HEAD_R) * scale;
    const head = {
      x: chest.x + Math.sin(headAngle) * headDist,
      y: chest.y - Math.cos(headAngle) * headDist,
    };

    const perpX = Math.cos(torsoAngle);
    const perpY = Math.sin(torsoAngle);
    const shHalf = SKELETON.SHOULDER_HALF * scale;
    const shoulderL = { x: chest.x - perpX * shHalf, y: chest.y - perpY * shHalf };
    const shoulderR = { x: chest.x + perpX * shHalf, y: chest.y + perpY * shHalf };

    const upAngle = torsoAngle - Math.PI / 2;
    const ua = SKELETON.UPPER_ARM * scale;
    const fa = SKELETON.FOREARM * scale;

    const shLWorld = upAngle + this.shoulderL.angle;
    const elbowL = {
      x: shoulderL.x + Math.cos(shLWorld) * ua,
      y: shoulderL.y + Math.sin(shLWorld) * ua,
    };
    const elLWorld = shLWorld + this.elbowL.angle;
    const handL = {
      x: elbowL.x + Math.cos(elLWorld) * fa,
      y: elbowL.y + Math.sin(elLWorld) * fa,
    };

    const shRWorld = upAngle + this.shoulderR.angle;
    const elbowR = {
      x: shoulderR.x + Math.cos(shRWorld) * ua,
      y: shoulderR.y + Math.sin(shRWorld) * ua,
    };
    const elRWorld = shRWorld + this.elbowR.angle;
    const handR = {
      x: elbowR.x + Math.cos(elRWorld) * fa,
      y: elbowR.y + Math.sin(elRWorld) * fa,
    };

    const hipHalf = SKELETON.HIP_HALF * scale;
    const hipL = { x: pelvis.x - perpX * hipHalf, y: pelvis.y - perpY * hipHalf };
    const hipR = { x: pelvis.x + perpX * hipHalf, y: pelvis.y + perpY * hipHalf };

    const downAngle = this.fallAngle + Math.PI / 2;
    const thighLen = SKELETON.THIGH * scale;
    const shinLen = SKELETON.SHIN * scale;

    const legLAngle = downAngle + 0.35 + Math.sin(this.fallTime * 15) * 0.45;
    const kneeL = {
      x: hipL.x + Math.cos(legLAngle) * thighLen,
      y: hipL.y + Math.sin(legLAngle) * thighLen,
    };
    const shinLAngle = legLAngle + this.swingShin.angle - 0.4;
    const footL = {
      x: kneeL.x + Math.cos(shinLAngle) * shinLen,
      y: kneeL.y + Math.sin(shinLAngle) * shinLen,
    };

    const legRAngle = downAngle - 0.35 - Math.cos(this.fallTime * 17) * 0.45;
    const kneeR = {
      x: hipR.x + Math.cos(legRAngle) * thighLen,
      y: hipR.y + Math.sin(legRAngle) * thighLen,
    };
    const shinRAngle = legRAngle - this.swingShin.angle + 0.5;
    const footR = {
      x: kneeR.x + Math.cos(shinRAngle) * shinLen,
      y: kneeR.y + Math.sin(shinRAngle) * shinLen,
    };

    this.pose = {
      contact: { x: WORLD.CX, y: WORLD.ROPE_BASE_Y },
      pelvis,
      chest,
      head,
      headRadius: SKELETON.HEAD_R * scale,
      headAngle,
      shoulderL,
      shoulderR,
      elbowL,
      elbowR,
      handL,
      handR,
      fanAngle: elRWorld + this.fanWrist.angle,
      fanRadius: SKELETON.FAN_RADIUS * scale,
      hipL,
      hipR,
      kneeL,
      kneeR,
      footL,
      footR,
      stanceSide: this.pose.stanceSide,
      leftDepth: 0,
      rightDepth: 0,
      scale,
      dangerRatio: 1,
      falling: true,
      fallAlpha,
    };
  }

  private solveTwoLinkKnee(
    hip: Vec2,
    foot: Vec2,
    l1: number,
    l2: number,
    outwardDir: -1 | 1,
    wobbleX: number,
  ): Vec2 {
    const dx = foot.x - hip.x;
    const dy = foot.y - hip.y;
    const rawDist = Math.hypot(dx, dy);
    const maxLen = l1 + l2 - 0.5;
    const minLen = Math.abs(l1 - l2) + 8;
    const d = Math.max(minLen, Math.min(maxLen, rawDist));

    const ux = rawDist > 0.001 ? dx / rawDist : 0;
    const uy = rawDist > 0.001 ? dy / rawDist : 1;

    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));

    // In front view, knee bend projects mostly forward (Z), so keep lateral IK bend subtle
    // and let clanky kneeWobble drive the comical side-to-side rattle!
    const px = uy * outwardDir;
    const py = -ux * outwardDir;
    const lateralH = h * 0.32;

    return {
      x: hip.x + ux * a + px * lateralH + wobbleX,
      y: hip.y + uy * a + py * lateralH,
    };
  }
}
