'use strict';
// ---------- Music theory ----------
const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const FLAT_KEYS = new Set([1,3,5,8,10]);
const QUALS = {
  '':     [0,4,7],
  'm':    [0,3,7],
  '7':    [0,4,7,10],
  'maj7': [0,4,7,11],
  'm7':   [0,3,7,10],
  '2':    [0,4,7,2],
  'sus2': [0,2,7],
  'sus':  [0,5,7],
  '7sus': [0,5,7,10],
  'dim':  [0,3,6],
  'aug':  [0,4,8],
};
const ALIAS = { 'sus4':'sus', '2(no3)':'sus2', 'add9':'2', 'add2':'2', 'M7':'maj7', 'Maj7':'maj7', 'min':'m', 'min7':'m7',
  '7sus4':'7sus', '5':'', 'maj':'', 'm2':'m', '6':'', 'm6':'m', '9':'7', 'm9':'m7', 'maj9':'maj7', 'o':'dim', '+':'aug' };
const LETTER = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
const METERS = {
  4: { n: 8, pulses: [0, 2, 4, 6], div: 2 },   // 4/4, steps are eighths
  3: { n: 6, pulses: [0, 2, 4], div: 2 },      // 3/4
  6: { n: 6, pulses: [0, 3], div: 3 },         // 6/8, tempo counts the dotted quarter
};

const state = Object.assign({
  title: '', key: 0, beats: 4, style: 'ballad', tempo: 90, bars: null,
  pianoVol: 80, stringsVol: 55, stringsOn: true, stringsHigh: false,
  lightDelay: 0, click: true, drumsOn: true, drumsVol: 50, padOn: true, padVol: 45, countIn: true, loop: true, inKey: true, echo: true,
}, load('accompanist2', {}));
function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }
function save() { try { localStorage.setItem('accompanist2', JSON.stringify(state)); } catch {} }
let mySongs = load('accompanist2.songs', []);

