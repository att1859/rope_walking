export type InputDir = -1 | 0 | 1;

export interface InputCallbacks {
  onTap: (dir: -1 | 1) => void;
  onRestartShortcut: () => void;
}

export class InputController {
  private readonly activePointers = new Map<number, -1 | 1>();
  private readonly activeKeys = new Set<string>();
  private lastPressedDir: InputDir = 0;

  // Visual edge flash timers (seconds)
  public leftFlash = 0;
  public rightFlash = 0;

  private readonly targetEl: HTMLElement;
  private readonly callbacks: InputCallbacks;

  constructor(targetEl: HTMLElement, callbacks: InputCallbacks) {
    this.targetEl = targetEl;
    this.callbacks = callbacks;

    this.targetEl.addEventListener('pointerdown', this.handlePointerDown, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearAll);
  }

  public getHoldDir(): InputDir {
    const pointerDir = this.resolvePointerDir();
    if (pointerDir !== 0) return pointerDir;

    const leftDown = this.activeKeys.has('ArrowLeft') || this.activeKeys.has('KeyA');
    const rightDown = this.activeKeys.has('ArrowRight') || this.activeKeys.has('KeyD');

    if (leftDown && rightDown) return this.lastPressedDir;
    if (leftDown) return -1;
    if (rightDown) return 1;
    return 0;
  }

  public updateVisuals(dt: number): void {
    const hold = this.getHoldDir();
    if (hold === -1) {
      this.leftFlash = Math.max(this.leftFlash, 0.55);
    }
    if (hold === 1) {
      this.rightFlash = Math.max(this.rightFlash, 0.55);
    }
    this.leftFlash = Math.max(0, this.leftFlash - dt * 3.4);
    this.rightFlash = Math.max(0, this.rightFlash - dt * 3.4);
  }

  public clearAll = (): void => {
    this.activePointers.clear();
    this.activeKeys.clear();
    this.lastPressedDir = 0;
  };

  private resolvePointerDir(): InputDir {
    if (this.activePointers.size === 0) return 0;
    let hasLeft = false;
    let hasRight = false;
    for (const dir of this.activePointers.values()) {
      if (dir === -1) hasLeft = true;
      else hasRight = true;
    }
    if (hasLeft && hasRight) return this.lastPressedDir;
    return hasLeft ? -1 : 1;
  }

  private triggerTap(dir: -1 | 1): void {
    this.lastPressedDir = dir;
    if (dir === -1) this.leftFlash = 1;
    else this.rightFlash = 1;
    this.callbacks.onTap(dir);
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    // Ignore clicks on buttons or modal controls
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, .result-card, .modal-backdrop')) {
      return;
    }
    e.preventDefault();
    const rect = this.targetEl.getBoundingClientRect();
    const dir: -1 | 1 = e.clientX < rect.left + rect.width * 0.5 ? -1 : 1;
    this.activePointers.set(e.pointerId, dir);
    this.triggerTap(dir);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointers.delete(e.pointerId)) {
      if (this.activePointers.size === 1) {
        const remaining = this.activePointers.values().next().value;
        if (remaining) this.lastPressedDir = remaining;
      } else if (this.activePointers.size === 0) {
        this.lastPressedDir = 0;
      }
    }
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'Enter') {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag !== 'BUTTON') {
        e.preventDefault();
      }
      this.callbacks.onRestartShortcut();
      return;
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      if (!this.activeKeys.has(e.code)) {
        this.activeKeys.add(e.code);
        this.triggerTap(-1);
      }
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      if (!this.activeKeys.has(e.code)) {
        this.activeKeys.add(e.code);
        this.triggerTap(1);
      }
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.activeKeys.delete(e.code);
  };
}
