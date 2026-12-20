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

interface SharkFin {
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

interface FoliagePalette {
  dark: string;
  mid: string;
  light: string;
}

const TRANSITION_SPAN_M = 4.5;

export class CanyonBackground {
  private readonly biomeTextures: Record<BiomeId, HTMLCanvasElement>;
  private readonly motes: AirMote[] = [];
  private readonly windStreaks: WindStreak[] = [];
  private readonly crocodiles: Crocodile[] = [];
  private readonly sharkFins: SharkFin[] = [];
  private readonly shootingStars: ShootingStar[] = [];

  private bgShift = 0;
  private animTime = 0;
  private starSpawnTimer = 1.8;

  constructor() {
    this.biomeTextures = {
      FOREST: this.generateLushForest(),
      CROCODILE: this.generateCrocodileSwamp(),
      DESERT: this.generateDesert(),
      OCEAN: this.generateOcean(),
      CITY: this.generateCitySkyscrapers(),
      LAVA: this.generateLavaVolcano(),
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

  private drawFoliageCluster(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    colors: FoliagePalette,
    litDir: -1 | 1,
  ): void {
    // Soft shadow underside
    ctx.fillStyle = colors.dark;
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.12, r * 0.96, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.55, cy + r * 0.2, r * 0.68, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.55, cy + r * 0.2, r * 0.68, 0, Math.PI * 2);
    ctx.fill();

    // Main leafy volume
    ctx.fillStyle = colors.mid;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.arc(cx - r * 0.52, cy + r * 0.08, r * 0.64, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.52, cy + r * 0.06, r * 0.64, 0, Math.PI * 2);
    ctx.arc(cx + litDir * r * 0.22, cy - r * 0.34, r * 0.58, 0, Math.PI * 2);
    ctx.fill();

    // Sun-dappled crown highlight
    ctx.fillStyle = colors.light;
    ctx.beginPath();
    ctx.arc(cx + litDir * r * 0.26, cy - r * 0.32, r * 0.52, 0, Math.PI * 2);
    ctx.arc(cx + litDir * r * 0.58, cy - r * 0.05, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * 1. 울창한 숲 (0 ~ 15m) — giant broadleaf canopy woodland with sunlit shafts & lush foliage
   */
  private generateLushForest(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      // Warm sunlit woodland daylight sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#7ab59e');
      sky.addColorStop(0.28, '#c6e2c4');
      sky.addColorStop(0.55, '#8bb383');
      sky.addColorStop(0.82, '#416948');
      sky.addColorStop(1, '#1e3826');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft glowing woodland clearing behind trees
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.24, 15, w * 0.5, h * 0.3, w * 0.55);
      glow.addColorStop(0, 'rgba(255, 251, 222, 0.55)');
      glow.addColorStop(0.55, 'rgba(218, 238, 198, 0.18)');
      glow.addColorStop(1, 'rgba(218, 238, 198, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h * 0.7);

      // Distant misty woodland trees (tapered trunks topped with soft hazy canopies)
      ctx.fillStyle = 'rgba(72, 108, 80, 0.36)';
      const farTrunks: [number, number, number][] = [
        [148, 255, 16],
        [206, 285, 11],
        [334, 278, 12],
        [388, 248, 16],
      ];
      for (const [tx, ty, tw] of farTrunks) {
        ctx.beginPath();
        ctx.moveTo(tx - tw * 0.65, h);
        ctx.lineTo(tx - tw * 0.35, ty);
        ctx.lineTo(tx + tw * 0.35, ty);
        ctx.lineTo(tx + tw * 0.65, h);
        ctx.closePath();
        ctx.fill();
      }
      const farLeaf: FoliagePalette = { dark: '#5e8c68', mid: '#76a67b', light: '#9dc691' };
      this.drawFoliageCluster(ctx, 148, 245, 56, farLeaf, 1);
      this.drawFoliageCluster(ctx, 206, 272, 42, farLeaf, 1);
      this.drawFoliageCluster(ctx, 334, 266, 44, farLeaf, -1);
      this.drawFoliageCluster(ctx, 388, 238, 58, farLeaf, -1);
      this.drawFoliageCluster(
        ctx,
        275,
        760,
        88,
        { dark: '#365e41', mid: '#48754e', light: '#699962' },
        1,
      );

      // Two diagonal shafts of dappled forest sunlight
      const drawBeam = (x1: number, x2: number, bx1: number, bx2: number, alpha: number) => {
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.82);
        g.addColorStop(0, `rgba(255, 252, 214, ${alpha})`);
        g.addColorStop(0.7, `rgba(232, 248, 200, ${alpha * 0.4})`);
        g.addColorStop(1, 'rgba(232, 248, 200, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x1, 0);
        ctx.lineTo(x2, 0);
        ctx.lineTo(bx2, h * 0.82);
        ctx.lineTo(bx1, h * 0.82);
        ctx.closePath();
        ctx.fill();
      };
      drawBeam(w * 0.24, w * 0.4, w * 0.56, w * 0.76, 0.2);
      drawBeam(w * 0.46, w * 0.56, w * 0.74, w * 0.88, 0.14);

      // Midground & foreground flanking broadleaf trees with graceful trunks & branches
      const drawBroadleafTree = (
        tx: number,
        topY: number,
        trunkW: number,
        dir: -1 | 1,
        barkColor: string,
        barkLit: string,
        leafPalette: FoliagePalette,
      ) => {
        ctx.fillStyle = barkColor;
        ctx.beginPath();
        ctx.moveTo(tx - trunkW * 0.55, h);
        ctx.quadraticCurveTo(tx - trunkW * 0.2 + dir * 10, h * 0.5, tx - trunkW * 0.34, topY);
        ctx.lineTo(tx + trunkW * 0.34, topY);
        ctx.quadraticCurveTo(tx + trunkW * 0.35 + dir * 10, h * 0.5, tx + trunkW * 0.65, h);
        ctx.closePath();
        ctx.fill();

        // Sunlit inner bark highlight
        ctx.fillStyle = barkLit;
        ctx.beginPath();
        ctx.moveTo(tx + dir * trunkW * 0.12, h);
        ctx.quadraticCurveTo(tx + dir * trunkW * 0.22 + dir * 10, h * 0.5, tx + dir * trunkW * 0.14, topY);
        ctx.lineTo(tx + dir * trunkW * 0.34, topY);
        ctx.quadraticCurveTo(tx + dir * trunkW * 0.36 + dir * 10, h * 0.5, tx + dir * trunkW * 0.56, h);
        ctx.closePath();
        ctx.fill();

        // Major reaching branches tucked into foliage crowns
        ctx.strokeStyle = barkColor;
        ctx.lineWidth = trunkW * 0.34;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, topY + 130);
        ctx.quadraticCurveTo(tx + dir * 56, topY + 86, tx + dir * 96, topY + 55);
        ctx.stroke();

        ctx.lineWidth = trunkW * 0.26;
        ctx.beginPath();
        ctx.moveTo(tx, topY + 340);
        ctx.quadraticCurveTo(tx + dir * 48, topY + 305, tx + dir * 78, topY + 286);
        ctx.stroke();

        // Lush multi-lobe foliage crowns
        this.drawFoliageCluster(ctx, tx + dir * 78, topY + 46, 54, leafPalette, dir);
        this.drawFoliageCluster(ctx, tx + dir * 16, topY + 10, 68, leafPalette, dir);
        this.drawFoliageCluster(ctx, tx + dir * 68, topY + 275, 44, leafPalette, dir);
      };

      const midLeaf: FoliagePalette = { dark: '#2d5736', mid: '#457a49', light: '#79ab62' };
      drawBroadleafTree(112, 220, 32, 1, '#584231', '#785d46', midLeaf);
      drawBroadleafTree(428, 200, 34, -1, '#523e2e', '#725842', midLeaf);

      const fgLeaf: FoliagePalette = { dark: '#1e3f27', mid: '#32633b', light: '#5c9152' };
      drawBroadleafTree(26, 70, 66, 1, '#3e2c20', '#5e4532', fgLeaf);
      drawBroadleafTree(514, 55, 68, -1, '#3b2a1e', '#5a4230', fgLeaf);

      // Lower mossy forest bushes along flanks
      const bushLeaf: FoliagePalette = { dark: '#1b3a24', mid: '#2f5c36', light: '#54854c' };
      this.drawFoliageCluster(ctx, 56, 865, 58, bushLeaf, 1);
      this.drawFoliageCluster(ctx, 128, 920, 44, bushLeaf, 1);
      this.drawFoliageCluster(ctx, 484, 870, 58, bushLeaf, -1);
      this.drawFoliageCluster(ctx, 412, 925, 44, bushLeaf, -1);

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(18, 36, 24, 0.36)', 'rgba(14, 28, 18, 0.54)');
    }, 'subtle');
  }

