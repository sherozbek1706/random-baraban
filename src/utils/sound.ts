// Natural acoustic physical wheel click & warm celebration audio engine

class SoundEngine {
  private ctx: AudioContext | null = null;
  private clickBuffers: AudioBuffer[] = [];
  private reverbBuffer: AudioBuffer | null = null;
  public enabled: boolean = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.initAcousticBuffers(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Pre-renders realistic physical wooden/plastic wheel peg click buffers
   * (inspired by iOS picker wheel & real wooden tabletop roulette ticks)
   * plus a subtle room impulse response for natural acoustic space.
   */
  private initAcousticBuffers(ctx: AudioContext) {
    const sr = ctx.sampleRate;

    // 1. Build 5 subtle organic variations of a real physical peg click (40ms)
    const clickLength = Math.floor(sr * 0.04);
    this.clickBuffers = [];

    for (let v = 0; v < 5; v++) {
      const buffer = ctx.createBuffer(1, clickLength, sr);
      const data = buffer.getChannelData(0);

      // Slight organic formant shift per peg so consecutive ticks sound natural
      const woodFundamental = 330 + (v - 2) * 9;
      const woodBody = 790 + (v - 2) * 18;
      const plasticSnap = 2350 + (v - 2) * 55;

      // Simple 1-pole state for filtering white noise into a warm wooden transient
      let lpState = 0;
      let hpState = 0;

      for (let i = 0; i < clickLength; i++) {
        const t = i / sr;

        // A) Short physical impact noise burst (flapper snapping off peg, ~2.2ms decay)
        const white = Math.random() * 2 - 1;
        lpState += 0.38 * (white - lpState);
        const bpNoise = lpState - hpState;
        hpState += 0.08 * bpNoise;
        const impactEnv = Math.exp(-t / 0.0019);

        // B) Wooden body modal resonances (very short damped knock, no artificial pitch sweep)
        const mode1 =
          Math.sin(2 * Math.PI * woodFundamental * t) * Math.exp(-t / 0.0055);
        const mode2 =
          Math.sin(2 * Math.PI * woodBody * t + 0.4) * Math.exp(-t / 0.0034);
        const mode3 =
          Math.sin(2 * Math.PI * plasticSnap * t + 1.1) * Math.exp(-t / 0.0014);

        // C) Initial micro-impulse click (first 0.7ms)
        const transient = t < 0.0007 ? Math.cos((t / 0.0007) * Math.PI * 0.5) : 0;

        // Combine components with soft saturation for natural analog warmth
        const raw =
          bpNoise * impactEnv * 0.55 +
          mode1 * 0.48 +
          mode2 * 0.28 +
          mode3 * 0.18 +
          transient * 0.35;

        data[i] = Math.tanh(raw * 1.4) * 0.85;
      }

      this.clickBuffers.push(buffer);
    }

    // 2. Build a short, warm stereo room reverb impulse (0.45s) for natural win acoustics
    const revLength = Math.floor(sr * 0.45);
    const revBuffer = ctx.createBuffer(2, revLength, sr);
    for (let ch = 0; ch < 2; ch++) {
      const chData = revBuffer.getChannelData(ch);
      let smooth = 0;
      for (let i = 0; i < revLength; i++) {
        const t = i / sr;
        const noise = Math.random() * 2 - 1;
        smooth += 0.18 * (noise - smooth);
        const decay = Math.exp(-t / 0.11);
        chData[i] = smooth * decay * 0.35;
      }
    }
    this.reverbBuffer = revBuffer;
  }

  /**
   * Plays a tactile, natural mechanical peg click ("tirs")
   */
  public playTick(speedRatio: number = 0.5) {
    const ctx = this.getContext();
    if (!ctx || this.clickBuffers.length === 0) return;

    try {
      const now = ctx.currentTime;
      const variantIdx = Math.floor(Math.random() * this.clickBuffers.length);
      const source = ctx.createBufferSource();
      source.buffer = this.clickBuffers[variantIdx];

      // Subtle natural pitch & volume dynamics based on wheel angular speed
      const clampedSpeed = Math.max(0, Math.min(1, speedRatio));
      const jitter = (Math.random() - 0.5) * 0.03;
      source.playbackRate.setValueAtTime(
        0.94 + clampedSpeed * 0.12 + jitter,
        now
      );

      // Warm low-pass filter so slower clicks sound slightly deeper & woodier
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2800 + clampedSpeed * 1800, now);

      const gain = ctx.createGain();
      const volume = 0.26 + clampedSpeed * 0.12;
      gain.gain.setValueAtTime(volume, now);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      source.start(now);
    } catch {
      // Ignore if audio context not unlocked yet
    }
  }

