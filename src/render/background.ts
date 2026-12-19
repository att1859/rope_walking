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

const TRANSITION_SPAN_M = 4.5;

export class CanyonBackground {
  private readonly biomeTextures: Record<BiomeId, HTMLCanvasElement>;
  private readonly motes: AirMote[] = [];
  private readonly windStreaks: WindStreak[] = [];
  private readonly crocodiles: Crocodile[] = [];
  private readonly shootingStars: ShootingStar[] = [];

  private bgShift = 0;
  private animTime = 0;
  private starSpawnTimer = 1.8;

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
   * Draws a clean composition onto a sharp working canvas, then applies subtle optical
   * depth-of-field softening via progressive downscale/upscale (works identically across Safari/Chrome/iOS).
   */
  private createSoftScene(
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    softness: 'none' | 'subtle' | 'medium',
  ): HTMLCanvasElement {
    const w = 540;
    const h = 960;
    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    const sctx = src.getContext('2d')!;
    drawFn(sctx, w, h);

    if (softness === 'none') {
      this.addSubtlePaperGrain(sctx, w, h, 0.028);
      return src;
    }

    const factor = softness === 'medium' ? 0.28 : 0.42;
    const small = document.createElement('canvas');
    small.width = Math.round(w * factor);
    small.height = Math.round(h * factor);
    const smCtx = small.getContext('2d')!;
    smCtx.imageSmoothingEnabled = true;
    smCtx.imageSmoothingQuality = 'high';
    smCtx.drawImage(src, 0, 0, small.width, small.height);

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d')!;
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(small, 0, 0, w, h);

    // Blend a whisper of sharp geometry back in so forms feel photographic, never muddy
    octx.globalAlpha = softness === 'medium' ? 0.24 : 0.36;
    octx.drawImage(src, 0, 0, w, h);
    octx.globalAlpha = 1;

    this.addSubtlePaperGrain(octx, w, h, 0.025);
    return out;
  }

