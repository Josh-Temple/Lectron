// Quantum Crystal Web Audio SE Synthesizer (zero external assets, BGM-friendly key-neutral harmonics).

const NEUTRAL_RATIOS = Object.freeze([1, 1.5, 2, 2.25, 3, 3.375, 4, 4.5, 6]);

function createRoomImpulse(ctx, rng, duration = 0.24, decay = 3.2) {
  if (typeof ctx.createBuffer !== 'function') return null;
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1, Math.floor(sr * duration));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      data[i] = (rng() * 2 - 1) * Math.pow(1 - t, decay) * 0.45;
    }
  }
  return buf;
}

export function createAudioSys({
  win = globalThis,
  onPulseChassis = () => {},
  onDuckBgm = () => {},
  rng = () => Math.random()
} = {}) {
  return {
    ctx: null,
    master: null,
    seBus: null,
    seHP: null,
    seLP: null,
    verbSend: null,
    verbNode: null,
    comp: null,
    noiseBuf: null,
    muted: false,
    sfxVolume: 85,
    maxVoices: 16,
    voiceEnds: [],
    lastAt: {},
    ratios: NEUTRAL_RATIOS,
    init() {
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (!this.ctx && AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          this.master = this.ctx.createGain();
          this.master.gain.value = (this.sfxVolume / 100) * 0.95;

          if (typeof this.ctx.createDynamicsCompressor === 'function') {
            this.comp = this.ctx.createDynamicsCompressor();
            this.comp.threshold.value = -14;
            this.comp.knee.value = 12;
            this.comp.ratio.value = 5;
            this.comp.attack.value = 0.003;
            this.comp.release.value = 0.12;
            this.master.connect(this.comp);
            this.comp.connect(this.ctx.destination);
          } else {
            this.master.connect(this.ctx.destination);
          }

          // SE processing bus: HPF (95Hz) -> LPF (11kHz) -> dry + short stereo room reverb (20% wet) -> master
          this.seBus = this.ctx.createGain();
          this.seBus.gain.value = 1.0;

          let busTail = this.seBus;
          if (typeof this.ctx.createBiquadFilter === 'function') {
            this.seHP = this.ctx.createBiquadFilter();
            this.seHP.type = 'highpass';
            this.seHP.frequency.value = 95;
            this.seHP.Q.value = 0.6;

            this.seLP = this.ctx.createBiquadFilter();
            this.seLP.type = 'lowpass';
            this.seLP.frequency.value = 11000;
            this.seLP.Q.value = 0.65;

            this.seBus.connect(this.seHP);
            this.seHP.connect(this.seLP);
            busTail = this.seLP;
          }
          busTail.connect(this.master);

          if (typeof this.ctx.createConvolver === 'function' && typeof this.ctx.createBuffer === 'function') {
            const ir = createRoomImpulse(this.ctx, rng, 0.24, 3.2);
            if (ir) {
              this.verbSend = this.ctx.createGain();
              this.verbSend.gain.value = 0.20;
              this.verbNode = this.ctx.createConvolver();
              this.verbNode.buffer = ir;
              busTail.connect(this.verbSend);
              this.verbSend.connect(this.verbNode);
              this.verbNode.connect(this.master);
            }
          }

          if (typeof this.ctx.createBuffer === 'function') {
            const sr = this.ctx.sampleRate || 44100;
            const len = Math.max(1, Math.floor(sr * 0.22));
            const buf = this.ctx.createBuffer(1, len, sr);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < len; i++) ch[i] = (rng() * 2 - 1) * (1 - i / len);
            this.noiseBuf = buf;
          }
        } catch (_) {}
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    acquire(tag, minGap = 0.022, voices = 1) {
      if (this.muted) return null;
      this.init();
      if (!this.ctx) return null;
      const now = this.ctx.currentTime || 0;
      this.voiceEnds = this.voiceEnds.filter(t => t > now);
      if (this.voiceEnds.length + voices > this.maxVoices) return null;
      if (minGap > 0 && now - (this.lastAt[tag] ?? -9) < minGap) return null;
      this.lastAt[tag] = now;
      return { ctx: this.ctx, out: this.seBus || this.master || this.ctx.destination, now };
    },
    setSfxVolume(v) {
      const n = Number(v);
      this.sfxVolume = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 85;
      if (this.master) this.master.gain.value = (this.sfxVolume / 100) * 0.95;
    },
    track(endAt) {
      this.voiceEnds.push(endAt);
    },
    noiseBurst(ctx, out, now, { freq = 4200, type = 'bandpass', q = 2.0, vol = 0.08, dur = 0.018 } = {}) {
      if (!this.noiseBuf || typeof ctx.createBufferSource !== 'function') return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      if (typeof ctx.createBiquadFilter === 'function') {
        const flt = ctx.createBiquadFilter();
        flt.type = type;
        flt.frequency.setValueAtTime(freq, now);
        flt.Q.value = q;
        src.connect(flt);
        flt.connect(g);
      } else {
        src.connect(g);
      }
      g.connect(out);
      src.start(now);
      src.stop(now + dur + 0.01);
      this.track(now + dur + 0.01);
    },

    // 1. Excite hit: tactile bandpass micro-transient + filtered harmonic pulse
    excite(rem = 2, directTap = false) {
      const s = this.acquire('excite', 0.022, directTap ? 2 : 1);
      if (!s) return;
      const { ctx, out, now } = s;
      const step = Math.max(0, Math.min(3, 4 - rem));
      const base = 220 * Math.pow(1.18, step);

      this.noiseBurst(ctx, out, now, {
        freq: 2800 + step * 900,
        type: 'bandpass',
        q: 3.2,
        vol: directTap ? 0.06 : 0.042,
        dur: 0.012
      });

      const body = ctx.createOscillator();
      const g = ctx.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(base * 1.45, now);
      body.frequency.exponentialRampToValueAtTime(base, now + 0.028);
      g.gain.setValueAtTime(directTap ? 0.13 : 0.095, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.072);

      if (typeof ctx.createBiquadFilter === 'function') {
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(1400 + step * 800, now);
        body.connect(flt);
        flt.connect(g);
      } else {
        body.connect(g);
      }
      g.connect(out);
      body.start(now);
      body.stop(now + 0.078);
      this.track(now + 0.078);

      if (directTap || rem <= 1) {
        const ov = ctx.createOscillator();
        const og = ctx.createGain();
        ov.type = 'sine';
        ov.frequency.setValueAtTime(base * 3.01, now);
        og.gain.setValueAtTime(0.042, now);
        og.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
        ov.connect(og);
        og.connect(out);
        ov.start(now);
        ov.stop(now + 0.095);
        this.track(now + 0.095);
      }
    },

    // 2. Chain burst pop: Bubble Pluck (transparent pitch-rising droplet + soft lowpass + tight sub + high-chain air)
    pop(chain = 1, heavy = false, crit = false) {
      if (heavy || chain >= 3 || crit) onPulseChassis();
      const s = this.acquire('pop', 0.024, 3);
      if (!s) return;
      const { ctx, out, now } = s;

      const c = Math.max(1, chain);
      const prog = Math.min(1, (c - 1) / 20);
      const base = 240 * Math.pow(1.062, Math.min(c - 1, 22));

      // Tight soft sub-pop
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(heavy || crit ? 155 : 145, now);
      sub.frequency.exponentialRampToValueAtTime(heavy || crit ? 54 : 62, now + 0.042);
      sg.gain.setValueAtTime(crit ? 0.14 : (heavy ? 0.125 : 0.10), now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      sub.connect(sg);
      sg.connect(out);
      sub.start(now);
      sub.stop(now + 0.055);
      this.track(now + 0.055);

      // Juicy transparent pitch-rising bubble droplet
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(base * (crit ? 1.56 : 1.48), now + 0.046);
      g.gain.setValueAtTime(0.0001, now);
      if (typeof g.gain.linearRampToValueAtTime === 'function') {
        g.gain.linearRampToValueAtTime(crit ? 0.18 : 0.16, now + 0.006);
      } else {
        g.gain.setValueAtTime(crit ? 0.18 : 0.16, now);
      }
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.088);

      if (typeof ctx.createBiquadFilter === 'function') {
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(2200 + prog * 3600, now);
        osc.connect(flt);
        flt.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.095);
      this.track(now + 0.095);

      if (c >= 4 || crit) {
        this.noiseBurst(ctx, out, now, {
          freq: 3800 + prog * 3200,
          type: 'bandpass',
          q: 3.6,
          vol: crit ? 0.038 : 0.026,
          dur: 0.016
        });
      }
    },

    // 3. Wall / bumper reflection: filtered ceramic-glass ping
    reflect(isBumper = false) {
      const s = this.acquire('reflect', 0.028, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const f = isBumper ? 1580 : 1180;
      this.noiseBurst(ctx, out, now, { freq: f * 2.2, type: 'bandpass', q: 5.0, vol: 0.045, dur: 0.010 });
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 0.86, now + 0.035);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.046);
      this.track(now + 0.046);
    },

    // 4. Ice shatter: crisp highpass crystal noise + twin glassy partials
    shatter() {
      const s = this.acquire('shatter', 0.04, 3);
      if (!s) return;
      const { ctx, out, now } = s;
      this.noiseBurst(ctx, out, now, { freq: 4800, type: 'highpass', q: 1.2, vol: 0.12, dur: 0.095 });
      [2480, 3720].forEach((f, idx) => {
        const t0 = now + idx * 0.014;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t0);
        o.frequency.exponentialRampToValueAtTime(f * 1.18, t0 + 0.075);
        g.gain.setValueAtTime(0.048, t0);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.085);
        o.connect(g);
        g.connect(out);
        o.start(t0);
        o.stop(t0 + 0.09);
        this.track(t0 + 0.09);
      });
    },

    // 5. Directional armor block / break: tight sub thump + filtered metallic transient
    armorBlock(broken = false) {
      const s = this.acquire('armor', 0.035, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const lo = ctx.createOscillator();
      const lg = ctx.createGain();
      lo.type = 'sine';
      lo.frequency.setValueAtTime(broken ? 195 : 138, now);
      lo.frequency.exponentialRampToValueAtTime(broken ? 62 : 46, now + 0.08);
      lg.gain.setValueAtTime(0.17, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      lo.connect(lg);
      lg.connect(out);
      lo.start(now);
      lo.stop(now + 0.095);
      this.track(now + 0.095);

      this.noiseBurst(ctx, out, now, {
        freq: broken ? 2400 : 1100,
        type: 'bandpass',
        q: broken ? 1.8 : 3.0,
        vol: broken ? 0.11 : 0.065,
        dur: broken ? 0.06 : 0.022
      });
    },

    // 6. Wave promotion & stage clear: key-neutral open 5th / sus2 quantum shimmer chord + sub impact
    fanfare(kind = 'clear', wave = 2) {
      const s = this.acquire('fanfare', 0.06, 5);
      if (!s) return;
      const { ctx, out, now } = s;
      onDuckBgm(0.70, 0.42);
      const mul = kind === 'wave' ? Math.min(1.35, 1 + Math.max(0, wave - 2) * 0.07) : 1.0;
      const root = (kind === 'wave' ? 293.66 : 220.00) * mul;
      const ratios = kind === 'wave' ? [1, 1.5, 2, 3] : [1, 1.5, 2, 2.25, 3];
      const step = kind === 'wave' ? 0.028 : 0.036;

      ratios.forEach((r, idx) => {
        const t0 = now + idx * step;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = idx === 0 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(root * r, t0);
        g.gain.setValueAtTime(0.0001, t0);
        const peak = 0.078 / (1 + idx * 0.12);
        if (typeof g.gain.linearRampToValueAtTime === 'function') {
          g.gain.linearRampToValueAtTime(peak, t0 + 0.012);
        } else {
          g.gain.setValueAtTime(peak, t0);
        }
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.36);

        if (typeof ctx.createBiquadFilter === 'function') {
          const flt = ctx.createBiquadFilter();
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(kind === 'wave' ? 3200 : 4200, t0);
          flt.frequency.exponentialRampToValueAtTime(900, t0 + 0.34);
          o.connect(flt);
          flt.connect(g);
        } else {
          o.connect(g);
        }
        g.connect(out);
        o.start(t0);
        o.stop(t0 + 0.38);
        this.track(t0 + 0.38);
      });

      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(root * 0.5, now);
      sub.frequency.exponentialRampToValueAtTime(Math.max(40, root * 0.25), now + 0.26);
      sg.gain.setValueAtTime(0.14, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      sub.connect(sg);
      sg.connect(out);
      sub.start(now);
      sub.stop(now + 0.29);
      this.track(now + 0.29);
    },

    chime(good = true) {
      if (good) { this.fanfare('clear'); return; }
      const s = this.acquire('fail', 0.05, 3);
      if (!s) return;
      const { ctx, out, now } = s;
      onDuckBgm(0.74, 0.38);
      [220.0, 146.83].forEach((f, idx) => {
        const t0 = now + idx * 0.09;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t0);
        o.frequency.exponentialRampToValueAtTime(f * 0.88, t0 + 0.26);
        g.gain.setValueAtTime(0.11, t0);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);

        if (typeof ctx.createBiquadFilter === 'function') {
          const flt = ctx.createBiquadFilter();
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(750, t0);
          flt.frequency.exponentialRampToValueAtTime(220, t0 + 0.26);
          o.connect(flt);
          flt.connect(g);
        } else {
          o.connect(g);
        }
        g.connect(out);
        o.start(t0);
        o.stop(t0 + 0.29);
        this.track(t0 + 0.29);
      });
    },

    // 7. Precision tactile UI clicks (equip / buy / lock)
    mechClick(kind = 'buy') {
      const s = this.acquire('mech', 0.018, 3);
      if (!s) return;
      const { ctx, out, now } = s;
      if (kind === 'lock') {
        this.noiseBurst(ctx, out, now, { freq: 3400, type: 'bandpass', q: 3.5, vol: 0.085, dur: 0.009 });
        this.noiseBurst(ctx, out, now + 0.032, { freq: 1800, type: 'bandpass', q: 2.8, vol: 0.11, dur: 0.015 });
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(260, now + 0.032);
        o.frequency.exponentialRampToValueAtTime(110, now + 0.068);
        g.gain.setValueAtTime(0.11, now + 0.032);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
        o.connect(g);
        g.connect(out);
        o.start(now + 0.032);
        o.stop(now + 0.075);
        this.track(now + 0.075);
      } else if (kind === 'buy') {
        this.noiseBurst(ctx, out, now, { freq: 4200, type: 'bandpass', q: 4.0, vol: 0.07, dur: 0.008 });
        [880, 1320].forEach((f, i) => {
          const t0 = now + 0.014 + i * 0.028;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, t0);
          g.gain.setValueAtTime(0.075, t0);
          g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.095);
          o.connect(g);
          g.connect(out);
          o.start(t0);
          o.stop(t0 + 0.10);
          this.track(t0 + 0.10);
        });
      } else {
        this.noiseBurst(ctx, out, now, { freq: 4600, type: 'bandpass', q: 4.2, vol: 0.075, dur: 0.007 });
        const tick = ctx.createOscillator();
        const g = ctx.createGain();
        tick.type = 'sine';
        tick.frequency.setValueAtTime(1240, now);
        tick.frequency.exponentialRampToValueAtTime(780, now + 0.014);
        g.gain.setValueAtTime(0.055, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.016);
        tick.connect(g);
        g.connect(out);
        tick.start(now);
        tick.stop(now + 0.02);
        this.track(now + 0.02);
      }
    },

    // 8. Resonance discharge arc: filtered plasma snap
    arc() {
      const s = this.acquire('arc', 0.045, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      this.noiseBurst(ctx, out, now, { freq: 5200, type: 'bandpass', q: 2.2, vol: 0.085, dur: 0.036 });
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1280, now);
      o.frequency.exponentialRampToValueAtTime(420, now + 0.048);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.052);
      if (typeof ctx.createBiquadFilter === 'function') {
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(2200, now);
        flt.Q.value = 2.0;
        o.connect(flt);
        flt.connect(g);
      } else {
        o.connect(g);
      }
      g.connect(out);
      o.start(now);
      o.stop(now + 0.055);
      this.track(now + 0.055);
    },

    // 9. Subtle CRT tube power-off / power-on transition sweep
    crtSwitch(kind = 'on') {
      const s = this.acquire('crt', 0.04, 1);
      if (!s) return;
      const { ctx, out, now } = s;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      if (kind === 'off') {
        o.frequency.setValueAtTime(1600, now);
        o.frequency.exponentialRampToValueAtTime(120, now + 0.08);
        g.gain.setValueAtTime(0.048, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
      } else {
        o.frequency.setValueAtTime(220, now);
        o.frequency.exponentialRampToValueAtTime(1420, now + 0.075);
        g.gain.setValueAtTime(0.044, now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
      }
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.095);
      this.track(now + 0.095);
    }
  };
}
