import './style.css';

import { SoundEngine } from './audio/soundEngine';
import { BALANCE, WORLD } from './config';
import { InputController } from './input';
import { BalancePhysics } from './physics/balance';
import { StickmanRig } from './physics/stickman';
import { CanyonBackground } from './render/background';
import { RopeRenderer } from './render/ropeRenderer';
import { StickmanRenderer } from './render/stickmanRenderer';
import { GameOverlay } from './ui/overlay';
import { captureFallSnapshot, type ViewportTransform } from './ui/shareCard';

type GameState = 'READY' | 'PLAYING' | 'FALLING' | 'GAME_OVER';

class RopeWalkingGame {
  private readonly canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private readonly ctx = this.canvas.getContext('2d')!;

  private readonly sound = new SoundEngine();
  private readonly balance = new BalancePhysics();
  private readonly rig = new StickmanRig();
  private readonly background = new CanyonBackground();
  private readonly ropeRenderer = new RopeRenderer();
  private readonly stickmanRenderer = new StickmanRenderer();
  private readonly input: InputController;
  private readonly overlay: GameOverlay;

  private state: GameState = 'READY';
  private bestM = 0;
  private runAchievedNewBest = false;

  private fallTimer = 0;
  private snapshotCaptured = false;
  private fallSnapshotCanvas: HTMLCanvasElement | null = null;
  private shakeIntensity = 0;

  private accumulator = 0;
  private lastFrameMs = 0;

  private vp: ViewportTransform = {
    viewWidth: window.innerWidth,
    viewHeight: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };

