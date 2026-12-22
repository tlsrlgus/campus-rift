let ctx = null;
let enabled = true;

export function setSoundEnabled(on) {
  enabled = !!on;
}
export function isSoundEnabled() {
  return enabled;
}

function getCtx() {
  if (!enabled || typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function unlockAudio() {
  getCtx();
}

function tone(c, { freq = 440, endFreq, type = "sine", start = 0, dur = 0.2, gain = 0.15, filterFreq = 4200 }) {
  const now = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  const f = c.createBiquadFilter();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  }
  f.type = "lowpass";
  f.frequency.setValueAtTime(filterFreq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(f);
  f.connect(g);
  g.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.03);
}

function noise(c, { start = 0, dur = 0.08, gain = 0.08, filterFreq = 1800, band = "bandpass" }) {
  const now = c.currentTime + start;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = band;
  f.frequency.setValueAtTime(filterFreq, now);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(f);
  f.connect(g);
  g.connect(c.destination);
  src.start(now);
}

export function playTap() {
  const c = getCtx();
  if (!c) return;
  tone(c, { freq: 660, endFreq: 520, type: "triangle", dur: 0.055, gain: 0.06, filterFreq: 2400 });
}

export function playDrawStart() {
  const c = getCtx();
  if (!c) return;
  // Paper envelope whoosh + warm opening interval
  noise(c, { start: 0, dur: 0.18, gain: 0.08, filterFreq: 1400 });
  tone(c, { freq: 293.66, type: "triangle", start: 0.04, dur: 0.35, gain: 0.08, filterFreq: 1800 });
  tone(c, { freq: 440, type: "sine", start: 0.12, dur: 0.42, gain: 0.09, filterFreq: 2600 });
}

const GRADE1_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0];

export function playCsatFlip(grade, idx = 0, onesCount = 1) {
  const c = getCtx();
  if (!c) return;
  // Crisp paper flip / stamp base
  noise(c, { start: 0, dur: 0.045, gain: 0.05, filterFreq: 2200 });
  tone(c, { freq: 145, endFreq: 62, type: "triangle", start: 0, dur: 0.08, gain: 0.09, filterFreq: 500 });
  if (grade === 1) {
    const f = GRADE1_SCALE[Math.min(GRADE1_SCALE.length - 1, Math.max(0, onesCount - 1))];
    tone(c, { freq: f, type: "sine", start: 0.01, dur: 0.42, gain: 0.13, filterFreq: 5200 });
    tone(c, { freq: f * 2, type: "triangle", start: 0.02, dur: 0.28, gain: 0.05, filterFreq: 6000 });
  } else if (grade === 2) {
    tone(c, { freq: 493.88 + idx * 14, type: "sine", start: 0.01, dur: 0.3, gain: 0.1, filterFreq: 3800 });
  } else if (grade === 3) {
    tone(c, { freq: 415, type: "triangle", start: 0.01, dur: 0.2, gain: 0.07, filterFreq: 2600 });
  } else {
    tone(c, { freq: Math.max(200, 340 - grade * 18), type: "triangle", start: 0.01, dur: 0.14, gain: 0.06, filterFreq: 1600 });
  }
}

export function playCsatTension(tier) {
  const c = getCtx();
  if (!c) return;
  const dur = tier <= 1 ? 0.8 : 0.6;
  // Heartbeat pulse + rising crystalline swell
  tone(c, { freq: 88, endFreq: 48, type: "sine", start: 0, dur: 0.16, gain: 0.14, filterFreq: 300 });
  tone(c, { freq: 96, endFreq: 50, type: "sine", start: 0.24, dur: 0.18, gain: 0.16, filterFreq: 320 });
  tone(c, { freq: 340, endFreq: tier === 0 ? 920 : 760, type: "sine", start: 0.05, dur, gain: 0.08, filterFreq: 4200 });
  noise(c, { start: 0.15, dur: dur * 0.7, gain: 0.035, filterFreq: 3200, band: "highpass" });
}

