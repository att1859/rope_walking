import { BIOME_STAGES, WORLD, type BiomeId } from '../config';
import type { BalancePhysics } from '../physics/balance';

interface AirMote {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  phase: number;
}

interface WindStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface Crocodile {
  x: number;
  y: number;
  dir: -1 | 1;
  speed: number;
  scale: number;
  phase: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

const TRANSITION_SPAN_M = 4.0;

export class CanyonBackground {
  private readonly biomeTextures: Record<BiomeId, HTMLCanvasElement>;
  private readonly motes: AirMote[] = [];
  private readonly windStreaks: WindStreak[] = [];
  private readonly crocodiles: Crocodile[] = [];
  private readonly shootingStars: ShootingStar[] = [];

  private bgShift = 0;
  private animTime = 0;
  private starSpawnTimer = 1.2;

  constructor() {
    this.biomeTextures = {
      DIRT: this.generateDirtCanyon(),
      CITY: this.generateCitySkyscrapers(),
      OCEAN: this.generateOcean(),
      LAVA: this.generateLavaVolcano(),
      CROCODILE: this.generateCrocodileSwamp(),
      SPACE: this.generateOuterSpace(),
    };
    this.initParticles();
  }

  private createRand(seedInit: number): () => number {
    let seed = seedInit;
    return () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  /**
   * 1. 흙절벽 협곡 (0 ~ 15m) — matches docs/reference.png sandstone canyon palette
   */
  private generateDirtCanyon(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.createRand(4219);

    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#7c6551');
    baseGrad.addColorStop(0.32, '#c59d70');
    baseGrad.addColorStop(0.62, '#998977');
    baseGrad.addColorStop(1, '#5d554d');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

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

    for (let i = 0; i < 64; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 55 + rand() * 140;
      const ry = 65 + rand() * 170;
      const palette = x < w * 0.52 ? leftPalette : rightPalette;
      const color = palette[Math.floor(rand() * palette.length)];
      this.drawSoftBlob(ctx, x, y, rx, ry, (rand() - 0.5) * 0.6, color);
    }

    for (let i = 0; i < 24; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 24 + rand() * 58;
      const isMoss = rand() < 0.25;
      this.drawSoftBlob(
        ctx,
        x,
        y,
        r,
        r,
        0,
        isMoss ? 'rgba(65, 73, 55, 0.42)' : 'rgba(46, 39, 34, 0.44)',
      );
    }

    this.applyDepthVignette(ctx, w, h, 'rgba(255, 244, 224, 0.2)', 'rgba(22, 18, 15, 0.54)');
    return canvas;
  }

  /**
   * 2. 아찔한 빌딩숲 (15 ~ 30m) — dizzying glass skyscrapers & glowing office windows
   */
  private generateCitySkyscrapers(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.createRand(8821);

    // Late-afternoon metropolitan haze gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#5a80a8');
    sky.addColorStop(0.32, '#99b8cf');
    sky.addColorStop(0.65, '#667b92');
    sky.addColorStop(1, '#293444');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm sunset glow behind skyline
    this.drawSoftBlob(ctx, w * 0.5, h * 0.28, 320, 220, 0, 'rgba(255, 214, 158, 0.36)');

    // Soft-focus towering skyscrapers on both flanks + deep street canyon in center
    const towers = [
      { x: -20, y: 120, bw: 165, bh: 860, color: '#3b4c63', rim: '#7b99ba' },
      { x: 115, y: 240, bw: 120, bh: 740, color: '#4d617a', rim: '#93b2d1' },
      { x: 495, y: 100, bw: 170, bh: 880, color: '#36465c', rim: '#7895b5' },
      { x: 410, y: 220, bw: 115, bh: 760, color: '#4c5f78', rim: '#8faec9' },
      { x: 210, y: 420, bw: 90, bh: 560, color: '#586d85', rim: '#9bb4cc' },
      { x: 340, y: 390, bw: 95, bh: 590, color: '#51667e', rim: '#90abc6' },
    ];

    for (const t of towers) {
      // Soft bokeh building silhouette
      ctx.save();
      ctx.fillStyle = t.color;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(t.x, t.y, t.bw, t.bh);

      // Sunlit glass edge reflection
      const edgeGrad = ctx.createLinearGradient(t.x, 0, t.x + t.bw, 0);
      edgeGrad.addColorStop(0, t.rim);
      edgeGrad.addColorStop(0.25, 'rgba(255,255,255,0)');
      edgeGrad.addColorStop(1, 'rgba(15, 22, 34, 0.4)');
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(t.x, t.y, t.bw, t.bh);

      // Glowing blurred window rows
      const cols = Math.max(3, Math.floor(t.bw / 24));
      const rows = Math.floor(t.bh / 30);
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rand() < 0.42) continue;
          const wx = t.x + 12 + c * ((t.bw - 24) / cols);
          const wy = t.y + 18 + r * 28;
          const warm = rand() < 0.58;
          ctx.fillStyle = warm
            ? `rgba(255, 228, 165, ${(0.22 + rand() * 0.35).toFixed(2)})`
            : `rgba(182, 228, 255, ${(0.18 + rand() * 0.28).toFixed(2)})`;
          ctx.fillRect(wx, wy, 12, 16);
        }
      }
      ctx.restore();
    }