  constructor() {
    this.bestM = this.loadBest();

    this.overlay = new GameOverlay({
      onToggleMute: () => {
        this.sound.unlock();
        return this.sound.toggleMute();
      },
      onRetry: () => {
        this.restartImmediately();
      },
    });

    this.input = new InputController(document.getElementById('app')!, {
      onTap: (dir) => this.handleTap(dir),
      onRestartShortcut: () => {
        if (this.state === 'GAME_OVER' && this.overlay.canRestartNow()) {
          this.restartImmediately();
        }
      },
    });

    window.addEventListener('resize', this.handleResize);
    this.handleResize();

    this.balance.reset();
    this.rig.reset();
    this.overlay.showReady(this.bestM);

    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.loop);
  }

  private loadBest(): number {
    try {
      const raw = window.localStorage.getItem(WORLD.BEST_STORAGE_KEY);
      const parsed = raw ? Number.parseFloat(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBest(value: number): void {
    try {
      window.localStorage.setItem(WORLD.BEST_STORAGE_KEY, value.toFixed(1));
    } catch {
      // Ignore private browsing storage errors
    }
  }

  private readonly handleResize = (): void => {
    const viewWidth = window.innerWidth;
    const viewHeight = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.max(1, Math.round(viewWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(viewHeight * dpr));

    const scale = Math.min(viewWidth / WORLD.WIDTH, viewHeight / WORLD.HEIGHT);
    const offsetX = (viewWidth - WORLD.WIDTH * scale) * 0.5;
    const offsetY = (viewHeight - WORLD.HEIGHT * scale) * 0.5;

    this.vp = { viewWidth, viewHeight, dpr, scale, offsetX, offsetY };
  };

  private handleTap(dir: -1 | 1): void {
    this.sound.unlock();

    if (this.state === 'READY') {
      this.state = 'PLAYING';
      this.runAchievedNewBest = false;
      this.balance.applyTapImpulse(dir, true);
      this.rig.onInputTap(dir);
      this.sound.playFanSnap(true);
      this.overlay.showPlaying(this.bestM);
      return;
    }

    if (this.state === 'PLAYING') {
      const strong = this.balance.applyTapImpulse(dir, false);
      this.rig.onInputTap(dir);
      this.sound.playFanSnap(strong);
    }
  }

  private restartImmediately(): void {
    this.sound.unlock();
    this.input.clearAll();
    this.balance.reset();
    this.rig.reset();
    this.fallTimer = 0;
    this.snapshotCaptured = false;
    this.fallSnapshotCanvas = null;
    this.shakeIntensity = 0;
    this.runAchievedNewBest = false;
    this.state = 'PLAYING';

    // Start poised at 0.0m — player immediately feels that their own taps drive every step!
    this.balance.omega = (Math.random() < 0.5 ? -1 : 1) * 0.16;
    this.overlay.showPlaying(this.bestM);
  }

  private enterFalling(): void {
    this.state = 'FALLING';
    this.fallTimer = 0;
    this.snapshotCaptured = false;
    this.fallSnapshotCanvas = null;
    this.shakeIntensity = 11;

    // Persist new personal best
    if (this.balance.distanceM > this.bestM) {
      this.bestM = Number(this.balance.distanceM.toFixed(1));
      this.runAchievedNewBest = true;
      this.saveBest(this.bestM);
    }

    this.rig.triggerFall(this.balance);
    this.sound.playFall();
  }

  private stepSimulation(dt: number): void {
    const holdDir = this.state === 'PLAYING' ? this.input.getHoldDir() : 0;

    if (this.state === 'READY') {
      this.balance.updateReady(dt);
      this.rig.update(dt, this.balance, 0, false, () => {});
    } else if (this.state === 'PLAYING') {
      const events = this.balance.step(dt, holdDir);

      if (events.stepped) {
        this.rig.onStepLanded(events.stepSide);
        const slackFactor = Math.min(1, this.balance.distanceM / 60);
        this.sound.playStepTwang(slackFactor);
        this.shakeIntensity = Math.max(this.shakeIntensity, 1.8);
      }

      if (events.gustWarningStarted) {
        this.sound.playWindGustWarning();
      }

      if (events.creaking) {
        this.sound.playCreak();
      }

      if (events.milestone10m) {
        this.sound.playMilestone();
        this.overlay.pulseMilestone();
      }

      if (events.biomeChanged) {
        this.sound.playMilestone();
        this.overlay.pulseZone();
      }

      if (this.balance.distanceM > this.bestM && this.balance.distanceM >= 1.0) {
        this.runAchievedNewBest = true;
      }

      this.rig.update(dt, this.balance, holdDir, true, (intensity) => {
        this.sound.playJointClack(intensity);
      });

      if (events.fell) {
        this.enterFalling();
      }
    } else if (this.state === 'FALLING') {
      this.fallTimer += dt;
      // Let rope rebound freely after stickman detaches
      this.balance.ropeX *= Math.max(0, 1 - dt * 5);
      this.balance.ropeY *= Math.max(0, 1 - dt * 7);
      this.balance.ropeVibration = Math.max(0, this.balance.ropeVibration - dt * 2.2);

      this.rig.update(dt, this.balance, 0, false, (intensity) => {
        this.sound.playJointClack(intensity);
      });

      if (this.fallTimer >= BALANCE.FALL_DURATION_S) {
        this.state = 'GAME_OVER';
        this.overlay.showGameOver(
          {
            distanceM: this.balance.distanceM,
            steps: this.balance.steps,
            bestM: this.bestM,
            isNewBest: this.runAchievedNewBest,
          },
          this.fallSnapshotCanvas,
        );
      }
    }

    this.ropeRenderer.update(dt);
    this.background.update(dt, this.balance, this.state === 'PLAYING');
    this.input.updateVisuals(dt);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 34);
  }

  private render(): void {
    const { ctx, vp } = this;

    ctx.save();
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);

    // 1. Full-bleed blurred canyon cliff background
    this.background.drawFullBleed(ctx, vp.viewWidth, vp.viewHeight, this.balance);

    // 2. Logical 450 x 800 playfield with optional subtle impact/fall camera shake
    ctx.save();
    const shakeX = this.shakeIntensity > 0.1 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = this.shakeIntensity > 0.1 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    ctx.translate(vp.offsetX + shakeX, vp.offsetY + shakeY);
    ctx.scale(vp.scale, vp.scale);

    // Atmospheric motes & mountain wind streaks
    this.background.drawAtmosphere(ctx, this.balance);

    // Z-Order: Upper rope (behind) -> Lower rope (under feet) -> Stickman (standing on top of rope with internal front/back leg Z-sort)
    this.ropeRenderer.drawUpperRope(ctx, this.balance);
    this.ropeRenderer.drawLowerRope(ctx, this.balance);
    const darkBackdropBoost =
      this.background.getBiomeWeight(this.balance.distanceM, 'FOREST') * 0.15 +
      this.background.getBiomeWeight(this.balance.distanceM, 'CROCODILE') * 0.55 +
      this.background.getBiomeWeight(this.balance.distanceM, 'CITY') * 0.2 +
      this.background.getBiomeWeight(this.balance.distanceM, 'LAVA') * 0.65 +
      this.background.getBiomeWeight(this.balance.distanceM, 'SPACE') * 1.0;
    this.stickmanRenderer.draw(ctx, this.rig, darkBackdropBoost);

    ctx.restore();

    // 3. Full-screen subtle touch feedback & danger vignette (excluded from fall snapshot)
    const dangerForOverlay = this.state === 'PLAYING' ? this.rig.pose.dangerRatio : 0;
    this.background.drawScreenOverlays(
      ctx,
      vp.viewWidth,
      vp.viewHeight,
      dangerForOverlay,
      this.input.leftFlash,
      this.input.rightFlash,
    );

    ctx.restore();

    // Capture the hilarious mid-air fall snapshot right after detaching from the rope!
    if (
      this.state === 'FALLING' &&
      !this.snapshotCaptured &&
      this.fallTimer >= BALANCE.SNAPSHOT_DELAY_S
    ) {
      this.snapshotCaptured = true;
      const midX = (this.rig.pose.pelvis.x + this.rig.pose.chest.x) * 0.5;
      const midY = (this.rig.pose.pelvis.y + this.rig.pose.chest.y) * 0.5;
      const focusX = midX * 0.7 + WORLD.CX * 0.3;
      const focusY = midY;
      this.fallSnapshotCanvas = captureFallSnapshot(this.canvas, vp, focusX, focusY);
    }
  }

  private readonly loop = (nowMs: number): void => {
    const rawDt = Math.min(WORLD.MAX_FRAME_DT, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    this.accumulator += rawDt;
    while (this.accumulator >= WORLD.FIXED_DT) {
      this.stepSimulation(WORLD.FIXED_DT);
      this.accumulator -= WORLD.FIXED_DT;
    }

    if (this.state === 'PLAYING') {
      this.overlay.updatePlayingHud(this.balance, this.bestM, this.runAchievedNewBest);
    }

    this.render();
    requestAnimationFrame(this.loop);
  };
}

new RopeWalkingGame();
