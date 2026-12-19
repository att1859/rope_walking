import { WORLD } from '../config';
import type { BalancePhysics } from '../physics/balance';

interface RopePoint {
  x: number;
  y: number;
  scale: number;
}

const RIBBON_COLORS = ['#d94b38', '#e8a735', '#3d7ab5', '#4c9c6b', '#d97736'];

export class RopeRenderer {
  private animTime = 0;

  public update(dt: number): void {
    this.animTime += dt;
  }

  /**
   * Projects a distance delta `dz = markerDist - currentDist` onto the 2.5D rope.
   * - dz > 0: marker is AHEAD of the walker (between walker and camera -> lower rope, moves UP as walker approaches)
   * - dz = 0: directly under walker's feet (contactX, contactY)
   * - dz < 0: marker is BEHIND the walker (receding UP the upper rope toward the top anchor)
   */
  private projectOnRope(
    dz: number,
    contactX: number,
    contactY: number,
    vibration: number,
  ): RopePoint | null {
    if (dz >= 0) {
      // Lower rope: dz in [0 .. 3.4m] maps from contactY down to bottom of screen
      const maxAhead = 3.2;
      if (dz > maxAhead) return null;
      // Perspective acceleration: closer to camera expands faster
      const linear = dz / maxAhead;
      const persp = Math.pow(linear, 1.38);
      const y = contactY + persp * (WORLD.HEIGHT + 30 - contactY);
      const baseX = contactX + (WORLD.CX - contactX) * Math.pow(linear, 0.85);
      const wave =
        Math.sin(linear * Math.PI) *
        Math.sin(this.animTime * 42) *
        vibration *
        4.5;
      const scale = 1.0 + persp * 1.45;
      return { x: baseX + wave, y, scale };
    } else {
      // Upper rope: dz in [-14m .. 0) maps from contactY up to top anchor (y = -20)
      const behind = -dz;
      const maxBehind = 14;
      if (behind > maxBehind) return null;
      // Perspective compression toward vanishing anchor at top
      const t = behind / (behind + 3.2);
      const y = contactY - t * (contactY + 25);
      const baseX = contactX + (WORLD.CX - contactX) * Math.pow(t, 0.72);
      const wave =
        Math.sin(t * Math.PI) *
        Math.sin(this.animTime * 38 + 1.2) *
        vibration *
        3.2;
      const scale = Math.max(0.22, 1.0 - t * 0.78);
      return { x: baseX + wave, y, scale };
    }
  }

  /**
   * Renders the upper rope segment (behind the stickman) and passed distance markers
   */
  public drawUpperRope(ctx: CanvasRenderingContext2D, balance: BalancePhysics): void {
    const contactX = WORLD.CX + balance.ropeX;
    const contactY = WORLD.ROPE_BASE_Y + balance.ropeY;

    ctx.save();

    // Draw perspective-tapered upper slackline webbing (top anchor -> foot contact)
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const y0 = -20 + (contactY + 20) * t0;
      const y1 = -20 + (contactY + 20) * t1;
      const vib0 = Math.sin(t0 * Math.PI) * Math.sin(this.animTime * 38) * balance.ropeVibration * 3.0;
      const vib1 = Math.sin(t1 * Math.PI) * Math.sin(this.animTime * 38) * balance.ropeVibration * 3.0;
      const x0 = WORLD.CX + (contactX - WORLD.CX) * Math.pow(t0, 1.25) + vib0;
      const x1 = WORLD.CX + (contactX - WORLD.CX) * Math.pow(t1, 1.25) + vib1;
      const w = 1.8 + t1 * 3.4;

      // Shadow edge
      ctx.strokeStyle = 'rgba(26, 22, 18, 0.32)';
      ctx.lineWidth = w + 2.2;
      ctx.beginPath();
      ctx.moveTo(x0 + 1.5, y0);
      ctx.lineTo(x1 + 1.5, y1);
      ctx.stroke();

      // Main light-silver/white slackline webbing (like docs/reference.png)
      ctx.strokeStyle = '#e6ecf2';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Subtle blue center weave stripe
      ctx.strokeStyle = 'rgba(72, 118, 178, 0.65)';
      ctx.lineWidth = Math.max(0.7, w * 0.25);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // Draw markers that are behind the walker (dz < 0)
    const curM = balance.distanceM;
    const minMarker = Math.max(1, Math.floor(curM - 13));
    const maxMarker = Math.floor(curM);
    for (let m = minMarker; m <= maxMarker; m++) {
      const dz = m - curM;
      if (dz >= 0) continue;
      const pt = this.projectOnRope(dz, contactX, contactY, balance.ropeVibration);
      if (pt) {
        this.drawMarker(ctx, pt, m, balance);
      }
    }

    ctx.restore();
  }

