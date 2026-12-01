const SCALE_HZ = [
  110.0, 130.81, 146.83, 164.81, 196.0,
  220.0, 261.63, 293.66, 329.63, 392.0
];

const BASS_PATTERN = [0, -1, 0, 2, 3, -1, 2, 1, 0, -1, 4, 3, 2, -1, 1, -1];
const BASS_PATTERN_B = [0, -1, 3, 2, 4, -1, 3, 2, 1, -1, 2, 4, 3, -1, 0, -1];
const ARP_PATTERN = [5, 7, 8, 9, 7, 8, 5, 6, 8, 9, 7, 8, 6, 5, 7, 4];
const ARP_PATTERN_B = [7, 9, 8, 6, 8, 9, 7, 5, 9, 8, 7, 6, 5, 7, 8, 9];
export const HYBRID_TRACKS = Object.freeze({
  menu: './audio/bgm_menu.ogg',
  combat: './audio/bgm_combat.ogg',
  high: './audio/bgm_high.ogg',
  boss: './audio/bgm_boss.ogg'
});

export function createAdaptiveBgm({ audio, win = globalThis, doc = win.document } = {}) {
  let bgmGain = null;
  let bgmFilter = null;
  let droneOscA = null;
  let droneOscB = null;
  let droneGain = null;
  let timerId = null;
  let running = false;
  let pausedByHidden = false;
  let nextStepTime = 0;
  let stepIndex = 0;
  let volume = 55;
  let voiceEnds = [];
  const maxVoices = 6;

  let intensity = {
    inMenu: true,
    inCombat: false,
    mode: 'tactical',
    wave: 1,
    stage: 1,
    chain: 0,
    isBoss: false,
    isAnomaly: false
  };

  function clampVol(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 55;
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  function effectiveGain() {
    if (audio.muted || pausedByHidden || volume <= 0) return 0;
    return (volume / 100) * 0.28;
  }

  function ensureBus() {
    audio.init();
    const ctx = audio.ctx;
    if (!ctx) return false;
    if (bgmGain) return true;
    try {
      const dest = audio.comp || ctx.destination;
      bgmGain = ctx.createGain();
      bgmGain.gain.value = effectiveGain();
      if (typeof ctx.createBiquadFilter === 'function') {
        bgmFilter = ctx.createBiquadFilter();
        bgmFilter.type = 'lowpass';
        bgmFilter.frequency.value = intensity.inMenu ? 550 : 2400;
        bgmFilter.Q.value = 0.8;
        bgmFilter.connect(bgmGain);
      }
      bgmGain.connect(dest);
      startDrone(ctx);
      return true;
    } catch (_) {
      return false;
    }
  }

  function startDrone(ctx) {
    if (droneOscA || typeof ctx.createOscillator !== 'function') return;
    try {
      const target = bgmFilter || bgmGain;
      droneGain = ctx.createGain();
      droneGain.gain.value = 0.22;
      droneGain.connect(target);

      droneOscA = ctx.createOscillator();
      droneOscA.type = 'sine';
      droneOscA.frequency.value = 110.0;
      droneOscA.connect(droneGain);
      droneOscA.start();

      droneOscB = ctx.createOscillator();
      droneOscB.type = 'triangle';
      droneOscB.frequency.value = 164.81 * 0.996;
      droneOscB.connect(droneGain);
      droneOscB.start();
    } catch (_) {}
  }

  function syncBusParams() {
    const ctx = audio.ctx;
    if (!ctx || !bgmGain) return;
    const now = ctx.currentTime || 0;
    const targetG = effectiveGain();
    try {
      if (typeof bgmGain.gain.setTargetAtTime === 'function') {
        bgmGain.gain.setTargetAtTime(targetG, now, 0.08);
      } else {
        bgmGain.gain.value = targetG;
      }
      if (bgmFilter) {
        const cutoff = intensity.inMenu ? 550 : intensity.isBoss || intensity.wave >= 4 ? 3200 : 2100;
        if (typeof bgmFilter.frequency.setTargetAtTime === 'function') {
          bgmFilter.frequency.setTargetAtTime(cutoff, now, 0.14);
        } else {
          bgmFilter.frequency.value = cutoff;
        }
      }
    } catch (_) {}
  }

  function currentBpm() {
    const base = intensity.mode === 'overdrive' ? 120 : 106;
    const waveBoost = Math.min(0.12, Math.max(0, (intensity.wave - 1) * 0.025));
    return base * (1 + waveBoost);
  }

  function activeLayers() {
    const layer2 = intensity.inCombat && !intensity.inMenu;
    const layer3 = layer2 && (
      (intensity.mode === 'overdrive' && intensity.wave >= 2) ||
      (intensity.mode === 'tactical' && (intensity.stage >= 7 || intensity.isAnomaly)) ||
      intensity.chain >= 8
    );
    const layer4 = layer2 && (
      intensity.isBoss ||
      (intensity.mode === 'overdrive' && intensity.wave >= 4) ||
      intensity.chain >= 25
    );
    return { layer1: true, layer2, layer3, layer4 };
  }

  function canVoice(now) {
    voiceEnds = voiceEnds.filter(t => t > now);
    return voiceEnds.length < maxVoices;
  }

  function scheduleStep(step, t0, stepDur) {
    const ctx = audio.ctx;
    if (!ctx || !bgmGain || effectiveGain() <= 0) return;
    const out = bgmFilter || bgmGain;
    const layers = activeLayers();

    // Layer 2: Pulse Bass
    if (layers.layer2 && BASS_PATTERN[step] >= 0 && canVoice(t0)) {
      const hz = SCALE_HZ[BASS_PATTERN[step]];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.24, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + stepDur * 0.9);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + stepDur * 0.95);
      voiceEnds.push(t0 + stepDur * 0.95);
    }

    // Layer 3: Excitation Arp
    if (layers.layer3 && (step % 2 === 0 || intensity.chain >= 15) && canVoice(t0)) {
      const hz = SCALE_HZ[ARP_PATTERN[step]];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + stepDur * 0.72);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + stepDur * 0.76);
      voiceEnds.push(t0 + stepDur * 0.76);
    }

    // Layer 4: Overdrive / Boss Percussion
    if (layers.layer4) {
      // Kick on 0, 4, 8, 12
      if (step % 4 === 0 && canVoice(t0)) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(118, t0);
        kick.frequency.exponentialRampToValueAtTime(42, t0 + 0.085);
        kg.gain.setValueAtTime(0.26, t0);
        kg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
        kick.connect(kg);
        kg.connect(out);
        kick.start(t0);
        kick.stop(t0 + 0.12);
        voiceEnds.push(t0 + 0.12);
      }
      // Hi-hat on offbeats when noiseBuf is available
      if (step % 2 === 1 && audio.noiseBuf && typeof ctx.createBufferSource === 'function' && canVoice(t0)) {
        const src = ctx.createBufferSource();
        src.buffer = audio.noiseBuf;
        const hp = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.055, t0);
        hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.032);
        if (hp) {
          hp.type = 'highpass';
          hp.frequency.value = 6400;
          src.connect(hp);
          hp.connect(hg);
        } else {
          src.connect(hg);
        }
        hg.connect(out);
        src.start(t0);
        src.stop(t0 + 0.038);
        voiceEnds.push(t0 + 0.038);
      }
    }
  }

  function tickScheduler() {
    if (!running || pausedByHidden || !audio.ctx) return;
    const now = audio.ctx.currentTime || 0;
    if (nextStepTime < now) nextStepTime = now + 0.02;
    const stepDur = 60 / currentBpm() / 4; // 16th note
    while (nextStepTime < now + 0.1) {
      scheduleStep(stepIndex, nextStepTime, stepDur);
      stepIndex = (stepIndex + 1) % 16;
      nextStepTime += stepDur;
    }
  }

  function start() {
    if (running) {
      syncBusParams();
      return;
    }
    if (!ensureBus()) return;
    running = true;
    nextStepTime = (audio.ctx.currentTime || 0) + 0.04;
    if (typeof win.setInterval === 'function') {
      timerId = win.setInterval(tickScheduler, 25);
    }
    syncBusParams();
  }

  function stop() {
    running = false;
    if (timerId !== null && typeof win.clearInterval === 'function') {
      win.clearInterval(timerId);
      timerId = null;
    }
    syncBusParams();
  }

  function setVolume(v) {
    volume = clampVol(v);
    syncBusParams();
  }

  function getVolume() {
    return volume;
  }

  function setIntensity(next = {}) {
    intensity = { ...intensity, ...next };
    syncBusParams();
  }

  function getState() {
    return {
      running,
      pausedByHidden,
      volume,
      bpm: currentBpm(),
      layers: activeLayers(),
      intensity: { ...intensity }
    };
  }

  function handleVisibilityChange() {
    const hidden = doc?.visibilityState === 'hidden';
    pausedByHidden = hidden;
    syncBusParams();
    if (!hidden && running && audio.ctx) {
      nextStepTime = (audio.ctx.currentTime || 0) + 0.05;
    }
  }

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    start,
    stop,
    setVolume,
    getVolume,
    setIntensity,
    getHybridTrackKey: () => intensity.inMenu ? 'menu' : (intensity.isBoss ? 'boss' : (intensity.wave >= 4 || intensity.chain >= 20 ? 'high' : 'combat')),
    HYBRID_TRACKS,
    sync: syncBusParams,
    getState,
    handleVisibilityChange
  };
}
