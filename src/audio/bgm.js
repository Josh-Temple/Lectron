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

export const HYBRID_TRACK_POOLS = Object.freeze({
  menu: Object.freeze(['./audio/bgm_menu']),
  combat: Object.freeze(['./audio/bgm_combat', './audio/bgm_combat_2', './audio/bgm_combat_3', './audio/bgm_combat_4']),
  high: Object.freeze(['./audio/bgm_high', './audio/bgm_high_2']),
  boss: Object.freeze(['./audio/bgm_boss'])
});

export const ALL_HYBRID_TRACKS = Object.freeze([
  ...HYBRID_TRACK_POOLS.menu,
  ...HYBRID_TRACK_POOLS.combat,
  ...HYBRID_TRACK_POOLS.high,
  ...HYBRID_TRACK_POOLS.boss
]);

export function buildShuffleQueue(tracks = ALL_HYBRID_TRACKS, lastTrack = null, rng = Math.random) {
  const queue = Array.from(tracks || []);
  for (let i = queue.length - 1; i > 0; i--) {
    const r = Number(rng());
    const clamped = Number.isFinite(r) ? Math.max(0, Math.min(0.999999999, r)) : 0;
    const j = Math.floor(clamped * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  if (lastTrack != null && queue.length > 1 && queue[0] === lastTrack) {
    const swapIdx = queue.findIndex((item, idx) => idx > 0 && item !== lastTrack);
    if (swapIdx > 0) {
      [queue[0], queue[swapIdx]] = [queue[swapIdx], queue[0]];
    }
  }
  return queue;
}

export function selectHybridTrack(intensity = {}, ext = 'ogg') {
  const stageIdx = Math.max(1, Math.floor(Number(intensity.stage) || 1)) - 1;
  let base;
  if (intensity.inMenu) {
    base = HYBRID_TRACK_POOLS.menu[0];
  } else if (intensity.isBoss) {
    base = HYBRID_TRACK_POOLS.boss[0];
  } else if ((intensity.chain || 0) >= 15 || (intensity.wave || 1) >= 3) {
    base = HYBRID_TRACK_POOLS.high[stageIdx % HYBRID_TRACK_POOLS.high.length];
  } else {
    base = HYBRID_TRACK_POOLS.combat[stageIdx % HYBRID_TRACK_POOLS.combat.length];
  }
  return `${base}.${ext}`;
}

function detectAudioExt(win) {
  try {
    if (win && typeof win.Audio === 'function') {
      const probe = new win.Audio();
      if (probe && typeof probe.canPlayType === 'function') {
        return probe.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a';
      }
    }
  } catch (_) {}
  return 'ogg';
}

export function createAdaptiveBgm({ audio, win = globalThis, doc = win.document, rng = Math.random } = {}) {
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

  // Hybrid mastered audio playback state
  const preferredExt = detectAudioExt(win);
  const bufferCache = new Map();
  const inFlight = new Map();
  const failedUrls = new Set();
  const fadingSources = new Set();
  let desiredTrackUrl = null;
  let activeTrackUrl = null;
  let activeSource = null;
  let activeSourceGain = null;
  let hybridActive = false;
  let shuffleQueue = [];
  let lastQueuedBase = null;
  let playbackToken = 0;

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
    if (!running || audio.muted || pausedByHidden || volume <= 0) return 0;
    return (volume / 100) * (hybridActive ? 0.36 : 0.28);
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
      droneGain.gain.value = hybridActive ? 0 : 0.22;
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

  function syncDroneGain() {
    const ctx = audio.ctx;
    if (!ctx || !droneGain) return;
    const now = ctx.currentTime || 0;
    const targetDrone = hybridActive ? 0 : 0.22;
    try {
      if (typeof droneGain.gain.setTargetAtTime === 'function') {
        droneGain.gain.setTargetAtTime(targetDrone, now, 0.12);
      } else {
        droneGain.gain.value = targetDrone;
      }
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
        const cutoff = hybridActive
          ? 18000
          : (intensity.inMenu ? 550 : intensity.isBoss || intensity.wave >= 4 ? 3200 : 2100);
        if (typeof bgmFilter.frequency.setTargetAtTime === 'function') {
          bgmFilter.frequency.setTargetAtTime(cutoff, now, 0.14);
        } else {
          bgmFilter.frequency.value = cutoff;
        }
      }
      syncDroneGain();
    } catch (_) {}
  }

  function startScheduler() {
    if (timerId !== null || hybridActive || !running) return;
    if (audio.ctx) nextStepTime = (audio.ctx.currentTime || 0) + 0.04;
    if (typeof win.setInterval === 'function') {
      timerId = win.setInterval(tickScheduler, 25);
    }
  }

  function stopScheduler() {
    if (timerId !== null && typeof win.clearInterval === 'function') {
      win.clearInterval(timerId);
      timerId = null;
    }
  }

  function fadeOutAndStop(src, gainNode, ctx, now, fadeDur = 1.5, stopDelay = 1.6) {
    try {
      if (typeof gainNode.gain.cancelScheduledValues === 'function') {
        gainNode.gain.cancelScheduledValues(now);
      }
      const curVal = Number.isFinite(gainNode.gain.value) ? gainNode.gain.value : 1.0;
      if (typeof gainNode.gain.setValueAtTime === 'function' && typeof gainNode.gain.linearRampToValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(curVal, now);
        gainNode.gain.linearRampToValueAtTime(0.0, now + fadeDur);
      } else {
        gainNode.gain.value = 0;
      }
      const entry = { src, gain: gainNode, tid: null };
      fadingSources.add(entry);
      const cleanup = () => {
        fadingSources.delete(entry);
        try { src.stop(); } catch (_) {}
        try { src.disconnect(); } catch (_) {}
        try { gainNode.disconnect(); } catch (_) {}
      };
      if (typeof src.stop === 'function') {
        try { src.stop(now + stopDelay); } catch (_) {}
      }
      if (typeof win.setTimeout === 'function') {
        entry.tid = win.setTimeout(cleanup, Math.round((stopDelay + 0.05) * 1000));
      } else {
        cleanup();
      }
    } catch (_) {}
  }

  function stopAllHybridSources() {
    if (activeSource) {
      try { activeSource.onended = null; } catch (_) {}
      try { activeSource.stop(); } catch (_) {}
      try { activeSource.disconnect(); } catch (_) {}
    }
    if (activeSourceGain) {
      try { activeSourceGain.disconnect(); } catch (_) {}
    }
    activeSource = null;
    activeSourceGain = null;
    activeTrackUrl = null;
    hybridActive = false;

    for (const entry of fadingSources) {
      if (entry.tid !== null && typeof win.clearTimeout === 'function') {
        win.clearTimeout(entry.tid);
      }
      try { entry.src.onended = null; } catch (_) {}
      try { entry.src.stop(); } catch (_) {}
      try { entry.src.disconnect(); } catch (_) {}
      try { entry.gain.disconnect(); } catch (_) {}
    }
    fadingSources.clear();
  }

  function nextShuffledTrackUrl() {
    const candidates = ALL_HYBRID_TRACKS.filter(base => !failedUrls.has(`${base}.${preferredExt}`));
    if (!candidates.length) return null;

    while (shuffleQueue.length > 0 && failedUrls.has(`${shuffleQueue[0]}.${preferredExt}`)) {
      shuffleQueue.shift();
    }
    if (shuffleQueue.length === 0) {
      shuffleQueue = buildShuffleQueue(candidates, lastQueuedBase, rng);
    }
    const nextBase = shuffleQueue.shift();
    if (!nextBase) return null;
    lastQueuedBase = nextBase;
    return `${nextBase}.${preferredExt}`;
  }

  function playHybridBuffer(url, buffer, token) {
    const ctx = audio.ctx;
    if (!running || !ctx || !bgmGain || token !== playbackToken || desiredTrackUrl !== url) return;
    if (activeTrackUrl === url && activeSource) return;
    if (typeof ctx.createBufferSource !== 'function') return;

    try {
      const now = ctx.currentTime || 0;
      const dest = bgmFilter || bgmGain;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = false;

      const trackGain = ctx.createGain();
      const fadeDur = 1.2;
      if (typeof trackGain.gain.setValueAtTime === 'function' && typeof trackGain.gain.linearRampToValueAtTime === 'function') {
        trackGain.gain.setValueAtTime(0.0001, now);
        trackGain.gain.linearRampToValueAtTime(1.0, now + fadeDur);
      } else {
        trackGain.gain.value = 1.0;
      }

      src.connect(trackGain);
      trackGain.connect(dest);
      src.start(now);

      if (activeSource && activeSourceGain) {
        try { activeSource.onended = null; } catch (_) {}
        fadeOutAndStop(activeSource, activeSourceGain, ctx, now, 1.2, 1.3);
      }

      activeSource = src;
      activeSourceGain = trackGain;
      activeTrackUrl = url;
      hybridActive = true;
      src.onended = () => {
        if (activeSource !== src) return;
        try { src.disconnect(); } catch (_) {}
        try { trackGain.disconnect(); } catch (_) {}
        activeSource = null;
        activeSourceGain = null;
        if (!running || pausedByHidden || token !== playbackToken) return;
        startNextShuffledTrack(token);
      };
      stopScheduler();
      syncBusParams();
    } catch (_) {
      // Keep procedural synth running cleanly if playback setup fails
    }
  }

  function loadTrackBuffer(url) {
    if (bufferCache.has(url)) return Promise.resolve(bufferCache.get(url));
    if (inFlight.has(url)) return inFlight.get(url);
    if (failedUrls.has(url)) return Promise.resolve(null);

    const p = Promise.resolve()
      .then(() => win.fetch(url))
      .then(res => {
        if (!res || !res.ok) throw new Error('Audio fetch failed');
        return res.arrayBuffer();
      })
      .then(arr => {
        const ctx = audio.ctx;
        if (!ctx || typeof ctx.decodeAudioData !== 'function') throw new Error('No AudioContext');
        return ctx.decodeAudioData(arr);
      })
      .then(buf => {
        inFlight.delete(url);
        if (buf) {
          bufferCache.set(url, buf);
          return buf;
        }
        failedUrls.add(url);
        return null;
      })
      .catch(() => {
        inFlight.delete(url);
        failedUrls.add(url);
        return null;
      });

    inFlight.set(url, p);
    return p;
  }

  function startNextShuffledTrack(token = playbackToken) {
    if (!running || token !== playbackToken) return;
    const ctx = audio.ctx;
    if (!ctx || typeof win.fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;

    const targetUrl = nextShuffledTrackUrl();
    if (!targetUrl) {
      desiredTrackUrl = null;
      hybridActive = false;
      startScheduler();
      syncBusParams();
      return;
    }
    desiredTrackUrl = targetUrl;

    if (bufferCache.has(targetUrl)) {
      playHybridBuffer(targetUrl, bufferCache.get(targetUrl), token);
      return;
    }

    loadTrackBuffer(targetUrl)
      .then(buf => {
        if (!running || token !== playbackToken || desiredTrackUrl !== targetUrl) return;
        if (buf) {
          playHybridBuffer(targetUrl, buf, token);
        } else {
          startNextShuffledTrack(token);
        }
      })
      .catch(() => {});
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
    if (!ctx || !bgmGain || hybridActive || effectiveGain() <= 0) return;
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
    if (!running || pausedByHidden || hybridActive || !audio.ctx) return;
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
      if (!activeSource && !desiredTrackUrl) startNextShuffledTrack(playbackToken);
      return;
    }
    if (!ensureBus()) return;
    running = true;
    playbackToken += 1;
    startScheduler();
    syncBusParams();
    startNextShuffledTrack(playbackToken);
  }

  function stop() {
    running = false;
    playbackToken += 1;
    desiredTrackUrl = null;
    stopScheduler();
    stopAllHybridSources();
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

  function getActiveTrack() {
    return activeTrackUrl;
  }

  function getHybridTrackKey() {
    if (intensity.inMenu) return 'menu';
    if (intensity.isBoss) return 'boss';
    if ((intensity.chain || 0) >= 15 || (intensity.wave || 1) >= 3) return 'high';
    return 'combat';
  }

  function getState() {
    return {
      running,
      pausedByHidden,
      volume,
      bpm: currentBpm(),
      layers: activeLayers(),
      intensity: { ...intensity },
      activeTrack: activeTrackUrl,
      hybridActive,
      preferredExt
    };
  }

  function handleVisibilityChange() {
    const hidden = doc?.visibilityState === 'hidden';
    pausedByHidden = hidden;
    syncBusParams();
    if (hidden) {
      try {
        if (audio.ctx && typeof audio.ctx.suspend === 'function' && audio.ctx.state === 'running') {
          const r = audio.ctx.suspend();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        }
      } catch (_) {}
    } else if (running && audio.ctx) {
      try {
        if (typeof audio.ctx.resume === 'function' && audio.ctx.state === 'suspended') {
          const r = audio.ctx.resume();
          if (r && typeof r.catch === 'function') r.catch(() => {});
        }
      } catch (_) {}
      nextStepTime = (audio.ctx.currentTime || 0) + 0.05;
      if (hybridActive && !activeSource && !inFlight.has(desiredTrackUrl)) {
        startNextShuffledTrack(playbackToken);
      }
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
    getActiveTrack,
    getHybridTrackKey,
    HYBRID_TRACKS,
    HYBRID_TRACK_POOLS,
    ALL_HYBRID_TRACKS,
    sync: syncBusParams,
    syncMute: syncBusParams,
    getState,
    handleVisibilityChange
  };
}