const meter = () => METERS[state.beats] || METERS[4];
const pretty = s => s.replace(/b/g, '♭').replace(/#/g, '♯');
const noteName = pc => (FLAT_KEYS.has(state.key) ? FLAT : SHARP)[((pc % 12) + 12) % 12];
// Plain-text chord name (b and # as typed); pretty() makes it nice for display.
const chordText = ch => (ch.r ? 'N.C.' : noteName(state.key + ch.o) + ch.q + (ch.b != null ? '/' + noteName(state.key + ch.b) : ''));
const barText = bar => bar.ch.map(s => chordText(s) + ' .'.repeat(s.n - 1)).join(' ');

function parseChord(tok, key) {
  if (/^N\.?C\.?$/i.test(tok)) return { r: 1 };
  const m = tok.replace(/♭/g, 'b').replace(/♯/g, '#').match(/^([A-G])([b#]?)([^/]*)(?:\/([A-G])([b#]?))?$/);
  if (!m) throw new Error(`Can't read chord "${tok}"`);
  const pc = (l, a) => LETTER[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0);
  const q = m[3] in QUALS ? m[3] : ALIAS[m[3]];
  if (q == null) throw new Error(`Unknown chord type "${m[3]}" in "${tok}"`);
  const ch = { o: (pc(m[1], m[2]) - key + 24) % 12, q };
  if (m[4]) ch.b = (pc(m[4], m[5]) - key + 24) % 12;
  return ch;
}
function parseBar(text, key) {
  const ch = [];
  for (const tok of text.trim().split(/\s+/)) {
    if (tok === '.') { if (!ch.length) throw new Error('A bar cannot start with "."'); ch[ch.length - 1].n++; }
    else ch.push({ ...parseChord(tok, key), n: 1 });
  }
  return { ch };
}
function parseSong(text, key) {
  const bars = []; let label = null;
  for (let line of text.split('\n')) {
    line = line.trim();
    const lm = line.match(/^\[(.+?)\]\s*(.*)$/);
    if (lm) { label = lm[1].trim(); line = lm[2]; }
    let times = 1;
    const xm = line.match(/^(.*?)\s+x(\d+)$/i);
    if (xm) { line = xm[1]; times = Math.min(+xm[2], 16); }
    const row = line.split('|').map(s => s.trim()).filter(Boolean).map(s => parseBar(s, key));
    for (let t = 0; t < times; t++) for (const b of row) {
      const bar = { ch: b.ch.map(s => ({ ...s })) };
      if (label) { bar.label = label; label = null; }
      bars.push(bar);
    }
  }
  if (!bars.length) throw new Error('No chords found');
  if (bars.length > 400) throw new Error('Too many bars (max 400)');
  return bars;
}
function songText() {
  const lines = []; let row = [];
  const flush = () => { if (row.length) lines.push(row.join(' | ')); row = []; };
  state.bars.forEach(bar => {
    if (bar.label) { flush(); row.push(`[${bar.label}] ${barText(bar)}`); }
    else { if (row.length >= 4) flush(); row.push(barText(bar)); }
  });
  flush();
  return lines.join('\n');
}

// Chord -> concrete notes. Right hand stays in one register so voices move smoothly.
function voice(ch) {
  const iv = QUALS[ch.q], root = state.key + ch.o;
  const place = (pc, lo) => lo + (((pc - lo) % 12) + 12) % 12;
  const bass = place(ch.b != null ? state.key + ch.b : root, 36);      // C2..B2
  const rh = iv.map(i => place(root + i, 55)).sort((a, b) => a - b);    // G3..F#4
  return { bass, r: place(root, bass), rh, third: iv[1], fifth: iv[2] };
}

// Pattern for one full bar of a chord, in steps: {step, notes, dur, vel}
function pattern(style, M, v) {
  const n = M.n, ev = [], b = v.bass, r = v.r, four = n === 8;
  const add = (step, notes, dur, vel) => ev.push({ step, notes: [].concat(notes), dur, vel });
  switch (style) {
    case 'block':
      add(0, b, n, .8);
      if (four) add(4, b, 4, .6);
      M.pulses.forEach((s, i) => add(s, v.rh, n / M.pulses.length, i ? .5 : .65));
      break;
    case 'ballad': {
      const up = [b, r + v.fifth, r + 12, r + 12 + v.third, r + 12 + v.fifth, r + 12 + v.third, r + 12, r + v.fifth];
      const seq = four ? up : [up[0], up[1], up[2], up[3], up[2], up[1]];
      seq.forEach((m, i) => add(i, m, i ? 4 : n, i ? .5 : .75));
      add(0, v.rh, n, .3);
      break;
    }
    case 'pop':
      (four ? [[0, 3], [3, 3], [6, 2]] : [[0, 3], [3, 3]])
        .forEach(([s, d], i) => { add(s, b, d, i ? .6 : .8); add(s, v.rh, d, i ? .55 : .65); });
      break;
    case 'oompah': {
      const low5 = r + v.fifth - 12 >= 31 ? r + v.fifth - 12 : r + v.fifth;
      add(0, b, 2, .8);
      if (four) { add(2, v.rh, 2, .5); add(4, low5, 2, .7); add(6, v.rh, 2, .5); }
      else if (M.div === 3) { add(1, v.rh, 1, .4); add(2, v.rh, 1, .4); add(3, low5, 2, .65); add(4, v.rh, 1, .4); add(5, v.rh, 1, .4); }
      else { add(2, v.rh, 2, .5); add(4, v.rh, 2, .5); }
      break;
    }
    case 'alberti': {
      const [lo, mid, hi] = [v.rh[0], v.rh[1], v.rh[v.rh.length - 1]];
      const fig = four ? [lo, hi, mid, hi] : [lo, mid, hi];
      add(0, b, n, .75);
      for (let i = 0; i < n; i++) add(i, fig[i % fig.length], 1.2, i % fig.length ? .45 : .55);
      break;
    }
    default:
      add(0, b, n, .75); add(0, v.rh, n, .6);
  }
  return ev;
}

// A bar may hold several chords; each gets its share of the bar's pattern.
function barEvents(bar) {
  const M = meter(), tot = bar.ch.reduce((a, s) => a + s.n, 0), ev = [], pads = [];
  let pos = 0;
  for (const s of bar.ch) {
    const a = Math.round(pos * M.n / tot), z = Math.round((pos + s.n) * M.n / tot);
    pos += s.n;
    if (s.r || z <= a) continue;
    const v = voice(s);
    const pat = pattern(state.style, M, v).filter(e => e.step >= a && e.step < z);
    if (a > 0) {   // make the chord change audible even if the pattern has nothing on this step
      const here = pat.filter(e => e.step === a);
      if (!here.some(e => e.notes.includes(v.bass))) pat.push({ step: a, notes: [v.bass], dur: z - a, vel: .7 });
      if (!here.some(e => e.notes.length > 1)) pat.push({ step: a, notes: v.rh, dur: z - a, vel: .45 });
    }
    for (const e of pat) { e.dur = Math.min(e.dur, z - e.step); ev.push(e); }
    pads.push({ step: a, len: z - a, v });
  }
  return { ev, pads };
}

// ---------- Audio (recorded samples, one every 3 semitones, repitched to the notes between) ----------
let ctx, master, pianoBus, stringsBus, padBus, drumBus, reverb, session, loading = null;
const DRUMS = { kick: null, snare: null, hihat: null };
const SAMPLES = { piano: { lo: 36, hi: 84, bufs: {} }, strings: { lo: 48, hi: 90, bufs: {} }, pad: { lo: 48, hi: 84, bufs: {} } };
const LOOP_A = 1.0, LOOP_B = 2.7, LOOP_X = 0.5;   // sustained part of a strings sample, looped for long notes

function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' });
  master = ctx.createGain(); master.gain.value = .9;
  const limiter = ctx.createDynamicsCompressor();   // only catches peaks
  limiter.threshold.value = -4; limiter.knee.value = 4; limiter.ratio.value = 12; limiter.attack.value = .003; limiter.release.value = .15;
  master.connect(limiter).connect(ctx.destination);

  // Short synthetic room reverb, mostly for the strings
  const len = Math.floor(ctx.sampleRate * 1.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  reverb = ctx.createConvolver(); reverb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = .5;
  reverb.connect(wet).connect(master);

  pianoBus = ctx.createGain(); stringsBus = ctx.createGain(); drumBus = ctx.createGain();
  drumBus.connect(master);
  padBus = ctx.createGain(); padBus.connect(master);
  const padSend = ctx.createGain(); padSend.gain.value = .25; padBus.connect(padSend).connect(reverb);
  const pSend = ctx.createGain(); pSend.gain.value = .06;
  const sSend = ctx.createGain(); sSend.gain.value = .3;
  pianoBus.connect(master); pianoBus.connect(pSend).connect(reverb);
  stringsBus.connect(master); stringsBus.connect(sSend).connect(reverb);
  applyMix();
}
function applyMix() {
  if (!ctx) return;
  const t = ctx.currentTime;
  pianoBus.gain.setTargetAtTime(Math.pow(state.pianoVol / 100, 2) * 2.2, t, .03);
  drumBus.gain.setTargetAtTime(state.drumsOn ? Math.pow(state.drumsVol / 100, 2) * 1.2 : 0, t, .03);
  padBus.gain.setTargetAtTime(state.padOn ? Math.pow(state.padVol / 100, 2) * 1.5 : 0, t, .08);
  stringsBus.gain.setTargetAtTime(state.stringsOn ? Math.pow(state.stringsVol / 100, 2) * 1.5 : 0, t, .08);
}
function newSession() {
  session = { piano: ctx.createGain(), strings: ctx.createGain(), pad: ctx.createGain(), drums: ctx.createGain() };
  session.piano.connect(pianoBus); session.strings.connect(stringsBus); session.drums.connect(drumBus); session.pad.connect(padBus);
}

function loadSamples() {
  if (loading) return loading;
  const jobs = [];
  for (const [inst, S] of Object.entries(SAMPLES)) for (let m = S.lo; m <= S.hi; m += 3)
    jobs.push(fetch(`samples/${inst}/${m}.mp3`)
      .then(r => { if (!r.ok) throw new Error('missing sample'); return r.arrayBuffer(); })
      .then(b => ctx.decodeAudioData(b))
      .then(buf => { if (inst !== 'piano') makeLoop(buf); S.bufs[m] = buf; }));
  for (const name of Object.keys(DRUMS))
    jobs.push(fetch(`samples/drums/${name}.mp3`)
      .then(r => { if (!r.ok) throw new Error('missing sample'); return r.arrayBuffer(); })
      .then(b => ctx.decodeAudioData(b))
      .then(buf => { DRUMS[name] = buf; }));
  loading = Promise.all(jobs).catch(e => { loading = null; throw e; });
  return loading;
}
// Blend the end of the loop region into what precedes its start, so the loop has no seam.
function makeLoop(buf) {
  const sr = buf.sampleRate, n = Math.floor(LOOP_X * sr), a = Math.floor(LOOP_A * sr), b = Math.floor(LOOP_B * sr);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const k = i / n * Math.PI / 2;
      d[b - n + i] = d[b - n + i] * Math.cos(k) + d[a - n + i] * Math.sin(k);
    }
  }
}
function sample(inst, midi) {
  const S = SAMPLES[inst];
  const base = Math.max(S.lo, Math.min(S.hi, S.lo + 3 * Math.round((midi - S.lo) / 3)));
  return { buf: S.bufs[base], rate: Math.pow(2, (midi - base) / 12) };
}

function piano(midi, t, dur, vel) {
  const s = sample('piano', midi); if (!s.buf) return;
  const src = ctx.createBufferSource(), g = ctx.createGain(), end = t + Math.max(dur, .12);
  src.buffer = s.buf; src.playbackRate.value = s.rate;
  g.gain.setValueAtTime(vel, t);
  g.gain.setTargetAtTime(0, end, .09);              // damper on release
  src.connect(g).connect(session.piano); src.start(t); src.stop(end + .7);
}

// Drum click track: kick, snare and hi-hat keeping time under the music.
function drum(name, t, vel) {
  if (!DRUMS[name]) return;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = DRUMS[name]; g.gain.value = vel;
  src.connect(g).connect(session.drums); src.start(t);
}
function drumHits(M, step, v = 0) {
  // v = bar number within the section. Kick stays on 1 and the snare on the back beat; bars 2 and 4 of every
  // four add a little: a soft kick pickup, then a light snare lead-in to the next phrase.
  const hits = [], ph = v % 4, soft = () => .9 + Math.random() * .2;
  if (M.n === 8) {                                   // 4/4: kick on 1, snare on 3, hi-hat in eighths
    if (step === 0) hits.push(['kick', 1]);
    if (step === 4) hits.push(['snare', .7]);
    if (ph === 1 && step === 7) hits.push(['kick', .5]);
    if (ph === 3 && step === 6) hits.push(['snare', .3]);
    if (ph === 3 && step === 7) hits.push(['snare', .45]);
    if (!(ph === 3 && step === 7)) hits.push(['hihat', (step % 2 ? (ph === 2 ? .3 : .22) : .4) * soft()]);
  } else if (M.div === 3) {                          // 6/8: kick on 1, snare on 4, hi-hat in eighths
    if (step === 0) hits.push(['kick', 1]);
    if (step === 3) hits.push(['snare', .7]);
    if (ph === 1 && step === 5) hits.push(['kick', .5]);
    if (ph === 3 && step === 5) hits.push(['snare', .4]);
    else hits.push(['hihat', (step % 3 ? .22 : .4) * soft()]);
  } else {                                           // 3/4: kick on 1, hi-hat on 2 and 3
    if (step === 0) hits.push(['kick', 1]);
    else if (step === 4 && ph === 3) hits.push(['snare', .4]);
    else if (step % 2 === 0) hits.push(['hihat', .45 * soft()]);
    else if (step === 5 && ph === 1) hits.push(['hihat', .25]);
  }
  return hits;
}

// Starts a sustained strings note; the caller fades and stops it.
function stringsOn(midi, t, vel, dest, attack, inst = 'strings') {
  const s = sample(inst, midi); if (!s.buf) return null;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = s.buf; src.playbackRate.value = s.rate;
  src.loop = true; src.loopStart = LOOP_A; src.loopEnd = LOOP_B;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel * 1.8, t + attack);
  src.connect(g).connect(dest); src.start(t);
  return { src, g };
}
function strings(midi, t, dur, vel, inst = 'strings') {
  const v = stringsOn(midi, t, vel, session[inst], Math.min(inst === 'pad' ? .35 : .2, dur * .4), inst); if (!v) return;
  v.g.gain.setTargetAtTime(0, t + dur, .2);
  v.src.stop(t + dur + 1.2);
}
// Voicings change through each four-bar phrase so held chords do not sound identical bar after bar:
// strings open upward in bars 3-4, the warm pad alternates between a close and an open spacing.
function padNotes(v, n = 0) {
  const ph = n % 4, rh = ph < 2 ? v.rh : [...v.rh.slice(1), v.rh[0] + 12];
  const pad = [v.bass + 12, ...rh];
  if (ph === 3) pad.push(v.bass + 24);
  if (state.stringsHigh) pad.push(rh[rh.length - 1] + 12, rh[0] + 12);
  return pad;
}
function warmNotes(v, n = 0) {
  return (n >> 1) % 2 ? [v.bass + 12, v.rh[1] ?? v.rh[0], v.rh[0] + 12] : [v.bass + 12, ...v.rh];
}
const SWELL = [.8, .9, 1, .92];                        // gentle rise and fall across four bars

// ---------- Follow mode: hear the piano through the mic, hold strings on the chord being played ----------
let fol = null;
const TRIADS = { '': [0, 4, 7], 'm': [0, 3, 7] };

// Spectrum (dB per FFT bin) -> energy per pitch class, plus a low-register copy to find the bass note.
function chromaOf(db, hz) {
  const chroma = new Float32Array(12), bass = new Float32Array(12);
  for (let i = Math.max(2, Math.ceil(70 / hz)), n = Math.floor(2100 / hz); i < n; i++) {
    const v = db[i];
    if (v < -80 || v < db[i - 1] || v <= db[i + 1]) continue;         // spectral peaks only
    const a = db[i - 1], c = db[i + 1], f = (i + .5 * (a - c) / (a - 2 * v + c)) * hz;
    const midi = 69 + 12 * Math.log2(f / 440), near = Math.round(midi);
    if (Math.abs(midi - near) > .4) continue;
    const w = Math.pow(10, v / 40), pc = ((near % 12) + 12) % 12;      // square root of magnitude
    chroma[pc] += f < 1050 ? w : w * .5;
    if (f < 270) bass[pc] += w;
  }
  return { chroma, bass };
}
function detectChord(chroma, bass) {
  const mx = Math.max(...chroma), bx = Math.max(...bass);
  if (!(mx > 0)) return null;
  const n = Array.from(chroma, x => x / mx), bn = Array.from(bass, x => (bx > 0 ? x / bx : 0));
  const sum = n.reduce((a, x) => a + x, 0);
  const cands = state.inKey ? [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm']]
    : Array.from({ length: 24 }, (_, i) => [i % 12, i < 12 ? '' : 'm']);
  let best = null;
  for (const [o, q] of cands) {
    const r = (state.key + o) % 12, tones = TRIADS[q].map(i => (r + i) % 12);
    const inChord = tones.reduce((a, pc) => a + n[pc], 0);
    const score = inChord - .35 * (sum - inChord) + .2 * bn[r];
    if (!best || score > best.score) best = { o, q, score, tones };
  }
  if (best.score < .9) return null;
  const ch = { o: best.o, q: best.q }, bpc = bn.indexOf(Math.max(...bn));
  if (bx > 0 && bpc !== best.tones[0] && best.tones.includes(bpc) && bn[best.tones[0]] < .5) ch.b = (bpc - state.key + 12) % 12;
  return ch;
}
function followChord(ch) {
  const t = ctx.currentTime;
  for (const v of fol.voices) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, ch ? .15 : .5); v.src.stop(t + (ch ? 1.2 : 3)); }
  fol.voices = []; fol.cur = ch ? JSON.stringify(ch) : null;
  if (ch) {
    const vc = voice(ch);
    padNotes(vc).forEach((m, i) => { const v = stringsOn(m, t, i ? .8 : 1, fol.out, .3); if (v) fol.voices.push(v); });
    [vc.bass + 12, ...vc.rh].forEach(m => { const v = stringsOn(m, t, .8, fol.padOut, .4, 'pad'); if (v) fol.voices.push(v); });
  }
  $('heard').textContent = ch ? pretty(chordText(ch)) : '…';
}
function followTick() {
  const f = fol; if (!f) return;
  f.an.getFloatTimeDomainData(f.td);
  let e = 0; for (const x of f.td) e += x * x;
  if (Math.sqrt(e / f.td.length) < .004) {                 // silence: let the strings go after a few seconds
    if (++f.quiet > 30 && f.cur) followChord(null);
    return;
  }
  f.quiet = 0;
  f.an.getFloatFrequencyData(f.db);
  const { chroma, bass } = chromaOf(f.db, ctx.sampleRate / f.an.fftSize);
  for (let i = 0; i < 12; i++) { f.ema[i] = f.ema[i] * .5 + chroma[i] * .5; f.emaB[i] = f.emaB[i] * .5 + bass[i] * .5; }
  const ch = detectChord(f.ema, f.emaB); if (!ch) return;
  const id = JSON.stringify(ch);
  f.count = id === f.cand ? f.count + 1 : 1; f.cand = id;
  if (f.count >= 3 && id !== f.cur) followChord(ch);       // same answer three times running before switching
}
async function startFollow(testNode) {
  if (playing && !only) stop();
  initAudio(); ctx.resume();
  $('follow').textContent = 'Loading sounds…';
  try {
    await loadSamples();
    const f = { voices: [], cur: null, cand: null, count: 0, quiet: 0, ema: new Float32Array(12), emaB: new Float32Array(12) };
    if (testNode) f.node = testNode;
    else {
      f.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: state.echo, noiseSuppression: false, autoGainControl: false } });
      f.node = ctx.createMediaStreamSource(f.stream);
    }
    f.an = ctx.createAnalyser(); f.an.fftSize = 16384; f.an.smoothingTimeConstant = .3; f.node.connect(f.an);
    f.db = new Float32Array(f.an.frequencyBinCount); f.td = new Float32Array(2048);
    f.out = ctx.createGain(); f.out.connect(stringsBus);
    f.padOut = ctx.createGain(); f.padOut.connect(padBus);
    f.timer = setInterval(followTick, 90); fol = f;
    $('heard').textContent = '…';
  } catch (e) {
    $('heard').textContent = e.name === 'NotAllowedError' ? 'Mic blocked' : 'No mic';
    $('followMsg').textContent = micProblem(e); $('followMsg').classList.add('status');
  }
  updateFollow();
}
function stopFollow() {
  if (!fol) return;
  clearInterval(fol.timer); followChord(null);
  if (fol.stream) fol.stream.getTracks().forEach(tr => tr.stop());
  try { fol.node.disconnect(fol.an); } catch {}
  fol = null; $('heard').textContent = ''; updateFollow();
}
function updateFollow() {
  $('follow').textContent = fol ? '■ Stop listening' : '🎤 Listen and add strings';
  $('follow').classList.toggle('sel', !!fol); awake();
}

