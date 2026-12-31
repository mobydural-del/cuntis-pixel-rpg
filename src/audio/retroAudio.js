// Motor WebAudio 16-bit SNES/chiptune para Cuntis HD-2D Pixel RPG
// - Secuenciador multi-canle lixeiro con planificador lookahead (setInterval 25ms)
// - Modos musicais: 'title', 'town' (muiñeira galega alegre 6/8), 'battle' (JRPG rápido), 'interior' (taberna cálida)
// - Orballo filtrado ambiental con atenuación automática en interiores e combates
// - Efectos de son 16-bit multicapa (sen AudioWorklet, baixo consumo de CPU)

const LOOKAHEAD_S = 0.12;
const SCHEDULER_INTERVAL_MS = 25;
const VALID_MODES = new Set(['title', 'town', 'battle', 'interior']);

function clamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ============================================================================
// Partituras 16-bit (en notas MIDI)
// Cada entrada de melodía é [midi, duraciónEnPasos] ou null (silencio)
// ============================================================================

// "Muiñeira da Praza" — 16 compases en 6/8 (96 pasos de corchea, Sol Maior)
const TOWN_LEAD_EVENTS = [
  // Sección A (compases 1–8)
  // C1 (G)
  [79, 1], [83, 1], [86, 1], [83, 1], [79, 1], [81, 1],
  // C2 (C)
  [84, 1], [83, 1], [81, 1], [79, 2], [76, 1],
  // C3 (G)
  [79, 1], [83, 1], [86, 1], [88, 1], [86, 1], [83, 1],
  // C4 (D)
  [81, 2], [79, 1], [78, 2], [74, 1],
  // C5 (G)
  [79, 1], [83, 1], [86, 1], [83, 1], [79, 1], [81, 1],
  // C6 (Em)
  [83, 1], [81, 1], [79, 1], [76, 2], [79, 1],
  // C7 (C -> D)
  [81, 1], [84, 1], [83, 1], [81, 1], [78, 1], [74, 1],
  // C8 (G)
  [79, 3], [79, 1], [81, 1], [83, 1],

  // Sección B (compases 9–16, segunda parte de gaita máis alta)
  // C9 (Em)
  [88, 2], [86, 1], [84, 1], [83, 1], [81, 1],
  // C10 (C)
  [84, 2], [81, 1], [79, 2], [76, 1],
  // C11 (D)
  [86, 1], [84, 1], [81, 1], [78, 1], [81, 1], [86, 1],
  // C12 (G)
  [83, 2], [86, 1], [83, 2], [79, 1],
  // C13 (Em)
  [88, 1], [86, 1], [84, 1], [83, 1], [81, 1], [79, 1],
  // C14 (C)
  [84, 2], [83, 1], [81, 2], [79, 1],
  // C15 (D)
  [81, 1], [83, 1], [84, 1], [86, 1], [81, 1], [78, 1],
  // C16 (G)
  [79, 3], [74, 1], [76, 1], [78, 1],
];

const TOWN_CHORDS = [
  // G, C, G, D, G, Em, C/D, G
  [55, 59, 62, 67], [60, 64, 67, 72], [55, 59, 62, 67], [50, 54, 57, 62],
  [55, 59, 62, 67], [52, 55, 59, 64], [50, 54, 60, 62], [55, 59, 62, 67],
  // Em, C, D, G, Em, C, D, G
  [52, 55, 59, 64], [60, 64, 67, 72], [50, 54, 57, 62], [55, 59, 62, 67],
  [52, 55, 59, 64], [60, 64, 67, 72], [50, 54, 57, 62], [55, 59, 62, 67],
];

const TOWN_BASS = [
  // [root, fifth, walk] por compás
  [43, 50, 48], [48, 55, 47], [43, 50, 42], [38, 45, 41],
  [43, 50, 47], [40, 47, 48], [38, 45, 42], [43, 50, 40],
  [40, 47, 43], [48, 55, 45], [38, 45, 42], [43, 50, 42],
  [40, 47, 43], [48, 55, 45], [38, 45, 42], [43, 50, 43],
];