  /**
   * 2. 악어 떼 늪지대 (15 ~ 30m) — quiet emerald mist, jungle banks, lily pads & clear swamp water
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
   * 3. 모래바람 사막 (30 ~ 45m) — Giza pyramids, Sphinx silhouette, sweeping S-curve dunes & sand wind
   */
  private generateDesert(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const horizonY = h * 0.38;

      // Sun-baked Sahara golden sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
      sky.addColorStop(0, '#b57445');
      sky.addColorStop(0.45, '#dfa164');
      sky.addColorStop(0.82, '#f2cc92');
      sky.addColorStop(1, '#f7dfb4');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 30);

      // Warm hazy desert sun halo
      const sunX = w * 0.72;
      const sunY = h * 0.19;
      const sunHalo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 150);
      sunHalo.addColorStop(0, 'rgba(255, 248, 222, 0.85)');
      sunHalo.addColorStop(0.32, 'rgba(255, 224, 156, 0.36)');
      sunHalo.addColorStop(1, 'rgba(255, 224, 156, 0)');
      ctx.fillStyle = sunHalo;
      ctx.fillRect(0, 0, w, horizonY + 20);

      ctx.fillStyle = 'rgba(255, 250, 232, 0.82)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 24, 0, Math.PI * 2);
      ctx.fill();