export function playCsatClimax(tier) {
  const c = getCtx();
  if (!c) return;
  if (tier === 0) {
    // Medical ALL 1등급: Deep sub impact + radiant major-9th fanfare + golden harp arpeggio
    tone(c, { freq: 130.81, endFreq: 55, type: "sine", start: 0, dur: 0.45, gain: 0.22, filterFreq: 350 });
    noise(c, { start: 0, dur: 0.22, gain: 0.09, filterFreq: 2400 });
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
    for (const f of chord) {
      tone(c, { freq: f, type: "triangle", start: 0.02, dur: 1.35, gain: 0.075, filterFreq: 3600 });
    }
    const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98];
    arp.forEach((f, i) => {
      tone(c, { freq: f, type: "sine", start: 0.06 + i * 0.075, dur: 0.72, gain: 0.1, filterFreq: 6800 });
    });
  } else if (tier === 1) {
    // Mystic: Ethereal violet chord + crystalline shimmer
    tone(c, { freq: 146.83, endFreq: 73.42, type: "sine", start: 0, dur: 0.35, gain: 0.18, filterFreq: 380 });
    const chord = [293.66, 369.99, 440.0, 554.37];
    for (const f of chord) {
      tone(c, { freq: f, type: "triangle", start: 0.02, dur: 1.15, gain: 0.07, filterFreq: 3400 });
    }
    const arp = [587.33, 739.99, 880.0, 1108.73, 1174.66];
    arp.forEach((f, i) => {
      tone(c, { freq: f, type: "sine", start: 0.06 + i * 0.08, dur: 0.6, gain: 0.09, filterFreq: 6200 });
    });
  } else if (tier === 2) {
    // Legendary: Golden triad fanfare
    const chord = [349.23, 440.0, 523.25, 698.46];
    chord.forEach((f, i) => {
      tone(c, { freq: f, type: "triangle", start: i * 0.06, dur: 0.85, gain: 0.085, filterFreq: 3600 });
    });
    tone(c, { freq: 1046.5, type: "sine", start: 0.24, dur: 0.55, gain: 0.09, filterFreq: 5500 });
  } else if (tier <= 4) {
    // Unique / Epic: Uplifting chime
    tone(c, { freq: 440, type: "triangle", start: 0, dur: 0.35, gain: 0.09, filterFreq: 3000 });
    tone(c, { freq: 554.37, type: "sine", start: 0.08, dur: 0.42, gain: 0.09, filterFreq: 3800 });
    tone(c, { freq: 659.25, type: "sine", start: 0.16, dur: 0.5, gain: 0.09, filterFreq: 4200 });
  } else {
    // Rare ~ Normal: Crisp stamp thump + soft chime
    tone(c, { freq: 150, endFreq: 58, type: "triangle", start: 0, dur: 0.14, gain: 0.12, filterFreq: 480 });
    noise(c, { start: 0, dur: 0.06, gain: 0.06, filterFreq: 1600 });
    tone(c, { freq: 392, type: "sine", start: 0.06, dur: 0.28, gain: 0.07, filterFreq: 2200 });
  }
}

export function playCardPop(tier) {
  const c = getCtx();
  if (!c) return;
  noise(c, { start: 0, dur: 0.035, gain: 0.035, filterFreq: 2600 });
  if (tier <= 1) {
    tone(c, { freq: 987.77, type: "sine", start: 0.01, dur: 0.34, gain: 0.09, filterFreq: 6000 });
    tone(c, { freq: 1318.5, type: "sine", start: 0.06, dur: 0.3, gain: 0.07, filterFreq: 6400 });
  } else if (tier === 2) {
    tone(c, { freq: 783.99, type: "sine", start: 0.01, dur: 0.25, gain: 0.07, filterFreq: 4800 });
  } else {
    tone(c, { freq: 520 - tier * 18, type: "triangle", start: 0.01, dur: 0.08, gain: 0.045, filterFreq: 2000 });
  }
}

export function playUpgrade() {
  const c = getCtx();
  if (!c) return;
  tone(c, { freq: 523.25, type: "triangle", start: 0, dur: 0.14, gain: 0.08, filterFreq: 3200 });
  tone(c, { freq: 783.99, type: "sine", start: 0.07, dur: 0.24, gain: 0.09, filterFreq: 4400 });
}

export function playPromote() {
  const c = getCtx();
  if (!c) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(c, { freq: f, type: "sine", start: i * 0.075, dur: 0.42, gain: 0.09, filterFreq: 5200 });
  });
}

export function playCombat(kind, strong = false) {
  const c = getCtx();
  if (!c) return;
  if (kind === "special") {
    tone(c, { freq: 180, endFreq: 55, type: "sawtooth", start: 0, dur: 0.28, gain: 0.11, filterFreq: 900 });
    tone(c, { freq: 440, endFreq: 880, type: "sine", start: 0.04, dur: 0.32, gain: 0.09, filterFreq: 4000 });
    noise(c, { start: 0, dur: 0.16, gain: 0.08, filterFreq: 2000 });
  } else if (strong) {
    tone(c, { freq: 620, endFreq: 920, type: "triangle", start: 0, dur: 0.12, gain: 0.09, filterFreq: 3600 });
    noise(c, { start: 0, dur: 0.06, gain: 0.06, filterFreq: 2400 });
  } else {
    tone(c, { freq: 260, endFreq: 140, type: "triangle", start: 0, dur: 0.07, gain: 0.06, filterFreq: 1400 });
  }
}