// ---------- Transport ----------
let playing = false, only = false, starting = false, startBar = 0, jumpTo = null, timer = 0, nextTime = 0, barIdx = 0, step = 0, cur = null, uiQueue = [], endAt = 0;
const stepDur = () => 60 / state.tempo / meter().div;

async function start(clickOnly = false) {
  if (starting) return;
  if (playing) stop();
  if (!clickOnly) stopFollow();
  initAudio(); ctx.resume();
  starting = true; $('play').textContent = 'Loading sounds…';
  try { await loadSamples(); }
  catch { starting = false; $('play').textContent = 'Could not load sounds — tap to retry'; return; }
  starting = false; newSession(); only = clickOnly; following = true;
  playing = true; barIdx = Math.min(startBar, state.bars.length - 1); startBar = 0; jumpTo = null; step = 0; uiQueue = []; endAt = 0;
  nextTime = ctx.currentTime + .08;
  if (state.countIn) {
    const M = meter(), gap = M.n / M.pulses.length * stepDur();
    M.pulses.forEach((_, i) => {
      uiQueue.push({ beat: i, t: nextTime + i * gap, count: true });
      if (state.drumsOn) drum('hihat', nextTime + i * gap, i ? .6 : .9);   // stick count
    });
    nextTime += M.n * stepDur();
  }
  timer = setInterval(schedule, 25); schedule();
  requestAnimationFrame(paint); updatePlay();
}

