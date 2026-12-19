import { WORLD } from '../config';
import type { BalancePhysics } from '../physics/balance';

interface AirMote {
  x: number;
  y: number;
  z: number; // 0.15 .. 1.0 depth
  size: number;
  alpha: number;
}

interface WindStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export class CanyonBackground {
  private readonly cliffCanvas: HTMLCanvasElement;
  private readonly motes: AirMote[] = [];
  private readonly windStreaks: WindStreak[] = [];
  private bgShift = 0;

  constructor() {
    this.cliffCanvas = this.generateBlurredCliffTexture();
    this.initParticles();
  }

  private generateBlurredCliffTexture(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Base warm sunlit canyon limestone gradient (matches docs/reference.png palette)
    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#7c6551');
    baseGrad.addColorStop(0.32, '#c59d70');
    baseGrad.addColorStop(0.62, '#998977');
    baseGrad.addColorStop(1, '#5d554d');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Deterministic pseudo-random generator for reproducible rocky strata
    let seed = 4219;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Soft rock blobs (sunlit warm ochre on left/upper-center, cool weathered limestone on right)
    const leftPalette = [
      'rgba(229, 194, 150, 0.55)',
      'rgba(196, 144, 93, 0.52)',
      'rgba(148, 102, 65, 0.48)',
      'rgba(105, 81, 61, 0.45)',
      'rgba(240, 219, 186, 0.42)',
    ];
    const rightPalette = [
      'rgba(155, 151, 142, 0.55)',
      'rgba(116, 113, 106, 0.52)',
      'rgba(86, 84, 79, 0.5)',
      'rgba(182, 174, 158, 0.45)',
      'rgba(66, 62, 57, 0.46)',
    ];

    // Large out-of-focus cliff masses (drawn with soft radial gradients for cross-browser bokeh!)
    for (let i = 0; i < 68; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 55 + rand() * 140;
      const ry = 65 + rand() * 170;
      const isLeft = x < w * 0.52;
      const palette = isLeft ? leftPalette : rightPalette;
      const color = palette[Math.floor(rand() * palette.length)];

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rand() - 0.5) * 0.6);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, color);
      grad.addColorStop(0.65, color.replace(/[\d.]+\)$/, '0.22)'));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Diagonal rock crevices & mossy dark spots for texture depth
    for (let i = 0; i < 28; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 24 + rand() * 58;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      const isMoss = rand() < 0.25;
      grad.addColorStop(0, isMoss ? 'rgba(65, 73, 55, 0.42)' : 'rgba(46, 39, 34, 0.44)');
      grad.addColorStop(1, 'rgba(46, 39, 34, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chasm depth shadow at bottom + airy light near top center behind the walker
    const centerLight = ctx.createRadialGradient(w * 0.48, h * 0.36, 30, w * 0.48, h * 0.36, w * 0.58);
    centerLight.addColorStop(0, 'rgba(255, 244, 224, 0.22)');
    centerLight.addColorStop(1, 'rgba(255, 244, 224, 0)');
    ctx.fillStyle = centerLight;
    ctx.fillRect(0, 0, w, h);

    const chasmGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
    chasmGrad.addColorStop(0, 'rgba(30, 24, 20, 0)');
    chasmGrad.addColorStop(1, 'rgba(22, 18, 15, 0.56)');
    ctx.fillStyle = chasmGrad;
    ctx.fillRect(0, 0, w, h);

    // Top subtle shadow for crisp HUD readability
    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.24);
    topGrad.addColorStop(0, 'rgba(20, 17, 14, 0.42)');
    topGrad.addColorStop(1, 'rgba(20, 17, 14, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h);

    return canvas;
  }

  private initParticles(): void {
    for (let i = 0; i < 34; i++) {
      this.motes.push({
        x: (Math.random() - 0.5) * WORLD.WIDTH * 1.15,
        y: (Math.random() - 0.5) * WORLD.HEIGHT * 1.15,
        z: 0.2 + Math.random() * 0.8,
        size: 1.4 + Math.random() * 2.8,
        alpha: 0.14 + Math.random() * 0.24,
      });
    }

    for (let i = 0; i < 18; i++) {
      this.windStreaks.push({
        x: Math.random() * WORLD.WIDTH,
        y: 90 + Math.random() * (WORLD.HEIGHT - 160),
        len: 36 + Math.random() * 78,
        speed: 220 + Math.random() * 240,
        alpha: 0.16 + Math.random() * 0.26,
      });
    }
  }

  public update(dt: number, balance: BalancePhysics, isPlaying: boolean): void {
    const walkSpeed = isPlaying ? balance.difficulty.baseStepRate * 0.45 : 0.05;
    this.bgShift += walkSpeed * dt;

    const windVx = balance.windForce * 165;

    // Radial depth motes subtly expand outward as the walker approaches
    for (const m of this.motes) {
      const radialSpeed = isPlaying ? 0.14 * walkSpeed * m.z : 0.015;
      m.x += m.x * radialSpeed * dt + windVx * m.z * dt;
      m.y += m.y * radialSpeed * dt + 8 * m.z * dt;

      if (
        Math.abs(m.x) > WORLD.WIDTH * 0.65 ||
        Math.abs(m.y) > WORLD.HEIGHT * 0.65
      ) {
        // Respawn near center/mid-field
        const angle = Math.random() * Math.PI * 2;
        const dist = 20 + Math.random() * 140;
        m.x = Math.cos(angle) * dist;
        m.y = Math.sin(angle) * dist;
        m.z = 0.2 + Math.random() * 0.8;
      }
    }

    // Wind streaks
    const windStrength = Math.abs(balance.windForce);
    if (windStrength > 0.05 || balance.windPhase === 'GUST_WARNING') {
      const dir = balance.windDir;
      const mult = balance.windPhase === 'GUST_ACTIVE' ? 2.1 : balance.windPhase === 'GUST_WARNING' ? 1.35 : 1.0;
      for (const s of this.windStreaks) {
        s.x += dir * s.speed * mult * dt;
        s.y += Math.sin(this.bgShift * 3 + s.x * 0.01) * 14 * dt;
        if (dir > 0 && s.x > WORLD.WIDTH + s.len) {
          s.x = -s.len;
          s.y = 90 + Math.random() * (WORLD.HEIGHT - 160);
        } else if (dir < 0 && s.x < -s.len) {
          s.x = WORLD.WIDTH + s.len;
          s.y = 90 + Math.random() * (WORLD.HEIGHT - 160);
        }
      }
    }
  }

  /**
   * Draws full-bleed blurred canyon cliff covering the entire CSS viewport
   */
  public drawFullBleed(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    balance: BalancePhysics,
  ): void {
    const tex = this.cliffCanvas;
    const scale = Math.max(viewWidth / tex.width, viewHeight / tex.height) * 1.08;
    const drawW = tex.width * scale;
    const drawH = tex.height * scale;

    // Gentle parallax sway linked to rope sway + breathing zoom linked to distance
    const swayX = -balance.ropeX * 0.28 - balance.theta * 14;
    const pulseZoom = 1 + Math.sin(this.bgShift * 0.5) * 0.014;
    const finalW = drawW * pulseZoom;
    const finalH = drawH * pulseZoom;
    const ox = (viewWidth - finalW) * 0.5 + swayX;
    const oy = (viewHeight - finalH) * 0.5 - balance.ropeY * 0.18;

    ctx.drawImage(tex, ox, oy, finalW, finalH);
  }

  /**
   * Draws logical-space atmospheric dust motes and wind streaks
   */
  public drawAtmosphere(ctx: CanvasRenderingContext2D, balance: BalancePhysics): void {
    ctx.save();

    // Dust & mist motes
    for (const m of this.motes) {
      const px = WORLD.CX + m.x;
      const py = WORLD.HEIGHT * 0.44 + m.y;
      ctx.fillStyle = `rgba(255, 246, 226, ${m.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, m.size * (0.6 + m.z * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }

    // Wind streaks when mountain breeze or gust is active
    const windStrength = Math.abs(balance.windForce);
    const isGustWarn = balance.windPhase === 'GUST_WARNING';
    const isGustActive = balance.windPhase === 'GUST_ACTIVE';

    if (windStrength > 0.08 || isGustWarn) {
      const alphaScale = isGustActive ? 1.15 : isGustWarn ? 0.55 : Math.min(0.85, windStrength * 0.8);
      ctx.lineCap = 'round';
      for (const s of this.windStreaks) {
        const a = s.alpha * alphaScale;
        ctx.strokeStyle = isGustActive
          ? `rgba(255, 246, 228, ${Math.min(0.65, a * 1.3).toFixed(3)})`
          : `rgba(240, 248, 255, ${a.toFixed(3)})`;
        ctx.lineWidth = isGustActive ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - balance.windDir * s.len * (isGustActive ? 1.45 : 0.9), s.y + 5);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Draws subtle danger vignette & left/right touch feedback arcs across the full viewport
   */
  public drawScreenOverlays(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    dangerRatio: number,
    leftFlash: number,
    rightFlash: number,
  ): void {
    ctx.save();

    // Subtle touch edge arcs
    if (leftFlash > 0.01) {
      const grad = ctx.createRadialGradient(
        0,
        viewHeight * 0.76,
        10,
        0,
        viewHeight * 0.76,
        Math.min(viewWidth * 0.45, 220),
      );
      grad.addColorStop(0, `rgba(255, 245, 220, ${(leftFlash * 0.2).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 245, 220, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewWidth * 0.5, viewHeight);
    }

    if (rightFlash > 0.01) {
      const grad = ctx.createRadialGradient(
        viewWidth,
        viewHeight * 0.76,
        10,
        viewWidth,
        viewHeight * 0.76,
        Math.min(viewWidth * 0.45, 220),
      );
      grad.addColorStop(0, `rgba(255, 245, 220, ${(rightFlash * 0.2).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 245, 220, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(viewWidth * 0.5, 0, viewWidth * 0.5, viewHeight);
    }

    // Danger red-amber vignette when leaning past ~42 deg
    if (dangerRatio > 0.25) {
      const intensity = ((dangerRatio - 0.25) / 0.75) * 0.42;
      const rad = Math.hypot(viewWidth, viewHeight) * 0.55;
      const grad = ctx.createRadialGradient(
        viewWidth * 0.5,
        viewHeight * 0.5,
        rad * 0.46,
        viewWidth * 0.5,
        viewHeight * 0.5,
        rad,
      );
      grad.addColorStop(0, 'rgba(180, 36, 20, 0)');
      grad.addColorStop(1, `rgba(180, 36, 20, ${intensity.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    ctx.restore();
  }
}