  /**
   * Subtle mechanical spring wind-up click while holding down the spin button
   */
  public playChargeTick(chargeRatio: number = 0) {
    const ctx = this.getContext();
    if (!ctx || this.clickBuffers.length === 0) return;

    try {
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = this.clickBuffers[0];

      const clamped = Math.max(0, Math.min(1, chargeRatio));
      source.playbackRate.setValueAtTime(0.82 + clamped * 0.55, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08 + clamped * 0.1, now);

      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  /**
   * Plays a natural acoustic confetti pop + warm marimba/celesta chord
   */
  public playWin() {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      // Optional room reverb node
      let reverbNode: ConvolverNode | null = null;
      let reverbGain: GainNode | null = null;
      if (this.reverbBuffer) {
        reverbNode = ctx.createConvolver();
        reverbNode.buffer = this.reverbBuffer;
        reverbGain = ctx.createGain();
        reverbGain.gain.setValueAtTime(0.28, now);
        reverbNode.connect(reverbGain);
        reverbGain.connect(ctx.destination);
      }

      // 1. Subtle Confetti Pop at t = 0 (warm air thump + crisp paper snap)
      if (this.clickBuffers.length > 0) {
        const popSource = ctx.createBufferSource();
        popSource.buffer = this.clickBuffers[0];
        popSource.playbackRate.setValueAtTime(0.65, now);
        const popGain = ctx.createGain();
        popGain.gain.setValueAtTime(0.4, now);
        popSource.connect(popGain);
        popGain.connect(ctx.destination);
        popSource.start(now);
      }

      // 2. Warm Acoustic Marimba / Vibraphone Strum (C5 - G5 - B5 - E6)
      // Uses acoustic harmonic ratios (1x fundamental + fast-decaying 4x mallet overtone)
      const chordNotes = [
        { freq: 523.25, delay: 0.02, dur: 0.65, pan: -0.25, amp: 0.14 }, // C5
        { freq: 659.25, delay: 0.07, dur: 0.7, pan: -0.08, amp: 0.14 },  // E5
        { freq: 783.99, delay: 0.12, dur: 0.8, pan: 0.1, amp: 0.15 },    // G5
        { freq: 1046.5, delay: 0.18, dur: 1.15, pan: 0.25, amp: 0.17 },  // C6
      ];

      chordNotes.forEach(({ freq, delay, dur, pan, amp }) => {
        const start = now + delay;

        const noteOutput = ctx.createGain();
        noteOutput.gain.setValueAtTime(1, start);

        if (typeof ctx.createStereoPanner === "function") {
          const panner = ctx.createStereoPanner();
          panner.pan.setValueAtTime(pan, start);
          noteOutput.connect(panner);
          panner.connect(ctx.destination);
          if (reverbNode) panner.connect(reverbNode);
        } else {
          noteOutput.connect(ctx.destination);
          if (reverbNode) noteOutput.connect(reverbNode);
        }

        // Fundamental warm wooden/bell tone
        const fundOsc = ctx.createOscillator();
        const fundGain = ctx.createGain();
        fundOsc.type = "sine";
        fundOsc.frequency.setValueAtTime(freq, start);

        fundGain.gain.setValueAtTime(0.0001, start);
        fundGain.gain.linearRampToValueAtTime(amp, start + 0.006); // crisp mallet attack
        fundGain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

        fundOsc.connect(fundGain);
        fundGain.connect(noteOutput);
        fundOsc.start(start);
        fundOsc.stop(start + dur + 0.02);

        // Acoustic 2nd & 4th marimba harmonic overtone (decays much faster than fundamental)
        const overtoneOsc = ctx.createOscillator();
        const overtoneGain = ctx.createGain();
        overtoneOsc.type = "sine";
        overtoneOsc.frequency.setValueAtTime(freq * 4, start);

        const overtoneDur = Math.min(0.14, dur * 0.22);
        overtoneGain.gain.setValueAtTime(0.0001, start);
        overtoneGain.gain.linearRampToValueAtTime(amp * 0.28, start + 0.003);
        overtoneGain.gain.exponentialRampToValueAtTime(
          0.0001,
          start + overtoneDur
        );

        overtoneOsc.connect(overtoneGain);
        overtoneGain.connect(noteOutput);
        overtoneOsc.start(start);
        overtoneOsc.stop(start + overtoneDur + 0.01);
      });
    } catch {
      // Ignore audio errors
    }
  }
}

export const soundEngine = new SoundEngine();