      // Distant soft desert haze ridge
      ctx.fillStyle = '#e0b074';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.quadraticCurveTo(w * 0.3, horizonY - 22, w * 0.6, horizonY - 6);
      ctx.quadraticCurveTo(w * 0.85, horizonY - 18, w, horizonY - 4);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Iconic Pyramids with crisp sunlit vs shaded faces
      const drawPyramid = (
        apexX: number,
        apexY: number,
        baseY: number,
        leftW: number,
        rightW: number,
        litColor: string,
        shadeColor: string,
        ridgeOffset: number,
      ) => {
        ctx.fillStyle = litColor;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(apexX + rightW, baseY);
        ctx.lineTo(apexX + ridgeOffset, baseY + 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = shadeColor;
        ctx.beginPath();
        ctx.moveTo(apexX, apexY);
        ctx.lineTo(apexX - leftW, baseY);
        ctx.lineTo(apexX + ridgeOffset, baseY + 6);
        ctx.closePath();
        ctx.fill();

        // Subtle stone-course horizontal bands
        ctx.strokeStyle = 'rgba(116, 68, 34, 0.16)';
        ctx.lineWidth = 1.2;
        const rows = 7;
        for (let i = 1; i < rows; i++) {
          const t = i / rows;
          const y = apexY + (baseY - apexY) * t;
          ctx.beginPath();
          ctx.moveTo(apexX - leftW * t, y);
          ctx.lineTo(apexX + ridgeOffset * t, y + 6 * t);
          ctx.lineTo(apexX + rightW * t, y);
          ctx.stroke();
        }
      };

      drawPyramid(w * 0.36, horizonY - 56, horizonY + 14, 62, 54, '#e5b87c', '#ba824d', -6);
      drawPyramid(w * 0.19, horizonY - 102, horizonY + 28, 108, 104, '#e8bc7d', '#ad723f', -10);
      drawPyramid(w * 0.84, horizonY - 46, horizonY + 14, 48, 52, '#e2b275', '#b57b47', -4);

      // Warm sand-mist veil across pyramid bases
      const pyrMist = ctx.createLinearGradient(0, horizonY - 12, 0, horizonY + 60);
      pyrMist.addColorStop(0, 'rgba(246, 214, 162, 0)');
      pyrMist.addColorStop(0.6, 'rgba(246, 214, 162, 0.32)');
      pyrMist.addColorStop(1, 'rgba(246, 214, 162, 0)');
      ctx.fillStyle = pyrMist;
      ctx.fillRect(0, horizonY - 12, w, 72);

      // Midground sweeping sand dune #1
      ctx.fillStyle = '#d99e5b';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.44);
      ctx.bezierCurveTo(w * 0.24, h * 0.38, w * 0.48, h * 0.47, w * 0.72, h * 0.42);
      ctx.quadraticCurveTo(w * 0.88, h * 0.39, w, h * 0.44);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Stylized Sphinx perched on right-midground sandstone plateau
      ctx.save();
      ctx.translate(w * 0.77, h * 0.465);
      ctx.fillStyle = '#a86b3a';
      ctx.beginPath();
      ctx.moveTo(-58, 16);
      ctx.lineTo(-26, 8);
      ctx.lineTo(-16, -24);
      ctx.lineTo(-26, -34);
      ctx.quadraticCurveTo(-24, -52, -10, -54);
      ctx.lineTo(6, -50);
      ctx.lineTo(14, -26);
      ctx.quadraticCurveTo(36, -22, 54, -8);
      ctx.lineTo(62, 16);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#dca362';
      ctx.beginPath();
      ctx.moveTo(-10, -54);
      ctx.lineTo(6, -50);
      ctx.lineTo(14, -26);
      ctx.quadraticCurveTo(36, -22, 54, -8);
      ctx.lineTo(62, 16);
      ctx.lineTo(26, 16);
      ctx.lineTo(4, -22);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(92, 52, 24, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-21, -40);
      ctx.lineTo(6, -38);
      ctx.moveTo(-19, -33);
      ctx.lineTo(10, -31);
      ctx.stroke();
      ctx.restore();

      // Layered sweeping S-curve sand dunes with crisp sunlit vs shaded ridges
      const drawDune = (
        yLeft: number,
        yPeak: number,
        yRight: number,
        peakX: number,
        litHex: string,
        shadeHex: string,
      ) => {
        ctx.fillStyle = litHex;
        ctx.beginPath();
        ctx.moveTo(0, yLeft);
        ctx.quadraticCurveTo(peakX * 0.55, yLeft - 14, peakX, yPeak);
        ctx.quadraticCurveTo(peakX + (w - peakX) * 0.45, yPeak + 24, w, yRight);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = shadeHex;
        ctx.beginPath();
        ctx.moveTo(peakX, yPeak);
        ctx.quadraticCurveTo(peakX - 42, yPeak + 65, peakX - 110, yPeak + 165);
        ctx.lineTo(0, yPeak + 190);
        ctx.lineTo(0, yLeft);
        ctx.quadraticCurveTo(peakX * 0.55, yLeft - 14, peakX, yPeak);
        ctx.closePath();
        ctx.fill();
      };

      drawDune(h * 0.56, h * 0.5, h * 0.59, w * 0.34, '#d99a54', '#b47238');
      drawDune(h * 0.67, h * 0.61, h * 0.69, w * 0.7, '#c88442', '#9e5e2c');
      drawDune(h * 0.8, h * 0.74, h * 0.84, w * 0.28, '#b56e35', '#7f4520');