function stop() {
  playing = false; only = false; clearInterval(timer);
  if (taps) { taps = null; $('tapBtn').textContent = TAP_LABEL; $('tapBtn').classList.remove('sel'); }
  if (session) {
    const s = session, t = ctx.currentTime;
    for (const g of Object.values(s)) g.gain.setTargetAtTime(0, t, .04);
    setTimeout(() => { for (const g of Object.values(s)) g.disconnect(); }, 400);
  }
  uiQueue = []; jumpTo = null; highlight(-1); flash(-1); updatePlay();
}

let varBar = 0;
function schedule() {
  if (!playing) return;
  if (endAt) { if (ctx.currentTime >= endAt) stop(); return; }
  while (nextTime < ctx.currentTime + .2) {
    const sd = stepDur(), M = meter();
    if (step === 0) {
      if (jumpTo != null) { barIdx = jumpTo; jumpTo = null; }   // a section was tapped: go there on the bar line
      if (barIdx >= state.bars.length) {
        if (!state.loop) { endAt = nextTime + .3; return; }
        barIdx = 0;
      }
      cur = barEvents(state.bars[barIdx]);
      varBar = 0; for (let i = barIdx; i > 0 && !state.bars[i].label; i--) varBar++;   // bar number within its section
      uiQueue.push({ bar: barIdx, t: nextTime });
    }
    if (!only) {
      for (const e of cur.ev) if (e.step === step)
        for (const m of e.notes) piano(m, nextTime, e.dur * sd * .98, e.vel);
      for (const p of cur.pads) if (p.step === step) {
        const sw = SWELL[varBar % 4];
        if (state.stringsOn) padNotes(p.v, varBar).forEach((m, i) => strings(m, nextTime, p.len * sd, (i ? .8 : 1) * sw));
        if (state.padOn) warmNotes(p.v, varBar).forEach(m => strings(m, nextTime, p.len * sd, .8 * (1.9 - sw), 'pad'));
      }
    }
    if (M.pulses.includes(step)) { uiQueue.push({ beat: M.pulses.indexOf(step), t: nextTime }); gridT = nextTime; gridDur = sd * M.n / M.pulses.length; }
    if (state.drumsOn) for (const [name, vel] of drumHits(M, step, varBar)) drum(name, nextTime, vel);
    nextTime += sd;
    if (++step >= M.n) { step = 0; barIdx++; }
  }
}