// "Loita contra as Meigas" — 8 compases en 4/4 (64 pasos de corchea, Re menor)
const BATTLE_LEAD_EVENTS = [
  // C1 (Dm)
  [74, 1], [77, 1], [81, 1], [74, 1], [79, 1], [77, 1], [76, 1], [74, 1],
  // C2 (Dm)
  [81, 1], [82, 1], [81, 1], [79, 1], [77, 2], [74, 1], [76, 1],
  // C3 (Bb)
  [77, 1], [74, 1], [70, 1], [74, 1], [77, 1], [82, 1], [81, 1], [79, 1],
  // C4 (C)
  [76, 1], [79, 1], [84, 1], [79, 1], [82, 2], [81, 1], [79, 1],
  // C5 (Dm)
  [86, 1], [81, 1], [77, 1], [81, 1], [86, 1], [84, 1], [82, 1], [81, 1],
  // C6 (F)
  [81, 1], [77, 1], [72, 1], [77, 1], [84, 2], [81, 1], [77, 1],
  // C7 (Gm)
  [79, 1], [82, 1], [86, 1], [82, 1], [81, 1], [79, 1], [77, 1], [76, 1],
  // C8 (A7)
  [76, 1], [79, 1], [73, 1], [76, 1], [81, 2], [85, 2],
];

const BATTLE_CHORDS = [
  [50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55],
  [50, 53, 57], [53, 57, 60], [55, 58, 62], [45, 49, 52, 55],
];

const BATTLE_BASS_ROOTS = [38, 38, 34, 36, 38, 41, 43, 33]; // D2, D2, Bb1, C2, D2, F2, G2, A1

// "Alborada da Lareira" — 8 compases cálidos en 6/8 (48 pasos, Re Maior)
const INTERIOR_LEAD_EVENTS = [
  // C1 (D)
  [74, 2], [78, 1], [81, 2], [78, 1],
  // C2 (G)
  [79, 2], [83, 1], [81, 1], [79, 1], [74, 1],
  // C3 (A7)
  [76, 2], [79, 1], [78, 2], [76, 1],
  // C4 (D)
  [74, 3], [73, 1], [74, 1], [76, 1],
  // C5 (Bm)
  [78, 2], [81, 1], [79, 2], [78, 1],
  // C6 (G)
  [79, 2], [83, 1], [86, 2], [83, 1],
  // C7 (Em7)
  [81, 2], [79, 1], [76, 2], [74, 1],
  // C8 (A7)
  [73, 2], [76, 1], [79, 2], [76, 1],
];

const INTERIOR_CHORDS = [
  [50, 54, 57, 62], [55, 59, 62, 67], [52, 55, 57, 61], [50, 54, 57, 62],
  [50, 54, 59, 62], [55, 59, 62, 67], [52, 55, 59, 62], [52, 55, 57, 61],
];

const INTERIOR_BASS = [
  [38, 45, 42], [43, 50, 47], [45, 52, 43], [38, 45, 47],
  [47, 54, 45], [43, 50, 47], [40, 47, 43], [45, 52, 40],
];

function expandLeadEvents(events) {
  const map = [];
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!ev) {
      map.push(null);
      continue;
    }
    const [midi, dur] = ev;
    map.push({ midi, dur });
    for (let k = 1; k < dur; k++) {
      map.push(null);
    }
  }
  return map;
}

const TOWN_LEAD_STEPS = expandLeadEvents(TOWN_LEAD_EVENTS); // 96 pasos
const BATTLE_LEAD_STEPS = expandLeadEvents(BATTLE_LEAD_EVENTS); // 64 pasos
const INTERIOR_LEAD_STEPS = expandLeadEvents(INTERIOR_LEAD_EVENTS); // 48 pasos

const TRACK_CONFIG = {
  title: {
    stepDur: 0.18,
    stepsPerBar: 6,
    totalSteps: TOWN_LEAD_STEPS.length,
    delayTime: 0.27,
    musicGain: 0.24,
    rainMult: 0.72,
    rainCutoff: 2150,
  },
  town: {
    stepDur: 0.168,
    stepsPerBar: 6,
    totalSteps: TOWN_LEAD_STEPS.length,
    delayTime: 0.252,
    musicGain: 0.23,
    rainMult: 0.65,
    rainCutoff: 2150,
  },
  battle: {
    stepDur: 0.105,
    stepsPerBar: 8,
    totalSteps: BATTLE_LEAD_STEPS.length,
    delayTime: 0.158,
    musicGain: 0.26,
    rainMult: 0.22,
    rainCutoff: 1350,
  },
  interior: {
    stepDur: 0.225,
    stepsPerBar: 6,
    totalSteps: INTERIOR_LEAD_STEPS.length,
    delayTime: 0.335,
    musicGain: 0.21,
    rainMult: 0.28,
    rainCutoff: 880,
  },
};

function createNoiseBuffer(ctx, seconds = 2.5, pink = true) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (!pink) {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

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
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
    b6 = white * 0.115926;
  }

  const fade = Math.min(256, Math.floor(length * 0.05));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    const endIdx = length - fade + i;
    const mixed = data[endIdx] * (1 - t) + data[i] * t;
    data[i] = mixed;
    data[endIdx] = mixed;
  }

  return buffer;
}