      // Foreground deep desert dune shadow base
      ctx.fillStyle = '#5c3018';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.88);
      ctx.quadraticCurveTo(w * 0.52, h * 0.82, w, h * 0.91);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Subtle desert palm tucked at bottom-left corner for scale
      ctx.save();
      ctx.translate(34, h * 0.89);
      ctx.strokeStyle = '#5a351c';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 50);
      ctx.quadraticCurveTo(14, -10, 26, -64);
      ctx.stroke();

      ctx.fillStyle = '#4e542a';
      const fronds = [-2.5, -1.7, -0.8, 0.1, 0.9];
      for (const a of fronds) {
        ctx.beginPath();
        ctx.moveTo(26, -64);
        ctx.quadraticCurveTo(
          26 + Math.cos(a) * 26,
          -64 + Math.sin(a) * 18 - 10,
          26 + Math.cos(a) * 46,
          -64 + Math.sin(a) * 24 + 8,
        );
        ctx.quadraticCurveTo(26 + Math.cos(a) * 24, -64 + Math.sin(a) * 18, 26, -64);
        ctx.fill();
      }
      ctx.restore();

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(66, 36, 16, 0.28)', 'rgba(42, 20, 8, 0.48)');
    }, 'subtle');
  }

  /**
   * 4. 망망대해 바다 (45 ~ 60m) — serene sunlit horizon, soft clouds & layered stylized ocean swells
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

      // Soft distant maritime clouds on upper flanks
      ctx.fillStyle = 'rgba(250, 253, 255, 0.42)';
      const drawCloud = (cx: number, cy: number, s: number) => {
        ctx.beginPath();
        ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
        ctx.arc(cx + 22 * s, cy + 4 * s, 18 * s, 0, Math.PI * 2);
        ctx.arc(cx - 22 * s, cy + 5 * s, 16 * s, 0, Math.PI * 2);
        ctx.fill();
      };
      drawCloud(88, 128, 1.1);
      drawCloud(448, 152, 0.95);

      // Deep ocean base below horizon
      const sea = ctx.createLinearGradient(0, horizonY, 0, h);
      sea.addColorStop(0, '#4ea9c7');
      sea.addColorStop(0.32, '#247da0');
      sea.addColorStop(0.7, '#165375');
      sea.addColorStop(1, '#0d324c');
      ctx.fillStyle = sea;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Soft sunlit shimmer glow across center sea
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
          const y =
            baseY +
            Math.sin(x * freq + phase) * amp +
            Math.cos(x * freq * 0.5 - i) * (amp * 0.45);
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
          const y =
            baseY +
            Math.sin(x * freq + phase) * amp +
            Math.cos(x * freq * 0.5 - i) * (amp * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(18, 46, 68, 0.34)', 'rgba(8, 24, 40, 0.5)');
    }, 'subtle');
  }

  /**
   * 5. 아찔한 빌딩숲 (60 ~ 75m) — architectural twilight towers flanking an urban canyon
   */
  private generateCitySkyscrapers(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const rand = this.createRand(8821);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#364d68');
      sky.addColorStop(0.28, '#6e8ba6');
      sky.addColorStop(0.52, '#c8b4a0');
      sky.addColorStop(0.75, '#46586e');
      sky.addColorStop(1, '#1b2430');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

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

        ctx.fillStyle = rimColor;
        if (sideShade > 0) {
          ctx.fillRect(x + bw - 14, y, 14, h - y);
        } else {
          ctx.fillRect(x, y, 14, h - y);
        }

        const floorH = 22;
        for (let fy = y + 20; fy < h - 40; fy += floorH) {
          ctx.fillStyle = 'rgba(18, 26, 38, 0.34)';
          ctx.fillRect(x + 6, fy, bw - 12, 2);

          if (rand() < litChance) {
            const segW = (bw - 24) * (0.45 + rand() * 0.45);
            const segX = x + 12 + rand() * Math.max(2, bw - 24 - segW);
            ctx.fillStyle =
              rand() < 0.72 ? 'rgba(255, 224, 166, 0.48)' : 'rgba(184, 224, 250, 0.34)';
            ctx.fillRect(segX, fy + 5, segW, 8);
          }
        }
      };

      drawTower(88, 220, 108, 1, '#445870', 'rgba(222, 198, 174, 0.3)', 0.42);
      drawTower(344, 195, 112, -1, '#3f536a', 'rgba(222, 198, 174, 0.28)', 0.42);
      drawTower(-12, 85, 134, 1, '#283648', 'rgba(196, 212, 228, 0.25)', 0.5);
      drawTower(418, 65, 134, -1, '#253344', 'rgba(196, 212, 228, 0.25)', 0.5);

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
   * 6. 붉은 용암 협곡 (75 ~ 95m) — vivid horizontal crimson magma rivers flowing across dark basalt gorge
   */
  private generateLavaVolcano(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const horizonY = h * 0.3;

      // Smoky dark crimson volcanic sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 24);
      sky.addColorStop(0, '#140b0e');
      sky.addColorStop(0.5, '#331214');
      sky.addColorStop(0.88, '#661d14');
      sky.addColorStop(1, '#8c2814');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 24);

      // Soft volcanic ash plume rising from upper-left peak
      const plume = ctx.createRadialGradient(
        w * 0.22,
        horizonY - 110,
        10,
        w * 0.27,
        horizonY - 95,
        130,
      );
      plume.addColorStop(0, 'rgba(38, 22, 24, 0.72)');
      plume.addColorStop(0.55, 'rgba(78, 30, 24, 0.32)');
      plume.addColorStop(1, 'rgba(78, 30, 24, 0)');
      ctx.fillStyle = plume;
      ctx.fillRect(0, 0, w, horizonY);

      // Distant jagged obsidian volcano silhouettes along horizon
      ctx.fillStyle = '#201113';
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 12);
      ctx.lineTo(w * 0.14, horizonY - 82);
      ctx.lineTo(w * 0.25, horizonY - 82);
      ctx.lineTo(w * 0.43, horizonY - 8);
      ctx.lineTo(w * 0.68, horizonY - 38);
      ctx.lineTo(w * 0.82, horizonY - 62);
      ctx.lineTo(w * 0.88, horizonY - 62);
      ctx.lineTo(w, horizonY - 10);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Warm red crater glow on left volcano
      const craterGlow = ctx.createRadialGradient(
        w * 0.195,
        horizonY - 84,
        3,
        w * 0.195,
        horizonY - 84,
        52,
      );
      craterGlow.addColorStop(0, 'rgba(255, 165, 66, 0.82)');
      craterGlow.addColorStop(0.45, 'rgba(224, 46, 18, 0.42)');
      craterGlow.addColorStop(1, 'rgba(224, 46, 18, 0)');
      ctx.fillStyle = craterGlow;
      ctx.fillRect(0, horizonY - 140, w * 0.45, 120);

      // Dark volcanic basalt floor base so horizontal red lava rivers pop unmistakably
      const rockBase = ctx.createLinearGradient(0, horizonY, 0, h);
      rockBase.addColorStop(0, '#2a1517');
      rockBase.addColorStop(0.35, '#1e1012');
      rockBase.addColorStop(0.75, '#180c0e');
      rockBase.addColorStop(1, '#110809');
      ctx.fillStyle = rockBase;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      const drawHorizontalRedRiver = (
        topPts: [number, number][],
        botPts: [number, number][],
        glowSpread: number,
      ) => {
        ctx.save();
        // Outer red heat glow on surrounding dark rock banks
        ctx.beginPath();
        topPts.forEach(([x, y], i) =>
          i === 0 ? ctx.moveTo(x, y - glowSpread) : ctx.lineTo(x, y - glowSpread),
        );
        for (let i = botPts.length - 1; i >= 0; i--) {
          ctx.lineTo(botPts[i][0], botPts[i][1] + glowSpread);
        }
        ctx.closePath();

        const minY = Math.min(...topPts.map((p) => p[1])) - glowSpread;
        const maxY = Math.max(...botPts.map((p) => p[1])) + glowSpread;
        const outerG = ctx.createLinearGradient(0, minY, 0, maxY);
        outerG.addColorStop(0, 'rgba(210, 32, 12, 0)');
        outerG.addColorStop(0.28, 'rgba(210, 38, 12, 0.48)');
        outerG.addColorStop(0.72, 'rgba(210, 38, 12, 0.48)');
        outerG.addColorStop(1, 'rgba(210, 32, 12, 0)');
        ctx.fillStyle = outerG;
        ctx.fill();

        // Vivid crimson-red & molten orange river channel body
        ctx.beginPath();
        topPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        for (let i = botPts.length - 1; i >= 0; i--) {
          ctx.lineTo(botPts[i][0], botPts[i][1]);
        }
        ctx.closePath();

        const riverMinY = Math.min(...topPts.map((p) => p[1]));
        const riverMaxY = Math.max(...botPts.map((p) => p[1]));
        const fillG = ctx.createLinearGradient(0, riverMinY, 0, riverMaxY);
        fillG.addColorStop(0, '#9e1408');
        fillG.addColorStop(0.16, '#db240d');
        fillG.addColorStop(0.45, '#f24312');
        fillG.addColorStop(0.62, '#ff6d1c');
        fillG.addColorStop(0.84, '#d9220c');
        fillG.addColorStop(1, '#8c1208');
        ctx.fillStyle = fillG;
        ctx.fill();

        // Clip inside river to paint flowing horizontal magma veins
        ctx.clip();
        const midY = (riverMinY + riverMaxY) * 0.5;
        const spanH = riverMaxY - riverMinY;

        ctx.strokeStyle = 'rgba(128, 12, 6, 0.48)';
        ctx.lineWidth = spanH * 0.14;
        for (let k = -1; k <= 1; k += 2) {
          ctx.beginPath();
          for (let x = -10; x <= w + 10; x += 20) {
            const yy = midY + k * spanH * 0.24 + Math.sin(x * 0.015 + k) * (spanH * 0.08);
            if (x === -10) ctx.moveTo(x, yy);
            else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }

        const veins = [
          { off: -0.14, lw: spanH * 0.09, col: 'rgba(255, 138, 34, 0.78)', ph: 0.3 },
          { off: 0.03, lw: spanH * 0.11, col: 'rgba(255, 198, 72, 0.85)', ph: 1.7 },
          { off: 0.18, lw: spanH * 0.06, col: 'rgba(255, 124, 28, 0.72)', ph: 3.0 },
        ];
        for (const v of veins) {
          ctx.strokeStyle = v.col;
          ctx.lineWidth = Math.max(2, v.lw);
          ctx.beginPath();
          for (let x = -10; x <= w + 10; x += 18) {
            const yy = midY + v.off * spanH + Math.sin(x * 0.013 + v.ph) * (spanH * 0.07);
            if (x === -10) ctx.moveTo(x, yy);
            else ctx.lineTo(x, yy);
          }
          ctx.stroke();
        }
        ctx.restore();

        // Crisp rim reflection along upper & lower basalt banks
        ctx.strokeStyle = 'rgba(255, 108, 36, 0.65)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        topPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
        ctx.beginPath();
        botPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
      };

      // 1. Far secondary horizontal red lava channel
      drawHorizontalRedRiver(
        [
          [0, h * 0.39],
          [w * 0.28, h * 0.375],
          [w * 0.56, h * 0.4],
          [w * 0.82, h * 0.382],
          [w, h * 0.395],
        ],
        [
          [0, h * 0.435],
          [w * 0.28, h * 0.422],
          [w * 0.56, h * 0.448],
          [w * 0.82, h * 0.43],
          [w, h * 0.442],
        ],
        18,
      );

      // 2. Hero wide horizontal red lava river flowing left -> right beneath the rope
      drawHorizontalRedRiver(
        [
          [0, h * 0.565],
          [w * 0.22, h * 0.545],
          [w * 0.5, h * 0.575],
          [w * 0.78, h * 0.548],
          [w, h * 0.568],
        ],
        [
          [0, h * 0.775],
          [w * 0.25, h * 0.752],
          [w * 0.54, h * 0.788],
          [w * 0.8, h * 0.758],
          [w, h * 0.782],
        ],
        34,
      );

      // 3. Narrow glowing red horizontal fissure near foreground bottom
      drawHorizontalRedRiver(
        [
          [0, h * 0.885],
          [w * 0.35, h * 0.872],
          [w * 0.7, h * 0.896],
          [w, h * 0.88],
        ],
        [
          [0, h * 0.916],
          [w * 0.35, h * 0.904],
          [w * 0.7, h * 0.928],
          [w, h * 0.912],
        ],
        14,
      );

      // Elongated dark basalt crust islands aligned horizontally along the main red river
      const drawCrust = (cx: number, cy: number, rx: number, ry: number) => {
        ctx.strokeStyle = 'rgba(255, 118, 32, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.fillStyle = '#241112';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, -0.03, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };
      drawCrust(w * 0.18, h * 0.645, 36, 9);
      drawCrust(w * 0.74, h * 0.688, 44, 10);
      drawCrust(w * 0.46, h * 0.618, 28, 7);

      // Subtle dark volcanic rock ridges framing far left & right edges
      ctx.fillStyle = '#140a0c';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.22);
      ctx.lineTo(w * 0.11, h * 0.34);
      ctx.lineTo(w * 0.08, h * 0.54);
      ctx.lineTo(0, h * 0.56);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w, h * 0.2);
      ctx.lineTo(w * 0.89, h * 0.33);
      ctx.lineTo(w * 0.92, h * 0.53);
      ctx.lineTo(w, h * 0.55);
      ctx.closePath();
      ctx.fill();

      this.applyVerticalAtmosphere(ctx, w, h, 'rgba(14, 6, 8, 0.42)', 'rgba(18, 4, 4, 0.48)');
    }, 'subtle');
  }

  /**
   * 7. 은하수 우주 외줄 (95m+) — serene editorial deep space with crisp Earth horizon limb & stars
   */
  private generateOuterSpace(): HTMLCanvasElement {
    return this.createSoftScene((ctx, w, h) => {
      const rand = this.createRand(9991);

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#070a14');
      bg.addColorStop(0.55, '#0e1529');
      bg.addColorStop(0.85, '#132242');
      bg.addColorStop(1, '#091224');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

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

      const earthCx = w * 0.5;
      const earthCy = h * 1.48;
      const earthR = h * 0.66;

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

      ctx.strokeStyle = 'rgba(196, 240, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(earthCx, earthCy, earthR, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }, 'none');
  }

  private initParticles(): void {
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

    // 2 cruising shark dorsal fins cutting across the ocean swells
    this.sharkFins.push(
      { x: 80, y: 515, dir: 1, speed: 26, scale: 0.92, phase: 0.6 },
      { x: 365, y: 695, dir: -1, speed: 32, scale: 1.2, phase: 3.1 },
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
    return { primary: 'FOREST', secondary: null, blendT: 0 };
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
    const oceanWeight = this.getBiomeWeight(balance.distanceM, 'OCEAN');

    for (const m of this.motes) {
      const radialSpeed = isPlaying ? (0.12 + spaceWeight * 0.22) * walkSpeed * m.z : 0.012;
      const riseVy = lavaWeight > 0.25 ? -54 * m.z * lavaWeight : 6 * m.z;
      m.x += m.x * radialSpeed * dt + windVx * m.z * dt;
      m.y += m.y * radialSpeed * dt + riseVy * dt;

      if (Math.abs(m.x) > WORLD.WIDTH * 0.62 || Math.abs(m.y) > WORLD.HEIGHT * 0.62) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 24 + Math.random() * 130;
        m.x = Math.cos(angle) * dist;
        m.y =
          lavaWeight > 0.35
            ? WORLD.HEIGHT * 0.36 + Math.random() * 120
            : Math.sin(angle) * dist;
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

    if (oceanWeight > 0.02) {
      for (const s of this.sharkFins) {
        s.x += s.dir * s.speed * dt;
        if (s.dir > 0 && s.x > WORLD.WIDTH + 70) s.x = -70;
        if (s.dir < 0 && s.x < -70) s.x = WORLD.WIDTH + 70;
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
    const forestW = this.getBiomeWeight(d, 'FOREST');
    const crocW = this.getBiomeWeight(d, 'CROCODILE');
    const desertW = this.getBiomeWeight(d, 'DESERT');
    const oceanW = this.getBiomeWeight(d, 'OCEAN');
    const lavaW = this.getBiomeWeight(d, 'LAVA');
    const spaceW = this.getBiomeWeight(d, 'SPACE');
    const t = this.animTime;

    ctx.save();

    // 1. Forest: fluttering leaves, golden woodland pollen & 2 distant gliding birds
    if (forestW > 0.02) {
      ctx.save();
      ctx.globalAlpha = forestW;
      for (let i = 0; i < 12; i++) {
        const seed = i * 73.1;
        const px =
          ((seed * 3.7 + t * (12 + (i % 4) * 5) + Math.sin(t * 1.4 + i) * 18) %
            (WORLD.WIDTH + 40)) -
          20;
        const py = ((seed * 5.9 + t * (16 + (i % 3) * 8)) % (WORLD.HEIGHT + 40)) - 20;
        if (i % 2 === 0) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(t * 1.3 + i);
          ctx.fillStyle =
            i % 4 === 0 ? 'rgba(182, 224, 124, 0.62)' : 'rgba(104, 168, 92, 0.56)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.5, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          const tw = 0.55 + 0.45 * Math.sin(t * 3 + i);
          ctx.fillStyle = `rgba(255, 250, 214, ${(0.34 * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(34, 64, 52, 0.52)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 2; i++) {
        const bx = ((t * (16 + i * 5) + i * 190) % (WORLD.WIDTH + 50)) - 25;
        const by = 135 + i * 44 + Math.sin(t * 2.2 + i) * 5;
        const wing = Math.sin(t * 5.8 + i * 2) * 3;
        ctx.beginPath();
        ctx.moveTo(bx - 6.5, by + wing);
        ctx.quadraticCurveTo(bx - 2, by - 2.5, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 2.5, bx + 6.5, by + wing);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Crocodile Swamp: crisp gliding silhouettes & water rings
    if (crocW > 0.02) {
      ctx.save();
      ctx.globalAlpha = crocW;
      for (const c of this.crocodiles) {
        this.drawCrocodile(ctx, c);
      }
      ctx.restore();
    }

    // 3. Desert: sweeping visible sand-wind ribbons, drifting sand haze & blowing sand grains
    if (desertW > 0.02) {
      ctx.save();
      ctx.globalAlpha = desertW;
      ctx.lineCap = 'round';
      const sandDir = balance.windDir || 1;
      for (let i = 0; i < 6; i++) {
        const speed = 78 + (i % 3) * 28;
        const baseY = 260 + i * 86;
        const raw = ((t * speed + i * 130) % (WORLD.WIDTH + 260)) - 130;
        const travel = sandDir > 0 ? raw : WORLD.WIDTH - raw;
        const len = (110 + (i % 3) * 48) * sandDir;
        const g = ctx.createLinearGradient(travel - len, baseY, travel, baseY + 12);
        g.addColorStop(0, 'rgba(255, 232, 186, 0)');
        g.addColorStop(0.5, 'rgba(255, 232, 186, 0.36)');
        g.addColorStop(1, 'rgba(255, 232, 186, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.4 + (i % 2) * 1.4;
        ctx.beginPath();
        ctx.moveTo(travel - len, baseY + Math.sin(t * 2 + i) * 6);
        ctx.quadraticCurveTo(
          travel - len * 0.5,
          baseY - 12 + Math.cos(t * 2.4 + i) * 8,
          travel,
          baseY + 8 + Math.sin(t * 1.8 + i) * 6,
        );
        ctx.stroke();
      }

      for (let i = 0; i < 3; i++) {
        const rawX = ((t * (42 + i * 14) + i * 190) % (WORLD.WIDTH + 240)) - 120;
        const sx = sandDir > 0 ? rawX : WORLD.WIDTH - rawX;
        const sy = 450 + i * 115;
        const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 95);
        sg.addColorStop(0, 'rgba(248, 212, 152, 0.22)');
        sg.addColorStop(1, 'rgba(248, 212, 152, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 110, 26, -0.06 * sandDir, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 24; i++) {
        const spd = 115 + (i % 5) * 32;
        const rawPx = ((i * 41 + t * spd) % (WORLD.WIDTH + 20)) - 10;
        const px = sandDir > 0 ? rawPx : WORLD.WIDTH - rawPx;
        const py = 180 + ((i * 59 + Math.sin(t * 2.5 + i) * 18) % 580);
        ctx.fillStyle = `rgba(255, 238, 198, ${(0.28 + (i % 3) * 0.14).toFixed(2)})`;
        ctx.fillRect(px, py, 3.2, 1.3);
      }
      ctx.restore();
    }

    // 4. Ocean: glinting horizon sparkles, seagulls, cruising shark fins & leaping dolphins
    if (oceanW > 0.02) {
      ctx.save();
      ctx.globalAlpha = oceanW;
      for (let i = 0; i < 8; i++) {
        const sx = 125 + ((i * 37 + Math.sin(t + i) * 18) % 200);
        const sy = 250 + i * 54;
        const glint = Math.max(0, Math.sin(t * 3.6 + i * 1.9));
        ctx.fillStyle = `rgba(255, 252, 236, ${(glint * 0.52).toFixed(3)})`;
        ctx.fillRect(sx - 9, sy, 18, 1.8);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) {
        const gx = ((t * (18 + i * 6) + i * 210) % (WORLD.WIDTH + 50)) - 25;
        const gy = 148 + i * 38 + Math.sin(t * 2.6 + i) * 5;
        const wing = Math.sin(t * 6.2 + i * 2) * 3.2;
        ctx.beginPath();
        ctx.moveTo(gx - 7, gy + wing);
        ctx.quadraticCurveTo(gx - 2.5, gy - 3, gx, gy);
        ctx.quadraticCurveTo(gx + 2.5, gy - 3, gx + 7, gy + wing);
        ctx.stroke();
      }
      for (const s of this.sharkFins) {
        this.drawSharkFin(ctx, s);
      }
      this.drawDolphinLeap(ctx, 118, 435, 1, 0.92, 4.4, 0.4);
      this.drawDolphinLeap(ctx, 342, 590, -1, 1.12, 5.2, 2.5);
      ctx.restore();
    }

    // 6. Lava: horizontal flowing crimson-gold magma streams, popping blisters & glowing embers
    if (lavaW > 0.02) {
      ctx.save();
      ctx.globalAlpha = lavaW;
      ctx.lineCap = 'round';

      // Upper narrow horizontal lava stream glints
      for (let i = 0; i < 3; i++) {
        const y = 326 + i * 7;
        const spd = 22 + i * 6;
        const x = ((t * spd + i * 165) % (WORLD.WIDTH + 120)) - 60;
        const len = 46 + i * 14;
        const g = ctx.createLinearGradient(x - len, y, x, y);
        g.addColorStop(0, 'rgba(255, 196, 88, 0)');
        g.addColorStop(0.5, 'rgba(255, 196, 88, 0.62)');
        g.addColorStop(1, 'rgba(255, 196, 88, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.lineTo(x, y + Math.sin(x * 0.025) * 2);
        ctx.stroke();
      }

      // Main wide horizontal red magma river flowing smoothly left -> right
      for (let i = 0; i < 9; i++) {
        const lane = i / 8;
        const baseY = 474 + lane * 124;
        const spd = 34 + (i % 3) * 14;
        const x = ((t * spd + i * 108) % (WORLD.WIDTH + 180)) - 90;
        const len = 68 + (i % 3) * 34;
        const yWave = Math.sin(x * 0.016 + i) * 5;
        const isHotCore = i >= 2 && i <= 6;
        const g = ctx.createLinearGradient(x - len, baseY, x, baseY);
        g.addColorStop(0, 'rgba(255, 224, 118, 0)');
        g.addColorStop(0.5, isHotCore ? 'rgba(255, 228, 126, 0.72)' : 'rgba(255, 124, 36, 0.62)');
        g.addColorStop(1, 'rgba(255, 224, 118, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = isHotCore ? 3.4 : 2.6;
        ctx.beginPath();
        ctx.moveTo(x - len, baseY + yWave);
        ctx.quadraticCurveTo(x - len * 0.5, baseY - yWave * 0.6, x, baseY + yWave * 0.5);
        ctx.stroke();
      }

      // Slow bubbling magma blisters popping inside the main horizontal red river
      const bubbles: [number, number, number, number][] = [
        [98, 524, 2.3, 0.2],
        [268, 562, 2.8, 1.1],
        [372, 512, 2.5, 1.9],
        [164, 584, 3.0, 0.7],
      ];
      for (const [bx, by, per, off] of bubbles) {
        const p = ((t + off) % per) / per;
        if (p < 0.65) {
          const k = p / 0.65;
          const r = 4 + k * 14;
          const a = Math.sin(k * Math.PI) * 0.75;
          ctx.strokeStyle = `rgba(255, 232, 134, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(bx + k * 12, by, r, r * 0.4, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Warm pulsing crimson glow radiating up from the horizontal lava river
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
      const glow = ctx.createLinearGradient(0, WORLD.HEIGHT * 0.48, 0, WORLD.HEIGHT * 0.86);
      glow.addColorStop(0, 'rgba(220, 38, 14, 0)');
      glow.addColorStop(0.55, `rgba(245, 58, 16, ${(0.14 + pulse * 0.08).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(220, 38, 14, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, WORLD.HEIGHT * 0.48, WORLD.WIDTH, WORLD.HEIGHT * 0.38);

      ctx.restore();
    }

    // 7. Space: rare slender shooting stars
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
      const twinkle = 0.65 + 0.35 * Math.sin(t * 4.0 + m.phase);
      let color: string;

      if (lavaW > 0.45) {
        color = `rgba(255, 198, 84, ${(m.alpha * 2.0 * twinkle).toFixed(3)})`;
      } else if (crocW > 0.45) {
        color = `rgba(210, 248, 128, ${(m.alpha * 1.75 * twinkle).toFixed(3)})`;
      } else if (desertW > 0.45) {
        color = `rgba(255, 232, 182, ${(m.alpha * 1.45 * twinkle).toFixed(3)})`;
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
          : desertW > 0.45
            ? `rgba(255, 232, 186, ${Math.min(0.45, a * 1.1).toFixed(3)})`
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

  private drawDolphinLeap(
    ctx: CanvasRenderingContext2D,
    baseX: number,
    baseY: number,
    dir: -1 | 1,
    scale: number,
    period: number,
    offset: number,
  ): void {
    const local = (this.animTime + offset) % period;
    const leapDur = 1.65;
    if (local > leapDur) return;
    const p = local / leapDur;

    const spanX = 94 * scale;
    const jumpH = 44 * scale;
    const x = baseX + dir * (p - 0.5) * spanX;
    const y = baseY - Math.sin(p * Math.PI) * jumpH;
    const dx = dir * spanX;
    const dy = -Math.cos(p * Math.PI) * Math.PI * jumpH;
    const angle = Math.atan2(dy, dx);

    // Clip above waterline so dolphin cleanly emerges & dives into wave
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WORLD.WIDTH, baseY + 6 * scale);
    ctx.clip();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, dir > 0 ? scale : -scale);

    ctx.fillStyle = 'rgba(22, 66, 98, 0.9)';
    ctx.beginPath();
    ctx.moveTo(24, 1);
    ctx.quadraticCurveTo(16, -6, 2, -8);
    ctx.quadraticCurveTo(-4, -15, -10, -14);
    ctx.quadraticCurveTo(-8, -7, -14, -5);
    ctx.quadraticCurveTo(-24, -2, -32, 3);
    ctx.lineTo(-40, -3);
    ctx.lineTo(-35, 4);
    ctx.lineTo(-39, 10);
    ctx.quadraticCurveTo(-24, 8, -8, 5);
    ctx.quadraticCurveTo(8, 6, 24, 1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 232, 250, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(18, -1);
    ctx.quadraticCurveTo(4, -6, -12, -3);
    ctx.stroke();

    ctx.restore();
    ctx.restore();

    const drawSplash = (sx: number, sp: number) => {
      if (sp < 0 || sp > 0.45) return;
      const k = sp / 0.45;
      ctx.save();
      ctx.strokeStyle = `rgba(232, 248, 255, ${((1 - k) * 0.72).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, baseY + 3, (8 + k * 24) * scale, (3 + k * 6) * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(236, 250, 255, ${((1 - k) * 0.8).toFixed(3)})`;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          sx + side * (6 + k * 14) * scale,
          baseY - Math.sin(k * Math.PI) * 14 * scale,
          1.8 * scale,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.restore();
    };
    drawSplash(baseX - dir * spanX * 0.5, p);
    drawSplash(baseX + dir * spanX * 0.5, p - 0.85);
  }

  private drawSharkFin(ctx: CanvasRenderingContext2D, s: SharkFin): void {
    const sy = s.y + Math.sin(this.animTime * 2.1 + s.phase) * 2.5;
    ctx.save();
    ctx.translate(s.x, sy);
    ctx.scale(s.dir * s.scale, s.scale);

    // Crisp V-shaped white wake trailing behind fin
    ctx.strokeStyle = 'rgba(222, 246, 255, 0.48)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, 2);
    ctx.quadraticCurveTo(-14, -4, -46, -9);
    ctx.moveTo(14, 2);
    ctx.quadraticCurveTo(-14, 8, -48, 13);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(222, 246, 255, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(-22, 0, -56, 3);
    ctx.stroke();

    // Sleek curved shark dorsal fin silhouette sweeping back from leading edge
    ctx.fillStyle = 'rgba(15, 42, 62, 0.92)';
    ctx.beginPath();
    ctx.moveTo(14, 2);
    ctx.quadraticCurveTo(6, -15, -6, -22);
    ctx.quadraticCurveTo(-4, -9, -12, 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(152, 208, 232, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(12, 1);
    ctx.quadraticCurveTo(5, -14, -6, -21);
    ctx.stroke();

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
