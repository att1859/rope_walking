export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastClackMs = 0;
  private lastCreakMs = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * 나무 관절 "달그락 / 탁" 부딪힘 소리
   */
  public playJointClack(intensity = 0.6): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastClackMs < 46) return;
    this.lastClackMs = nowMs;

    const clamped = Math.max(0.15, Math.min(1, intensity));
    const t = this.ctx.currentTime;

    // Wooden resonant knock (short triangle burst)
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    const baseFreq = 580 + Math.random() * 340;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, t + 0.032);

    oscGain.gain.setValueAtTime(0.0001, t);
    oscGain.gain.linearRampToValueAtTime(0.14 * clamped, t + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);

    // Subtle percussive click noise
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950 + Math.random() * 500, t);
      filter.Q.value = 3.2;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.09 * clamped, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(t, Math.random() * 0.4, 0.03);
    }
  }

  /**
   * 합죽선 부채질 "펄럭! 착!" 사운드
   */
  public playFanSnap(strong = false): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(strong ? 1600 : 1250, t);
      filter.frequency.exponentialRampToValueAtTime(340, t + 0.11);
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(strong ? 0.2 : 0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.125);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t, Math.random() * 0.3, 0.13);
    }

    // Crisp bamboo rib snap attack
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400 + Math.random() * 250, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.022);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.028);
  }

  /**
   * 한 발 착지 & 외줄 탄성 "통 / 툭" 소리
   */
  public playStepTwang(slackFactor = 0.2): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const startFreq = 138 - slackFactor * 26 + (Math.random() - 0.5) * 10;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.088);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /**
   * 위기 각도 줄 삐걱거림
   */
  public playCreak(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastCreakMs < 260) return;
    this.lastCreakMs = nowMs;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240 + Math.random() * 50, t);
    osc.frequency.linearRampToValueAtTime(310, t + 0.06);
    osc.frequency.linearRampToValueAtTime(195, t + 0.13);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 5;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.135);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  /**
   * 돌풍 예고 바람 소리
   */
  public playWindGustWarning(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.linearRampToValueAtTime(760, t + 0.45);
    filter.frequency.linearRampToValueAtTime(420, t + 0.85);
    filter.Q.value = 3.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t, 0, 0.92);
  }

  /**
   * 추락 시 "우당탕 달그락 + 휘익~" 효과음
   */
  public playFall(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // Rapid cascade of wooden joint clacks
    const clackTimes = [0, 0.055, 0.12, 0.195, 0.28];
    for (const offset of clackTimes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const freq = 620 + Math.random() * 440;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.4, t + offset + 0.032);
      g.gain.setValueAtTime(0.14, t + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.038);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.04);
    }

    // Falling cartoon whistle
    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(640, t + 0.04);
    whistle.frequency.exponentialRampToValueAtTime(165, t + 0.62);

    wGain.gain.setValueAtTime(0.0001, t + 0.04);
    wGain.gain.linearRampToValueAtTime(0.11, t + 0.1);
    wGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

    whistle.connect(wGain);
    wGain.connect(this.ctx.destination);
    whistle.start(t + 0.04);
    whistle.stop(t + 0.66);
  }

  /**
   * 10m 단위 돌파 가벼운 축하 차임
   */
  public playMilestone(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const start = t + idx * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.09, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }
}