export function createRetroAudio() {
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let rainGain = null;
  let rainLowpass = null;
  let musicGain = null;
  let leadBus = null;
  let delayNode = null;
  let delayFilter = null;
  let delayFeedback = null;
  let delayWet = null;
  let sfxGain = null;
  let sfxDelaySend = null;

  let whiteNoiseBuffer = null;
  let pinkNoiseBuffer = null;
  let rainStarted = false;
  let rainSource = null;
  let rainLfo = null;

  let muted = false;
  let desiredRainVolume = 0.34;
  let currentMode = 'title';
  let schedulerTimer = null;
  let nextNoteTime = 0;
  let stepIndex = 0;
  let lastBlipAt = 0;
  let lastStepAt = 0;

  function getAudioCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function applyGains(immediate = false) {
    if (!ctx || !masterGain || !rainGain || !musicGain) return;
    const cfg = TRACK_CONFIG[currentMode] || TRACK_CONFIG.town;
    const now = ctx.currentTime;
    const masterTarget = muted ? 0 : 0.92;
    const rainTarget = muted ? 0 : desiredRainVolume * 0.48 * cfg.rainMult;
    const musicTarget = muted ? 0 : cfg.musicGain;

    if (immediate) {
      masterGain.gain.setValueAtTime(masterTarget, now);
      rainGain.gain.setValueAtTime(rainTarget, now);
      musicGain.gain.setValueAtTime(musicTarget, now);
      if (rainLowpass) rainLowpass.frequency.setValueAtTime(cfg.rainCutoff, now);
      if (delayNode) delayNode.delayTime.setValueAtTime(cfg.delayTime, now);
    } else {
      masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
      rainGain.gain.setTargetAtTime(rainTarget, now, 0.16);
      musicGain.gain.setTargetAtTime(musicTarget, now, 0.14);
      if (rainLowpass) rainLowpass.frequency.setTargetAtTime(cfg.rainCutoff, now, 0.25);
      if (delayNode) delayNode.delayTime.setTargetAtTime(cfg.delayTime, now, 0.18);
    }
  }

  function startRainLoop() {
    if (!ctx || rainStarted) return;
    rainStarted = true;

    const cfg = TRACK_CONFIG[currentMode] || TRACK_CONFIG.town;
    const source = ctx.createBufferSource();
    source.buffer = pinkNoiseBuffer;
    source.loop = true;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 340;
    highpass.Q.value = 0.5;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = cfg.rainCutoff;
    lowpass.Q.value = 0.65;

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.085;
    lfoDepth.gain.value = 260;
    lfo.connect(lfoDepth);
    lfoDepth.connect(lowpass.frequency);

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(rainGain);

    source.start();
    lfo.start();
    rainSource = source;
    rainLfo = lfo;
    rainLowpass = lowpass;
  }

  // ==========================================================================
  // Instrumentos do secuenciador 16-bit
  // ==========================================================================
  function playLeadNote(time, midi, duration, gainLevel, {
    wave = 'square',
    cutoff = 2900,
    vibrato = true,
    softAttack = 0.01,
    detuneCents = 0,
    staccato = false,
  } = {}) {
    if (!ctx || !leadBus) return;
    const hz = midiToHz(midi);
    const noteDur = staccato ? duration * 0.62 : duration * 0.94;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(hz, time);
    if (detuneCents) osc.detune.setValueAtTime(detuneCents, time);

    // Pequeno vibrato expresivo SNES en notas sostidas
    let vibOsc = null;
    if (vibrato && noteDur >= 0.24) {
      vibOsc = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vibOsc.type = 'sine';
      vibOsc.frequency.setValueAtTime(5.6, time);
      vibGain.gain.setValueAtTime(0.0, time);
      vibGain.gain.linearRampToValueAtTime(hz * 0.011, time + 0.09);
      vibOsc.connect(vibGain);
      vibGain.connect(osc.frequency);
      vibOsc.start(time);
      vibOsc.stop(time + noteDur + 0.04);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(500, cutoff * 0.55), time + noteDur);
    filter.Q.setValueAtTime(1.1, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainLevel, time + softAttack);
    env.gain.setValueAtTime(gainLevel * 0.78, time + Math.min(noteDur * 0.45, 0.08));
    env.gain.exponentialRampToValueAtTime(0.0001, time + noteDur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(leadBus);
    osc.start(time);
    osc.stop(time + noteDur + 0.03);
  }

  function playTriangleBass(time, midi, duration, gainLevel = 0.46) {
    if (!ctx || !musicGain) return;
    const hz = midiToHz(midi);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz * 1.015, time);
    osc.frequency.exponentialRampToValueAtTime(hz, time + 0.025);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainLevel, time + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.92);

    osc.connect(env);
    env.connect(musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  function playArpNote(time, midi, duration, gainLevel = 0.14, wave = 'sawtooth', cutoff = 1450) {
    if (!ctx || !musicGain) return;
    const hz = midiToHz(midi);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(hz, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);
    filter.Q.setValueAtTime(0.9, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainLevel, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.9);

    osc.connect(filter);
    filter.connect(env);
    env.connect(musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  function playDrumKick(time, gainLevel = 0.40) {
    if (!ctx || !musicGain) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.095);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainLevel, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

    osc.connect(env);
    env.connect(musicGain);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  function playDrumNoise(time, {
    duration = 0.07,
    filterType = 'bandpass',
    freq = 1800,
    q = 1.4,
    gain = 0.18,
  } = {}) {
    if (!ctx || !musicGain || !whiteNoiseBuffer) return;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    src.buffer = whiteNoiseBuffer;
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, time);
    filter.Q.setValueAtTime(q, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(musicGain);
    src.start(time, (Math.random() * 0.22), duration + 0.015);
  }

  // ==========================================================================
  // Lóxica por paso para cada modo musical
  // ==========================================================================
  function scheduleTownOrTitleStep(step, time, cfg, isTitle) {
    const barIdx = Math.floor(step / 6);
    const beatInBar = step % 6;
    const chord = TOWN_CHORDS[barIdx];
    const [root, fifth, walk] = TOWN_BASS[barIdx];

    // 1. Melodía principal (Square + toque de gaita triangle)
    const leadEv = TOWN_LEAD_STEPS[step];
    if (leadEv) {
      const noteLen = cfg.stepDur * leadEv.dur;
      playLeadNote(time, leadEv.midi, noteLen, isTitle ? 0.20 : 0.18, {
        wave: 'square',
        cutoff: isTitle ? 3100 : 2750,
        vibrato: leadEv.dur >= 2,
      });
      // Calidez harmónica de gaita/flauta
      playLeadNote(time, leadEv.midi, noteLen, 0.11, {
        wave: 'triangle',
        cutoff: 3600,
        vibrato: false,
        detuneCents: 4,
      });
      // Dúo de gaitas na segunda parte do título
      if (isTitle && barIdx >= 8) {
        playLeadNote(time, leadEv.midi - 4, noteLen, 0.075, {
          wave: 'square',
          cutoff: 1900,
          vibrato: false,
        });
      }
    }

    // Roncón suxeito de gaita galega no título
    if (isTitle && step % 12 === 0) {
      playTriangleBass(time, 43, cfg.stepDur * 11.5, 0.17);
      playArpNote(time, 50, cfg.stepDur * 11.2, 0.06, 'triangle', 900);
    }

    // 2. Baixo saltarín (triangle)
    if (beatInBar === 0) playTriangleBass(time, root, cfg.stepDur * 1.9, 0.44);
    else if (beatInBar === 2) playTriangleBass(time, fifth, cfg.stepDur * 0.9, 0.28);
    else if (beatInBar === 3) playTriangleBass(time, root + 12, cfg.stepDur * 1.5, 0.34);
    else if (beatInBar === 5) playTriangleBass(time, walk, cfg.stepDur * 0.95, 0.29);

    // 3. Arpexios de acordes (sawtooth/square suave)
    const arpPattern = [0, 1, 2, 3, 2, 1];
    const arpMidi = chord[arpPattern[beatInBar]];
    playArpNote(
      time,
      arpMidi,
      cfg.stepDur * 0.95,
      beatInBar % 3 === 0 ? 0.13 : 0.095,
      beatInBar % 2 === 0 ? 'square' : 'sawtooth',
      1420
    );

    // 4. Percusión de pandeireta / tamboril en 6/8
    if (beatInBar === 0) {
      playDrumKick(time, 0.38);
      playDrumNoise(time, { duration: 0.045, filterType: 'highpass', freq: 4200, q: 0.8, gain: 0.09 });
    } else if (beatInBar === 1) {
      playDrumNoise(time, { duration: 0.032, filterType: 'highpass', freq: 5200, q: 1.0, gain: 0.055 });
    } else if (beatInBar === 2) {
      playDrumNoise(time, { duration: 0.05, filterType: 'highpass', freq: 4800, q: 1.1, gain: 0.11 });
    } else if (beatInBar === 3) {
      playDrumKick(time, 0.26);
      playDrumNoise(time, { duration: 0.075, filterType: 'bandpass', freq: 1650, q: 1.2, gain: 0.17 });
    } else if (beatInBar === 4) {
      playDrumNoise(time, { duration: 0.032, filterType: 'highpass', freq: 5400, q: 1.0, gain: 0.055 });
    } else if (beatInBar === 5) {
      playDrumNoise(time, { duration: 0.06, filterType: 'bandpass', freq: 2900, q: 1.4, gain: 0.12 });
    }
  }

  function scheduleBattleStep(step, time, cfg) {
    const barIdx = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = BATTLE_CHORDS[barIdx];
    const bassRoot = BATTLE_BASS_ROOTS[barIdx];

    // 1. Melodía staccato urxente
    const leadEv = BATTLE_LEAD_STEPS[step];
    if (leadEv) {
      const noteLen = cfg.stepDur * leadEv.dur;
      playLeadNote(time, leadEv.midi, noteLen, 0.20, {
        wave: 'square',
        cutoff: 3600,
        vibrato: leadEv.dur >= 2,
        staccato: leadEv.dur === 1,
        softAttack: 0.004,
      });
      if (leadEv.dur >= 2 || beatInBar % 2 === 0) {
        playLeadNote(time, leadEv.midi - 12, noteLen, 0.075, {
          wave: 'sawtooth',
          cutoff: 1650,
          vibrato: false,
          staccato: leadEv.dur === 1,
          softAttack: 0.005,
        });
      }
    }

    // 2. Baixo galopante de octavas
    const bassMidi = beatInBar % 2 === 0 ? bassRoot : bassRoot + 12;
    playTriangleBass(time, bassMidi, cfg.stepDur * 0.85, beatInBar % 2 === 0 ? 0.50 : 0.34);

    // 3. Arpexios tensos en semicorcheas simuladas / corcheas
    const arpMidi = chord[beatInBar % chord.length] + (beatInBar >= 4 ? 12 : 0);
    playArpNote(time, arpMidi, cfg.stepDur * 0.72, 0.12, 'sawtooth', 1950);

    // 4. Batería potente de combate JRPG
    if (beatInBar === 0 || beatInBar === 3 || beatInBar === 4) {
      playDrumKick(time, beatInBar === 0 ? 0.48 : 0.36);
    }
    if (beatInBar === 2 || beatInBar === 6) {
      playDrumNoise(time, { duration: 0.095, filterType: 'bandpass', freq: 1450, q: 0.9, gain: 0.24 });
      playDrumNoise(time, { duration: 0.05, filterType: 'highpass', freq: 3800, q: 0.8, gain: 0.11 });
    }
    playDrumNoise(time, {
      duration: beatInBar % 2 === 0 ? 0.036 : 0.025,
      filterType: 'highpass',
      freq: 5600,
      q: 1.0,
      gain: beatInBar % 2 === 0 ? 0.09 : 0.055,
    });
  }

  function scheduleInteriorStep(step, time, cfg) {
    const barIdx = Math.floor(step / 6);
    const beatInBar = step % 6;
    const chord = INTERIOR_CHORDS[barIdx];
    const [root, fifth, walk] = INTERIOR_BASS[barIdx];

    // 1. Laúde / caixa de música cálida
    const leadEv = INTERIOR_LEAD_STEPS[step];
    if (leadEv) {
      const noteLen = cfg.stepDur * leadEv.dur;
      playLeadNote(time, leadEv.midi, noteLen, 0.20, {
        wave: 'triangle',
        cutoff: 2100,
        vibrato: leadEv.dur >= 2,
        softAttack: 0.018,
      });
      playLeadNote(time, leadEv.midi + 12, noteLen * 0.65, 0.045, {
        wave: 'sine',
        cutoff: 2400,
        vibrato: false,
        softAttack: 0.02,
      });
    }

    // 2. Baixo suave de taberna
    if (beatInBar === 0) playTriangleBass(time, root, cfg.stepDur * 2.4, 0.34);
    else if (beatInBar === 3) playTriangleBass(time, fifth, cfg.stepDur * 1.9, 0.25);
    else if (beatInBar === 5) playTriangleBass(time, walk, cfg.stepDur * 0.9, 0.19);

    // 3. Arpexios acolledores
    const arpPattern = [0, 1, 2, 3, 2, 1];
    playArpNote(time, chord[arpPattern[beatInBar]], cfg.stepDur * 1.05, 0.095, 'triangle', 1200);

    // 4. Escobillas suaves
    if (beatInBar === 0 || beatInBar === 3) {
      playDrumNoise(time, {
        duration: 0.045,
        filterType: 'bandpass',
        freq: 3100,
        q: 1.5,
        gain: 0.045,
      });
    }
  }

  function scheduleStep(step, time) {
    const cfg = TRACK_CONFIG[currentMode] || TRACK_CONFIG.town;
    if (currentMode === 'battle') {
      scheduleBattleStep(step, time, cfg);
    } else if (currentMode === 'interior') {
      scheduleInteriorStep(step, time, cfg);
    } else {
      scheduleTownOrTitleStep(step, time, cfg, currentMode === 'title');
    }
  }

  function schedulerTick() {
    if (!ctx || ctx.state !== 'running' || muted) return;
    if (typeof document !== 'undefined' && document.hidden) {
      nextNoteTime = ctx.currentTime + 0.06;
      return;
    }

    const cfg = TRACK_CONFIG[currentMode] || TRACK_CONFIG.town;
    if (nextNoteTime < ctx.currentTime - 0.15) {
      nextNoteTime = ctx.currentTime + 0.03;
    }

    while (nextNoteTime < ctx.currentTime + LOOKAHEAD_S) {
      scheduleStep(stepIndex, nextNoteTime);
      nextNoteTime += cfg.stepDur;
      stepIndex = (stepIndex + 1) % cfg.totalSteps;
    }
  }

  function startScheduler() {
    if (schedulerTimer !== null) return;
    nextNoteTime = ctx.currentTime + 0.04;
    schedulerTick();
    schedulerTimer = setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
  }

  function setMusicMode(mode) {
    const resolved = VALID_MODES.has(mode) ? mode : 'town';
    if (resolved === currentMode) return currentMode;
    currentMode = resolved;
    stepIndex = 0;
    if (ctx) {
      nextNoteTime = ctx.currentTime + 0.05;
      applyGains(false);
    }
    return currentMode;
  }

  function unlock() {
    const AudioCtx = getAudioCtor();
    if (!AudioCtx) return false;

    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.12;

      rainGain = ctx.createGain();
      musicGain = ctx.createGain();
      leadBus = ctx.createGain();
      sfxGain = ctx.createGain();
      sfxDelaySend = ctx.createGain();

      // Eco SNES SPC700 ultra-lixeiro para a melodía principal e brillos SFX
      delayNode = ctx.createDelay(0.6);
      delayNode.delayTime.value = TRACK_CONFIG[currentMode].delayTime;
      delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1850;
      delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.24;
      delayWet = ctx.createGain();
      delayWet.gain.value = 0.22;

      leadBus.connect(musicGain);
      leadBus.connect(delayNode);
      sfxDelaySend.connect(delayNode);
      delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayFilter.connect(delayWet);
      delayWet.connect(masterGain);

      sfxGain.gain.value = 0.72;
      sfxDelaySend.gain.value = 0.18;

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      rainGain.connect(masterGain);
      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);

      whiteNoiseBuffer = createNoiseBuffer(ctx, 0.7, false);
      pinkNoiseBuffer = createNoiseBuffer(ctx, 2.5, true);
      applyGains(true);
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    startRainLoop();
    startScheduler();
    applyGains(false);
    return true;
  }

  function isReady() {
    return Boolean(ctx && sfxGain && !muted && ctx.state === 'running');
  }

  function setRainVolume(volume) {
    desiredRainVolume = clamp01(volume);
    applyGains(false);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    applyGains(false);
    if (!muted && ctx) {
      nextNoteTime = ctx.currentTime + 0.04;
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  // ==========================================================================
  // Helpers para efectos de son 16-bit multicapa
  // ==========================================================================
  function playTone({
    type = 'triangle',
    startFreq = 440,
    endFreq = null,
    duration = 0.12,
    gain = 0.18,
    delay = 0,
    attack = 0.008,
    filterFreq = null,
    filterType = 'lowpass',
    echo = false,
  }) {
    if (!isReady()) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(sfxGain);
    if (echo && sfxDelaySend) env.connect(sfxDelaySend);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playNoiseBurst({
    duration = 0.07,
    filterType = 'bandpass',
    freq = 900,
    endFreq = null,
    q = 1.1,
    gain = 0.16,
    delay = 0,
  }) {
    if (!isReady() || !whiteNoiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    src.buffer = whiteNoiseBuffer;
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + duration);
    }
    filter.Q.setValueAtTime(q, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(sfxGain);
    src.start(now, Math.random() * 0.25, duration + 0.02);
  }

  // Pisada sobre lousas molladas de granito
  function playStep() {
    if (!isReady()) return;
    const nowMs = performance.now();
    if (nowMs - lastStepAt < 115) return;
    lastStepAt = nowMs;

    const jitter = 0.86 + Math.random() * 0.30;
    playNoiseBurst({
      duration: 0.055,
      filterType: 'bandpass',
      freq: 640 * jitter,
      endFreq: 420 * jitter,
      q: 1.7,
      gain: 0.085,
    });
    playTone({
      type: 'triangle',
      startFreq: 120 * jitter,
      endFreq: 56,
      duration: 0.048,
      gain: 0.09,
    });
  }

  // Blip nítido de diálogo / menú
  function playBlip() {
    if (!isReady()) return;
    const nowMs = performance.now();
    if (nowMs - lastBlipAt < 38) return;
    lastBlipAt = nowMs;

    const pitch = 580 + Math.random() * 90;
    playTone({
      type: 'square',
      startFreq: pitch,
      endFreq: pitch * 0.9,
      duration: 0.04,
      gain: 0.042,
      attack: 0.003,
      filterFreq: 2400,
    });
  }

  // Confirmación limpa de menú / elección
  function playSelect() {
    if (!isReady()) return;
    playTone({
      type: 'triangle',
      startFreq: midiToHz(76), // E5
      duration: 0.085,
      gain: 0.14,
      attack: 0.005,
    });
    playTone({
      type: 'square',
      startFreq: midiToHz(83), // B5
      endFreq: midiToHz(83) * 1.01,
      duration: 0.14,
      gain: 0.065,
      delay: 0.05,
      attack: 0.006,
      filterFreq: 3000,
      echo: true,
    });
  }

  // Dobre tilín clásico de moeda (compra / botín)
  function playCoin() {
    if (!isReady()) return;
    playTone({
      type: 'square',
      startFreq: 987.77, // B5
      duration: 0.09,
      gain: 0.095,
      attack: 0.003,
      filterFreq: 4200,
    });
    playTone({
      type: 'square',
      startFreq: 1318.51, // E6
      duration: 0.34,
      gain: 0.095,
      delay: 0.075,
      attack: 0.003,
      filterFreq: 4600,
      echo: true,
    });
    playTone({
      type: 'triangle',
      startFreq: 2637.02, // E7 brilho harmónico
      duration: 0.22,
      gain: 0.045,
      delay: 0.078,
      attack: 0.004,
    });
  }

  // Fanfarria luminosa ao comezar a aventura
  function playStartFanfare() {
    if (!isReady()) return;
    const notes = [
      { midi: 67, d: 0.00, len: 0.11 }, // G4
      { midi: 71, d: 0.09, len: 0.11 }, // B4
      { midi: 74, d: 0.18, len: 0.13 }, // D5
      { midi: 79, d: 0.28, len: 0.55 }, // G5
      { midi: 83, d: 0.34, len: 0.50 }, // B5
    ];
    notes.forEach(({ midi, d, len }, i) => {
      playTone({
        type: 'triangle',
        startFreq: midiToHz(midi),
        duration: len,
        gain: 0.15,
        delay: d,
        attack: 0.008,
        echo: i >= 3,
      });
      playTone({
        type: 'square',
        startFreq: midiToHz(midi),
        duration: len * 0.72,
        gain: 0.045,
        delay: d,
        attack: 0.006,
        filterFreq: 2600,
      });
    });
    playTone({
      type: 'triangle',
      startFreq: midiToHz(55), // G3 baixo
      duration: 0.58,
      gain: 0.22,
      delay: 0.28,
      attack: 0.012,
    });
  }

  // Peche de madeira e ranxido suave de porta
  function playDoor() {
    if (!isReady()) return;
    playTone({
      type: 'triangle',
      startFreq: 155,
      endFreq: 64,
      duration: 0.13,
      gain: 0.24,
      attack: 0.005,
    });
    playTone({
      type: 'sawtooth',
      startFreq: 225,
      endFreq: 148,
      duration: 0.18,
      gain: 0.055,
      delay: 0.06,
      filterFreq: 760,
    });
    playNoiseBurst({
      duration: 0.12,
      filterType: 'bandpass',
      freq: 620,
      endFreq: 340,
      q: 1.3,
      gain: 0.13,
      delay: 0.02,
    });
  }

  // Varredura dramática de encontro JRPG
  function playEncounter() {
    if (!isReady()) return;
    // Varredura de entrada
    playTone({
      type: 'sawtooth',
      startFreq: 196,
      endFreq: 784,
      duration: 0.26,
      gain: 0.09,
      filterFreq: 1800,
    });
    playNoiseBurst({
      duration: 0.28,
      filterType: 'bandpass',
      freq: 550,
      endFreq: 2400,
      q: 1.8,
      gain: 0.16,
      delay: 0.04,
    });
    // Acordes diminutos urxentes
    const stab = [293.66, 349.23, 415.30, 587.33];
    stab.forEach((hz, i) => {
      playTone({
        type: 'square',
        startFreq: hz,
        endFreq: hz * 0.96,
        duration: 0.18,
        gain: 0.085,
        delay: 0.14 + i * 0.055,
        filterFreq: 2800,
        echo: i === stab.length - 1,
      });
    });
  }

  // Golpe de espada + impacto grave
  function playHit() {
    if (!isReady()) return;
    // Corte no aire (slash)
    playNoiseBurst({
      duration: 0.12,
      filterType: 'bandpass',
      freq: 2900,
      endFreq: 480,
      q: 1.1,
      gain: 0.24,
    });
    // Destello metálico
    playTone({
      type: 'square',
      startFreq: 1480,
      endFreq: 360,
      duration: 0.055,
      gain: 0.06,
      filterFreq: 3600,
    });
    // Impacto contundente
    playTone({
      type: 'triangle',
      startFreq: 210,
      endFreq: 44,
      duration: 0.14,
      gain: 0.34,
      delay: 0.025,
    });
  }

  // Feitizo arpexiado resplandecente: Luz do Farol
  function playLantern() {
    if (!isReady()) return;
    const arp = [74, 78, 81, 86, 90, 93]; // D5 F#5 A5 D6 F#6 A6
    arp.forEach((midi, i) => {
      const hz = midiToHz(midi);
      playTone({
        type: 'triangle',
        startFreq: hz * 0.97,
        endFreq: hz * 1.01,
        duration: 0.42,
        gain: 0.12 - i * 0.011,
        delay: i * 0.038,
        attack: 0.012,
        echo: i >= 3,
      });
      playTone({
        type: 'sine',
        startFreq: hz * 2,
        duration: 0.24,
        gain: 0.035,
        delay: i * 0.038 + 0.01,
        attack: 0.01,
      });
    });
    // Sopro cálido de chama
    playNoiseBurst({
      duration: 0.30,
      filterType: 'highpass',
      freq: 1900,
      endFreq: 3900,
      q: 0.8,
      gain: 0.09,
      delay: 0.03,
    });
  }

  // Arpa centelleante de curación (Caldo / Auga Termal)
  function playHeal() {
    if (!isReady()) return;
    const chime = [67, 71, 74, 78, 79, 83, 86]; // G maior con novena
    chime.forEach((midi, i) => {
      const hz = midiToHz(midi);
      playTone({
        type: 'triangle',
        startFreq: hz,
        endFreq: hz * 1.008,
        duration: 0.34,
        gain: 0.11,
        delay: i * 0.052,
        attack: 0.01,
        echo: i >= 4,
      });
      playTone({
        type: 'sine',
        startFreq: hz * 2,
        duration: 0.18,
        gain: 0.032,
        delay: i * 0.052 + 0.008,
        attack: 0.008,
      });
    });
  }

  // Fanfarria triunfal 16-bit de vitoria
  function playVictory() {
    if (!isReady()) return;
    const fanfare = [
      { midi: 74, d: 0.00, len: 0.09 }, // D5
      { midi: 74, d: 0.10, len: 0.09 }, // D5
      { midi: 74, d: 0.20, len: 0.09 }, // D5
      { midi: 79, d: 0.31, len: 0.22 }, // G5
      { midi: 78, d: 0.54, len: 0.12 }, // F#5
      { midi: 79, d: 0.67, len: 0.12 }, // G5
      { midi: 81, d: 0.80, len: 0.18 }, // A5
      { midi: 83, d: 0.99, len: 0.20 }, // B5
      { midi: 86, d: 1.20, len: 0.72 }, // D6
    ];
    fanfare.forEach(({ midi, d, len }, i) => {
      const hz = midiToHz(midi);
      playTone({
        type: 'triangle',
        startFreq: hz,
        duration: len,
        gain: 0.17,
        delay: d,
        attack: 0.008,
        echo: i === fanfare.length - 1,
      });
      playTone({
        type: 'square',
        startFreq: hz * 0.5,
        duration: len * 0.85,
        gain: 0.055,
        delay: d,
        attack: 0.007,
        filterFreq: 2200,
      });
    });
    // Acorde brillante final G maior
    [79, 83, 91].forEach((midi) => {
      playTone({
        type: 'sine',
        startFreq: midiToHz(midi),
        duration: 0.78,
        gain: 0.06,
        delay: 1.20,
        attack: 0.015,
        echo: true,
      });
    });
  }

  function dispose() {
    if (schedulerTimer !== null) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    try {
      rainSource?.stop();
      rainLfo?.stop();
    } catch {
      // Ignorar fontes xa detidas
    }
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
    ctx = null;
    rainStarted = false;
  }

  return {
    unlock,
    setRainVolume,
    getRainVolume: () => desiredRainVolume,
    setMuted,
    toggleMute,
    isMuted: () => muted,
    setMusicMode,
    playStep,
    playBlip,
    playSelect,
    playCoin,
    playStartFanfare,
    playDoor,
    playEncounter,
    playHit,
    playLantern,
    playHeal,
    playVictory,
    dispose,
  };
}
