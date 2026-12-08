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
  combat: Object.freeze(['./audio/bgm_combat', './audio/bgm_combat_2', './audio/bgm_combat_3', './audio/bgm_combat_4', './audio/bgm_combat_5']),
  high: Object.freeze(['./audio/bgm_high', './audio/bgm_high_2']),
  boss: Object.freeze(['./audio/bgm_boss'])
});

export const ALL_HYBRID_TRACKS = Object.freeze([
  ...HYBRID_TRACK_POOLS.menu,
  ...HYBRID_TRACK_POOLS.combat,
  ...HYBRID_TRACK_POOLS.high,
  ...HYBRID_TRACK_POOLS.boss
]);

export const BGM_BPM = 124;
export const BGM_BEAT_SEC = 60 / BGM_BPM;
export const BGM_BAR_SEC = BGM_BEAT_SEC * 4;
export const BGM_CROSSFADE_BARS = 4;
export const TRACK_CROSSFADE_SEC = BGM_BAR_SEC * BGM_CROSSFADE_BARS; // ~7.7419s (exact 4 bars @ 124 BPM)
export const TRACK_FADE_OUT_SEC = TRACK_CROSSFADE_SEC;
export const TRACK_FADE_IN_SEC = TRACK_CROSSFADE_SEC;
export const TRACK_CROSSFADE_LEAD_SEC = TRACK_CROSSFADE_SEC;
export const TRACK_INITIAL_FADE_IN_SEC = 1.5;
const CROSSFADE_LOOKAHEAD_SEC = 0.2;
const STOP_FADE_OUT_SEC = 1.0;

export const HYBRID_DYNAMICS = Object.freeze({
  menu:   Object.freeze({ cutoff: 9000,  q: 0.7, shelfDb: -1.5, gainRatio: 0.86, transitionSec: 0.45 }),
  combat: Object.freeze({ cutoff: 18000, q: 0.8, shelfDb:  0.0, gainRatio: 1.00, transitionSec: 0.35 }),
  high:   Object.freeze({ cutoff: 20000, q: 1.6, shelfDb:  1.8, gainRatio: 1.06, transitionSec: 0.30 }),
  boss:   Object.freeze({ cutoff: 20000, q: 2.2, shelfDb:  2.5, gainRatio: 1.06, transitionSec: 0.30 })
});

