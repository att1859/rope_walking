import { BALANCE, getRankInfo } from '../config';
import type { BalancePhysics } from '../physics/balance';
import { copyOrSaveShareCard, openXShareIntent, type RunResult } from './shareCard';

export interface OverlayCallbacks {
  onToggleMute: () => boolean;
  onRetry: () => void;
}

export class GameOverlay {
  private readonly muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;
  private readonly muteIcon = document.getElementById('mute-icon') as HTMLSpanElement;

  private readonly readyOverlay = document.getElementById('ready-overlay') as HTMLDivElement;
  private readonly readyBest = document.getElementById('ready-best') as HTMLDivElement;

  private readonly playingHud = document.getElementById('playing-hud') as HTMLDivElement;
  private readonly hudNewBest = document.getElementById('hud-new-best') as HTMLDivElement;
  private readonly hudDistance = document.getElementById('hud-distance') as HTMLDivElement;
  private readonly hudSteps = document.getElementById('hud-steps') as HTMLSpanElement;
  private readonly hudBest = document.getElementById('hud-best') as HTMLSpanElement;
  private readonly hudZone = document.getElementById('hud-zone') as HTMLDivElement;
  private readonly hudWind = document.getElementById('hud-wind') as HTMLDivElement;
  private readonly hudWindLabel = document.getElementById('hud-wind-label') as HTMLSpanElement;
  private readonly hudWindArrow = document.getElementById('hud-wind-arrow') as HTMLSpanElement;

  private readonly gameoverOverlay = document.getElementById('gameover-overlay') as HTMLDivElement;
  private readonly resultSnapshot = document.getElementById('result-snapshot') as HTMLImageElement;
  private readonly resultSnapshotTag = document.getElementById('result-snapshot-tag') as HTMLDivElement;
  private readonly resultNewBest = document.getElementById('result-new-best') as HTMLDivElement;
  private readonly resultDistance = document.getElementById('result-distance') as HTMLSpanElement;
  private readonly resultSteps = document.getElementById('result-steps') as HTMLSpanElement;
  private readonly resultTitle = document.getElementById('result-title') as HTMLDivElement;
  private readonly resultComment = document.getElementById('result-comment') as HTMLParagraphElement;
  private readonly resultBestLine = document.getElementById('result-best-line') as HTMLDivElement;

  private readonly retryBtn = document.getElementById('retry-btn') as HTMLButtonElement;
  private readonly shareXBtn = document.getElementById('share-x-btn') as HTMLButtonElement;
  private readonly copyCardBtn = document.getElementById('copy-card-btn') as HTMLButtonElement;
  private readonly toastEl = document.getElementById('toast') as HTMLDivElement;

  private lastResult: RunResult | null = null;
  private lastSnapshotCanvas: HTMLCanvasElement | null = null;
  private gameoverShownAtMs = 0;
  private toastTimer: number | null = null;
  private readyHideTimer: number | null = null;
  private milestoneTimer: number | null = null;
  private zonePopTimer: number | null = null;