    // Soft atmospheric depth haze over buildings to keep stickman super legible
    for (let i = 0; i < 18; i++) {
      this.drawSoftBlob(
        ctx,
        rand() * w,
        rand() * h,
        90 + rand() * 140,
        70 + rand() * 110,
        0,
        'rgba(186, 208, 226, 0.14)',
      );
    }

    this.applyDepthVignette(ctx, w, h, 'rgba(220, 240, 255, 0.18)', 'rgba(16, 23, 34, 0.62)');
    return canvas;
  }

  /**
   * 3. 망망대해 바다 (30 ~ 50m) — sunlit turquoise ocean swells & bright sea horizon
   */
  private generateOcean(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.createRand(3104);

    // Bright sea sky + turquoise to deep cobalt water
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#5ba9d9');
    grad.addColorStop(0.24, '#88d0ea');
    grad.addColorStop(0.45, '#2b99b8');
    grad.addColorStop(0.75, '#196994');
    grad.addColorStop(1, '#0e3f63');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bright sunlit reflection path down the center ocean
    this.drawSoftBlob(ctx, w * 0.5, h * 0.34, 240, 170, 0, 'rgba(255, 250, 220, 0.34)');

    // Soft horizontal ocean swells and whitecap foam streaks
    for (let i = 0; i < 55; i++) {
      const y = h * 0.26 + rand() * h * 0.74;
      const x = rand() * w;
      const rx = 80 + rand() * 180;
      const ry = 16 + rand() * 34;
      const isFoam = rand() < 0.38;
      const color = isFoam
        ? 'rgba(224, 250, 255, 0.28)'
        : rand() < 0.5
          ? 'rgba(24, 148, 178, 0.35)'
          : 'rgba(12, 72, 114, 0.38)';
      this.drawSoftBlob(ctx, x, y, rx, ry, (rand() - 0.5) * 0.12, color);
    }

    // Soft sunlit clouds near upper sky
    for (let i = 0; i < 12; i++) {
      this.drawSoftBlob(
        ctx,
        rand() * w,
        rand() * h * 0.25,
        90 + rand() * 120,
        35 + rand() * 45,
        0,
        'rgba(255, 255, 255, 0.28)',
      );
    }

    this.applyDepthVignette(ctx, w, h, 'rgba(215, 250, 255, 0.16)', 'rgba(8, 28, 48, 0.5)');
    return canvas;
  }

  /**
   * 4. 용암 흐르는 계곡 (50 ~ 70m) — charred basalt cliffs flanking molten orange-gold magma rivers
   */
  private generateLavaVolcano(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.createRand(6661);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1514');
    bg.addColorStop(0.4, '#471b14');
    bg.addColorStop(0.76, '#6e2210');
    bg.addColorStop(1, '#3b1008');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Winding glowing lava river flowing down the canyon center
    ctx.save();
    ctx.lineCap = 'round';
    const drawLavaStream = (width: number, color: string, offsetX: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + offsetX, h * 0.12);
      ctx.bezierCurveTo(
        w * 0.28 + offsetX,
        h * 0.36,
        w * 0.74 + offsetX,
        h * 0.62,
        w * 0.46 + offsetX,
        h + 30,
      );
      ctx.stroke();
    };
    drawLavaStream(210, 'rgba(255, 76, 18, 0.32)', 0);
    drawLavaStream(120, 'rgba(255, 118, 24, 0.55)', 0);
    drawLavaStream(56, 'rgba(255, 206, 72, 0.78)', 0);
    drawLavaStream(85, 'rgba(255, 92, 20, 0.35)', -110);
    drawLavaStream(75, 'rgba(255, 92, 20, 0.35)', 120);
    ctx.restore();

    // Dark volcanic basalt boulders on left and right edges
    for (let i = 0; i < 42; i++) {
      const side = i % 2 === 0 ? 0 : 1;
      const x = side === 0 ? rand() * w * 0.34 : w * 0.66 + rand() * w * 0.34;
      const y = rand() * h;
      const rx = 55 + rand() * 125;
      const ry = 65 + rand() * 145;
      this.drawSoftBlob(ctx, x, y, rx, ry, (rand() - 0.5) * 0.6, 'rgba(28, 17, 16, 0.66)');
    }

    // Glowing magma pools & heat bokeh
    for (let i = 0; i < 16; i++) {
      const x = w * 0.2 + rand() * w * 0.6;
      const y = h * 0.3 + rand() * h * 0.7;
      this.drawSoftBlob(
        ctx,
        x,
        y,
        45 + rand() * 90,
        24 + rand() * 55,
        0,
        rand() < 0.5 ? 'rgba(255, 168, 42, 0.32)' : 'rgba(255, 68, 18, 0.35)',
      );
    }

    this.applyDepthVignette(ctx, w, h, 'rgba(255, 160, 70, 0.16)', 'rgba(26, 6, 4, 0.42)');
    return canvas;
  }

  /**
   * 5. 악어 떼 늪지대 (70 ~ 95m) — misty emerald jungle canopy & murky green swamp water
   */
  private generateCrocodileSwamp(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.createRand(7741);

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1f3a2b');
    bg.addColorStop(0.32, '#345c40');
    bg.addColorStop(0.65, '#274936');
    bg.addColorStop(1, '#152b20');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sunbeams filtering through misty swamp trees
    this.drawSoftBlob(ctx, w * 0.5, h * 0.28, 250, 210, 0, 'rgba(182, 224, 152, 0.24)');

    // Dense soft-focus jungle foliage & muddy banks
    const swampColors = [
      'rgba(48, 96, 58, 0.52)',
      'rgba(32, 72, 46, 0.54)',
      'rgba(82, 120, 62, 0.42)',
      'rgba(22, 48, 34, 0.58)',
      'rgba(110, 142, 78, 0.32)',
    ];
    for (let i = 0; i < 58; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 55 + rand() * 135;
      const ry = 42 + rand() * 110;
      const col = swampColors[Math.floor(rand() * swampColors.length)];
      this.drawSoftBlob(ctx, x, y, rx, ry, (rand() - 0.5) * 0.4, col);
    }

    // Murky water lily pads & horizontal swamp reflections in lower half
    for (let i = 0; i < 20; i++) {
      const x = rand() * w;
      const y = h * 0.45 + rand() * h * 0.55;
      this.drawSoftBlob(ctx, x, y, 24 + rand() * 44, 10 + rand() * 16, 0, 'rgba(94, 146, 76, 0.42)');
    }

    // Hanging soft jungle vines along top left/right corners
    ctx.strokeStyle = 'rgba(20, 46, 28, 0.45)';
    for (let i = 0; i < 10; i++) {
      const vx = i < 5 ? rand() * w * 0.28 : w * 0.72 + rand() * w * 0.28;
      ctx.lineWidth = 6 + rand() * 8;
      ctx.beginPath();
      ctx.moveTo(vx, -10);
      ctx.quadraticCurveTo(vx + (rand() - 0.5) * 40, 140 + rand() * 120, vx + (rand() - 0.5) * 30, 260 + rand() * 180);
      ctx.stroke();
    }

    this.applyDepthVignette(ctx, w, h, 'rgba(186, 232, 165, 0.14)', 'rgba(10, 22, 16, 0.56)');
    return canvas;
  }

  /**
   * 6. 은하수 우주 외줄 (95m+) — deep nebula, starfield, crescent Earth & ringed planet
   */
  private generateOuterSpace(): HTMLCanvasElement {
    const w = 640;
    const h = 960;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const rand = this.createRand(9991);

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#090b1a');
    bg.addColorStop(0.45, '#131636');
    bg.addColorStop(0.8, '#0c162d');
    bg.addColorStop(1, '#060712');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Colorful Milky Way nebula clouds
    const nebulae = [
      { x: w * 0.24, y: h * 0.26, rx: 240, ry: 180, c: 'rgba(118, 66, 206, 0.36)' },
      { x: w * 0.74, y: h * 0.44, rx: 250, ry: 200, c: 'rgba(34, 152, 198, 0.34)' },
      { x: w * 0.38, y: h * 0.66, rx: 260, ry: 190, c: 'rgba(188, 62, 142, 0.28)' },
      { x: w * 0.52, y: h * 0.38, rx: 200, ry: 260, c: 'rgba(84, 118, 226, 0.24)' },
    ];
    for (const n of nebulae) {
      this.drawSoftBlob(ctx, n.x, n.y, n.rx, n.ry, 0.3, n.c);
    }

    // Glowing ringed planet in upper-left bokeh distance
    ctx.save();
    ctx.translate(w * 0.2, h * 0.3);
    this.drawSoftBlob(ctx, 0, 0, 74, 74, 0, 'rgba(240, 196, 134, 0.58)');
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(255, 226, 178, 0.44)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, 118, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Glowing blue Earth-like planet curve at bottom-right
    ctx.save();
    const px = w * 0.82;
    const py = h * 0.84;
    const pr = 175;
    const planetGrad = ctx.createRadialGradient(px - 50, py - 50, 20, px, py, pr);
    planetGrad.addColorStop(0, 'rgba(110, 210, 255, 0.72)');
    planetGrad.addColorStop(0.55, 'rgba(32, 108, 194, 0.56)');
    planetGrad.addColorStop(0.88, 'rgba(14, 34, 78, 0.5)');
    planetGrad.addColorStop(1, 'rgba(14, 34, 78, 0)');
    ctx.fillStyle = planetGrad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Static distant background stars
    for (let i = 0; i < 140; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 0.8 + rand() * 2.1;
      ctx.fillStyle =
        rand() < 0.2
          ? `rgba(176, 226, 255, ${(0.4 + rand() * 0.55).toFixed(2)})`
          : rand() < 0.4
            ? `rgba(255, 232, 186, ${(0.4 + rand() * 0.55).toFixed(2)})`
            : `rgba(255, 255, 255, ${(0.35 + rand() * 0.6).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    return canvas;
  }

  private drawSoftBlob(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0, color);
    grad.addColorStop(0.65, color.replace(/[\d.]+\)$/, '0.2)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private applyDepthVignette(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    centerGlow: string,
    bottomDark: string,
  ): void {
    const centerLight = ctx.createRadialGradient(w * 0.48, h * 0.36, 30, w * 0.48, h * 0.36, w * 0.58);
    centerLight.addColorStop(0, centerGlow);
    centerLight.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = centerLight;
    ctx.fillRect(0, 0, w, h);

    const chasmGrad = ctx.createLinearGradient(0, h * 0.6, 0, h);
    chasmGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    chasmGrad.addColorStop(1, bottomDark);
    ctx.fillStyle = chasmGrad;
    ctx.fillRect(0, 0, w, h);

    const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.22);
    topGrad.addColorStop(0, 'rgba(14, 12, 10, 0.4)');
    topGrad.addColorStop(1, 'rgba(14, 12, 10, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, h);
  }

  private initParticles(): void {
    for (let i = 0; i < 38; i++) {
      this.motes.push({
        x: (Math.random() - 0.5) * WORLD.WIDTH * 1.15,
        y: (Math.random() - 0.5) * WORLD.HEIGHT * 1.15,
        z: 0.2 + Math.random() * 0.8,
        size: 1.4 + Math.random() * 2.8,
        alpha: 0.16 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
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

    // Animated lurking crocodiles for the Crocodile Swamp biome (70~95m)
    this.crocodiles.push(
      { x: 95, y: 535, dir: 1, speed: 22, scale: 1.25, phase: 0.2 },
      { x: 355, y: 650, dir: -1, speed: 26, scale: 1.48, phase: 2.1 },
      { x: 155, y: 745, dir: 1, speed: 19, scale: 1.65, phase: 4.3 },
      { x: 325, y: 455, dir: -1, speed: 17, scale: 1.05, phase: 1.4 },
    );
  }

  /**
   * Computes smooth crossfade weights across the 6 biomes for any distanceM.
   */
  public getBiomeBlend(distanceM: number): {
    primary: BiomeId;
    secondary: BiomeId | null;
    blendT: number;
  } {
    const d = Math.max(0, distanceM);
    for (let i = BIOME_STAGES.length - 1; i >= 1; i--) {
      const stage = BIOME_STAGES[i];
      const prev = BIOME_STAGES[i - 1];
      const startBlend = stage.startM - TRANSITION_SPAN_M * 0.5;
      const endBlend = stage.startM + TRANSITION_SPAN_M * 0.5;

      if (d >= endBlend) {
        return { primary: stage.id, secondary: null, blendT: 0 };
      }
      if (d > startBlend) {
        const t = (d - startBlend) / TRANSITION_SPAN_M;
        const smooth = t * t * (3 - 2 * t);
        return { primary: prev.id, secondary: stage.id, blendT: smooth };
      }
    }
    return { primary: 'DIRT', secondary: null, blendT: 0 };
  }

  public getBiomeWeight(distanceM: number, id: BiomeId): number {
    const blend = this.getBiomeBlend(distanceM);
    if (blend.primary === id) return 1 - blend.blendT;
    if (blend.secondary === id) return blend.blendT;
    return 0;
  }

  public update(dt: number, balance: BalancePhysics, isPlaying: boolean): void {
    this.animTime += dt;
    const walkSpeed = isPlaying ? Math.max(0.08, balance.currentStepRate * 0.42) : 0.05;
    this.bgShift += walkSpeed * dt;

    const windVx = balance.windForce * 165;
    const lavaWeight = this.getBiomeWeight(balance.distanceM, 'LAVA');
    const spaceWeight = this.getBiomeWeight(balance.distanceM, 'SPACE');

    for (const m of this.motes) {
      const radialSpeed = isPlaying ? (0.14 + spaceWeight * 0.24) * walkSpeed * m.z : 0.015;
      const riseVy = lavaWeight > 0.25 ? -58 * m.z * lavaWeight : 8 * m.z;
      m.x += m.x * radialSpeed * dt + windVx * m.z * dt;
      m.y += m.y * radialSpeed * dt + riseVy * dt;

      if (Math.abs(m.x) > WORLD.WIDTH * 0.65 || Math.abs(m.y) > WORLD.HEIGHT * 0.65) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 20 + Math.random() * 140;
        m.x = Math.cos(angle) * dist;
        m.y = lavaWeight > 0.35 ? WORLD.HEIGHT * 0.4 + Math.random() * 120 : Math.sin(angle) * dist;
        m.z = 0.2 + Math.random() * 0.8;
      }
    }

    // Wind streaks
    const windStrength = Math.abs(balance.windForce);
    if (windStrength > 0.05 || balance.windPhase === 'GUST_WARNING') {
      const dir = balance.windDir;
      const mult =
        balance.windPhase === 'GUST_ACTIVE'
          ? 2.1
          : balance.windPhase === 'GUST_WARNING'
            ? 1.35
            : 1.0;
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

    // Animate lurking crocodiles when in/near Crocodile Swamp
    const crocWeight = this.getBiomeWeight(balance.distanceM, 'CROCODILE');
    if (crocWeight > 0.02) {
      for (const c of this.crocodiles) {
        c.x += c.dir * c.speed * dt;
        if (c.dir > 0 && c.x > WORLD.WIDTH + 90) c.x = -90;
        if (c.dir < 0 && c.x < -90) c.x = WORLD.WIDTH + 90;
      }
    }

    // Periodic shooting stars in Outer Space
    if (spaceWeight > 0.15) {
      this.starSpawnTimer -= dt;
      if (this.starSpawnTimer <= 0) {
        this.starSpawnTimer = 1.6 + Math.random() * 2.2;
        const fromLeft = Math.random() < 0.5;
        this.shootingStars.push({
          x: fromLeft ? 20 + Math.random() * 140 : WORLD.WIDTH - 20 - Math.random() * 140,
          y: 60 + Math.random() * 240,
          vx: (fromLeft ? 1 : -1) * (240 + Math.random() * 180),
          vy: 140 + Math.random() * 110,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.25,
        });
      }
    }
    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const st = this.shootingStars[i];
      st.life += dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      if (st.life >= st.maxLife) this.shootingStars.splice(i, 1);
    }
  }

  /**
   * Draws full-bleed crossfaded biome background covering the entire CSS viewport
   */
  public drawFullBleed(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    balance: BalancePhysics,
  ): void {
    const blend = this.getBiomeBlend(balance.distanceM);
    const primaryTex = this.biomeTextures[blend.primary];

    const scale = Math.max(viewWidth / primaryTex.width, viewHeight / primaryTex.height) * 1.08;
    const drawW = primaryTex.width * scale;
    const drawH = primaryTex.height * scale;

    const swayX = -balance.ropeX * 0.28 - balance.theta * 14;
    const pulseZoom = 1 + Math.sin(this.bgShift * 0.5) * 0.015;
    const finalW = drawW * pulseZoom;
    const finalH = drawH * pulseZoom;
    const ox = (viewWidth - finalW) * 0.5 + swayX;
    const oy = (viewHeight - finalH) * 0.5 - balance.ropeY * 0.18;

    ctx.drawImage(primaryTex, ox, oy, finalW, finalH);

    if (blend.secondary && blend.blendT > 0.005) {
      ctx.save();
      ctx.globalAlpha = blend.blendT;
      ctx.drawImage(this.biomeTextures[blend.secondary], ox, oy, finalW, finalH);
      ctx.restore();
    }
  }

  /**
   * Draws biome-specific live animated effects & atmospheric particles in logical space
   */
  public drawAtmosphere(ctx: CanvasRenderingContext2D, balance: BalancePhysics): void {
    const d = balance.distanceM;
    const oceanW = this.getBiomeWeight(d, 'OCEAN');
    const lavaW = this.getBiomeWeight(d, 'LAVA');
    const crocW = this.getBiomeWeight(d, 'CROCODILE');
    const spaceW = this.getBiomeWeight(d, 'SPACE');

    ctx.save();

    // 1. Ocean shimmering wave glints & distant soaring seagulls
    if (oceanW > 0.02) {
      ctx.save();
      ctx.globalAlpha = oceanW;
      for (let i = 0; i < 14; i++) {
        const sx = 35 + ((i * 79 + this.animTime * 14) % (WORLD.WIDTH - 70));
        const sy = 340 + ((i * 113) % 420);
        const glint = 0.25 + 0.55 * Math.max(0, Math.sin(this.animTime * 4.2 + i * 1.7));
        ctx.fillStyle = `rgba(255, 255, 240, ${(glint * 0.65).toFixed(3)})`;
        ctx.fillRect(sx - 10, sy, 20, 2.2);
      }
      // Subtle distant gulls
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const gx = ((this.animTime * (22 + i * 7) + i * 155) % (WORLD.WIDTH + 60)) - 30;
        const gy = 145 + i * 44 + Math.sin(this.animTime * 3 + i) * 7;
        const wing = Math.sin(this.animTime * 7 + i * 2) * 4;
        ctx.beginPath();
        ctx.moveTo(gx - 8, gy + wing);
        ctx.quadraticCurveTo(gx - 3, gy - 4, gx, gy);
        ctx.quadraticCurveTo(gx + 3, gy - 4, gx + 8, gy + wing);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Lava pulsing volcanic heat glow from below
    if (lavaW > 0.02) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 3.8);
      const glow = ctx.createLinearGradient(0, WORLD.HEIGHT * 0.52, 0, WORLD.HEIGHT);
      glow.addColorStop(0, 'rgba(255, 92, 18, 0)');
      glow.addColorStop(1, `rgba(255, 118, 22, ${(lavaW * (0.22 + pulse * 0.14)).toFixed(3)})`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, WORLD.HEIGHT * 0.52, WORLD.WIDTH, WORLD.HEIGHT * 0.48);
    }

    // 3. Crocodile Swamp: animated lurking crocodiles with glowing eyes & water ripples!
    if (crocW > 0.02) {
      ctx.save();
      ctx.globalAlpha = crocW;
      for (const c of this.crocodiles) {
        this.drawCrocodile(ctx, c);
      }
      ctx.restore();
    }

    // 4. Outer Space shooting stars
    if (spaceW > 0.05 && this.shootingStars.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const st of this.shootingStars) {
        const p = st.life / st.maxLife;
        const a = Math.sin(p * Math.PI) * spaceW;
        ctx.strokeStyle = `rgba(235, 246, 255, ${(a * 0.9).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * 0.14, st.y - st.vy * 0.14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Biome-tinted motes (dust / embers / fireflies / twinkling stars)
    for (const m of this.motes) {
      const px = WORLD.CX + m.x;
      const py = WORLD.HEIGHT * 0.44 + m.y;
      const twinkle = 0.65 + 0.35 * Math.sin(this.animTime * 4.5 + m.phase);
      let color: string;
      let r = m.size * (0.6 + m.z * 0.7);

      if (lavaW > 0.45) {
        color = `rgba(255, 194, 76, ${(m.alpha * 2.1 * twinkle).toFixed(3)})`;
        r *= 1.15;
      } else if (crocW > 0.45) {
        // Swamp fireflies!
        color = `rgba(216, 255, 118, ${(m.alpha * 1.9 * twinkle).toFixed(3)})`;
      } else if (spaceW > 0.45) {
        color = `rgba(236, 245, 255, ${(m.alpha * 2.3 * twinkle).toFixed(3)})`;
      } else if (oceanW > 0.45) {
        color = `rgba(235, 252, 255, ${(m.alpha * 1.4).toFixed(3)})`;
      } else {
        color = `rgba(255, 246, 226, ${m.alpha.toFixed(3)})`;
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Wind streaks when mountain/city/sea/volcano/solar wind is blowing
    const windStrength = Math.abs(balance.windForce);
    const isGustWarn = balance.windPhase === 'GUST_WARNING';
    const isGustActive = balance.windPhase === 'GUST_ACTIVE';

    if (windStrength > 0.08 || isGustWarn) {
      const alphaScale = isGustActive
        ? 1.15
        : isGustWarn
          ? 0.55
          : Math.min(0.85, windStrength * 0.8);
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

  private drawCrocodile(ctx: CanvasRenderingContext2D, c: Crocodile): void {
    ctx.save();
    ctx.translate(c.x, c.y + Math.sin(this.animTime * 1.8 + c.phase) * 2.5);
    ctx.scale(c.dir * c.scale, c.scale);

    // Subtle concentric swamp water ripples around body
    const ripple = (this.animTime * 10 + c.phase * 10) % 18;
    ctx.strokeStyle = `rgba(176, 224, 168, ${((1 - ripple / 18) * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 4, 46 + ripple * 1.2, 11 + ripple * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Soft-focus crocodile silhouette: sweeping tail + armored back + long bumpy snout
    const tailWag = Math.sin(this.animTime * 3.5 + c.phase) * 5;
    ctx.fillStyle = 'rgba(18, 40, 25, 0.78)';
    ctx.beginPath();
    ctx.moveTo(-58, tailWag);
    ctx.quadraticCurveTo(-30, -8, -4, -9);
    ctx.quadraticCurveTo(18, -10, 30, -5);
    ctx.lineTo(54, -2); // Snout tip
    ctx.quadraticCurveTo(56, 4, 46, 6);
    ctx.quadraticCurveTo(12, 10, -24, 7);
    ctx.quadraticCurveTo(-44, 5, -58, tailWag);
    ctx.closePath();
    ctx.fill();

    // Jagged dorsal scales along back
    ctx.fillStyle = 'rgba(34, 68, 40, 0.85)';
    for (let i = -24; i <= 14; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i - 3, -7);
      ctx.lineTo(i, -12);
      ctx.lineTo(i + 3, -7);
      ctx.fill();
    }

    // Glowing yellow-green predator eyes peering above water!
    ctx.fillStyle = '#d9ff66';
    ctx.beginPath();
    ctx.arc(24, -7, 2.3, 0, Math.PI * 2);
    ctx.arc(31, -6, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle tiny teeth glint along jaw
    ctx.fillStyle = 'rgba(235, 245, 225, 0.65)';
    for (let tx = 35; tx <= 48; tx += 4.5) {
      ctx.beginPath();
      ctx.arc(tx, 3.8, 1.0, 0, Math.PI * 2);
      ctx.fill();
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