function buildEqualPowerCurve(direction, steps = 64) {
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const val = direction === 'in'
      ? Math.sin(t * Math.PI * 0.5)
      : Math.cos(t * Math.PI * 0.5);
    curve[i] = Math.max(0.0001, val);
  }
  return curve;
}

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
  let bgmHighShelf = null;
  let droneOscA = null;
  let pulseUntil = 0;
  let pulseCount = 0;
  let lastPulseKind = null;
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
  const MAX_CACHED_BUFFERS = 3;

  function touchBufferCache(url, buf) {
    if (bufferCache.has(url)) bufferCache.delete(url);
    bufferCache.set(url, buf);
    while (bufferCache.size > MAX_CACHED_BUFFERS) {
      let evicted = false;
      for (const cachedUrl of bufferCache.keys()) {
        if (cachedUrl !== activeTrackUrl && cachedUrl !== desiredTrackUrl && cachedUrl !== url) {
          bufferCache.delete(cachedUrl);
          evicted = true;
          break;
        }
      }
      if (!evicted) break;
    }
  }
  const inFlight = new Map();
  const failedUrls = new Set();
  const fadingSources = new Set();
  let desiredTrackUrl = null;
  let activeTrackUrl = null;
  let activeSource = null;
  let activeSourceGain = null;
  let activeTrackEntry = null;
  let crossfadeTimerId = null;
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

  function getDynamicsProfile() {
    const key = getHybridTrackKey();
    return HYBRID_DYNAMICS[key] || HYBRID_DYNAMICS.combat;
  }

  function smoothAudioParam(param, target, now, timeConstant) {
    if (!param) return;
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(target, now, timeConstant);
    } else {
      param.value = target;
    }
  }

  function effectiveGain() {
    if (!running || audio.muted || pausedByHidden || volume <= 0) return 0;
    if (!hybridActive) return (volume / 100) * 0.28;
    const dyn = getDynamicsProfile();
    return (volume / 100) * 0.36 * dyn.gainRatio;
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
        bgmHighShelf = ctx.createBiquadFilter();
        bgmHighShelf.type = 'highshelf';
        if (bgmHighShelf.frequency) bgmHighShelf.frequency.value = 3200;
        if (bgmHighShelf.gain) bgmHighShelf.gain.value = 0;
        bgmFilter.connect(bgmHighShelf);
        bgmHighShelf.connect(bgmGain);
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

  function triggerTransitionPulse(kind) {
    const ctx = audio.ctx;
    if (!ctx || !bgmFilter || !hybridActive || !running || audio.muted || pausedByHidden || volume <= 0) return;
    const now = ctx.currentTime || 0;
    const dyn = HYBRID_DYNAMICS[kind] || HYBRID_DYNAMICS.high;
    const isBossPulse = kind === 'boss';
    const sweepDur = isBossPulse ? 0.36 : 0.28;
    const startCut = isBossPulse ? 4200 : 6800;
    const peakQ = isBossPulse ? 4.2 : 3.2;
    const peakShelf = isBossPulse ? 4.2 : 3.2;

    pulseUntil = now + sweepDur;
    pulseCount += 1;
    lastPulseKind = kind;

    try {
      if (typeof bgmFilter.frequency.cancelScheduledValues === 'function' &&
          typeof bgmFilter.frequency.setValueAtTime === 'function' &&
          typeof bgmFilter.frequency.exponentialRampToValueAtTime === 'function') {
        bgmFilter.frequency.cancelScheduledValues(now);
        bgmFilter.frequency.setValueAtTime(startCut, now);
        bgmFilter.frequency.exponentialRampToValueAtTime(dyn.cutoff, now + sweepDur);
      } else {
        smoothAudioParam(bgmFilter.frequency, dyn.cutoff, now, 0.08);
      }

      if (bgmFilter.Q &&
          typeof bgmFilter.Q.cancelScheduledValues === 'function' &&
          typeof bgmFilter.Q.setValueAtTime === 'function' &&
          typeof bgmFilter.Q.linearRampToValueAtTime === 'function') {
        bgmFilter.Q.cancelScheduledValues(now);
        bgmFilter.Q.setValueAtTime(peakQ, now);
        bgmFilter.Q.linearRampToValueAtTime(dyn.q, now + sweepDur);
      } else {
        smoothAudioParam(bgmFilter.Q, dyn.q, now, 0.08);
      }

      if (bgmHighShelf?.gain) {
        if (typeof bgmHighShelf.gain.cancelScheduledValues === 'function' &&
            typeof bgmHighShelf.gain.setValueAtTime === 'function' &&
            typeof bgmHighShelf.gain.linearRampToValueAtTime === 'function') {
          bgmHighShelf.gain.cancelScheduledValues(now);
          bgmHighShelf.gain.setValueAtTime(peakShelf, now);
          bgmHighShelf.gain.linearRampToValueAtTime(dyn.shelfDb, now + sweepDur);
        } else {
          smoothAudioParam(bgmHighShelf.gain, dyn.shelfDb, now, 0.08);
        }
      }
    } catch (_) {}
  }

  function syncBusParams({ fadeTimeConstant = null, forceFilter = false } = {}) {
    const ctx = audio.ctx;
    if (!ctx || !bgmGain) return;
    const now = ctx.currentTime || 0;
    const dyn = getDynamicsProfile();
    const gainTc = fadeTimeConstant ?? (hybridActive ? Math.max(0.06, dyn.transitionSec / 3) : 0.08);
    const filterTc = hybridActive ? Math.max(0.06, dyn.transitionSec / 3) : 0.14;
    const targetG = effectiveGain();
    try {
      smoothAudioParam(bgmGain.gain, targetG, now, gainTc);
      if (bgmFilter && (forceFilter || now >= pulseUntil)) {
        const cutoff = hybridActive
          ? dyn.cutoff
          : (intensity.inMenu ? 550 : intensity.isBoss || intensity.wave >= 4 ? 3200 : 2100);
        const targetQ = hybridActive ? dyn.q : (intensity.isBoss ? 1.4 : 0.8);
        smoothAudioParam(bgmFilter.frequency, cutoff, now, filterTc);
        smoothAudioParam(bgmFilter.Q, targetQ, now, filterTc);
      }
      if (bgmHighShelf?.gain && (forceFilter || now >= pulseUntil)) {
        const targetShelf = hybridActive ? dyn.shelfDb : 0;
        smoothAudioParam(bgmHighShelf.gain, targetShelf, now, filterTc);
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

  function clearCrossfadeTimer() {
    if (crossfadeTimerId !== null && typeof win.clearTimeout === 'function') {
      win.clearTimeout(crossfadeTimerId);
    }
    crossfadeTimerId = null;
  }

  function computeFadeTimings(buffer, { isCrossfade = true } = {}) {
    const duration = Number(buffer?.duration);
    const hasDuration = Number.isFinite(duration) && duration > 0;
    const baseFadeIn = isCrossfade ? TRACK_FADE_IN_SEC : TRACK_INITIAL_FADE_IN_SEC;
    if (!hasDuration) {
      return {
        hasDuration: false,
        duration: 0,
        fadeOutSec: TRACK_FADE_OUT_SEC,
        fadeInSec: baseFadeIn,
        leadSec: TRACK_CROSSFADE_LEAD_SEC
      };
    }
    const fadeOutSec = duration < 16
      ? Math.min(TRACK_FADE_OUT_SEC, duration * 0.35)
      : TRACK_FADE_OUT_SEC;
    const fadeInSec = duration < 16
      ? Math.min(baseFadeIn, duration * (isCrossfade ? 0.35 : 0.25))
      : baseFadeIn;
    const leadSec = duration < 16
      ? Math.min(TRACK_CROSSFADE_LEAD_SEC, duration * 0.35)
      : TRACK_CROSSFADE_LEAD_SEC;
    return { hasDuration: true, duration, fadeOutSec, fadeInSec, leadSec };
  }

  function scheduleCrossfadeTimer(entry, token, delayMs, scheduledStartAt = null) {
    clearCrossfadeTimer();
    if (!entry || !entry.hasDuration || entry.advanced || pausedByHidden || !running || token !== playbackToken) return;
    if (typeof win.setTimeout !== 'function') return;
    const ms = Math.max(50, Math.round(delayMs));
    crossfadeTimerId = win.setTimeout(() => {
      crossfadeTimerId = null;
      if (!running || pausedByHidden || token !== playbackToken) return;
      if (activeTrackEntry !== entry || entry.advanced) return;
      entry.advanced = true;
      startNextShuffledTrack(token, { crossfadeFrom: entry, scheduledStartAt });
    }, ms);
  }

  function fadeOutAndStop(src, gainNode, ctx, now, fadeDur = 1.5, stopDelay = 1.6) {
    try {
      if (typeof gainNode.gain.cancelScheduledValues === 'function') {
        gainNode.gain.cancelScheduledValues(now);
      }
      const curVal = Number.isFinite(gainNode.gain.value) ? Math.max(0.0001, gainNode.gain.value) : 1.0;
      if (typeof gainNode.gain.setValueAtTime === 'function' && typeof gainNode.gain.linearRampToValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(curVal, now);
        gainNode.gain.linearRampToValueAtTime(0.0001, now + fadeDur);
      } else {
        gainNode.gain.value = 0;
      }
      const entry = { src, gain: gainNode, tid: null };
      fadingSources.add(entry);
      const cleanup = () => {
        if (!fadingSources.has(entry)) return;
        fadingSources.delete(entry);
        if (entry.tid !== null && typeof win.clearTimeout === 'function') {
          win.clearTimeout(entry.tid);
          entry.tid = null;
        }
        try { src.onended = null; } catch (_) {}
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

  function stopAllHybridSources(smooth = false) {
    clearCrossfadeTimer();
    const ctx = audio.ctx;
    const now = ctx ? (ctx.currentTime || 0) : 0;

    const prevFading = Array.from(fadingSources);
    fadingSources.clear();
    for (const entry of prevFading) {
      if (entry.tid !== null && typeof win.clearTimeout === 'function') {
        win.clearTimeout(entry.tid);
        entry.tid = null;
      }
      try { entry.src.onended = null; } catch (_) {}
      if (smooth && ctx && entry.gain) {
        fadeOutAndStop(entry.src, entry.gain, ctx, now, STOP_FADE_OUT_SEC, STOP_FADE_OUT_SEC + 0.05);
      } else {
        try { entry.src.stop(); } catch (_) {}
        try { entry.src.disconnect(); } catch (_) {}
        try { entry.gain.disconnect(); } catch (_) {}
      }
    }

    if (activeSource) {
      const src = activeSource;
      const gain = activeSourceGain;
      if (activeTrackEntry) activeTrackEntry.advanced = true;
      try { src.onended = null; } catch (_) {}
      if (smooth && ctx && gain) {
        fadeOutAndStop(src, gain, ctx, now, STOP_FADE_OUT_SEC, STOP_FADE_OUT_SEC + 0.05);
      } else {
        try { src.stop(); } catch (_) {}
        try { src.disconnect(); } catch (_) {}
        if (gain) {
          try { gain.disconnect(); } catch (_) {}
        }
      }
    }
    activeSource = null;
    activeSourceGain = null;
    activeTrackEntry = null;
    activeTrackUrl = null;
    hybridActive = false;
  }

  function ensureShuffleQueue() {
    const candidates = ALL_HYBRID_TRACKS.filter(base => !failedUrls.has(`${base}.${preferredExt}`));
    if (!candidates.length) return false;

    while (shuffleQueue.length > 0 && failedUrls.has(`${shuffleQueue[0]}.${preferredExt}`)) {
      shuffleQueue.shift();
    }
    if (shuffleQueue.length === 0) {
      shuffleQueue = buildShuffleQueue(candidates, lastQueuedBase, rng);
    }
    return shuffleQueue.length > 0;
  }

  function peekNextShuffledTrack() {
    if (!ensureShuffleQueue()) return null;
    return `${shuffleQueue[0]}.${preferredExt}`;
  }

  function nextShuffledTrackUrl() {
    if (!ensureShuffleQueue()) return null;
    const nextBase = shuffleQueue.shift();
    if (!nextBase) return null;
    lastQueuedBase = nextBase;
    return `${nextBase}.${preferredExt}`;
  }

  function prefetchNextTrack() {
    const ctx = audio.ctx;
    if (!running || !ctx || typeof win.fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') return;
    const nextUrl = peekNextShuffledTrack();
    if (!nextUrl || bufferCache.has(nextUrl) || inFlight.has(nextUrl) || failedUrls.has(nextUrl)) return;
    loadTrackBuffer(nextUrl).catch(() => {});
  }

  function playHybridBuffer(url, buffer, token, { crossfadeFrom = null, scheduledStartAt = null } = {}) {
    const ctx = audio.ctx;
    if (!running || !ctx || !bgmGain || token !== playbackToken || desiredTrackUrl !== url) return;
    if (!crossfadeFrom && activeTrackUrl === url && activeSource) return;
    if (typeof ctx.createBufferSource !== 'function') return;

    try {
      clearCrossfadeTimer();
      const now = ctx.currentTime || 0;
      const startAt = Number.isFinite(scheduledStartAt) ? Math.max(now, scheduledStartAt) : now;
      const dest = bgmFilter || bgmGain;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = false;

      const isCrossfade = Boolean(crossfadeFrom);
      const { hasDuration, duration, fadeOutSec, fadeInSec, leadSec } = computeFadeTimings(buffer, { isCrossfade });
      const trackGain = ctx.createGain();
      const canCurve = typeof trackGain.gain.setValueCurveAtTime === 'function';
      const canRamp = typeof trackGain.gain.setValueAtTime === 'function' && typeof trackGain.gain.linearRampToValueAtTime === 'function';

      if (canCurve && typeof trackGain.gain.setValueAtTime === 'function') {
        if (startAt > now) {
          trackGain.gain.setValueAtTime(0.0001, now);
        }
        trackGain.gain.setValueCurveAtTime(buildEqualPowerCurve('in'), startAt, Math.max(0.02, fadeInSec));
        if (hasDuration) {
          const fadeOutStart = Math.max(startAt + fadeInSec + 0.01, startAt + Math.max(0, duration - fadeOutSec));
          const safeFadeOutDur = Math.max(0.02, (startAt + duration) - fadeOutStart);
          trackGain.gain.setValueCurveAtTime(buildEqualPowerCurve('out'), fadeOutStart, safeFadeOutDur);
        }
      } else if (canRamp) {
        if (startAt > now) {
          trackGain.gain.setValueAtTime(0.0001, now);
        }
        trackGain.gain.setValueAtTime(0.0001, startAt);
        trackGain.gain.linearRampToValueAtTime(1.0, startAt + fadeInSec);
        if (hasDuration) {
          const fadeOutStart = startAt + Math.max(0, duration - fadeOutSec);
          const fadeOutEnd = startAt + duration;
          trackGain.gain.setValueAtTime(1.0, Math.max(startAt + fadeInSec, fadeOutStart));
          trackGain.gain.linearRampToValueAtTime(0.0001, fadeOutEnd);
        }
      } else {
        trackGain.gain.value = 1.0;
      }

      src.connect(trackGain);
      trackGain.connect(dest);
      src.start(startAt);

      if (activeSource && activeSourceGain) {
        if (crossfadeFrom && crossfadeFrom.src === activeSource) {
          // Outgoing track already has its 4-bar fade-out scheduled on the AudioContext clock; let it finish naturally while incoming fades in.
          const outSrc = activeSource;
          const outGain = activeSourceGain;
          const outEntry = { src: outSrc, gain: outGain, tid: null };
          fadingSources.add(outEntry);
          const remainingSec = crossfadeFrom.hasDuration
            ? Math.max(0.2, Math.min(crossfadeFrom.fadeOutSec + 1.0, (crossfadeFrom.startTime + crossfadeFrom.duration) - now))
            : crossfadeFrom.fadeOutSec;
          const cleanupOut = () => {
            if (!fadingSources.has(outEntry)) return;
            fadingSources.delete(outEntry);
            if (outEntry.tid !== null && typeof win.clearTimeout === 'function') {
              win.clearTimeout(outEntry.tid);
              outEntry.tid = null;
            }
            try { outSrc.onended = null; } catch (_) {}
            try { outSrc.disconnect(); } catch (_) {}
            try { outGain.disconnect(); } catch (_) {}
          };
          outSrc.onended = cleanupOut;
          if (typeof win.setTimeout === 'function') {
            outEntry.tid = win.setTimeout(cleanupOut, Math.round((remainingSec + 0.15) * 1000));
          }
        } else {
          try { activeSource.onended = null; } catch (_) {}
          fadeOutAndStop(activeSource, activeSourceGain, ctx, now, 1.2, 1.3);
        }
      }

      const entry = {
        src,
        gain: trackGain,
        url,
        startTime: startAt,
        duration,
        hasDuration,
        fadeOutSec,
        fadeInSec,
        leadSec,
        advanced: false
      };

      activeSource = src;
      activeSourceGain = trackGain;
      activeTrackEntry = entry;
      activeTrackUrl = url;
      hybridActive = true;

      src.onended = () => {
        if (activeTrackEntry === entry) {
          clearCrossfadeTimer();
          activeSource = null;
          activeSourceGain = null;
          activeTrackEntry = null;
        }
        try { src.disconnect(); } catch (_) {}
        try { trackGain.disconnect(); } catch (_) {}
        if (entry.advanced) return;
        entry.advanced = true;
        if (!running || pausedByHidden || token !== playbackToken) return;
        startNextShuffledTrack(token);
      };

      stopScheduler();
      syncBusParams();

      // Pre-fetch next shuffled track immediately so its AudioBuffer is ready before crossfade time
      prefetchNextTrack();

      // Schedule lookahead timer slightly ahead of exact 4-bar crossfade point for sample-accurate beat-sync
      if (hasDuration) {
        const crossfadeAt = startAt + Math.max(0, duration - leadSec);
        const timerDelaySec = Math.max(0.05, (crossfadeAt - now) - CROSSFADE_LOOKAHEAD_SEC);
        scheduleCrossfadeTimer(entry, token, timerDelaySec * 1000, crossfadeAt);
      }
    } catch (_) {
      // Keep procedural synth running cleanly if playback setup fails
    }
  }

  function loadTrackBuffer(url) {
    if (bufferCache.has(url)) {
      const existing = bufferCache.get(url);
      touchBufferCache(url, existing);
      return Promise.resolve(existing);
    }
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
          touchBufferCache(url, buf);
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

  function startNextShuffledTrack(token = playbackToken, { crossfadeFrom = null, scheduledStartAt = null } = {}) {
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
      playHybridBuffer(targetUrl, bufferCache.get(targetUrl), token, { crossfadeFrom, scheduledStartAt });
      return;
    }

    loadTrackBuffer(targetUrl)
      .then(buf => {
        if (!running || token !== playbackToken || desiredTrackUrl !== targetUrl) return;
        if (buf) {
          playHybridBuffer(targetUrl, buf, token, { crossfadeFrom, scheduledStartAt });
        } else {
          startNextShuffledTrack(token, { crossfadeFrom, scheduledStartAt });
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
    const wasHybrid = hybridActive;
    running = false;
    playbackToken += 1;
    desiredTrackUrl = null;
    stopScheduler();
    stopAllHybridSources(true);
    syncBusParams({ fadeTimeConstant: wasHybrid ? 0.35 : 0.08 });
  }

  function setVolume(v) {
    volume = clampVol(v);
    syncBusParams();
  }

  function getVolume() {
    return volume;
  }

  function setIntensity(next = {}) {
    let changed = false;
    for (const k of Object.keys(next)) {
      if (intensity[k] !== next[k]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;

    const prevTier = getHybridTrackKey();
    intensity = { ...intensity, ...next };
    const nextTier = getHybridTrackKey();

    if (hybridActive && prevTier !== nextTier && (nextTier === 'boss' || (nextTier === 'high' && prevTier !== 'boss'))) {
      syncBusParams({ forceFilter: false });
      triggerTransitionPulse(nextTier);
      return;
    }

    if (prevTier !== nextTier) {
      pulseUntil = 0;
      syncBusParams({ forceFilter: true });
    } else {
      syncBusParams();
    }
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
    const tier = getHybridTrackKey();
    return {
      running,
      pausedByHidden,
      volume,
      bpm: currentBpm(),
      layers: activeLayers(),
      intensity: { ...intensity },
      tier,
      dynamics: HYBRID_DYNAMICS[tier],
      lastPulseKind,
      pulseCount,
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
      clearCrossfadeTimer();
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
      const now = audio.ctx.currentTime || 0;
      nextStepTime = now + 0.05;
      if (activeSource && activeTrackEntry && !activeTrackEntry.advanced && activeTrackEntry.hasDuration) {
        const crossfadeAt = activeTrackEntry.startTime + Math.max(0, activeTrackEntry.duration - activeTrackEntry.leadSec);
        const timerDelaySec = Math.max(0.05, (crossfadeAt - now) - CROSSFADE_LOOKAHEAD_SEC);
        scheduleCrossfadeTimer(activeTrackEntry, playbackToken, timerDelaySec * 1000, crossfadeAt);
      } else if (hybridActive && !activeSource && !inFlight.has(desiredTrackUrl)) {
        startNextShuffledTrack(playbackToken);
      }
    }
  }

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', handleVisibilityChange);
  }

  function duckBriefly(depth = 0.72, dur = 0.38) {
    if (!bgmGain || !running || audio.muted || volume <= 0 || !audio.ctx) return;
    try {
      const now = audio.ctx.currentTime || 0;
      const base = effectiveGain();
      if (base <= 0) return;
      const clampedDepth = Math.max(0.25, Math.min(1, Number(depth) || 0.72));
      const clampedDur = Math.max(0.08, Math.min(1.5, Number(dur) || 0.38));
      bgmGain.gain.cancelScheduledValues?.(now);
      bgmGain.gain.setValueAtTime?.(bgmGain.gain.value, now);
      bgmGain.gain.linearRampToValueAtTime?.(base * clampedDepth, now + 0.02);
      bgmGain.gain.exponentialRampToValueAtTime?.(Math.max(0.0005, base), now + clampedDur);
    } catch (_) {}
  }

  return {
    start,
    duckBriefly,
    stop,
    setVolume,
    getVolume,
    setIntensity,
    getActiveTrack,
    getHybridTrackKey,
    peekNextShuffledTrack,
    BGM_BPM,
    BGM_CROSSFADE_BARS,
    TRACK_CROSSFADE_SEC,
    TRACK_FADE_OUT_SEC,
    TRACK_FADE_IN_SEC,
    TRACK_CROSSFADE_LEAD_SEC,
    HYBRID_TRACKS,
    HYBRID_TRACK_POOLS,
    ALL_HYBRID_TRACKS,
    HYBRID_DYNAMICS,
    sync: syncBusParams,
    syncMute: syncBusParams,
    getState,
    handleVisibilityChange
  };
}