// The moment in the music that is coming out of the speaker right now. Sound leaves the phone later than it
// is scheduled (more so over Bluetooth), so the lights and chart are timed to this, plus a manual trim.
function heardTime() {
  if (state.lightDelay > 0) return ctx.currentTime - state.lightDelay / 1000;   // measured or set by hand: use it as is
  const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  const t = ts && ts.contextTime > 0 ? ts.contextTime + (performance.now() - ts.performanceTime) / 1000
    : ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
  return Math.min(t, ctx.currentTime);                                           // otherwise the phone's own estimate
}
// Tap sync: the user taps along with the beat they hear. The gap between when each beat was sent and when
// they tapped is how late the sound reaches them, which is exactly what the lights must wait for.
let gridT = 0, gridDur = .5, taps = null;
const TAPS = 8, TAP_LABEL = '👆 Tap sync: tap along with the beat';
function tapSync(e) {
  const msg = t => { $('syncMsg').textContent = t; $('syncMsg').classList.add('status'); };
  if (!taps) {                                   // first press starts the drums and arms the button
    taps = [];
    state.drumsOn = true; $('drumsOn').checked = true; if (state.drumsVol < 30) { state.drumsVol = 50; $('drumsVol').value = 50; }
    if (!playing) start(true); applyMix();
    $('tapBtn').textContent = `Tap here on every beat (${TAPS} to go)`; $('tapBtn').classList.add('sel');
    msg('Listen to the drums, then tap this button exactly on each beat you hear. Ignore the lights.');
    return;
  }
  if (!playing || !gridT) return;
  const late = e && e.timeStamp ? Math.max(0, performance.now() - e.timeStamp) / 1000 : 0;
  taps.push(((ctx.currentTime - late - gridT) % gridDur + gridDur) % gridDur / gridDur);   // position within the beat, 0..1
  if (taps.length < TAPS) { $('tapBtn').textContent = `Tap here on every beat (${TAPS - taps.length} to go)`; return; }
  // Average round the circle (a tap just before a beat and one just after are close together).
  let x = 0, y = 0; for (const t of taps) { x += Math.cos(2 * Math.PI * t); y += Math.sin(2 * Math.PI * t); }
  const steady = Math.hypot(x, y) / taps.length, pos = (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1, dur = gridDur;
  taps = null; $('tapBtn').textContent = TAP_LABEL; $('tapBtn').classList.remove('sel');
  if (steady < .75) { msg('Those taps were too uneven to use. Press Tap sync and try again, tapping steadily on each beat.'); return; }
  const delay = pos > .9 ? 0 : pos * dur;        // a hair before the beat means no delay at all
  state.lightDelay = Math.max(0, Math.min(600, Math.round(delay * 100) * 10));
  $('lightDelay').value = state.lightDelay; showDelay(); save();
  msg(`Your taps were ${Math.round(delay * 1000)} ms behind the beat as sent, so Light delay is set to ${state.lightDelay} ms. The lights should now flash with the beat you hear.`);
}

// Auto sync: play test clicks, hear them on the microphone, and set Light delay from the measured gap.
// Every click has its own pitch and is only accepted if that pitch is what arrives, so an echo, a late click
// or another sound in the room cannot be mistaken for it.
const SYNC_FREQS = [1300, 1900, 2500, 3100, 3700], SYNC_GAP = .8, SYNC_BUF = 256;
const SYNC_LABEL = '🎤 Auto sync lights to sound';
function micProblem(e) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'This browser cannot use the microphone here.';
  if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'))
    return 'Microphone is blocked. Allow it in Android Settings → Apps → Chrome → Permissions → Microphone, and in Chrome → Settings → Site settings → Microphone for this site, then try again.';
  if (e && e.name === 'NotFoundError') return 'No microphone was found on this device.';
  if (e && e.name === 'NotReadableError') return 'The microphone is in use by another app. Close it and try again.';
  return 'Microphone problem: ' + (e && (e.message || e.name) || 'unknown');
}
async function autoSync(loopDelay) {
  const say = (t, btn) => { $('syncMsg').textContent = t; $('syncMsg').classList.add('status'); $('syncBtn').textContent = btn || SYNC_LABEL; };
  try { return await runSync(loopDelay, say); }
  catch (e) { $('syncBtn').disabled = false; say('Auto sync failed: ' + (e && (e.message || e.name) || 'unknown error')); return null; }
}
async function runSync(loopDelay, say) {
  if (playing) stop(); stopFollow();
  initAudio(); ctx.resume();
  say('Waiting for the microphone. If Android asks, tap Allow.', 'Waiting for microphone…');
  let stream = null, src;
  const bus = ctx.createGain(); bus.connect(master);
  try {
    if (loopDelay != null) { src = ctx.createDelay(1); src.delayTime.value = loopDelay; bus.connect(src); }   // test hook
    else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      src = ctx.createMediaStreamSource(stream);
    }
  } catch (e) { say(micProblem(e)); return null; }
  say('Playing 5 test clicks and listening. Keep the room quiet.', 'Listening…');
  $('syncBtn').disabled = true;
  const proc = ctx.createScriptProcessor(SYNC_BUF, 1, 1), mute = ctx.createGain(); mute.gain.value = 0;
  const blocks = [];
  proc.onaudioprocess = e => blocks.push([e.playbackTime, new Float32Array(e.inputBuffer.getChannelData(0))]);
  src.connect(proc).connect(mute).connect(ctx.destination);
  const t0 = ctx.currentTime + .7;
  const times = SYNC_FREQS.map((f, k) => {
    const t = t0 + k * SYNC_GAP, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.8, t + .002);
    g.gain.setValueAtTime(.8, t + .014); g.gain.linearRampToValueAtTime(0, t + .022);
    o.connect(g).connect(bus); o.start(t); o.stop(t + .03);
    return t;
  });
  await new Promise(r => setTimeout(r, (.7 + SYNC_FREQS.length * SYNC_GAP + .2) * 1000));
  proc.onaudioprocess = null; proc.disconnect(); src.disconnect(); bus.disconnect();
  if (stream) stream.getTracks().forEach(tr => tr.stop());
  $('syncBtn').disabled = false;

  // One continuous recording; a processor block is stamped one block late.
  const sr = ctx.sampleRate, begin = blocks.length ? blocks[0][0] - SYNC_BUF / sr : 0;
  const all = new Float32Array(blocks.length * SYNC_BUF);
  blocks.forEach(([, d], i) => all.set(d, i * SYNC_BUF));
  const LEN = 128, HOP = 32;
  const level = (off, f) => {                       // strength of pitch f in a 128-sample slice (Goertzel)
    const c = 2 * Math.cos(2 * Math.PI * f / sr); let s1 = 0, s2 = 0;
    for (let i = 0; i < LEN; i++) { const s0 = all[off + i] + c * s1 - s2; s2 = s1; s1 = s0; }
    return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)) / LEN;
  };
  const quietEnd = Math.floor((t0 - .05 - begin) * sr), delays = [];
  SYNC_FREQS.forEach((f, k) => {
    let noise = 1e-5;                               // this pitch's level in the room before any click
    for (let o = 0; o + LEN < quietEnd; o += LEN) noise = Math.max(noise, level(o, f));
    const i0 = Math.max(0, Math.round((times[k] - begin) * sr)), i1 = Math.min(all.length - LEN, i0 + Math.floor((SYNC_GAP - .1) * sr));
    let peak = 0, at = -1;
    for (let o = i0; o < i1; o += HOP) { const v = level(o, f); if (v > peak) { peak = v; at = o; } }
    if (at < 0 || peak < noise * 4) return;
    if (SYNC_FREQS.some(g => g !== f && level(at, g) > peak * .5)) return;   // not a clean tone of this pitch
    for (let o = i0; o < i1; o += HOP) if (level(o, f) >= peak * .5) { delays.push((o + LEN / 2 - i0) / sr); break; }
  });
  delays.sort((a, b) => a - b);
  if (delays.length < 3 || delays[delays.length - 1] - delays[0] > .06) {
    say(`Only heard ${delays.length} of ${SYNC_FREQS.length} clicks clearly. If you could not hear them yourself, turn the media volume up. Then try again in a quiet room.`); return null;
  }
  const heard = delays[delays.length >> 1];
  // The measurement includes the microphone's own delay (roughly 30 ms on a phone); the rest is the speaker's.
  const out = Math.max(0, heard - (loopDelay != null ? 0 : .03));
  state.lightDelay = Math.max(10, Math.min(600, Math.round(out * 100) * 10));
  $('lightDelay').value = state.lightDelay; showDelay(); save();
  say(`Heard ${delays.length} of ${SYNC_FREQS.length} clicks. Measured ${state.lightDelay} ms and set Light delay to that. This includes the microphone's own delay, so if the lights now look late, use Tap sync instead.`);
  return { heard, delays, lightDelay: state.lightDelay };
}
function paint() {
  if (!playing) return;
  const now = heardTime();
  while (uiQueue.length && uiQueue[0].t <= now) {
    const c = uiQueue.shift();
    if (c.beat != null) flash(c.beat, c.count); else highlight(c.bar);
  }
  requestAnimationFrame(paint);
}

