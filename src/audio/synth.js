export function createAudioSys({ win = globalThis, onPulseChassis = () => {}, rng = () => Math.random() } = {}) {
  return {
    ctx: null,
    master: null,
    comp: null,
    noiseBuf: null,
    muted: false,
    sfxVolume: 85,
    maxVoices: 14,
    voiceEnds: [],
    lastAt: {},
    scale: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50],
    init() {
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (!this.ctx && AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          this.master = this.ctx.createGain();
          this.master.gain.value = (this.sfxVolume / 100) * 0.92;
          if (typeof this.ctx.createDynamicsCompressor === 'function') {
            this.comp = this.ctx.createDynamicsCompressor();
            this.comp.threshold.value = -14;
            this.comp.knee.value = 12;
            this.comp.ratio.value = 6;
            this.comp.attack.value = 0.003;
            this.comp.release.value = 0.12;
            this.master.connect(this.comp);
            this.comp.connect(this.ctx.destination);
          } else {
            this.master.connect(this.ctx.destination);
          }
          if (typeof this.ctx.createBuffer === 'function') {
            const sr = this.ctx.sampleRate || 44100;
            const len = Math.floor(sr * 0.14);
            const buf = this.ctx.createBuffer(1, len, sr);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < len; i++) ch[i] = (rng() * 2 - 1) * (1 - i / len);
            this.noiseBuf = buf;
          }
        } catch (_) {}
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    acquire(tag, minGap = 0.024, voices = 1) {
      if (this.muted) return null;
      this.init();
      if (!this.ctx) return null;
      const now = this.ctx.currentTime || 0;
      this.voiceEnds = this.voiceEnds.filter(t => t > now);
      if (this.voiceEnds.length + voices > this.maxVoices) return null;
      if (minGap > 0 && now - (this.lastAt[tag] ?? -9) < minGap) return null;
      this.lastAt[tag] = now;
      return { ctx: this.ctx, out: this.master || this.ctx.destination, now };
    },
    setSfxVolume(v) {
      const n = Number(v);
      this.sfxVolume = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 85;
      if (this.master) this.master.gain.value = (this.sfxVolume / 100) * 0.92;
    },
    track(endAt) {
      this.voiceEnds.push(endAt);
    },
    // 1. 励起ヒット（軽快なプラック音）
    excite(rem = 2, directTap = false) {
      const s = this.acquire('excite', 0.022, directTap ? 2 : 1);
      if (!s) return;
      const { ctx, out, now } = s;
      const base = rem <= 1 ? 587.33 : rem === 2 ? 493.88 : rem === 3 ? 392.00 : 329.63;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base * 1.34, now);
      osc.frequency.exponentialRampToValueAtTime(base, now + 0.026);
      g.gain.setValueAtTime(directTap ? 0.13 : 0.095, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g); g.connect(out);
      osc.start(now); osc.stop(now + 0.08);
      this.track(now + 0.08);
      if (directTap || rem <= 1) {
        const hi = ctx.createOscillator();
        const hg = ctx.createGain();
        hi.type = 'sine';
        hi.frequency.setValueAtTime(base * 2, now);
        hg.gain.setValueAtTime(0.045, now);
        hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        hi.connect(hg); hg.connect(out);
        hi.start(now); hi.stop(now + 0.05);
        this.track(now + 0.05);
      }
    },
    // 2. 電離連鎖（ペンタトニック上昇＋高域倍音のきらめき）
    pop(chain = 1, heavy = false, crit = false) {
      if (heavy || chain >= 3 || crit) onPulseChassis();
      const s = this.acquire('pop', 0.024, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const oct = chain > this.scale.length * 2 ? 2.0 : (chain > this.scale.length ? 1.5 : 1.0);
      const freq = Math.min(2400, this.scale[Math.min(this.scale.length - 1, Math.max(0, (chain - 1) % this.scale.length))] * oct);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = (heavy || crit) ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (heavy ? 0.62 : 1.28), now + 0.11);
      gain.gain.setValueAtTime(crit ? 0.17 : (heavy ? 0.15 : 0.115), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);
      osc.connect(gain); gain.connect(out);
      osc.start(now); osc.stop(now + 0.14);
      this.track(now + 0.14);

      const shimmer = ctx.createOscillator();
      const sg = ctx.createGain();
      const sFreq = Math.min(4200, freq * (crit ? 2.5 : 2.0));
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(sFreq, now + 0.01);
      shimmer.frequency.exponentialRampToValueAtTime(sFreq * 1.12, now + 0.15);
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(crit ? 0.08 : (chain >= 3 ? 0.058 : 0.036), now + 0.016);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      shimmer.connect(sg); sg.connect(out);
      shimmer.start(now); shimmer.stop(now + 0.165);
      this.track(now + 0.165);
    },
    // 3. 壁反射・偏向板（金属ショートクリック）
    reflect(isBumper = false) {
      const s = this.acquire('reflect', 0.028, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const f1 = isBumper ? 1760 : 1420;
      const f2 = isBumper ? 2840 : 2290;
      [[f1, 'triangle', 0.075], [f2, 'square', 0.026]].forEach(([f, type, vol]) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.038);
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
        o.connect(g); g.connect(out);
        o.start(now); o.stop(now + 0.045);
        this.track(now + 0.045);
      });
    },
    // 4. 凍結解除（高域フィルタノイズの氷砕け音）
    shatter() {
      const s = this.acquire('shatter', 0.04, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      if (this.noiseBuf && typeof ctx.createBufferSource === 'function' && typeof ctx.createBiquadFilter === 'function') {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.setValueAtTime(3200, now);
        flt.Q.value = 1.6;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.16, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
        src.connect(flt); flt.connect(ng); ng.connect(out);
        src.start(now); src.stop(now + 0.11);
        this.track(now + 0.11);
      }
      const ping = ctx.createOscillator();
      const pg = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(2093, now);
      ping.frequency.exponentialRampToValueAtTime(2793.8, now + 0.085);
      pg.gain.setValueAtTime(0.075, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      ping.connect(pg); pg.connect(out);
      ping.start(now); ping.stop(now + 0.095);
      this.track(now + 0.095);
    },
    // 5. 方向装甲ブロック（硬質な低音ダンピング）
    armorBlock(broken = false) {
      const s = this.acquire('armor', 0.035, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const lo = ctx.createOscillator();
      const lg = ctx.createGain();
      lo.type = 'triangle';
      lo.frequency.setValueAtTime(broken ? 230 : 162, now);
      lo.frequency.exponentialRampToValueAtTime(broken ? 82 : 56, now + 0.078);
      lg.gain.setValueAtTime(0.17, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      lo.connect(lg); lg.connect(out);
      lo.start(now); lo.stop(now + 0.09);
      this.track(now + 0.09);

      const cl = ctx.createOscillator();
      const cg = ctx.createGain();
      cl.type = 'square';
      cl.frequency.setValueAtTime(broken ? 740 : 360, now);
      cl.frequency.exponentialRampToValueAtTime(broken ? 310 : 175, now + 0.032);
      cg.gain.setValueAtTime(0.038, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      cl.connect(cg); cg.connect(out);
      cl.start(now); cl.stop(now + 0.04);
      this.track(now + 0.04);
    },
    // 6. Wave昇格・ステージクリア（上昇アルペジオ＋軽いサブベース）
    fanfare(kind = 'clear', wave = 2) {
      const s = this.acquire('fanfare', 0.06, 4);
      if (!s) return;
      const { ctx, out, now } = s;
      const mul = kind === 'wave' ? Math.min(1.45, 1 + (wave - 2) * 0.08) : 1.0;
      const notes = kind === 'wave'
        ? [392.00 * mul, 493.88 * mul, 587.33 * mul, 783.99 * mul]
        : [523.25, 659.25, 783.99, 1046.50];
      const step = kind === 'wave' ? 0.042 : 0.052;
      notes.forEach((f, idx) => {
        const t0 = now + idx * step;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.105, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(g); g.connect(out);
        osc.start(t0); osc.stop(t0 + 0.23);
        this.track(t0 + 0.23);
      });
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(kind === 'wave' ? 98.0 : 130.81, now);
      sub.frequency.exponentialRampToValueAtTime(kind === 'wave' ? 65.41 : 98.0, now + 0.24);
      sg.gain.setValueAtTime(0.145, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      sub.connect(sg); sg.connect(out);
      sub.start(now); sub.stop(now + 0.27);
      this.track(now + 0.27);
    },
    chime(good = true) {
      if (good) { this.fanfare('clear'); return; }
      const s = this.acquire('fail', 0.05, 3);
      if (!s) return;
      const { ctx, out, now } = s;
      [246.94, 207.65, 164.81].forEach((f, idx) => {
        const t0 = now + idx * 0.075;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.115, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(g); g.connect(out);
        osc.start(t0); osc.stop(t0 + 0.25);
        this.track(t0 + 0.25);
      });
    },
    // 7. ロードアウトロック締結／ショップ購入（精密な機械クリック）
    mechClick(kind = 'buy') {
      const s = this.acquire('mech', 0.018, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const click = (t0, fStart, fEnd, vol, dur) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(fStart, t0);
        o.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        o.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + dur + 0.005);
        this.track(t0 + dur + 0.005);
      };
      if (kind === 'lock') {
        click(now, 980, 510, 0.09, 0.022);
        click(now + 0.028, 660, 290, 0.11, 0.032);
      } else if (kind === 'buy') {
        click(now, 920, 520, 0.09, 0.024);
        click(now + 0.022, 1318.5, 1760, 0.10, 0.11);
      } else {
        click(now, 1180, 740, 0.075, 0.024);
      }
    },
    // 8. 共鳴放電アーク（軽量高域スパーク音・専用スロットル）
    arc() {
      const s = this.acquire('arc', 0.045, 2);
      if (!s) return;
      const { ctx, out, now } = s;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1680, now);
      o.frequency.exponentialRampToValueAtTime(520, now + 0.055);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      o.connect(g); g.connect(out);
      o.start(now); o.stop(now + 0.065);
      this.track(now + 0.065);

      const hi = ctx.createOscillator();
      const hg = ctx.createGain();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(2960, now);
      hi.frequency.exponentialRampToValueAtTime(1920, now + 0.04);
      hg.gain.setValueAtTime(0.035, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      hi.connect(hg); hg.connect(out);
      hi.start(now); hi.stop(now + 0.05);
      this.track(now + 0.05);
    }
  };
}
