/**
 * SoundEngine — B안 (고공 협곡 앰비언스 · 아날로그 나무 인형 사운드)
 *
 * - 마스터 컴프레서 + 은은한 룸 리버브로 전체 타격감과 공간감 확보
 * - 무멜로디 고공 협곡 바람 + 간헐적 밧줄 울림 앰비언스
 * - 우드블록 관절, 종이/천 부채질, 첼로 피치카토 로프 착지, 건조한 나무 삐걱임,
 *   협곡 돌풍 예고, 마림바 10m 축하음, 도미노 나무 추락음
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private ambienceStarted = false;
  private ambienceStep = 0;

  private lastClackMs = 0;
  private lastCreakMs = 0;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (document.hidden) {
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
    } else if (!this.muted) {
      this.masterGain.gain.setTargetAtTime(0.95, now, 0.12);
    }
  };

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.95, now, 0.04);
    }
    if (!this.muted) {
      this.ensureAmbienceRunning();
    }
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : 0.95;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.88;

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.42;

      const reverb = this.createRoomReverb(this.ctx, 1.15, 2.8);
      const reverbSend = this.ctx.createGain();
      reverbSend.gain.value = 0.22;

      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);

      this.sfxGain.connect(reverbSend);
      this.ambienceGain.connect(reverbSend);
      reverbSend.connect(reverb);
      reverb.connect(this.masterGain);

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.pinkNoiseBuffer = this.createPinkNoiseBuffer(this.ctx);
      this.brownNoiseBuffer = this.createBrownNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (!this.muted) {
          this.ensureAmbienceRunning();
        }
      });
    } else if (!this.muted) {
      this.ensureAmbienceRunning();
    }
  }

  private ensureAmbienceRunning(): void {
    if (
      this.ambienceStarted ||
      !this.ctx ||
      !this.ambienceGain ||
      !this.pinkNoiseBuffer ||
      !this.brownNoiseBuffer
    ) {
      return;
    }
    this.ambienceStarted = true;

    // 1) 깊은 협곡 공기층 (브라운 노이즈 저역 — 웅장하고 자연스러운 고공 공기감)
    this.startOrganicWindLayer(this.brownNoiseBuffer, 'lowpass', 175, 0.7, 0.3, 0.07, 0.19, 0.0);
    // 2) 자연스러운 산바람 흐름 (핑크 노이즈 중역 — 2중 비정수 LFO + 스테레오 패닝 드리프트)
    this.startOrganicWindLayer(this.pinkNoiseBuffer, 'bandpass', 340, 1.15, 0.24, 0.11, 0.29, 0.13);
    // 3) 은은한 상층 공기 결 (핑크 노이즈 중고역)
    this.startOrganicWindLayer(this.pinkNoiseBuffer, 'bandpass', 780, 1.8, 0.065, 0.09, 0.23, 0.17);

    // 간헐적인 바람결 강약 + 미세한 로프 울림
    window.setInterval(() => {
      if (
        this.muted ||
        document.hidden ||
        !this.ctx ||
        this.ctx.state !== 'running' ||
        !this.ambienceGain
      ) {
        return;
      }
      const t = this.ctx.currentTime + 0.02;
      if (this.ambienceStep === 0 || this.ambienceStep === 4) {
        this.playPinkWindSwell(this.ambienceGain, t, 2.1, 210, 490, 1.2, 0.11);
      } else if (this.ambienceStep === 2 || this.ambienceStep === 6) {
        this.playPinkWindSwell(this.ambienceGain, t, 1.8, 430, 195, 1.1, 0.085);
      }
      if (this.ambienceStep === 3) {
        this.playPluckedString(this.ambienceGain, t, 82.41, 0.9, 0.055, 0.996);
      }
      this.ambienceStep = (this.ambienceStep + 1) % 8;
    }, 2200);
  }

  private startOrganicWindLayer(
    buffer: AudioBuffer,
    filterType: BiquadFilterType,
    baseFreq: number,
    q: number,
    gainAmt: number,
    lfo1Hz: number,
    lfo2Hz: number,
    panRateHz: number
  ): void {
    if (!this.ctx || !this.ambienceGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = baseFreq;
    filter.Q.value = q;

    // 2개의 서로 다른 느린 주기로 필터 주파수를 흔들어 기계적인 반복감 제거
    const lfo1 = this.ctx.createOscillator();
    const lfo1Gain = this.ctx.createGain();
    lfo1.type = 'sine';
    lfo1.frequency.value = lfo1Hz;
    lfo1Gain.gain.value = baseFreq * 0.34;
    lfo1.connect(lfo1Gain);
    lfo1Gain.connect(filter.frequency);

    const lfo2 = this.ctx.createOscillator();
    const lfo2Gain = this.ctx.createGain();
    lfo2.type = 'sine';
    lfo2.frequency.value = lfo2Hz;
    lfo2Gain.gain.value = baseFreq * 0.16;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(filter.frequency);

    // 볼륨도 바람결처럼 천천히 호흡
    const ampLfo = this.ctx.createOscillator();
    const ampLfoGain = this.ctx.createGain();
    ampLfo.type = 'sine';
    ampLfo.frequency.value = lfo1Hz * 0.83;
    ampLfoGain.gain.value = gainAmt * 0.28;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    g.gain.linearRampToValueAtTime(gainAmt, this.ctx.currentTime + 0.9);
    ampLfo.connect(ampLfoGain);
    ampLfoGain.connect(g.gain);

    src.connect(filter);
    filter.connect(g);

    if (panRateHz > 0 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      const panLfo = this.ctx.createOscillator();
      const panLfoGain = this.ctx.createGain();
      panLfo.type = 'sine';
      panLfo.frequency.value = panRateHz;
      panLfoGain.gain.value = 0.38;
      panLfo.connect(panLfoGain);
      panLfoGain.connect(panner.pan);
      g.connect(panner);
      panner.connect(this.ambienceGain);
      panLfo.start();
    } else {
      g.connect(this.ambienceGain);
    }

    src.start(0, Math.random() * 2.0);
    lfo1.start();
    lfo2.start();
    ampLfo.start();
  }

  /**
   * 묵직한 우드블록 / 마리오네트 나무 관절 "달그락 / 탁" 부딪힘 소리
   */
  public playJointClack(intensity = 0.6): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastClackMs < 46) return;
    this.lastClackMs = nowMs;

    const clamped = Math.max(0.2, Math.min(1, intensity));
    const t = this.ctx.currentTime;
    const f = 430 + Math.random() * 110;

    this.playModalHit(
      this.sfxGain,
      t,
      [f, f * 1.92, f * 3.05],
      [0.24 * clamped, 0.12 * clamped, 0.04 * clamped],
      0.09
    );
    this.playFilteredNoise(this.sfxGain, t, 0.018, 1200, 2.0, 0.08 * clamped);
  }

  /**
   * 두꺼운 종이/천 합죽선 부채질 스윙 사운드
   */
  public playFanSnap(strong = false): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    this.playSweptNoise(
      this.sfxGain,
      t,
      strong ? 0.2 : 0.14,
      strong ? 1450 : 1050,
      290,
      0.95,
      strong ? 0.3 : 0.2
    );
    this.playModalHit(
      this.sfxGain,
      t + 0.01,
      [strong ? 580 : 480],
      [strong ? 0.09 : 0.05],
      0.045
    );
  }

  /**
   * 한 발 착지 & 외줄 탄성 (따뜻한 첼로 피치카토 로프 울림)
   */
  public playStepTwang(slackFactor = 0.2): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const baseFreq = 114 - slackFactor * 16 + (Math.random() - 0.5) * 8;

    this.playPluckedString(this.sfxGain, t, baseFreq, 0.34, 0.32, 0.993);
    this.playModalHit(this.sfxGain, t, [320, 610], [0.1, 0.04], 0.05);
  }

  /**
   * 위기 각도 — 건조한 오래된 나무/줄이 비틀리는 삐걱임
   */
  public playCreak(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCreakMs < 260) return;
    this.lastCreakMs = nowMs;

    const t = this.ctx.currentTime;
    const pulses = [0, 0.045, 0.095, 0.15];
    pulses.forEach((off, idx) => {
      const base = 310 + idx * 35 + Math.random() * 14;
      this.playModalHit(this.sfxGain!, t + off, [base, base * 1.62], [0.09, 0.05], 0.04);
    });
  }

  /**
   * 협곡을 훑고 지나가는 리얼한 돌풍 예고 바람 소리 (브라운+핑크 노이즈 3겹 스웰)
   */
  public playWindGustWarning(): void {
    if (
      this.muted ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.sfxGain ||
      !this.pinkNoiseBuffer ||
      !this.brownNoiseBuffer
    ) {
      return;
    }
    const t = this.ctx.currentTime;

    // 1) 저역 공기압 밀려오는 소리 (브라운 노이즈)
    this.playBufferWindGust(this.brownNoiseBuffer, this.sfxGain, t, 1.35, 130, 340, 145, 0.9, 0.36);
    // 2) 본체 돌풍 휘몰아침 (핑크 노이즈)
    this.playBufferWindGust(this.pinkNoiseBuffer, this.sfxGain, t + 0.06, 1.28, 250, 840, 280, 1.5, 0.3);
    // 3) 귓가를 스치는 얇은 상층 바람결
    this.playBufferWindGust(this.pinkNoiseBuffer, this.sfxGain, t + 0.16, 1.05, 680, 1480, 560, 2.4, 0.12);
  }

  /**
   * 추락 시 C안 — 코믹한 슬라이드 휘슬 + 묵직한 "쿵!"
   */
  public playFall(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.48);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.52);

    this.playDrumHit(this.sfxGain, t + 0.45, 130, 44, 0.22, 0.34);
  }

  /**
   * 10m 단위 돌파 — 따뜻한 마림바 4화음 (C5 - E5 - G5 - B5)
   */
  public playMilestone(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77];
    notes.forEach((freq, i) => {
      this.playMarimbaNote(this.sfxGain!, t + i * 0.06, freq, 0.17, 0.42);
    });
  }

  // =========================================================================
  // DSP Primitives
  // =========================================================================
  private playModalHit(
    dest: AudioNode,
    t: number,
    freqs: number[],
    gains: number[],
    decay: number
  ): void {
    if (!this.ctx) return;
    freqs.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, t + decay);

      const amp = gains[i] ?? 0.05;
      const modeDecay = decay / (1 + i * 0.45);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + modeDecay);

      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + modeDecay + 0.02);
    });
  }

  private playMarimbaNote(
    dest: AudioNode,
    t: number,
    freq: number,
    gainAmt: number,
    decay: number
  ): void {
    this.playModalHit(dest, t, [freq, freq * 3.98], [gainAmt, gainAmt * 0.22], decay);
  }

  private playDrumHit(
    dest: AudioNode,
    t: number,
    startFreq: number,
    endFreq: number,
    decay: number,
    gainAmt: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + decay * 0.65);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }

  private playPluckedString(
    dest: AudioNode,
    t: number,
    freq: number,
    duration: number,
    gainAmt: number,
    damping = 0.993
  ): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const totalSamples = Math.floor(sr * duration);
    const period = Math.max(2, Math.round(sr / freq));
    const buffer = this.ctx.createBuffer(1, totalSamples, sr);
    const data = buffer.getChannelData(0);

    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) {
      ring[i] = Math.random() * 2 - 1;
    }

    let idx = 0;
    for (let i = 0; i < totalSamples; i++) {
      const next = (idx + 1) % period;
      const sample = (ring[idx] + ring[next]) * 0.5 * damping;
      ring[idx] = sample;
      data[i] = sample;
      idx = next;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(3400, freq * 6);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainAmt, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t);
  }

  private playFilteredNoise(
    dest: AudioNode,
    t: number,
    duration: number,
    freq: number,
    q: number,
    gainAmt: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.4, duration + 0.02);
  }

  private playSweptNoise(
    dest: AudioNode,
    t: number,
    duration: number,
    startFreq: number,
    endFreq: number,
    q: number,
    gainAmt: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + Math.min(0.08, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 0.3, duration + 0.04);
  }

  private playPinkWindSwell(
    dest: AudioNode,
    t: number,
    duration: number,
    startFreq: number,
    endFreq: number,
    q: number,
    gainAmt: number
  ): void {
    if (!this.ctx || !this.pinkNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + duration * 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 1.6, duration + 0.05);
  }

  private playBufferWindGust(
    buffer: AudioBuffer,
    dest: AudioNode,
    t: number,
    duration: number,
    startFreq: number,
    peakFreq: number,
    endFreq: number,
    q: number,
    gainAmt: number
  ): void {
    if (!this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, t);
    filter.frequency.exponentialRampToValueAtTime(peakFreq, t + duration * 0.44);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + duration * 0.36);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 2.0, duration + 0.05);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    // Paul Kellet's pink noise filter (1/f spectrum — warm, natural wind texture)
    const length = ctx.sampleRate * 4.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private createBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    // 1/f^2 brownian noise for deep canyon air rumble
    const length = ctx.sampleRate * 4.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.5;
    }
    return buffer;
  }

  private createRoomReverb(ctx: AudioContext, seconds: number, decay: number): ConvolverNode {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }
}