// ---------- UI ----------
const $ = id => document.getElementById(id);
let editing = -1;

// Song structure: the labelled sections, shown as a strip of buttons above Play.
function sections() {
  const out = [];
  state.bars.forEach((b, i) => { if (b.label || !i) out.push({ label: b.label || 'Start', start: i }); });
  return out;
}
function renderSections() {
  const box = $('sections'); box.textContent = '';
  const secs = sections(); box.hidden = secs.length < 2;
  secs.forEach(sec => {
    const b = document.createElement('button');
    b.className = 'sec'; b.textContent = sec.label; b.dataset.start = sec.start;
    b.onclick = () => {
      lastTouch = 0; following = true;            // a section tap should let the chart follow again at once
      if (playing) jumpTo = sec.start;            // playing: switch at the end of the current bar
      else {                                      // stopped: Play will start from here
        startBar = sec.start;
        const el = document.querySelector(`.bar[data-i="${sec.start}"]`);
        if (el) (el.previousElementSibling || el).scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
      markSections();
    };
    box.append(b);
  });
  markSections();
}
let nowBar = -1;
function markSections() {
  const box = $('sections'), next = playing ? jumpTo : startBar;
  let cur = null;
  for (const b of box.children) {
    const st = +b.dataset.start;
    if (playing && st <= nowBar) cur = b;
    b.className = 'sec' + (st === next && (playing ? jumpTo != null : true) ? ' next' : '');
  }
  if (cur) { cur.classList.add('sel'); box.scrollTo({ left: cur.offsetLeft - (box.clientWidth - cur.offsetWidth) / 2, behavior: 'smooth' }); }
}
function highlight(i) {
  nowBar = i; markSections();
  document.querySelectorAll('.bar.now').forEach(el => el.classList.remove('now'));
  const el = document.querySelector(`.bar[data-i="${i}"]`);
  if (!el) return;
  el.classList.add('now');
  // Follow the chart only while the user is with it. Once they scroll away (to the Mix sliders, say) leave the
  // page alone until they come back to the current bar, tap a section, or start playing again.
  const r = el.getBoundingClientRect(), onScreen = r.bottom > 80 && r.top < innerHeight - 180;
  if (onScreen) following = true;
  if (following && !busy()) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
let following = true, touching = false;
addEventListener('touchstart', () => { touching = true; }, { passive: true });
for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, e => { touching = e.touches.length > 0; }, { passive: true });
for (const ev of ['touchmove', 'wheel']) addEventListener(ev, () => { following = false; }, { passive: true });
// True while the user is editing or has just touched the screen: never move the page under them then.
let lastTouch = 0;
const busy = () => touching || !$('sheet').hidden || !$('textSheet').hidden || Date.now() - lastTouch < 2500 ||
  ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement && document.activeElement.tagName);