  constructor(private readonly callbacks: OverlayCallbacks) {
    this.muteBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const muted = this.callbacks.onToggleMute();
      this.muteIcon.textContent = muted ? '🔇' : '🔊';
    });

    this.retryBtn.addEventListener('click', () => {
      if (this.canRestartNow()) {
        this.callbacks.onRetry();
      }
    });

    this.shareXBtn.addEventListener('click', () => {
      if (this.lastResult) {
        openXShareIntent(this.lastResult);
      }
    });

    this.copyCardBtn.addEventListener('click', async () => {
      if (!this.lastResult) return;
      try {
        const outcome = await copyOrSaveShareCard(this.lastSnapshotCanvas, this.lastResult);
        if (outcome === 'copied') {
          this.showToast('클립보드에 결과 이미지가 복사되었습니다! X에 붙여넣어 보세요');
        } else if (outcome === 'shared') {
          this.showToast('결과 카드를 공유했습니다!');
        } else {
          this.showToast('결과 카드 PNG 이미지를 저장했습니다!');
        }
      } catch {
        this.showToast('이미지 생성에 실패했습니다. 다시 시도해 주세요.');
      }
    });
  }

  public canRestartNow(): boolean {
    return performance.now() - this.gameoverShownAtMs >= BALANCE.RESTART_GUARD_MS;
  }

  public showReady(bestM: number): void {
    if (this.readyHideTimer !== null) {
      window.clearTimeout(this.readyHideTimer);
      this.readyHideTimer = null;
    }

    this.readyOverlay.classList.remove('hidden', 'fading-out');
    this.playingHud.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');

    if (bestM > 0.05) {
      this.readyBest.textContent = `BEST ${bestM.toFixed(1)}m`;
      this.readyBest.classList.remove('hidden');
    } else {
      this.readyBest.classList.add('hidden');
    }
  }

  public showPlaying(bestM: number): void {
    this.gameoverOverlay.classList.add('hidden');
    this.playingHud.classList.remove('hidden');
    this.hudNewBest.classList.add('hidden');
    this.hudDistance.textContent = '0.0m';
    this.hudSteps.textContent = '0걸음';
    this.hudBest.textContent = `BEST ${bestM.toFixed(1)}m`;
    this.hudZone.textContent = '흙절벽 협곡';
    this.hudWind.classList.add('hidden');

    if (!this.readyOverlay.classList.contains('hidden')) {
      this.readyOverlay.classList.add('fading-out');
      this.readyHideTimer = window.setTimeout(() => {
        this.readyOverlay.classList.add('hidden');
        this.readyOverlay.classList.remove('fading-out');
      }, 360);
    }
  }

  public updatePlayingHud(balance: BalancePhysics, bestM: number, isNewBest: boolean): void {
    this.hudDistance.textContent = `${balance.distanceM.toFixed(1)}m`;
    this.hudSteps.textContent = `${balance.steps}걸음`;
    this.hudBest.textContent = `BEST ${Math.max(bestM, balance.distanceM).toFixed(1)}m`;
    this.hudZone.textContent = balance.difficulty.zoneName;

    if (isNewBest && balance.distanceM >= 1.0) {
      this.hudNewBest.classList.remove('hidden');
    }

    if (balance.windPhase === 'NONE') {
      this.hudWind.classList.add('hidden');
    } else {
      this.hudWind.classList.remove('hidden', 'gust-warning', 'gust-active');
      const arrow = balance.windDir > 0 ? '──▶' : '◀──';
      this.hudWindArrow.textContent = arrow;

      if (balance.windPhase === 'GUST_WARNING') {
        this.hudWind.classList.add('gust-warning');
        this.hudWindLabel.textContent = '돌풍 예고!';
      } else if (balance.windPhase === 'GUST_ACTIVE') {
        this.hudWind.classList.add('gust-active');
        this.hudWindLabel.textContent = '강한 돌풍!';
      } else {
        const biomeWind: Record<string, string> = {
          CITY: '빌딩풍',
          OCEAN: '바닷바람',
          LAVA: '화산 열풍',
          CROCODILE: '늪지 바람',
          SPACE: '태양풍',
        };
        this.hudWindLabel.textContent = biomeWind[balance.difficulty.biomeId] ?? '산바람';
      }
    }
  }

  public pulseMilestone(): void {
    this.hudDistance.classList.add('milestone-pop');
    if (this.milestoneTimer !== null) window.clearTimeout(this.milestoneTimer);
    this.milestoneTimer = window.setTimeout(() => {
      this.hudDistance.classList.remove('milestone-pop');
    }, 340);
  }

  public pulseZone(): void {
    this.hudZone.classList.add('zone-pop');
    if (this.zonePopTimer !== null) window.clearTimeout(this.zonePopTimer);
    this.zonePopTimer = window.setTimeout(() => {
      this.hudZone.classList.remove('zone-pop');
    }, 520);
  }

  public showGameOver(result: RunResult, snapshotCanvas: HTMLCanvasElement | null): void {
    this.lastResult = result;
    this.lastSnapshotCanvas = snapshotCanvas;
    this.gameoverShownAtMs = performance.now();

    const rank = getRankInfo(result.distanceM);

    if (snapshotCanvas) {
      this.resultSnapshot.src = snapshotCanvas.toDataURL('image/png');
    }
    this.resultSnapshotTag.textContent = rank.tag;
    this.resultDistance.textContent = `${result.distanceM.toFixed(1)}m`;
    this.resultSteps.textContent = `${result.steps}걸음`;
    this.resultTitle.textContent = rank.title;
    this.resultComment.textContent = rank.comment;
    this.resultBestLine.textContent = `최고 기록 ${result.bestM.toFixed(1)}m`;

    if (result.isNewBest) {
      this.resultNewBest.classList.remove('hidden');
    } else {
      this.resultNewBest.classList.add('hidden');
    }

    this.playingHud.classList.add('hidden');
    this.gameoverOverlay.classList.remove('hidden');
  }

  private showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 2600);
  }
}
