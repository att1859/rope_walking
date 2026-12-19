import { SKELETON } from '../config';
import type { FanTrailSample, StickmanPose, StickmanRig, Vec2 } from '../physics/stickman';

export class StickmanRenderer {
  private rimHaloColor = 'rgba(255, 246, 226, 0.36)';

  public draw(ctx: CanvasRenderingContext2D, rig: StickmanRig, darkBackdropBoost = 0): void {
    const p = rig.pose;
    const haloAlpha = 0.36 + Math.max(0, Math.min(1, darkBackdropBoost)) * 0.46;
    this.rimHaloColor = `rgba(255, 248, 232, ${haloAlpha.toFixed(2)})`;

    ctx.save();
    ctx.globalAlpha = p.fallAlpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const baseWidth = 6.2 * p.scale;

    // Determine back leg vs front leg via 2.5D depth (< 0 is closer to camera!)
    const leftIsFront = p.leftDepth <= p.rightDepth;

    // 1. Back leg (slightly thinner and softly recessed)
    if (leftIsFront) {
      this.drawLeg(ctx, p.hipR, p.kneeR, p.footR, baseWidth * 0.92, '#2a2623', p.scale, false);
    } else {
      this.drawLeg(ctx, p.hipL, p.kneeL, p.footL, baseWidth * 0.92, '#2a2623', p.scale, false);
    }

    // 2. Pelvis bar & Torso & Shoulders
    this.drawLimb(ctx, p.hipL, p.hipR, baseWidth * 0.95, '#191614');
    this.drawLimb(ctx, p.pelvis, p.chest, baseWidth * 1.15, '#161311');
    this.drawLimb(ctx, p.shoulderL, p.shoulderR, baseWidth * 1.0, '#191614');

    // 3. Front leg (slightly thicker & bolder for clear 2.5D overlap!)
    if (leftIsFront) {
      this.drawLeg(ctx, p.hipL, p.kneeL, p.footL, baseWidth * 1.08, '#141110', p.scale, true);
    } else {
      this.drawLeg(ctx, p.hipR, p.kneeR, p.footR, baseWidth * 1.08, '#141110', p.scale, true);
    }

    // 4. Arms (Upper arm -> Elbow -> Forearm -> Hand)
    this.drawLimb(ctx, p.shoulderL, p.elbowL, baseWidth * 0.92, '#171412');
    this.drawLimb(ctx, p.elbowL, p.handL, baseWidth * 0.84, '#171412');
    this.drawHand(ctx, p.handL, 4.2 * p.scale);

    this.drawLimb(ctx, p.shoulderR, p.elbowR, baseWidth * 0.92, '#171412');
    this.drawLimb(ctx, p.elbowR, p.handR, baseWidth * 0.84, '#171412');

    // 5. Folding Fan motion trails & Main Korean Folding Fan (합죽선) in Right Hand
    for (const trail of rig.fanTrail) {
      this.drawFanTrail(ctx, trail);
    }
    this.drawFoldingFan(ctx, p.handR, p.fanAngle, p.fanRadius);
    this.drawHand(ctx, p.handR, 4.4 * p.scale);

    // 6. Neck & Expressive Head
    this.drawLimb(ctx, p.chest, p.head, baseWidth * 0.72, '#171412');
    this.drawHead(ctx, p);

    // 7. Visible Marionette Joint Rivet Pins (elbows, knees, shoulders, hips)
    const pinR = 3.2 * p.scale;
    this.drawJointPin(ctx, p.shoulderL, pinR);
    this.drawJointPin(ctx, p.shoulderR, pinR);
    this.drawJointPin(ctx, p.elbowL, pinR * 1.08);
    this.drawJointPin(ctx, p.elbowR, pinR * 1.08);
    this.drawJointPin(ctx, p.hipL, pinR * 0.92);
    this.drawJointPin(ctx, p.hipR, pinR * 0.92);
    this.drawJointPin(ctx, p.kneeL, pinR * 1.08);
    this.drawJointPin(ctx, p.kneeR, pinR * 1.08);

    // 8. Panic sweat droplets
    for (const drop of rig.sweatDrops) {
      const a = Math.max(0, 1 - drop.life / drop.maxLife);
      ctx.save();
      ctx.translate(drop.x, drop.y);
      ctx.rotate(Math.atan2(drop.vy, drop.vx) + Math.PI * 0.5);
      ctx.fillStyle = `rgba(128, 214, 255, ${(a * 0.92).toFixed(3)})`;
      ctx.strokeStyle = `rgba(30, 82, 128, ${(a * 0.7).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(4.2, 1.5, 0, 5.5);
      ctx.quadraticCurveTo(-4.2, 1.5, 0, -6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawLimb(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    b: Vec2,
    width: number,
    color: string,
  ): void {
    // Crisp warm outline halo so black stickman pops clearly even in Lava / Space biomes
    ctx.strokeStyle = this.rimHaloColor;
    ctx.lineWidth = width + 2.8;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  private drawLeg(
    ctx: CanvasRenderingContext2D,
    hip: Vec2,
    knee: Vec2,
    foot: Vec2,
    width: number,
    color: string,
    scale: number,
    isFront: boolean,
  ): void {
    this.drawLimb(ctx, hip, knee, width, color);
    this.drawLimb(ctx, knee, foot, width * 0.9, color);

    // Expressive little foot / rope shoe silhouette pointing slightly toward the camera
    ctx.save();
    ctx.fillStyle = isFront ? '#141110' : '#2c2723';
    ctx.strokeStyle = 'rgba(255, 246, 226, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(
      foot.x,
      foot.y + 1.5 * scale,
      5.8 * scale * (isFront ? 1.08 : 0.92),
      4.2 * scale * (isFront ? 1.08 : 0.92),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawHand(ctx: CanvasRenderingContext2D, pt: Vec2, r: number): void {
    ctx.fillStyle = '#171412';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawJointPin(ctx: CanvasRenderingContext2D, pt: Vec2, r: number): void {
    ctx.fillStyle = '#f8ecd4';
    ctx.strokeStyle = '#1a1613';
    ctx.lineWidth = Math.max(1.4, r * 0.55);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawHead(ctx: CanvasRenderingContext2D, p: StickmanPose): void {
    ctx.save();
    ctx.translate(p.head.x, p.head.y);
    ctx.rotate(p.headAngle);

    const r = p.headRadius;

    // Head circle with crisp hanji/chalk rim highlight
    ctx.fillStyle = '#181512';
    ctx.strokeStyle = this.rimHaloColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle traditional headband (머리끈) accent
    ctx.strokeStyle = '#d44432';
    ctx.lineWidth = Math.max(2.2, r * 0.19);
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.2, -Math.PI * 0.84, -Math.PI * 0.16);
    ctx.stroke();

    // Minimalist comic eyes reacting to balance danger / fall
    const eyeY = r * 0.06;
    const eyeX = r * 0.34;

    if (p.falling) {
      // Dizzy X_X eyes
      ctx.strokeStyle = '#fff9ec';
      ctx.lineWidth = 1.9;
      for (const side of [-1, 1]) {
        const cx = side * eyeX;
        const s = r * 0.18;
        ctx.beginPath();
        ctx.moveTo(cx - s, eyeY - s);
        ctx.lineTo(cx + s, eyeY + s);
        ctx.moveTo(cx + s, eyeY - s);
        ctx.lineTo(cx - s, eyeY + s);
        ctx.stroke();
      }
      // Open shocked mouth
      ctx.strokeStyle = '#fff9ec';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, r * 0.45, r * 0.17, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.dangerRatio > 0.35) {
      // Wide panicked O_O eyes
      ctx.fillStyle = '#fffdf8';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * eyeX, eyeY, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#141110';
        ctx.beginPath();
        ctx.arc(side * eyeX + Math.sin(p.headAngle) * 1.5, eyeY, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffdf8';
      }
      // Wavy nervous mouth
      ctx.strokeStyle = '#fff9ec';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.24, r * 0.46);
      ctx.quadraticCurveTo(-r * 0.1, r * 0.36, 0, r * 0.46);
      ctx.quadraticCurveTo(r * 0.1, r * 0.56, r * 0.24, r * 0.46);
      ctx.stroke();
    } else {
      // Calm focused dot eyes
      ctx.fillStyle = '#fff9ec';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * eyeX, eyeY, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawFanTrail(ctx: CanvasRenderingContext2D, sample: FanTrailSample): void {
    const halfSpread = SKELETON.FAN_SPREAD_RAD * 0.5;
    ctx.save();
    ctx.translate(sample.x, sample.y);
    ctx.rotate(sample.angle);

    ctx.fillStyle = `rgba(255, 245, 222, ${(sample.alpha * 0.42).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, sample.radius * 1.04, -halfSpread, halfSpread);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 232, 185, ${(sample.alpha * 0.72).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, sample.radius * 1.07, -halfSpread, halfSpread);
    ctx.stroke();

    ctx.restore();
  }

  private drawFoldingFan(
    ctx: CanvasRenderingContext2D,
    pivot: Vec2,
    angle: number,
    radius: number,
  ): void {
    const halfSpread = SKELETON.FAN_SPREAD_RAD * 0.5;
    const innerR = radius * 0.28;

    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(angle);

    // Subtle fan drop shadow
    ctx.fillStyle = 'rgba(20, 15, 10, 0.22)';
    ctx.beginPath();
    ctx.moveTo(2, 3);
    ctx.arc(2, 3, radius, -halfSpread, halfSpread);
    ctx.closePath();
    ctx.fill();

    // Hanji paper sector (warm ivory)
    ctx.fillStyle = '#fcf4df';
    ctx.beginPath();
    ctx.arc(0, 0, radius, -halfSpread, halfSpread);
    ctx.arc(0, 0, innerR, halfSpread, -halfSpread, true);
    ctx.closePath();
    ctx.fill();

    // Traditional vermilion & gold accent bands along the outer fan edge
    ctx.strokeStyle = '#d44432';
    ctx.lineWidth = Math.max(3, radius * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.85, -halfSpread + 0.04, halfSpread - 0.04);
    ctx.stroke();

    ctx.strokeStyle = '#dfa036';
    ctx.lineWidth = Math.max(1.5, radius * 0.05);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, -halfSpread + 0.05, halfSpread - 0.05);
    ctx.stroke();

    // Crisp outer paper border
    ctx.strokeStyle = '#5c3f24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, -halfSpread, halfSpread);
    ctx.stroke();

    // Bamboo ribs (부채살) radiating from handle pivot
    const ribs = SKELETON.FAN_RIBS;
    for (let i = 0; i < ribs; i++) {
      const t = i / (ribs - 1);
      const a = -halfSpread + t * SKELETON.FAN_SPREAD_RAD;
      const isEdge = i === 0 || i === ribs - 1;
      ctx.strokeStyle = isEdge ? '#5b391d' : 'rgba(128, 86, 44, 0.75)';
      ctx.lineWidth = isEdge ? 2.4 : 1.15;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (isEdge ? radius : radius * 0.96), Math.sin(a) * (isEdge ? radius : radius * 0.96));
      ctx.stroke();
    }

    // Brass fan rivet pin at wrist pivot
    ctx.fillStyle = '#e8b44c';
    ctx.strokeStyle = '#3c2512';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