  private addSubtlePaperGrain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    opacity: number,
  ): void {
    const rand = this.createRand(1337);
    ctx.save();
    for (let i = 0; i < 900; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const light = rand() > 0.5;
      ctx.fillStyle = light
        ? `rgba(255, 250, 240, ${opacity})`
        : `rgba(18, 15, 12, ${opacity})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
  }

  private applyVerticalAtmosphere(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    topShadow: string,
    bottomShadow: string,
  ): void {
    const topG = ctx.createLinearGradient(0, 0, 0, h * 0.24);
    topG.addColorStop(0, topShadow);
    topG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topG;
    ctx.fillRect(0, 0, w, h * 0.24);

    const botG = ctx.createLinearGradient(0, h * 0.62, 0, h);
    botG.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botG.addColorStop(1, bottomShadow);
    ctx.fillStyle = botG;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
  }

  /**
   * 1. 흙절벽 협곡 (0 ~ 15m) — faceted sandstone cliff walls receding into warm sunlit gorge
   */
  private generateDirtCanyon(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      // Sunlit dusty canyon valley sky & mist
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#c8b298');
      sky.addColorStop(0.28, '#dfd0bc');
      sky.addColorStop(0.62, '#b99b7c');
      sky.addColorStop(1, '#5d4a3a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Far canyon wall strata in soft warm haze
      ctx.fillStyle = '#c4a482';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.16);
      ctx.lineTo(w * 0.28, h * 0.22);
      ctx.lineTo(w * 0.44, h * 0.46);
      ctx.lineTo(w * 0.58, h * 0.44);
      ctx.lineTo(w * 0.76, h * 0.18);
      ctx.lineTo(w, h * 0.14);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Left sunlit terracotta cliff face (layered architectural polygons)
      ctx.fillStyle = '#b48256';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.38, 0);
      ctx.lineTo(w * 0.31, h * 0.22);
      ctx.lineTo(w * 0.36, h * 0.48);
      ctx.lineTo(w * 0.24, h * 0.72);
      ctx.lineTo(w * 0.32, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Left sunlit highlight ledge
      ctx.fillStyle = '#d8ae82';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.08);
      ctx.lineTo(w * 0.26, h * 0.14);
      ctx.lineTo(w * 0.21, h * 0.36);
      ctx.lineTo(w * 0.29, h * 0.56);
      ctx.lineTo(w * 0.14, h * 0.78);
      ctx.lineTo(0, h * 0.72);
      ctx.closePath();
      ctx.fill();

      // Left foreground shadow cliff spur
      ctx.fillStyle = '#73533b';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.42);
      ctx.lineTo(w * 0.16, h * 0.54);
      ctx.lineTo(w * 0.12, h * 0.82);
      ctx.lineTo(w * 0.22, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Right cooler weathered limestone cliff face
      ctx.fillStyle = '#8b8378';
      ctx.beginPath();
      ctx.moveTo(w, 0);
      ctx.lineTo(w * 0.64, 0);
      ctx.lineTo(w * 0.69, h * 0.26);
      ctx.lineTo(w * 0.63, h * 0.52);
      ctx.lineTo(w * 0.73, h * 0.78);
      ctx.lineTo(w * 0.66, h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Right shaded rock crags
      ctx.fillStyle = '#655f57';
      ctx.beginPath();
      ctx.moveTo(w, h * 0.12);
      ctx.lineTo(w * 0.77, h * 0.22);
      ctx.lineTo(w * 0.82, h * 0.46);
      ctx.lineTo(w * 0.72, h * 0.68);
      ctx.lineTo(w * 0.84, h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Subtle sedimentary rock strata lines across both cliffs
      ctx.strokeStyle = 'rgba(72, 52, 36, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 90; y < h; y += 78) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w * 0.29, y + 14);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(w * 0.68, y - 10);
        ctx.lineTo(w, y + 8);
        ctx.stroke();
      }

      // Soft warm canyon mist rising seamlessly up the center valley
      const mist = ctx.createLinearGradient(0, 0, 0, h);
      mist.addColorStop(0, 'rgba(235, 220, 198, 0)');
      mist.addColorStop(0.32, 'rgba(235, 220, 198, 0.2)');
      mist.addColorStop(0.65, 'rgba(182, 152, 122, 0.14)');
      mist.addColorStop(1, 'rgba(42, 32, 24, 0.56)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, w, h);

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(34, 26, 20, 0.36)', 'rgba(26, 19, 14, 0.52)');
    }, 'medium');
  }

  /**
   * 2. 아찔한 빌딩숲 (15 ~ 30m) — architectural twilight towers flanking an urban canyon
   */
  private generateCitySkyscrapers(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const rand = this.createRand(8821);

      // Dusk sky-to-horizon gradient (warm peach horizon fading to slate blue zenith)
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#364d68');
      sky.addColorStop(0.28, '#6e8ba6');
      sky.addColorStop(0.52, '#c8b4a0');
      sky.addColorStop(0.75, '#46586e');
      sky.addColorStop(1, '#1b2430');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Distant misty skyline silhouette across center horizon
      ctx.fillStyle = 'rgba(72, 92, 114, 0.55)';
      const bgTowers = [
        [150, 320, 44],
        [204, 290, 52],
        [268, 340, 46],
        [324, 305, 56],
      ];
      for (const [bx, by, bw] of bgTowers) {
        ctx.fillRect(bx, by, bw, h - by);
      }

      // Draw crisp architectural skyscrapers framing left & right flanks
      const drawTower = (
        x: number,
        y: number,
        bw: number,
        sideShade: number,
        bodyColor: string,
        rimColor: string,
        litChance: number,
      ) => {
        ctx.fillStyle = bodyColor;
        ctx.fillRect(x, y, bw, h - y);

        // Clean sunlit glass bevel edge
        ctx.fillStyle = rimColor;
        if (sideShade > 0) {
          ctx.fillRect(x + bw - 14, y, 14, h - y);
        } else {
          ctx.fillRect(x, y, 14, h - y);
        }

        // Architectural horizontal floor mullions + selective glowing office strips
        const floorH = 22;
        for (let fy = y + 20; fy < h - 40; fy += floorH) {
          ctx.fillStyle = 'rgba(18, 26, 38, 0.34)';
          ctx.fillRect(x + 6, fy, bw - 12, 2);

          if (rand() < litChance) {
            const segW = (bw - 24) * (0.45 + rand() * 0.45);
            const segX = x + 12 + rand() * Math.max(2, bw - 24 - segW);
            ctx.fillStyle =
              rand() < 0.72
                ? 'rgba(255, 224, 166, 0.48)'
                : 'rgba(184, 224, 250, 0.34)';
            ctx.fillRect(segX, fy + 5, segW, 8);
          }
        }
      };

      // Midground towers
      drawTower(88, 220, 108, 1, '#445870', 'rgba(222, 198, 174, 0.3)', 0.42);
      drawTower(344, 195, 112, -1, '#3f536a', 'rgba(222, 198, 174, 0.28)', 0.42);

      // Foreground flank towers creating dizzying drop between them
      drawTower(-12, 85, 134, 1, '#283648', 'rgba(196, 212, 228, 0.25)', 0.5);
      drawTower(418, 65, 134, -1, '#253344', 'rgba(196, 212, 228, 0.25)', 0.5);

      // Subtle urban mist settling in the street canyon below
      const fog = ctx.createLinearGradient(0, h * 0.48, 0, h);
      fog.addColorStop(0, 'rgba(196, 206, 216, 0)');
      fog.addColorStop(0.55, 'rgba(116, 138, 160, 0.22)');
      fog.addColorStop(1, 'rgba(18, 24, 34, 0.72)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, h * 0.48, w, h * 0.52);

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(20, 28, 40, 0.4)', 'rgba(14, 19, 28, 0.62)');
    }, 'subtle');
  }

  /**
   * 3. 망망대해 바다 (30 ~ 50m) — serene sunlit horizon & layered stylized ocean swells
   */
  private generateOcean(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const horizonY = h * 0.26;

      // Crisp maritime sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#5a9ec6');
      sky.addColorStop(0.65, '#9cd0e6');
      sky.addColorStop(1, '#dff2f6');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 4);

      // Deep ocean base below horizon
      const sea = ctx.createLinearGradient(0, horizonY, 0, h);
      sea.addColorStop(0, '#4ea9c7');
      sea.addColorStop(0.32, '#247da0');
      sea.addColorStop(0.7, '#165375');
      sea.addColorStop(1, '#0d324c');
      ctx.fillStyle = sea;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Soft sunlit shimmer glow across center sea (no hard trapezoid edges)
      const sunGlow = ctx.createRadialGradient(
        w * 0.5,
        horizonY + 18,
        12,
        w * 0.5,
        horizonY + 120,
        w * 0.52,
      );
      sunGlow.addColorStop(0, 'rgba(255, 250, 226, 0.42)');
      sunGlow.addColorStop(0.45, 'rgba(210, 244, 252, 0.16)');
      sunGlow.addColorStop(1, 'rgba(210, 244, 252, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // 7 clean layered sinusoidal wave bands (increasing amplitude with perspective)
      const waveBands = 7;
      for (let i = 0; i < waveBands; i++) {
        const t = i / (waveBands - 1);
        const baseY = horizonY + 38 + Math.pow(t, 1.38) * (h - horizonY - 80);
        const amp = 4 + t * 13;
        const freq = 0.015 - t * 0.004;
        const phase = i * 1.45;

        ctx.fillStyle = `rgba(11, 52, 79, ${(0.16 + t * 0.24).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) {
          const y = baseY + Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 0.5 - i) * (amp * 0.45);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        // Delicate sunlit foam crest along the wave ridge
        ctx.strokeStyle = `rgba(226, 248, 255, ${(0.18 + t * 0.22).toFixed(2)})`;
        ctx.lineWidth = 1.6 + t * 1.8;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const y = baseY + Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 0.5 - i) * (amp * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(18, 46, 68, 0.34)', 'rgba(8, 24, 40, 0.5)');
    }, 'subtle');
  }

  /**
   * 4. 용암 흐르는 계곡 (50 ~ 70m) — jagged obsidian gorge & glowing fractured magma veins
   */
  private generateLavaVolcano(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      // Smoky ember sky to incandescent caldera floor
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#221719');
      bg.addColorStop(0.35, '#3b1c18');
      bg.addColorStop(0.75, '#591e12');
      bg.addColorStop(1, '#2c0d08');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Cooled volcanic floor with crisp fractured glowing magma channels
      const drawCrack = (pts: [number, number][], coreW: number) => {
        const trace = () => {
          ctx.beginPath();
          pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        };
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.strokeStyle = 'rgba(232, 62, 16, 0.34)';
        ctx.lineWidth = coreW * 5.2;
        trace();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 118, 24, 0.72)';
        ctx.lineWidth = coreW * 2.2;
        trace();
        ctx.stroke();

        ctx.strokeStyle = '#ffdf78';
        ctx.lineWidth = coreW;
        trace();
        ctx.stroke();
      };

      // Main angular lava river winding down center canyon
      drawCrack(
        [
          [w * 0.5, h * 0.14],
          [w * 0.44, h * 0.28],
          [w * 0.55, h * 0.43],
          [w * 0.42, h * 0.62],
          [w * 0.54, h * 0.8],
          [w * 0.46, h + 12],
        ],
        10,
      );
      // Tributary magma fissures
      drawCrack(
        [
          [w * 0.28, h * 0.34],
          [w * 0.4, h * 0.44],
          [w * 0.55, h * 0.43],
        ],
        4.5,
      );
      drawCrack(
        [
          [w * 0.74, h * 0.52],
          [w * 0.58, h * 0.63],
          [w * 0.42, h * 0.62],
        ],
        5,
      );
      drawCrack(
        [
          [w * 0.24, h * 0.78],
          [w * 0.38, h * 0.84],
          [w * 0.54, h * 0.8],
        ],
        5.5,
      );

      // Sharp jagged obsidian cliffs flanking left and right
      ctx.fillStyle = '#1b1416';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.36, 0);
      ctx.lineTo(w * 0.28, h * 0.24);
      ctx.lineTo(w * 0.34, h * 0.52);
      ctx.lineTo(w * 0.22, h * 0.76);
      ctx.lineTo(w * 0.3, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w, 0);
      ctx.lineTo(w * 0.64, 0);
      ctx.lineTo(w * 0.72, h * 0.28);
      ctx.lineTo(w * 0.65, h * 0.56);
      ctx.lineTo(w * 0.76, h * 0.78);
      ctx.lineTo(w * 0.68, h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Warm rim reflection of magma on inner obsidian cliff bevels
      ctx.strokeStyle = 'rgba(255, 114, 42, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, 0);
      ctx.lineTo(w * 0.28, h * 0.24);
      ctx.lineTo(w * 0.34, h * 0.52);
      ctx.lineTo(w * 0.22, h * 0.76);
      ctx.lineTo(w * 0.3, h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w * 0.64, 0);
      ctx.lineTo(w * 0.72, h * 0.28);
      ctx.lineTo(w * 0.65, h * 0.56);
      ctx.lineTo(w * 0.76, h * 0.78);
      ctx.lineTo(w * 0.68, h);
      ctx.stroke();

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(18, 10, 10, 0.46)', 'rgba(24, 6, 4, 0.42)');
    }, 'subtle');
  }

  /**
   * 5. 악어 떼 늪지대 (70 ~ 95m) — quiet emerald mist, jungle banks, lily pads & clear swamp water
   */
  private generateCrocodileSwamp(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const rand = this.createRand(7741);

      // Misty rainforest canopy light fading down into dark jade swamp water
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#2a4537');
      bg.addColorStop(0.28, '#4a6e59');
      bg.addColorStop(0.55, '#2b4d3e');
      bg.addColorStop(1, '#13261e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft angled sunbeam fading smoothly into the marsh mist
      const beamGrad = ctx.createLinearGradient(0, 0, 0, h * 0.74);
      beamGrad.addColorStop(0, 'rgba(205, 232, 192, 0.16)');
      beamGrad.addColorStop(0.65, 'rgba(205, 232, 192, 0.08)');
      beamGrad.addColorStop(1, 'rgba(205, 232, 192, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, 0);
      ctx.lineTo(w * 0.42, 0);
      ctx.lineTo(w * 0.72, h * 0.74);
      ctx.lineTo(w * 0.44, h * 0.74);
      ctx.closePath();
      ctx.fill();

      // Clean curved muddy jungle banks framing left & right
      ctx.fillStyle = '#1b3327';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.24, 0);
      ctx.quadraticCurveTo(w * 0.14, h * 0.4, w * 0.22, h * 0.72);
      ctx.lineTo(w * 0.16, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w, 0);
      ctx.lineTo(w * 0.76, 0);
      ctx.quadraticCurveTo(w * 0.86, h * 0.42, w * 0.78, h * 0.74);
      ctx.lineTo(w * 0.84, h);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Clean notched lily pads resting on the water surface
      const pads = [
        { x: 118, y: 490, r: 22, a: 0.4 },
        { x: 152, y: 525, r: 15, a: 2.1 },
        { x: 405, y: 585, r: 24, a: 3.7 },
        { x: 372, y: 618, r: 14, a: 1.2 },
        { x: 132, y: 780, r: 28, a: 5.0 },
        { x: 422, y: 810, r: 26, a: 2.5 },
      ];
      for (const pad of pads) {
        ctx.save();
        ctx.translate(pad.x, pad.y);
        ctx.scale(1, 0.56);
        ctx.fillStyle = '#3f6e49';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, pad.r, pad.a + 0.32, pad.a + Math.PI * 2 - 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Delicate hanging jungle lianas in upper corners
      ctx.strokeStyle = 'rgba(18, 38, 26, 0.62)';
      const vines = [
        [36, 260, 12],
        [78, 190, -8],
        [462, 220, 10],
        [504, 290, -14],
      ];
      for (const [vx, vy, bend] of vines) {
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(vx, -10);
        ctx.quadraticCurveTo(vx + bend, vy * 0.5, vx - bend * 0.4, vy);
        ctx.stroke();

        // Small minimalist leaves along the vine
        ctx.fillStyle = 'rgba(34, 66, 44, 0.65)';
        for (let ly = 36; ly < vy; ly += 42) {
          const side = rand() > 0.5 ? 1 : -1;
          ctx.beginPath();
          ctx.ellipse(vx + side * 8, ly, 7, 3, side * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(14, 28, 20, 0.42)', 'rgba(8, 18, 13, 0.58)');
    }, 'subtle');
  }

  /**
   * 6. 은하수 우주 외줄 (95m+) — serene editorial deep space with crisp Earth horizon limb & stars
   */
  private generateOuterSpace(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const rand = this.createRand(9991);

      // Quiet deep cosmic midnight sky (zero gaudy neon blob stamps!)
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#070a14');
      bg.addColorStop(0.55, '#0e1529');
      bg.addColorStop(0.85, '#132242');
      bg.addColorStop(1, '#091224');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle Milky Way diagonal dust veil
      ctx.save();
      ctx.translate(w * 0.5, h * 0.42);
      ctx.rotate(-0.48);
      const band = ctx.createLinearGradient(0, -160, 0, 160);
      band.addColorStop(0, 'rgba(92, 126, 204, 0)');
      band.addColorStop(0.5, 'rgba(110, 146, 224, 0.14)');
      band.addColorStop(1, 'rgba(92, 126, 204, 0)');
      ctx.fillStyle = band;
      ctx.fillRect(-w, -160, w * 2, 320);
      ctx.restore();

      // Pinpoint crisp starfield across 3 deliberate magnitudes
      for (let i = 0; i < 150; i++) {
        const sx = rand() * w;
        const sy = rand() * h * 0.84;
        const mag = rand();
        const r = mag > 0.94 ? 1.9 : mag > 0.7 ? 1.2 : 0.75;
        const alpha = mag > 0.94 ? 0.92 : 0.35 + rand() * 0.45;
        ctx.fillStyle =
          mag > 0.94 && rand() > 0.5
            ? `rgba(195, 228, 255, ${alpha.toFixed(2)})`
            : `rgba(255, 250, 240, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Single crisp ringed planet silhouette in distant upper-left
      ctx.save();
      ctx.translate(w * 0.2, h * 0.25);
      const moonGrad = ctx.createLinearGradient(-28, -28, 28, 28);
      moonGrad.addColorStop(0, '#e5d3b7');
      moonGrad.addColorStop(0.55, '#8c7a6b');
      moonGrad.addColorStop(1, '#1a1f33');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(-0.34);
      ctx.strokeStyle = 'rgba(232, 214, 184, 0.55)';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 56, 11, 0, -0.15, Math.PI + 0.15);
      ctx.stroke();
      ctx.restore();

      // Iconic curved Earth horizon limb at bottom with glowing cyan atmosphere rim!
      const earthCx = w * 0.5;
      const earthCy = h * 1.48;
      const earthR = h * 0.66;

      // Outer atmospheric glow halo
      const atmo = ctx.createRadialGradient(
        earthCx,
        earthCy,
        earthR - 6,
        earthCx,
        earthCy,
        earthR + 75,
      );
      atmo.addColorStop(0, 'rgba(128, 218, 255, 0.75)');
      atmo.addColorStop(0.32, 'rgba(54, 148, 224, 0.32)');
      atmo.addColorStop(1, 'rgba(20, 60, 120, 0)');
      ctx.fillStyle = atmo;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR + 75, Math.PI, Math.PI * 2);
      ctx.fill();

      // Earth dark sphere body
      const planet = ctx.createRadialGradient(
        earthCx,
        earthCy - earthR * 0.9,
        20,
        earthCx,
        earthCy,
        earthR,
      );
      planet.addColorStop(0, '#2a6aa6');
      planet.addColorStop(0.35, '#123158');
      planet.addColorStop(1, '#061022');
      ctx.fillStyle = planet;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR, Math.PI, Math.PI * 2);
      ctx.fill();

      // Razor-crisp bright cyan horizon limb line
      ctx.strokeStyle = 'rgba(196, 240, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }, 'none');
  }

  private initParticles(): void {
    // Restrained, purposeful count (16 motes instead of 38 cluttered dots)
    for (let i = 0; i < 16; i++) {
      this.motes.push({
        x: (Math.random() - 0.5) * WORLD.WIDTH * 1.05,
        y: (Math.random() - 0.5) * WORLD.HEIGHT * 1.05,
        z: 0.25 + Math.random() * 0.75,
        size: 1.2 + Math.random() * 1.8,
        alpha: 0.14 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 12; i++) {
      this.windStreaks.push({
        x: Math.random() * WORLD.WIDTH,
        y: 110 + Math.random() * (WORLD.HEIGHT - 200),
        len: 32 + Math.random() * 64,
        speed: 230 + Math.random() * 210,
        alpha: 0.14 + Math.random() * 0.22,
      });
    }

    // 3 cleanly spaced lurking crocodiles in the swamp water
    this.crocodiles.push(
      { x: 105, y: 555, dir: 1, speed: 18, scale: 1.15, phase: 0.4 },
      { x: 350, y: 665, dir: -1, speed: 22, scale: 1.35, phase: 2.3 },
      { x: 185, y: 745, dir: 1, speed: 15, scale: 1.48, phase: 4.1 },
    );
  }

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
    const walkSpeed = isPlaying ? Math.max(0.06, balance.currentStepRate * 0.42) : 0.04;
    this.bgShift += walkSpeed * dt;

    const windVx = balance.windForce * 160;
    const lavaWeight = this.getBiomeWeight(balance.distanceM, 'LAVA');
    const spaceWeight = this.getBiomeWeight(balance.distanceM, 'SPACE');

    for (const m of this.motes) {
      const radialSpeed = isPlaying ? (0.12 + spaceWeight * 0.22) * walkSpeed * m.z : 0.012;
      const riseVy = lavaWeight > 0.25 ? -54 * m.z * lavaWeight : 6 * m.z;
      m.x += m.x * radialSpeed * dt + windVx * m.z * dt;
      m.y += m.y * radialSpeed * dt + riseVy * dt;

      if (Math.abs(m.x) > WORLD.WIDTH * 0.62 || Math.abs(m.y) > WORLD.HEIGHT * 0.62) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 24 + Math.random() * 130;
        m.x = Math.cos(angle) * dist;
        m.y = lavaWeight > 0.35 ? WORLD.HEIGHT * 0.36 + Math.random() * 120 : Math.sin(angle) * dist;
        m.z = 0.25 + Math.random() * 0.75;
      }
    }

    const windStrength = Math.abs(balance.windForce);
    if (windStrength > 0.05 || balance.windPhase === 'GUST_WARNING') {
      const dir = balance.windDir;
      const mult =
        balance.windPhase === 'GUST_ACTIVE'
          ? 2.0
          : balance.windPhase === 'GUST_WARNING'
            ? 1.35
            : 1.0;
      for (const s of this.windStreaks) {
        s.x += dir * s.speed * mult * dt;
        s.y += Math.sin(this.bgShift * 2.5 + s.x * 0.01) * 10 * dt;
        if (dir > 0 && s.x > WORLD.WIDTH + s.len) {
          s.x = -s.len;
          s.y = 110 + Math.random() * (WORLD.HEIGHT - 200);
        } else if (dir < 0 && s.x < -s.len) {
          s.x = WORLD.WIDTH + s.len;
          s.y = 110 + Math.random() * (WORLD.HEIGHT - 200);
        }
      }
    }

    const crocWeight = this.getBiomeWeight(balance.distanceM, 'CROCODILE');
    if (crocWeight > 0.02) {
      for (const c of this.crocodiles) {
        c.x += c.dir * c.speed * dt;
        if (c.dir > 0 && c.x > WORLD.WIDTH + 95) c.x = -95;
        if (c.dir < 0 && c.x < -95) c.x = WORLD.WIDTH + 95;
      }
    }

    if (spaceWeight > 0.15) {
      this.starSpawnTimer -= dt;
      if (this.starSpawnTimer <= 0) {
        this.starSpawnTimer = 2.2 + Math.random() * 2.6;
        const fromLeft = Math.random() < 0.5;
        this.shootingStars.push({
          x: fromLeft ? 30 + Math.random() * 140 : WORLD.WIDTH - 30 - Math.random() * 140,
          y: 70 + Math.random() * 200,
          vx: (fromLeft ? 1 : -1) * (240 + Math.random() * 160),
          vy: 130 + Math.random() * 90,
          life: 0,
          maxLife: 0.5 + Math.random() * 0.22,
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

  public drawFullBleed(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    balance: BalancePhysics,
  ): void {
    const blend = this.getBiomeBlend(balance.distanceM);
    const primaryTex = this.biomeTextures[blend.primary];

    const scale = Math.max(viewWidth / primaryTex.width, viewHeight / primaryTex.height) * 1.07;
    const drawW = primaryTex.width * scale;
    const drawH = primaryTex.height * scale;

    const swayX = -balance.ropeX * 0.26 - balance.theta * 12;
    const pulseZoom = 1 + Math.sin(this.bgShift * 0.45) * 0.012;
    const finalW = drawW * pulseZoom;
    const finalH = drawH * pulseZoom;
    const ox = (viewWidth - finalW) * 0.5 + swayX;
    const oy = (viewHeight - finalH) * 0.5 - balance.ropeY * 0.16;

    ctx.drawImage(primaryTex, ox, oy, finalW, finalH);

    if (blend.secondary && blend.blendT > 0.005) {
      ctx.save();
      ctx.globalAlpha = blend.blendT;
      ctx.drawImage(this.biomeTextures[blend.secondary], ox, oy, finalW, finalH);
      ctx.restore();
    }
  }

  public drawAtmosphere(ctx: CanvasRenderingContext2D, balance: BalancePhysics): void {
    const d = balance.distanceM;
    const oceanW = this.getBiomeWeight(d, 'OCEAN');
    const lavaW = this.getBiomeWeight(d, 'LAVA');
    const crocW = this.getBiomeWeight(d, 'CROCODILE');
    const spaceW = this.getBiomeWeight(d, 'SPACE');

    ctx.save();

    // Ocean: subtle glinting horizon sparkles + 2 quiet distant birds
    if (oceanW > 0.02) {
      ctx.save();
      ctx.globalAlpha = oceanW;
      for (let i = 0; i < 8; i++) {
        const sx = 125 + ((i * 37 + Math.sin(this.animTime + i) * 18) % 200);
        const sy = 250 + i * 54;
        const glint = Math.max(0, Math.sin(this.animTime * 3.6 + i * 1.9));
        ctx.fillStyle = `rgba(255, 252, 236, ${(glint * 0.52).toFixed(3)})`;
        ctx.fillRect(sx - 9, sy, 18, 1.8);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) {
        const gx = ((this.animTime * (18 + i * 6) + i * 210) % (WORLD.WIDTH + 50)) - 25;
        const gy = 148 + i * 38 + Math.sin(this.animTime * 2.6 + i) * 5;
        const wing = Math.sin(this.animTime * 6.2 + i * 2) * 3.2;
        ctx.beginPath();
        ctx.moveTo(gx - 7, gy + wing);
        ctx.quadraticCurveTo(gx - 2.5, gy - 3, gx, gy);
        ctx.quadraticCurveTo(gx + 2.5, gy - 3, gx + 7, gy + wing);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Lava: subtle pulsing magma glow from below
    if (lavaW > 0.02) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 3.2);
      const glow = ctx.createLinearGradient(0, WORLD.HEIGHT * 0.58, 0, WORLD.HEIGHT);
      glow.addColorStop(0, 'rgba(255, 92, 18, 0)');
      glow.addColorStop(1, `rgba(255, 118, 22, ${(lavaW * (0.16 + pulse * 0.1)).toFixed(3)})`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, WORLD.HEIGHT * 0.58, WORLD.WIDTH, WORLD.HEIGHT * 0.42);
    }

    // Crocodile Swamp: crisp gliding silhouettes & water rings
    if (crocW > 0.02) {
      ctx.save();
      ctx.globalAlpha = crocW;
      for (const c of this.crocodiles) {
        this.drawCrocodile(ctx, c);
      }
      ctx.restore();
    }

    // Space: rare slender shooting stars
    if (spaceW > 0.05 && this.shootingStars.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const st of this.shootingStars) {
        const p = st.life / st.maxLife;
        const a = Math.sin(p * Math.PI) * spaceW;
        ctx.strokeStyle = `rgba(235, 246, 255, ${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - st.vx * 0.14, st.y - st.vy * 0.14);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Restrained biome-matched air motes
    for (const m of this.motes) {
      const px = WORLD.CX + m.x;
      const py = WORLD.HEIGHT * 0.44 + m.y;
      const twinkle = 0.65 + 0.35 * Math.sin(this.animTime * 4.0 + m.phase);
      let color: string;

      if (lavaW > 0.45) {
        color = `rgba(255, 198, 84, ${(m.alpha * 2.0 * twinkle).toFixed(3)})`;
      } else if (crocW > 0.45) {
        color = `rgba(210, 248, 128, ${(m.alpha * 1.75 * twinkle).toFixed(3)})`;
      } else if (spaceW > 0.45) {
        color = `rgba(235, 244, 255, ${(m.alpha * 2.0 * twinkle).toFixed(3)})`;
      } else {
        color = `rgba(255, 248, 234, ${(m.alpha * 0.85).toFixed(3)})`;
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, m.size * (0.65 + m.z * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }

    // Clean wind streaks only when wind is blowing
    const windStrength = Math.abs(balance.windForce);
    const isGustWarn = balance.windPhase === 'GUST_WARNING';
    const isGustActive = balance.windPhase === 'GUST_ACTIVE';

    if (windStrength > 0.08 || isGustWarn) {
      const alphaScale = isGustActive
        ? 1.05
        : isGustWarn
          ? 0.5
          : Math.min(0.75, windStrength * 0.72);
      ctx.lineCap = 'round';
      for (const s of this.windStreaks) {
        const a = s.alpha * alphaScale;
        ctx.strokeStyle = isGustActive
          ? `rgba(255, 246, 228, ${Math.min(0.55, a * 1.2).toFixed(3)})`
          : `rgba(240, 248, 255, ${a.toFixed(3)})`;
        ctx.lineWidth = isGustActive ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - balance.windDir * s.len * (isGustActive ? 1.35 : 0.85), s.y + 4);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawCrocodile(ctx: CanvasRenderingContext2D, c: Crocodile): void {
    ctx.save();
    ctx.translate(c.x, c.y + Math.sin(this.animTime * 1.6 + c.phase) * 2);
    ctx.scale(c.dir * c.scale, c.scale);

    // Subtle concentric water ripple
    const ripple = (this.animTime * 9 + c.phase * 10) % 18;
    ctx.strokeStyle = `rgba(182, 224, 180, ${((1 - ripple / 18) * 0.25).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 44 + ripple * 1.1, 10 + ripple * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Clean stylized silhouette (sweeping tail, ridged back, elongated snout)
    const tailWag = Math.sin(this.animTime * 3.1 + c.phase) * 4.5;
    ctx.fillStyle = 'rgba(15, 34, 23, 0.82)';
    ctx.beginPath();
    ctx.moveTo(-54, tailWag);
    ctx.quadraticCurveTo(-26, -7, -2, -8);
    ctx.quadraticCurveTo(18, -9, 29, -4.5);
    ctx.lineTo(50, -1.5);
    ctx.quadraticCurveTo(52, 4, 42, 5.5);
    ctx.quadraticCurveTo(12, 8.5, -22, 6);
    ctx.quadraticCurveTo(-40, 4.5, -54, tailWag);
    ctx.closePath();
    ctx.fill();

    // Subtle dorsal scale silhouette
    ctx.fillStyle = 'rgba(28, 58, 38, 0.85)';
    for (let i = -20; i <= 12; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i - 2.5, -6.5);
      ctx.lineTo(i, -10.5);
      ctx.lineTo(i + 2.5, -6.5);
      ctx.fill();
    }

    // Small glowing predator eyes peering out of the water
    ctx.fillStyle = '#d6f572';
    ctx.beginPath();
    ctx.arc(23, -6.2, 2.0, 0, Math.PI * 2);
    ctx.arc(29.5, -5.4, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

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
        Math.min(viewWidth * 0.42, 200),
      );
      grad.addColorStop(0, `rgba(255, 245, 224, ${(leftFlash * 0.16).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 245, 224, 0)');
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
        Math.min(viewWidth * 0.42, 200),
      );
      grad.addColorStop(0, `rgba(255, 245, 224, ${(rightFlash * 0.16).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 245, 224, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(viewWidth * 0.5, 0, viewWidth * 0.5, viewHeight);
    }

    if (dangerRatio > 0.28) {
      const intensity = ((dangerRatio - 0.28) / 0.72) * 0.36;
      const rad = Math.hypot(viewWidth, viewHeight) * 0.55;
      const grad = ctx.createRadialGradient(
        viewWidth * 0.5,
        viewHeight * 0.5,
        rad * 0.5,
        viewWidth * 0.5,
        viewHeight * 0.5,
        rad,
      );
      grad.addColorStop(0, 'rgba(176, 36, 20, 0)');
      grad.addColorStop(1, `rgba(176, 36, 20, ${intensity.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewWidth, viewHeight);
    }

    ctx.restore();
  }
}