  /**
   * Renders the lower rope segment (from under feet toward the viewer) and approaching markers
   */
  public drawLowerRope(ctx: CanvasRenderingContext2D, balance: BalancePhysics): void {
    const contactX = WORLD.CX + balance.ropeX;
    const contactY = WORLD.ROPE_BASE_Y + balance.ropeY;

    ctx.save();

    // Backup slackline loop hanging right under the foot (iconic detail from docs/reference.png!)
    const loopSwing = -balance.ropeX * 0.25 + balance.windForce * 9;
    ctx.strokeStyle = 'rgba(138, 172, 212, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(contactX - 2, contactY + 4);
    ctx.quadraticCurveTo(
      contactX - 16 + loopSwing,
      contactY + 26,
      contactX + 1 + loopSwing * 0.4,
      contactY + 42,
    );
    ctx.stroke();

    // Perspective-widening lower slackline (foot contact -> bottom edge toward camera)
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const y0 = contactY + (WORLD.HEIGHT + 30 - contactY) * t0;
      const y1 = contactY + (WORLD.HEIGHT + 30 - contactY) * t1;
      const vib0 = Math.sin(t0 * Math.PI) * Math.sin(this.animTime * 42) * balance.ropeVibration * 4.2;
      const vib1 = Math.sin(t1 * Math.PI) * Math.sin(this.animTime * 42) * balance.ropeVibration * 4.2;
      const x0 = contactX + (WORLD.CX - contactX) * Math.pow(t0, 0.85) + vib0;
      const x1 = contactX + (WORLD.CX - contactX) * Math.pow(t1, 0.85) + vib1;
      const w = 5.2 + Math.pow(t1, 1.35) * 11.5;

      // Soft drop shadow
      ctx.strokeStyle = 'rgba(18, 15, 12, 0.35)';
      ctx.lineWidth = w + 3.2;
      ctx.beginPath();
      ctx.moveTo(x0 + 2, y0);
      ctx.lineTo(x1 + 2, y1);
      ctx.stroke();

      // Main webbing body
      ctx.strokeStyle = '#eef3f8';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Twin highline accent stripes
      ctx.strokeStyle = 'rgba(65, 114, 178, 0.72)';
      ctx.lineWidth = Math.max(1.1, w * 0.22);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // Draw upcoming markers ahead of the walker (dz >= 0) in back-to-front order
    const curM = balance.distanceM;
    const startM = Math.max(1, Math.ceil(curM));
    const endM = Math.floor(curM + 3.2);
    for (let m = startM; m <= endM; m++) {
      const dz = m - curM;
      const pt = this.projectOnRope(dz, contactX, contactY, balance.ropeVibration);
      if (pt) {
        this.drawMarker(ctx, pt, m, balance);
      }
    }

    ctx.restore();
  }

  private drawMarker(
    ctx: CanvasRenderingContext2D,
    pt: RopePoint,
    meter: number,
    balance: BalancePhysics,
  ): void {
    const isMilestone = meter % 5 === 0;
    const color = RIBBON_COLORS[meter % RIBBON_COLORS.length];

    // Flutter ribbons horizontally with mountain wind & gust warnings!
    const windMag = Math.abs(balance.windForce);
    const gustFlutter =
      balance.windPhase === 'GUST_WARNING'
        ? Math.sin(this.animTime * 44 + meter) * 7
        : balance.windPhase === 'GUST_ACTIVE'
          ? Math.sin(this.animTime * 34 + meter) * 5
          : Math.sin(this.animTime * 6 + meter) * 1.8;

    const windBend =
      windMag > 0.05 || balance.windPhase === 'GUST_WARNING'
        ? balance.windDir * (12 + windMag * 18)
        : 6;

    const tailLen = (isMilestone ? 18 : 11) * pt.scale;
    const tailX = pt.x + (windBend * pt.scale * 0.7) + gustFlutter * pt.scale * 0.4;
    const tailY = pt.y + tailLen * (windMag > 0.3 ? 0.35 : 0.72);

    ctx.save();

    // Tied cloth ribbon strip
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, (isMilestone ? 3.8 : 2.5) * pt.scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.quadraticCurveTo(
      (pt.x + tailX) * 0.5 + gustFlutter * 0.35,
      (pt.y + tailY) * 0.5 + 3 * pt.scale,
      tailX,
      tailY,
    );
    ctx.stroke();

    // Knot dot around rope
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.6, 2.8 * pt.scale), 0, Math.PI * 2);
    ctx.fill();

    // Crisp 5m distance flag tag
    if (isMilestone && pt.scale > 0.38) {
      const label = `${meter}m`;
      const fontSize = Math.max(9, Math.round(11 * pt.scale));
      ctx.font = `800 ${fontSize}px Pretendard, -apple-system, sans-serif`;
      const textW = ctx.measureText(label).width;
      const padX = 5 * pt.scale;
      const boxW = textW + padX * 2;
      const boxH = fontSize + 5 * pt.scale;
      const side = balance.windForce < -0.2 ? -1 : 1;
      const bx = side > 0 ? pt.x + 8 * pt.scale : pt.x - 8 * pt.scale - boxW;
      const by = pt.y - boxH * 0.5;

      ctx.fillStyle = 'rgba(24, 20, 17, 0.82)';
      this.roundRect(ctx, bx, by, boxW, boxH, 4 * pt.scale);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 224, 152, 0.75)';
      ctx.lineWidth = Math.max(1, 1.2 * pt.scale);
      ctx.stroke();

      ctx.fillStyle = '#ffebb3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + boxW * 0.5, by + boxH * 0.52);
    }

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
