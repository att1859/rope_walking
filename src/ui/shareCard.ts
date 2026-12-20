import { getBiomeForDistance, getRankInfo, WORLD } from '../config';

export interface RunResult {
  distanceM: number;
  steps: number;
  bestM: number;
  isNewBest: boolean;
}

export interface ViewportTransform {
  viewWidth: number;
  viewHeight: number;
  dpr: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Captures a clean 4:3 snapshot centered on the stickman/rope zone from the live game canvas.
 */
export function captureFallSnapshot(
  sourceCanvas: HTMLCanvasElement,
  vp: ViewportTransform,
  focusLogicalX: number,
  focusLogicalY: number,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = 480;
  out.height = 360;
  const ctx = out.getContext('2d')!;

  // Crop a 420 x 315 logical window around the dramatic fall pose
  const cropLogicalW = 420;
  const cropLogicalH = 315;
  const clampedX = Math.max(
    cropLogicalW * 0.5 - 25,
    Math.min(WORLD.WIDTH - cropLogicalW * 0.5 + 25, focusLogicalX),
  );
  const clampedY = Math.max(
    cropLogicalH * 0.5 + 20,
    Math.min(WORLD.HEIGHT - cropLogicalH * 0.5 - 20, focusLogicalY),
  );

  const sx = (vp.offsetX + (clampedX - cropLogicalW * 0.5) * vp.scale) * vp.dpr;
  const sy = (vp.offsetY + (clampedY - cropLogicalH * 0.5) * vp.scale) * vp.dpr;
  const sw = cropLogicalW * vp.scale * vp.dpr;
  const sh = cropLogicalH * vp.scale * vp.dpr;

  const safeSx = Math.max(0, Math.min(sourceCanvas.width - 10, sx));
  const safeSy = Math.max(0, Math.min(sourceCanvas.height - 10, sy));
  const safeSw = Math.min(sourceCanvas.width - safeSx, sw);
  const safeSh = Math.min(sourceCanvas.height - safeSy, sh);

  ctx.fillStyle = '#3a322b';
  ctx.fillRect(0, 0, out.width, out.height);
  if (safeSw > 4 && safeSh > 4) {
    ctx.drawImage(sourceCanvas, safeSx, safeSy, safeSw, safeSh, 0, 0, out.width, out.height);
  }
  return out;
}

/**
 * Generates a Polaroid-style 600x750 PNG score card for sharing on X / SNS.
 */
export async function buildShareCardBlob(
  snapshotCanvas: HTMLCanvasElement | null,
  result: RunResult,
): Promise<Blob> {
  const w = 600;
  const h = 750;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rank = getRankInfo(result.distanceM);

  // Outer warm paper background
  ctx.fillStyle = '#fcf9f2';
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative border
  ctx.strokeStyle = '#e5dccb';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Header line
  ctx.fillStyle = '#75685c';
  ctx.font = '700 18px Pretendard, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🪭 외줄타기 · HIGHLINE BALANCE', 42, 58);

  if (result.isNewBest) {
    ctx.fillStyle = '#f2a93b';
    roundRect(ctx, w - 166, 35, 124, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#241602';
    ctx.font = '900 14px Pretendard, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEW BEST!', w - 104, 55);
  }

  // Snapshot photo box (516 x 387)
  const photoX = 42;
  const photoY = 78;
  const photoW = 516;
  const photoH = 387;

  ctx.save();
  roundRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.clip();
  if (snapshotCanvas) {
    ctx.drawImage(snapshotCanvas, photoX, photoY, photoW, photoH);
  } else {
    ctx.fillStyle = '#4a4036';
    ctx.fillRect(photoX, photoY, photoW, photoH);
  }

  // Tag chip inside snapshot bottom-left
  ctx.fillStyle = 'rgba(20, 16, 13, 0.78)';
  roundRect(ctx, photoX + 16, photoY + photoH - 48, 200, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#fff9ec';
  ctx.font = '700 15px Pretendard, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(rank.tag, photoX + 30, photoY + photoH - 27);
  ctx.restore();

  // Photo border stroke
  ctx.strokeStyle = '#dfd5c3';
  ctx.lineWidth = 3;
  roundRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.stroke();

  // Big Distance & Steps
  ctx.textAlign = 'center';
  ctx.fillStyle = '#191512';
  ctx.font = '900 72px Pretendard, -apple-system, sans-serif';
  ctx.fillText(`${result.distanceM.toFixed(1)}m`, w * 0.5, 548);

  ctx.fillStyle = '#7c7065';
  ctx.font = '700 21px Pretendard, -apple-system, sans-serif';
  ctx.fillText(`${result.steps}걸음  ·  최고 기록 ${result.bestM.toFixed(1)}m`, w * 0.5, 584);

  // Rank Title
  ctx.fillStyle = '#d44432';
  ctx.font = '800 28px Pretendard, -apple-system, sans-serif';
  ctx.fillText(rank.title, w * 0.5, 634);

  // Witty Comment
  ctx.fillStyle = '#5a5047';
  ctx.font = '500 18px Pretendard, -apple-system, sans-serif';
  ctx.fillText(rank.comment, w * 0.5, 668);

  // Footer bar
  ctx.fillStyle = '#9a8e82';
  ctx.font = '700 15px Pretendard, -apple-system, sans-serif';
  ctx.fillText('#외줄타기  ·  부채 하나로 버티는 아찔한 한 걸음', w * 0.5, 718);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export share card PNG'));
    }, 'image/png');
  });
}

export async function copyOrSaveShareCard(
  snapshotCanvas: HTMLCanvasElement | null,
  result: RunResult,
): Promise<'copied' | 'shared' | 'downloaded'> {
  const blob = await buildShareCardBlob(snapshotCanvas, result);

  // 1. Try modern Clipboard Image API (works great on desktop Chrome/Edge/Safari for instant paste into X)
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'copied';
    } catch {
      // Fall through to Web Share / download
    }
  }

  // 2. Try native mobile Web Share API with PNG file
  const filename = `rope-walking-${result.distanceM.toFixed(1)}m.png`;
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        title: '외줄타기 기록',
        text: buildShareText(result),
        files: [file],
      });
      return 'shared';
    } catch {
      // User cancelled or unsupported -> fall back to download
    }
  }

  // 3. Fallback: trigger direct PNG download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}

export function buildShareText(result: RunResult): string {
  const rank = getRankInfo(result.distanceM);
  const biome = getBiomeForDistance(result.distanceM);
  const slots = 10;
  const pos = Math.min(slots - 1, Math.floor((Math.min(result.distanceM, 100) / 100) * slots));
  const bar = '━'.repeat(pos) + '🏃‍♂️💨' + '━'.repeat(Math.max(0, slots - 1 - pos));

  const lines = [
    `🪭 외줄타기 기록: ${result.distanceM.toFixed(1)}m (${result.steps}걸음)`,
    `도달: ${biome.label} · [${rank.title}]`,
    bar,
    '울창한 숲에서 우주까지, 덜그럭 스틱맨으로 어디까지 갈 수 있을까?',
    '#외줄타기',
  ];
  return lines.join('\n');
}

export function openXShareIntent(result: RunResult): void {
  const text = buildShareText(result);
  const params = new URLSearchParams({ text });

  const href = window.location.href;
  const isLocal =
    href.includes('localhost') || href.includes('127.0.0.1') || href.startsWith('file:');
  if (!isLocal) {
    params.set('url', href);
  }

  const shareUrl = `https://x.com/intent/post?${params.toString()}`;
  window.open(shareUrl, '_blank', 'noopener,noreferrer');
}

function roundRect(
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