for (const ev of ['touchstart', 'touchmove', 'wheel', 'mousedown']) addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true });

// Silent tempo guide: a bar of big numbered beat lights fixed to the top of the screen, a flash round the
// screen edge on every beat, and a huge number in the middle during the count-in.
function renderBeats() {
  const box = $('guide'); box.textContent = ''; box.hidden = !state.click;
  meter().pulses.forEach((_, i) => { const d = document.createElement('span'); d.textContent = i + 1; box.append(d); });
}
function flash(i, counting) {
  const dots = $('guide').children, big = $('count'), edge = $('pulse');
  for (let k = 0; k < dots.length; k++) dots[k].className = k === i ? (counting ? 'on cin' : k === 0 ? 'on one' : 'on') : '';
  big.hidden = !(counting && i >= 0);
  if (counting && i >= 0) { big.textContent = i + 1; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); }
  if (i >= 0 && state.click) {
    edge.className = 'pulse ' + (counting ? 'cin' : i === 0 ? 'one' : '');
    void edge.offsetWidth; edge.classList.add('go');
  }
}
// Click track on its own: the chart, tempo lights and drums run as usual, but no piano, strings or pad
// are played, so you play the song yourself.
const startGuide = () => start(true);
const stopGuide = () => { if (playing && only) stop(); };
// Keep the screen on while anything is running.
let lock = null;
async function awake() {
  const want = playing || !!fol;
  try {
    if (want && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    else if (!want && lock) { const l = lock; lock = null; await l.release(); }
  } catch {}
}
function updatePlay() {
  const song = playing && !only;
  $('play').textContent = song ? '■ Stop' : '▶ Play';
  $('play').classList.toggle('on', song);
  $('guideBtn').textContent = playing && only ? '■ Stop click track' : '◐ Click track only (I play)';
  $('guideBtn').classList.toggle('sel', playing && only); awake();
}
function chip(text, sel, fn) {
  const b = document.createElement('button');
  b.className = 'chip' + (sel ? ' sel' : ''); b.textContent = text; b.onclick = fn;
  return b;
}
function renderBars() {
  const box = $('bars'), y = window.scrollY; box.style.minHeight = box.offsetHeight + 'px'; box.textContent = '';
  $('songTitle').textContent = state.title || 'Progression';
  state.bars.forEach((bar, i) => {
    if (bar.label) {
      const h = document.createElement('div');
      h.className = 'section'; h.textContent = bar.label; box.append(h);
    }
    const b = document.createElement('button'), txt = pretty(bar.ch.map(chordText).join(' '));
    b.className = 'bar' + (txt.length > 9 ? ' tiny' : txt.length > 4 ? ' small' : ''); b.dataset.i = i;
    const num = document.createElement('i'); num.textContent = i + 1;
    b.append(num, txt);
    b.onclick = () => openSheet(i);
    box.append(b);
  });
  if (state.bars.length < 400) {
    const a = document.createElement('button');
    a.className = 'bar add'; a.textContent = '+'; a.setAttribute('aria-label', 'Add bar');
    a.onclick = () => { const l = state.bars[state.bars.length - 1]; state.bars.push({ ch: l.ch.map(s => ({ ...s })) }); save(); renderBars(); };
    box.append(a);
  }
  box.style.minHeight = ''; if (window.scrollY !== y) window.scrollTo(0, y);
  if (startBar >= state.bars.length) startBar = 0;
  renderSections();
}
function renderSongList() {
  const sel = $('preset'); sel.textContent = '';
  sel.add(new Option('Load song…', ''));
  const group = (name, list, tag) => {
    if (!list.length) return;
    const g = document.createElement('optgroup'); g.label = name;
    list.forEach((s, i) => g.append(new Option(s.title, tag + i)));
    sel.append(g);
  };
  group('My songs', mySongs, 'm'); group('Setlist', SETLIST, 's'); group('Patterns', PATTERNS, 'p');
}
function loadSong(s, isPattern) {
  if (playing) stop();
  startBar = 0;
  if (isPattern) { state.bars = parseSong(s.text, 0); state.title = ''; }
  else {
    for (const k of ['title', 'key', 'tempo', 'beats']) state[k] = s[k];
    if (s.style) state.style = s.style;
    state.loop = false;
    state.bars = parseSong(s.text, s.key);
  }
  syncControls(); save(); renderBars(); window.scrollTo(0, 0);
}
function syncControls() {
  $('key').value = state.key; $('beats').value = state.beats; $('style').value = state.style;
  $('loop').checked = state.loop; showTempo(); renderBeats();
}

// Bar sheet
function setBar(bar) {
  const old = state.bars[editing];
  if (old.label) bar.label = old.label;
  state.bars[editing] = bar; save(); renderBars(); renderSheet();
  const first = bar.ch.find(s => !s.r);
  if (!playing && first) audition(first);
}
async function audition(ch) {
  initAudio(); ctx.resume();
  try { await loadSamples(); } catch { return; }
  if (!session || !playing) newSession();
  const v = voice(ch), t = ctx.currentTime + .03;
  [v.bass, ...v.rh].forEach(m => piano(m, t, 1.2, .6));
}
function renderSheet() {
  const bar = state.bars[editing], ch = bar.ch[0], single = bar.ch.length === 1;
  $('sheetTitle').textContent = `Bar ${editing + 1}`;
  if (document.activeElement !== $('barText')) $('barText').value = barText(bar);
  $('barText').classList.remove('bad');
  const d = $('diatonic'), r = $('roots'), q = $('quals');
  d.textContent = r.textContent = q.textContent = '';
  const one = c => setBar({ ch: [{ ...c, n: 1 }] });
  [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm']].forEach(([o, ql]) =>
    d.append(chip(pretty(noteName(state.key + o) + ql), single && ch.o === o && ch.q === ql && ch.b == null, () => one({ o, q: ql }))));
  for (let o = 0; o < 12; o++)
    r.append(chip(pretty(noteName(state.key + o)), single && ch.o === o, () => one({ o, q: ch.q || '' })));
  Object.keys(QUALS).forEach(k => q.append(chip(k || 'maj', single && !ch.r && ch.q === k, () => one({ o: ch.o || 0, q: k }))));
  q.append(chip('N.C.', single && !!ch.r, () => one({ r: 1 })));
  if (document.activeElement !== $('secName')) $('secName').value = bar.label || '';
  $('delBar').hidden = state.bars.length < 2;
}
function openSheet(i) { editing = i; renderSheet(); $('sheet').hidden = false; }

// Whole-song text sheet
function openText() {
  $('txtTitle').value = state.title; $('txtBody').value = songText(); $('txtErr').textContent = '';
  $('txtDelete').hidden = !mySongs.some(s => s.title === state.title);
  $('textSheet').hidden = false;
}
function applyText(andSave) {
  let bars;
  try { bars = parseSong($('txtBody').value, state.key); }
  catch (e) { $('txtErr').textContent = e.message; return; }
  const title = $('txtTitle').value.trim();
  if (andSave && !title) { $('txtErr').textContent = 'Give the song a title to save it'; return; }
  if (playing) stop();
  state.bars = bars; state.title = title; save(); renderBars();
  if (andSave) {
    const song = { title, key: state.key, tempo: state.tempo, beats: state.beats, style: state.style, text: songText() };
    mySongs = mySongs.filter(s => s.title !== title).concat(song).sort((a, b) => a.title.localeCompare(b.title));
    localStorage.setItem('accompanist2.songs', JSON.stringify(mySongs)); renderSongList();
  }
  $('textSheet').hidden = true;
}

function bind(id, key, after) {
  const el = $(id), isCheck = el.type === 'checkbox';
  if (isCheck) el.checked = state[key]; else el.value = state[key];
  el.addEventListener(isCheck || el.tagName === 'SELECT' ? 'change' : 'input', () => {
    state[key] = isCheck ? el.checked : (isNaN(+el.value) ? el.value : +el.value);
    save(); if (after) after();
  });
}

if (!Array.isArray(state.bars) || !state.bars.length || !state.bars.every(b => Array.isArray(b.ch))) state.bars = parseSong(PATTERNS[0].text, 0);
for (let k = 0; k < 12; k++) $('key').add(new Option(pretty((FLAT_KEYS.has(k) ? FLAT : SHARP)[k]), k));
const showTempo = () => { $('tempoVal').textContent = state.tempo; $('tempo').value = state.tempo; };
bind('key', 'key', renderBars);
bind('beats', 'beats', renderBeats);
bind('style', 'style');
bind('tempo', 'tempo', showTempo);
bind('pianoVol', 'pianoVol', applyMix);
bind('stringsVol', 'stringsVol', applyMix);
bind('stringsOn', 'stringsOn', applyMix);
bind('stringsHigh', 'stringsHigh');
bind('padOn', 'padOn', applyMix);
bind('padVol', 'padVol', applyMix);
bind('drumsOn', 'drumsOn', applyMix);
bind('drumsVol', 'drumsVol', applyMix);
bind('click', 'click', renderBeats);
const showDelay = () => { $('delayVal').textContent = state.lightDelay ? state.lightDelay + ' ms' : 'auto'; };
bind('lightDelay', 'lightDelay', showDelay); showDelay();
$('syncBtn').onclick = () => autoSync();
$('tapBtn').onpointerdown = e => tapSync(e);
bind('countIn', 'countIn');
bind('loop', 'loop');
bind('inKey', 'inKey');
bind('echo', 'echo');
$('guideBtn').onclick = () => (playing && only ? stop() : startGuide());
$('follow').onclick = () => (fol ? stopFollow() : startFollow());
const nudge = d => { state.tempo = Math.max(40, Math.min(200, state.tempo + d)); save(); showTempo(); };
$('tempoDown').onclick = () => nudge(-2);
$('tempoUp').onclick = () => nudge(2);
$('preset').onchange = e => {
  const v = e.target.value; e.target.value = '';
  if (!v) return;
  const list = { m: mySongs, s: SETLIST, p: PATTERNS }[v[0]];
  loadSong(list[+v.slice(1)], v[0] === 'p');
};
$('play').onclick = () => {
  if (playing && !only) return stop();
  if (playing) startBar = Math.max(0, nowBar);   // taking over from click-only: carry on from the same bar
  start();
};
$('playFrom').onclick = () => { $('sheet').hidden = true; if (playing) stop(); startBar = editing; start(); };
$('barText').oninput = e => {
  try { setBar(parseBar(e.target.value, state.key)); } catch { e.target.classList.add('bad'); }
};
$('secName').oninput = e => {
  const v = e.target.value.trim();
  if (v) state.bars[editing].label = v; else delete state.bars[editing].label;
  save(); renderBars();
};
$('insBar').onclick = () => {
  state.bars.splice(editing + 1, 0, { ch: state.bars[editing].ch.map(s => ({ ...s })) });
  save(); renderBars(); renderSheet();
};
$('delBar').onclick = () => {
  const [gone] = state.bars.splice(editing, 1);
  if (gone.label && state.bars[editing] && !state.bars[editing].label) state.bars[editing].label = gone.label;
  $('sheet').hidden = true; save(); renderBars();
};
$('sheetDone').onclick = () => { $('sheet').hidden = true; };
$('sheet').onclick = e => { if (e.target === $('sheet')) $('sheet').hidden = true; };
$('editText').onclick = openText;
$('txtApply').onclick = () => applyText(false);
$('txtSave').onclick = () => applyText(true);
$('txtCancel').onclick = () => { $('textSheet').hidden = true; };
$('txtDelete').onclick = () => {
  mySongs = mySongs.filter(s => s.title !== state.title);
  localStorage.setItem('accompanist2.songs', JSON.stringify(mySongs)); renderSongList();
  $('textSheet').hidden = true;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (playing) stop(); stopFollow(); } });
syncControls(); renderSongList(); renderBars();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
