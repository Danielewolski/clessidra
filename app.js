'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const KEY = 'clessidra.v2';  // nome storico: non cambiarlo, o si perdono gli allenamenti salvati
const R = 170, C = 2 * Math.PI * R;

// Fasi: colore di sfondo e colore del testo sopra
const PH = {
  prep: { label: 'Preparati', color: '#3DE0FF', ink: '#07070A' },
  work: { label: 'Lavoro', color: '#C6FF3D', ink: '#07070A' },
  rest: { label: 'Riposo', color: '#FF3D9A', ink: '#07070A' },
  cycleRest: { label: 'Riposo ciclo', color: '#FF8A1F', ink: '#07070A' },
  cool: { label: 'Rinfrescati', color: '#15151C', ink: '#FFFFFF', bar: '#5A5A6A' },
};

// Campi dell'editor (tempi in secondi)
const FIELDS = [
  { k: 'prep', label: 'Preparati', hint: 'prima di iniziare', ph: 'prep', time: true, min: 0 },
  { k: 'work', label: 'Lavoro', ph: 'work', time: true, min: 1 },
  { k: 'rest', label: 'Riposo', ph: 'rest', time: true, min: 0 },
  { k: 'rounds', label: 'Round', hint: 'lavoro + riposo', time: false, min: 1 },
  { k: 'cycles', label: 'Cicli', hint: 'ripetizioni dei round', time: false, min: 1, tabata: true },
  { k: 'cycleRest', label: 'Riposo tra cicli', ph: 'cycleRest', time: true, min: 0, tabata: true },
  { k: 'cool', label: 'Rinfrescati', hint: 'alla fine di tutto', ph: 'cool', time: true, min: 0 },
];
const DEFAULTS = {
  round: { type: 'round', name: '', prep: 10, work: 180, rest: 60, rounds: 5, cycles: 1, cycleRest: 0, cool: 60 },
  tabata: { type: 'tabata', name: '', prep: 10, work: 20, rest: 10, rounds: 8, cycles: 2, cycleRest: 60, cool: 60 },
};

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.6v12.8a1.1 1.1 0 0 0 1.7.94l10-6.4a1.1 1.1 0 0 0 0-1.88l-10-6.4A1.1 1.1 0 0 0 8 5.6z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.4" height="14" rx="1.4" fill="currentColor"/><rect x="13.6" y="5" width="4.4" height="14" rx="1.4" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/></svg>',
};

const S = { presets: [], mine: [], ses: null, watch: { startAt: 0, elapsed: 0, running: false, laps: [] } };

/* ---------- utilità ---------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad = n => String(n).padStart(2, '0');
function hms(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
const fmt = ms => hms(Math.max(0, Math.ceil(ms / 1000)));
const big = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? hms(s) : mss(s); };  // 0:13, 12:30
const mss = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;              // 0:20, 3:00
const short = s => s < 60 ? `${s}s` : s % 60 ? mss(s) : `${s / 60} min`;  // 20s, 1:30, 3 min
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- allenamenti ---------- */
function toSecs(v) {
  if (typeof v === 'number') return Math.max(0, Math.round(v));
  if (typeof v === 'string' && v.trim()) {
    const parts = v.split(':').map(Number);
    if (parts.some(isNaN)) return 0;
    return parts.reduce((a, b) => a * 60 + b, 0);
  }
  return 0;
}
const toCount = v => clamp(Math.round(+v) || 1, 1, 99);
// Round infiniti: rounds = 0. Nel JSON: "round": "infinito" (oppure "∞" o 0)
const INF_ROUNDS = 999;  // in pratica: va avanti finché non premi ✕
const isInf = w => w.rounds === 0;
const toRounds = v => (v === 0 || v === '0' || /^(∞|inf)/i.test(String(v))) ? 0 : toCount(v);
function normalize(p) {
  const type = /tabata/i.test(p.tipo || p.type || '') ? 'tabata' : 'round';
  const tab = type === 'tabata';
  return {
    type,
    name: String(p.nome || p.name || (tab ? 'Tabata' : 'Round')).slice(0, 28),
    prep: toSecs(p.preparati ?? p.prep ?? 10),
    work: Math.max(1, toSecs(p.lavoro ?? p.work ?? 20)),
    rest: toSecs(p.riposo ?? p.rest ?? 0),
    rounds: toRounds(p.round ?? p.rounds ?? 1),
    cycles: tab ? toCount(p.cicli ?? p.cycles ?? 1) : 1,
    cycleRest: tab ? toSecs(p.riposoCicli ?? p.cycleRest ?? 0) : 0,
    cool: toSecs(p.rinfrescati ?? p.cool ?? 0),
  };
}
// Sequenza delle fasi. Un round = lavoro + riposo. Le fasi da 0 secondi vengono saltate.
function buildPhases(w, preview = false) {
  const P = [];
  const add = (kind, s, extra = {}) => { if (s > 0) P.push({ kind, dur: s * 1000, ...extra }); };
  const inf = isInf(w);
  const cycles = w.type === 'tabata' && !inf ? w.cycles : 1;
  const rounds = inf ? (preview ? 6 : INF_ROUNDS) : w.rounds;
  add('prep', w.prep);
  for (let c = 1; c <= cycles; c++) {
    for (let r = 1; r <= rounds; r++) {
      add('work', w.work, { round: r, cycle: c });
      add('rest', w.rest, { round: r, cycle: c });
    }
    if (c < cycles) add('cycleRest', w.cycleRest, { cycle: c });
  }
  if (!inf) add('cool', w.cool);
  return P;
}
const totalSecs = w => buildPhases(w).reduce((a, p) => a + p.dur, 0) / 1000;
const totalText = w => isInf(w) ? '∞' : hms(totalSecs(w));
function summary(w) {
  let s = `<b>${short(w.work)}</b> lavoro · <b>${short(w.rest)}</b> riposo · <b>${isInf(w) ? '∞' : w.rounds}</b> round`;
  if (w.type === 'tabata' && !isInf(w)) s += ` · <b>${w.cycles}</b> ${w.cycles === 1 ? 'ciclo' : 'cicli'}`;
  return s;
}
function phaseBar(box, w) {
  box.replaceChildren(...buildPhases(w, true).map(p => {
    const i = el('i'); i.style.flexGrow = p.dur; i.style.setProperty('--c', PH[p.kind].bar || PH[p.kind].color); return i;
  }));
}

/* ---------- salvataggio locale ---------- */
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}');
    S.mine = Array.isArray(d.mine) ? d.mine.map(normalize) : [];
    if (d.ses && d.ses.w) S.ses = d.ses;
    if (d.watch && Array.isArray(d.watch.laps)) S.watch = d.watch;
  } catch { }
}
function save() {
  try {
    const ses = S.ses ? { w: S.ses.w, startAt: S.ses.startAt, elapsed: S.ses.elapsed, status: S.ses.status } : null;
    localStorage.setItem(KEY, JSON.stringify({ mine: S.mine, ses, watch: S.watch }));
  } catch { }
}

/* ---------- suono ---------- */
// Tre stili, tutti sintetizzati al momento (nessun file audio):
//  beep     = bip digitali secchi, come i timer da palestra
//  bell     = campana da boxe (din-din-din a inizio round)
//  whistle  = fischietto da arbitro
const STYLES = {
  beep: { name: 'Beep palestra', ic: '📟', desc: 'Bip secchi e decisi, come i timer da parete' },
  bell: { name: 'Campana boxe', ic: '🥊', desc: 'Din-din-din a inizio round, din a fine round' },
  whistle: { name: 'Fischietto', ic: '📣', desc: 'Fischio lungo per il lavoro, due brevi per il riposo' },
};
const Sound = {
  ctx: null, out: null, noise: null,
  style: 'beep', voice: false,
  loadPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(KEY + '.sound') || '{}');
      if (STYLES[p.style]) this.style = p.style;
      this.voice = !!p.voice;
    } catch { }
  },
  savePrefs() { try { localStorage.setItem(KEY + '.sound', JSON.stringify({ style: this.style, voice: this.voice })); } catch { } },
  unlock() {
    // "playback" = suona anche con l'iPhone in modalità silenziosa (Safari 17+)
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.15;
      this.out = c.createGain(); this.out.gain.value = 0.9;
      this.out.connect(comp); comp.connect(c.destination);
      // rumore bianco riutilizzabile (colpo del martelletto, soffio del fischietto)
      const len = c.sampleRate * 1.5, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    const b = this.ctx.createBuffer(1, 1, 22050), src = this.ctx.createBufferSource();
    src.buffer = b; src.connect(this.ctx.destination); src.start(0);
    if (!this.spoke && 'speechSynthesis' in window) {  // sblocca anche la voce
      this.spoke = true;
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { }
    }
  },
  ok() { return !!this.ctx && this.ctx.state === 'running'; },

  /* --- mattoncini --- */
  env(g, t, vol, dur, a = 0.004, r = 0.02) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, dur - r));
    g.gain.linearRampToValueAtTime(0, t + dur);
  },
  // Bip digitale: onda quadra filtrata + sinusoide, attacco e stacco netti
  beep(t, f, dur, vol = 0.55) {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3800; lp.Q.value = 0.5;
    const sq = c.createOscillator(), si = c.createOscillator(), mix = c.createGain();
    sq.type = 'square'; si.type = 'sine'; sq.frequency.value = si.frequency.value = f;
    mix.gain.value = 0.35;
    sq.connect(mix); mix.connect(lp); si.connect(lp); lp.connect(g); g.connect(this.out);
    this.env(g, t, vol, dur);
    sq.start(t); si.start(t); sq.stop(t + dur + 0.02); si.stop(t + dur + 0.02);
  },
  noiseBurst(t, dur, freq, q, vol) {
    const c = this.ctx, src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.out);
    src.start(t, Math.random()); src.stop(t + dur + 0.02);
  },
  // Campana da boxe: parziali inarmonici di una campana di metallo + colpo del martelletto
  strike(t, vol = 0.5, f0 = 587) {
    const c = this.ctx;
    const partials = [[1, 1, 2.6], [1.004, .5, 2.6], [2.76, .55, 1.6], [5.40, .35, 1.0], [8.93, .22, .6], [13.34, .14, .35]];
    partials.forEach(([m, a, decay]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f0 * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * a, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g); g.connect(this.out);
      o.start(t); o.stop(t + decay + 0.05);
    });
    this.noiseBurst(t, 0.035, 3200, 0.9, vol * 0.5);
  },
  // Fischietto: tono acuto con il "trillo" della pallina + soffio
  whistle(t, dur, vol = 0.45) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    const lfo = c.createOscillator(), depth = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(2550, t); o.frequency.linearRampToValueAtTime(2900, t + 0.04);
    lfo.frequency.value = 28; depth.gain.value = 130;
    lfo.connect(depth); depth.connect(o.frequency);
    o.connect(g); g.connect(this.out);
    this.env(g, t, vol, dur, 0.025, 0.05);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    // soffio
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain();
    src.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.value = 2900; bp.Q.value = 6;
    src.connect(bp); bp.connect(ng); ng.connect(this.out);
    this.env(ng, t, vol * 0.5, dur, 0.02, 0.05);
    src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.05);
  },

  /* --- suoni per evento, per ogni stile --- */
  cues: {
    beep: {
      tick(S, t) { S.beep(t, 1000, 0.11); },
      work(S, t) { S.beep(t, 1500, 0.75, 0.6); },
      rest(S, t) { S.beep(t, 750, 0.22); S.beep(t + 0.3, 750, 0.22); },
      cool(S, t) { S.beep(t, 750, 0.5); },
      finish(S, t) { [0, .55, 1.1].forEach(d => S.beep(t + d, 1500, 0.4, 0.6)); S.beep(t + 1.65, 1500, 1.0, 0.6); },
    },
    bell: {
      tick(S, t) { S.noiseBurst(t, 0.06, 1700, 2.5, 1.6); S.beep(t, 1000, 0.07, 0.45); },
      work(S, t) { [0, .3, .6].forEach(d => S.strike(t + d)); },
      rest(S, t) { S.strike(t, 0.55); },
      cool(S, t) { S.strike(t, 0.5); S.strike(t + 0.9, 0.42); },
      finish(S, t) { for (let i = 0; i < 8; i++) S.strike(t + i * 0.24, 0.42); },
    },
    whistle: {
      tick(S, t) { S.beep(t, 1000, 0.1, 0.45); },
      work(S, t) { S.whistle(t, 0.8); },
      rest(S, t) { S.whistle(t, 0.18); S.whistle(t + 0.3, 0.18); },
      cool(S, t) { S.whistle(t, 0.4); },
      finish(S, t) { S.whistle(t, 0.2); S.whistle(t + 0.32, 0.2); S.whistle(t + 0.64, 1.0); },
    },
  },
  cue(name, style = this.style) {
    if (!this.ok()) return;
    this.cues[style][name](this, this.ctx.currentTime + 0.02);
  },
  say(text) {
    if (!this.voice || !('speechSynthesis' in window)) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'it-IT'; u.rate = 1.05; u.volume = 1;
      const v = speechSynthesis.getVoices().find(v => /^it/i.test(v.lang));
      if (v) u.voice = v;
      setTimeout(() => speechSynthesis.speak(u), 350);  // dopo il segnale, non sopra
    } catch { }
  },
};

/* ---------- schermo sempre acceso ---------- */
const Wake = {
  s: null, pending: false,
  async sync() {
    if (!('wakeLock' in navigator) || this.pending) return;
    const need = (!!S.ses && S.ses.status === 'running') || S.watch.running;
    if (need && !this.s && document.visibilityState === 'visible') {
      this.pending = true;
      try {
        this.s = await navigator.wakeLock.request('screen');
        this.s.addEventListener('release', () => { this.s = null; });
      } catch { }
      this.pending = false;
    } else if (!need && this.s) {
      const s = this.s; this.s = null;
      try { await s.release(); } catch { }
    }
  },
};

/* ---------- sessione ---------- */
// Il tempo si calcola sempre da timestamp: resta preciso anche se iOS sospende la pagina.
function prepSession(ses) {
  ses.phases = buildPhases(ses.w);
  ses.cum = [0];
  ses.phases.forEach(p => ses.cum.push(ses.cum[ses.cum.length - 1] + p.dur));
  ses.total = ses.cum[ses.cum.length - 1];
  return ses;
}
const elapsed = (now = Date.now()) => S.ses.status === 'running' ? now - S.ses.startAt : S.ses.elapsed;
function locate(e) {
  const cum = S.ses.cum;
  for (let i = 0; i < S.ses.phases.length; i++) if (e < cum[i + 1]) return i;
  return -1;
}
function startSession(w, x, y) {
  try { localStorage.setItem(KEY + '.last', JSON.stringify(w)); } catch { }
  S.ses = prepSession({ w: { ...w }, startAt: Date.now(), elapsed: 0, status: 'running' });
  save(); Wake.sync();
  openRun(x, y);
}
function seek(target) {
  const ses = S.ses, now = Date.now();
  target = clamp(target, 0, ses.total);
  if (ses.status === 'running') ses.startAt = now - target; else ses.elapsed = target;
  RUN.lastBlip = null;
  save();
}
function togglePause() {
  const ses = S.ses, now = Date.now();
  if (ses.status === 'running') { ses.elapsed = now - ses.startAt; ses.status = 'paused'; }
  else if (ses.status === 'paused') { ses.startAt = now - ses.elapsed; ses.status = 'running'; }
  save(); Wake.sync();
}
function finishSession() {
  S.ses.status = 'done'; S.ses.elapsed = S.ses.total;
  save(); Wake.sync();
  Sound.cue('finish');
  Sound.say('Allenamento completato');
  setTimeout(burst, 80);
  setTimeout(burst, 1400);
}

/* ---------- schermata allenamento ---------- */
const RUN = { el: $('#run'), closing: null, idx: null, lastBlip: null, status: null, digits: $('#rDigits'), pillMode: '' };
const theme = c => { document.querySelector('meta[name="theme-color"]').content = c; };

function setDigits(box, str) {
  if (box._s === str) return;
  const prev = box._s || '';
  if (prev.length !== str.length) {
    box.replaceChildren();
    for (const ch of str) {
      const slot = el('span', 'd' + (ch === ':' || ch === '.' ? ' c' : ''));
      const inner = el('span'); inner.textContent = ch;
      slot.appendChild(inner); box.appendChild(slot);
    }
  } else {
    [...str].forEach((ch, i) => {
      if (prev[i] === ch) return;
      const slot = box.children[i];
      slot.querySelectorAll('.out').forEach(n => n.remove());
      const old = slot.lastElementChild;
      if (old) { old.className = 'out'; setTimeout(() => old.remove(), 320); }
      const n = el('span', 'in'); n.textContent = ch;
      slot.appendChild(n);
    });
  }
  box._s = str;
  fitDigits(box);
}
// Cifre più grandi possibile nello spazio libero (Anton: cifra = .5em, due punti = .24em)
function fitDigits(box, force) {
  const stage = box.closest('.r-stage');
  if (!stage || !box._s) return;
  const W = stage.clientWidth, H = stage.clientHeight - (box.nextElementSibling ? 50 : 0);
  const key = box._s.length + ':' + W + 'x' + H;
  if (!force && box._fit === key) return;
  const em = [...box._s].reduce((a, ch) => a + (ch === ':' || ch === '.' ? .24 : .5), 0);
  box.style.fontSize = Math.max(40, Math.min(W * .98 / em, H / .84)) + 'px';
  box._fit = key;
}
addEventListener('resize', () => $$('.digits').forEach(d => fitDigits(d, true)));

// Tempo della fase: sotto il minuto solo i secondi ("09"), come sul display di una palestra
const runTime = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s < 60 ? pad(s) : s >= 3600 ? hms(s) : mss(s); };

function reveal(node, x, y, open) {
  const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  return node.animate(
    [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${rad}px at ${x}px ${y}px)` }],
    { duration: open ? 700 : 480, easing: 'cubic-bezier(.75,0,.2,1)', direction: open ? 'normal' : 'reverse', fill: open ? 'none' : 'forwards' },
  );
}

// Nuovo colore che si espande a cerchio dal centro delle cifre
function wipeTo(color, instant) {
  const box = $('#wipes');
  const layer = el('div'); layer.style.setProperty('--c', color);
  box.appendChild(layer);
  if (instant) { [...box.children].slice(0, -1).forEach(n => n.remove()); return; }
  const rc = $('#rStage').getBoundingClientRect();
  const x = rc.left + rc.width / 2, y = rc.top + rc.height / 2;
  const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  layer.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${rad}px at ${x}px ${y}px)` }],
    { duration: 600, easing: 'cubic-bezier(.65,0,.25,1)' })
    .finished.then(() => { while (box.children.length > 1 && box.firstElementChild !== layer) box.firstElementChild.remove(); }).catch(() => { });
}

// Pallini dei round (fino a 40), oltre una barra continua, con ∞ niente
const totalRounds = w => w.rounds * (w.type === 'tabata' ? w.cycles : 1);
function setupPills(w) {
  const box = $('#rPills');
  box.className = 'pills';
  if (isInf(w)) { RUN.pillMode = ''; box.replaceChildren(); return; }
  const n = totalRounds(w);
  if (n <= 40) {
    RUN.pillMode = 'pills';
    box.style.setProperty('--n', n);
    box.replaceChildren(...Array.from({ length: n }, () => el('i')));
  } else {
    RUN.pillMode = 'bar';
    box.classList.add('bar');
    box.replaceChildren(el('i'));
  }
}
function paintPills(p) {
  if (RUN.pillMode !== 'pills') return;
  const w = S.ses.w;
  const cur = p.round ? (p.cycle - 1) * w.rounds + p.round : p.kind === 'cycleRest' ? p.cycle * w.rounds + .5 : p.kind === 'cool' ? Infinity : 0;
  $$('#rPills i').forEach((d, i) => {
    d.classList.toggle('on', i + 1 < cur);
    d.classList.toggle('cur', i + 1 === cur);
  });
}

function openRun(x = innerWidth / 2, y = innerHeight / 2) {
  const ses = S.ses;
  if (RUN.closing) { RUN.closing.cancel(); RUN.closing = null; }
  RUN.idx = null; RUN.lastBlip = null; RUN.status = null; RUN.digits._s = null;
  $('#rName').textContent = ses.w.name;
  const inf = isInf(ses.w);
  RUN.el.classList.toggle('inf', inf);
  $('#rLeftLbl').textContent = inf ? 'trascorso' : 'rimanente';
  setupPills(ses.w);
  $('#confirm').hidden = true;
  RUN.el.classList.remove('done');
  RUN.el.hidden = false;
  document.body.classList.add('running');
  updateRun(Date.now());
  reveal(RUN.el, x, y, true);
  RUN.el.classList.remove('enter'); void RUN.el.offsetWidth; RUN.el.classList.add('enter');
}
function closeRun() {
  S.ses = null; save(); Wake.sync();
  const b = $('#rClose').getBoundingClientRect();
  theme('#07070A');
  const a = reveal(RUN.el, b.left + b.width / 2, b.top + b.height / 2, false);
  RUN.closing = a;
  a.finished.then(() => {
    if (RUN.closing !== a) return;  // è partito un altro allenamento nel frattempo
    RUN.closing = null; RUN.el.hidden = true; a.cancel();
    document.body.classList.remove('running');
  }).catch(() => { });
}

function onPhase(idx, first) {
  const ses = S.ses, w = ses.w, p = ses.phases[idx], ph = PH[p.kind];
  RUN.el.style.setProperty('--ph', ph.color);
  RUN.el.style.setProperty('--ink', ph.ink);
  RUN.el.style.setProperty('--lineInk', ph.ink === '#FFFFFF' ? 'rgba(255,255,255,.25)' : 'rgba(7,7,10,.25)');
  theme(ph.color);
  wipeTo(ph.color, first);
  const label = $('#rLabel');
  label.textContent = ph.label;
  if (!first) label.animate([{ transform: 'translateX(-30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.2,.9,.2,1.2)' });

  const tab = w.type === 'tabata';
  let where = '';
  if (p.round) where = (isInf(w) ? `Round ${p.round}` : `Round ${p.round} di ${w.rounds}`) + (tab && !isInf(w) && w.cycles > 1 ? ` · ciclo ${p.cycle}/${w.cycles}` : '');
  else if (p.kind === 'cycleRest') where = `Ciclo ${p.cycle} di ${w.cycles} finito`;
  else if (p.kind === 'prep') where = 'Si parte';
  else if (p.kind === 'cool') where = 'Ben fatto';
  const nx = ses.phases[idx + 1];
  $('#rSub').textContent = where + (nx ? ` · poi ${PH[nx.kind].label.toLowerCase()} ${short(nx.dur / 1000)}` : ' · poi fine');
  paintPills(p);

  if (ses.status === 'running') {
    if (!first || p.kind === 'work') {
      if (p.kind === 'work') Sound.cue('work');
      else if (p.kind === 'cool') Sound.cue('cool');
      else if (p.kind !== 'prep') Sound.cue('rest');
    }
    Sound.say(p.kind === 'cycleRest' ? 'Riposo' : ph.label);
  }
}

function showDone() {
  const ses = S.ses;
  RUN.el.classList.add('done');
  RUN.el.style.setProperty('--ph', '#07070A');
  RUN.el.style.setProperty('--ink', '#FFFFFF');
  RUN.el.style.setProperty('--lineInk', 'rgba(255,255,255,.25)');
  wipeTo('#07070A', RUN.idx === null);
  theme('#07070A');
  $('#rLabel').textContent = 'Fatto.';
  $('#rLabel').animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.9,.2,1.4)' });
  setDigits(RUN.digits, hms(Math.round(ses.total / 1000)));
  $('#rSub').textContent = `Tempo totale · ${totalRounds(ses.w)} round`;
  $('#rLeft').textContent = '';
  $('#rLeftLbl').textContent = '';
}

function updateRun(now) {
  const ses = S.ses;
  let e = elapsed(now);
  if (ses.status === 'running' && e >= ses.total) { finishSession(); e = ses.total; }

  if (ses.status !== RUN.status) {
    RUN.el.classList.toggle('paused', ses.status === 'paused');
    $('#rPlay').innerHTML = ses.status === 'running' ? ICON.pause : ICON.play;
    $('#rPlay').setAttribute('aria-label', ses.status === 'running' ? 'Pausa' : 'Riprendi');
    if (ses.status === 'done') showDone();
    RUN.status = ses.status;
  }
  if (ses.status === 'done') return;

  const idx = locate(e);
  if (idx < 0) return;
  if (idx !== RUN.idx) { onPhase(idx, RUN.idx === null); RUN.idx = idx; }

  const p = ses.phases[idx];
  const left = p.dur - (e - ses.cum[idx]);
  setDigits(RUN.digits, runTime(left));
  if (RUN.pillMode === 'bar') $('#rPills i').style.width = (e / ses.total * 100) + '%';
  const tot = isInf(ses.w) ? fmt(e) : fmt(ses.total - e);
  if ($('#rLeft').textContent !== tot) $('#rLeft').textContent = tot;

  // Ultimi 3 secondi di ogni fase: bip, cifre che pulsano, lampo
  const sec = Math.ceil(left / 1000);
  const key = idx + ':' + sec;
  if (ses.status === 'running' && sec <= 3 && sec >= 1 && RUN.lastBlip !== key) {
    Sound.cue('tick');
    RUN.digits.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 550, easing: 'cubic-bezier(.2,.8,.2,1)' });
    $('.flash').animate([{ opacity: .4 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
    RUN.lastBlip = key;
  }
}

// Coriandoli a fine allenamento, nei colori neon
function burst() {
  if (RUN.el.hidden) return;
  const cv = $('#burst');
  const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rc = $('#rStage').getBoundingClientRect();
  const cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2, rad = Math.min(rc.width, rc.height) * 0.35;
  const cols = ['#C6FF3D', '#FF3D9A', '#3DE0FF', '#FF8A1F', '#FFE14D', '#FFFFFF'];
  const ps = Array.from({ length: 180 }, () => {
    const ang = Math.random() * Math.PI * 2, v = 3 + Math.random() * 11;
    return { x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
      w: 4 + Math.random() * 7, h: 3 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - .5) * .4,
      c: cols[Math.random() * cols.length | 0], life: 1, decay: .006 + Math.random() * .01 };
  });
  (function step() {
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of ps) {
      if (p.life <= 0) continue;
      p.vx *= .975; p.vy = p.vy * .975 + .14; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) continue;
      alive++;
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.fillStyle = p.c;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
    if (alive) requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H);
  })();
}

/* ---------- cronometro ---------- */
const WT = { el: $('#watch'), closing: null, state: null, lapsN: -1 };
const wElapsed = (now = Date.now()) => S.watch.running ? now - S.watch.startAt : S.watch.elapsed;
const upSecs = ms => { const s = Math.floor(ms / 1000); return s >= 3600 ? hms(s) : mss(s); };
const upCs = ms => '.' + pad(Math.floor(ms % 1000 / 10));
function wToggle() {
  const w = S.watch, now = Date.now();
  if (w.running) { w.elapsed = now - w.startAt; w.running = false; }
  else { w.startAt = now - w.elapsed; w.running = true; }
  save(); Wake.sync();
}
function wReset() { S.watch = { startAt: 0, elapsed: 0, running: false, laps: [] }; save(); renderLaps(); }
function wLap() { S.watch.laps.push(wElapsed()); save(); renderLaps(); }
function renderLaps() {
  const laps = S.watch.laps, box = $('#laps');
  const splits = laps.map((t, i) => t - (i ? laps[i - 1] : 0));
  const best = Math.min(...splits), worst = Math.max(...splits);
  const rows = splits.map((sp, i) =>
    el('div', 'lap' + (splits.length >= 3 && sp === best ? ' best' : splits.length >= 3 && sp === worst ? ' worst' : ''),
      `<span class="ln">Giro ${i + 1}</span><span class="ls">${upSecs(sp)}${upCs(sp)}</span><span class="lt">${upSecs(laps[i])}${upCs(laps[i])}</span>`)).reverse();
  if (laps.length) rows.unshift(el('div', 'lap live', `<span class="ln">Giro ${laps.length + 1}</span><span class="ls"></span><span class="lt"></span>`));
  box.replaceChildren(...rows);
  $('#wLapsN').textContent = laps.length;
  WT.lapsN = laps.length;
  fitDigits($('#wDigits'), true);
}
function openWatch(x = innerWidth / 2, y = innerHeight / 2) {
  if (WT.closing) { WT.closing.cancel(); WT.closing = null; }
  WT.state = null; $('#wDigits')._s = null;
  WT.el.hidden = false;
  renderLaps();
  document.body.classList.add('running');
  theme('#3DE0FF');
  updateWatch(Date.now());
  reveal(WT.el, x, y, true);
  WT.el.classList.remove('enter'); void WT.el.offsetWidth; WT.el.classList.add('enter');
}
function closeWatch() {
  const b = $('#wClose').getBoundingClientRect();
  theme('#07070A');
  const a = reveal(WT.el, b.left + b.width / 2, b.top + b.height / 2, false);
  WT.closing = a;
  a.finished.then(() => {
    if (WT.closing !== a) return;
    WT.closing = null; WT.el.hidden = true; a.cancel();
    document.body.classList.remove('running');
  }).catch(() => { });
}
function updateWatch(now) {
  const w = S.watch, e = wElapsed(now);
  setDigits($('#wDigits'), upSecs(e));
  $('#wCs').textContent = upCs(e);
  const state = w.running ? 'run' : e > 0 ? 'pause' : 'idle';
  if (state !== WT.state) {
    WT.el.classList.toggle('paused', state === 'pause');
    $('#wLabel').textContent = state === 'run' ? 'Via!' : state === 'pause' ? 'In pausa' : 'Pronto';
    $('#wPlay').innerHTML = w.running ? ICON.pause : ICON.play;
    $('#wPlay').setAttribute('aria-label', w.running ? 'Pausa' : 'Avvia');
    $('#wReset').disabled = state !== 'pause';
    $('#wLap').disabled = state !== 'run';
    if (WT.state !== null) $('#wLabel').animate([{ transform: 'translateX(-30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.2,.9,.2,1.2)' });
    WT.state = state;
  }
  const live = $('#laps .lap.live');
  if (live) {
    const sp = e - w.laps[w.laps.length - 1];
    live.children[1].textContent = upSecs(sp) + upCs(sp);
    live.children[2].textContent = upSecs(e) + upCs(e);
  }
}
function updateHeroWatch() {
  const e = wElapsed();
  $('#heroWatchSub').textContent = e > 0 && S.watch.running ? upSecs(e) : e > 0 ? '❚❚ ' + upSecs(e) : '';
}

/* ---------- home ---------- */
async function loadPresets() {
  try {
    const r = await fetch('timers.json', { cache: 'no-cache' });
    const j = await r.json();
    S.presets = (Array.isArray(j) ? j : j.allenamenti || []).map(normalize);
  } catch { S.presets = []; }
  renderLists();
}
function plainSummary(w) {
  let s = `${short(w.work)} lavoro · ${short(w.rest)} riposo · ${isInf(w) ? '∞' : w.rounds} round`;
  if (w.type === 'tabata' && !isInf(w) && w.cycles > 1) s += ` · ${w.cycles} cicli`;
  return s;
}
function makeCard(w, i, mineIndex) {
  const b = el('button', 'wcard',
    `<div class="w-row"><div class="w-l"><span class="w-tag ${w.type}">${w.type === 'tabata' ? 'TABATA' : 'ROUND'}</span><span class="w-name"></span></div><span class="w-tot"></span></div>
     <div class="pbar"></div>
     <div class="w-foot"><span class="w-sum"></span><span class="w-act"><span class="ed" role="button" aria-label="Modifica">${ICON.edit}</span>${mineIndex != null ? `<span class="x" role="button" aria-label="Elimina">${ICON.x}</span>` : ''}</span></div>`);
  b.style.setProperty('--i', i);
  $('.w-name', b).textContent = w.name;
  $('.w-tot', b).textContent = totalText(w);
  $('.w-sum', b).textContent = plainSummary(w);
  phaseBar($('.pbar', b), w);
  $('.ed', b).addEventListener('click', e => { e.stopPropagation(); openSheet(w, mineIndex); });
  const x = $('.x', b);
  if (x) x.addEventListener('click', e => {
    e.stopPropagation();
    b.classList.add('bye');
    setTimeout(() => { S.mine.splice(mineIndex, 1); save(); renderLists(); }, 300);
  });
  b.addEventListener('click', e => { Sound.unlock(); startSession(w, e.clientX, e.clientY); });
  return b;
}
// Avvio rapido: l'ultimo allenamento fatto, altrimenti il primo preset
function lastWorkout() {
  try { const l = JSON.parse(localStorage.getItem(KEY + '.last') || 'null'); if (l && l.work) return normalize(l); } catch { }
  return S.presets[0] || null;
}
function renderQuick() {
  const w = lastWorkout(), q = $('#quick');
  q.hidden = !w;
  if (!w) return;
  $('#quickName').textContent = w.name;
  $('#quickName').classList.toggle('long', w.name.length > 12);
  $('#quickMeta').textContent = `${isInf(w) ? '∞' : totalRounds(w)} round · ${totalText(w)}`;
  q.onclick = e => { Sound.unlock(); startSession(w, e.clientX, e.clientY); };
}
function renderLists() {
  $('#presetList').replaceChildren(...S.presets.map((w, i) => makeCard(w, i, null)));
  $('#mineList').replaceChildren(...S.mine.map((w, i) => makeCard(w, S.presets.length + i, i)));
  $('#mineEmpty').hidden = S.mine.length > 0;
  $('#presetCount').textContent = `${S.presets.length} per tutti`;
  $('#mineCount').textContent = S.mine.length ? `${S.mine.length} salvati` : '';
  renderQuick();
}

/* ---------- editor ---------- */
const K = { w: null, editIndex: null };
function stepFor(v, dir) {
  const ref = dir > 0 ? v : v - 1;
  return ref < 60 ? 1 : ref < 300 ? 5 : 15;
}
function bump(f, dir) {
  const v = K.w[f.k];
  if (f.k === 'rounds') {  // dopo 99 viene ∞ (0)
    K.w.rounds = v === 0 ? (dir > 0 ? 0 : 99) : v === 99 && dir > 0 ? 0 : clamp(v + dir, 1, 99);
    renderK(); return;
  }
  const max = f.time ? 99 * 60 + 59 : 99;
  K.w[f.k] = clamp(f.time ? v + dir * stepFor(v, dir) : v + dir, f.min, max);
  renderK();
}
function renderFields() {
  const tab = K.w.type === 'tabata';
  $('#fields').replaceChildren(...FIELDS.filter(f => !f.tabata || tab).map((f, i) => {
    const row = el('div', 'frow',
      `<div class="fl">${f.label}${f.hint ? `<small>${f.hint}</small>` : ''}</div>
       <div class="step"><button data-d="-1" aria-label="Meno">−</button><button class="val" aria-label="Scegli il valore"></button><button data-d="1" aria-label="Più">+</button></div>`);
    row.dataset.k = f.k;
    row.style.animationDelay = (i * 30) + 'ms';
    if (f.ph) row.style.setProperty('--c', PH[f.ph].bar || PH[f.ph].color);
    $$('.step button[data-d]', row).forEach(btn => holdRepeat(btn, () => bump(f, +btn.dataset.d)));
    $('.val', row).addEventListener('click', () => openPicker(f));
    return row;
  }));
}
// Tieni premuto per scorrere veloce
function holdRepeat(btn, fn) {
  let t1, t2;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); fn();
    t1 = setTimeout(() => { t2 = setInterval(fn, 90); }, 420);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
}
function renderK() {
  const w = K.w, tab = w.type === 'tabata';
  $('#typeSeg').classList.toggle('tabata', tab);
  $('#sheet').classList.toggle('tabata', tab);
  $$('#typeSeg button').forEach(b => b.classList.toggle('sel', b.dataset.type === w.type));
  $$('#fields .frow').forEach(row => {
    const f = FIELDS.find(x => x.k === row.dataset.k);
    $('.val', row).textContent = f.time ? mss(w[f.k]) : f.k === 'rounds' && isInf(w) ? '∞' : w[f.k];
  });
  phaseBar($('#kBar'), w);
  $('#kTotal').textContent = isInf(w) ? '∞' : hms(totalSecs(w));
  $('#kSave').textContent = K.editIndex != null ? 'Aggiorna' : 'Salva nei miei';
}
function kWorkout() {
  const w = { ...K.w };
  w.name = $('#kName').value.trim() || (w.type === 'tabata' ? 'Tabata' : 'Round') + ` ${short(w.work)}/${short(w.rest)}`;
  if (w.type !== 'tabata') { w.cycles = 1; w.cycleRest = 0; }
  return w;
}
function openSheet(base, editIndex = null) {
  K.w = { ...base }; K.editIndex = editIndex;
  $('#kName').value = base.name || '';
  renderFields(); renderK();
  $('#sheetBg').hidden = false; $('#sheet').hidden = false; $('#sheet').scrollTop = 0;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('#sheetBg').classList.add('show'); $('#sheet').classList.add('show');
  }));
}
function closeSheet() {
  $('#kName').blur();
  $('#sheetBg').classList.remove('show'); $('#sheet').classList.remove('show');
  setTimeout(() => {
    if (!$('#sheet').classList.contains('show')) { $('#sheetBg').hidden = true; $('#sheet').hidden = true; }
  }, 500);
}
function setupSheet() {
  $$('#typeSeg button').forEach(b => b.addEventListener('click', () => {
    if (K.w.type === b.dataset.type) return;
    K.w.type = b.dataset.type;
    if (K.w.type === 'tabata' && K.w.cycles < 1) K.w.cycles = 1;
    renderFields(); renderK();
  }));
  $('#kStart').addEventListener('click', () => {
    const w = kWorkout();
    closeSheet();
    Sound.unlock();
    startSession(w);
  });
  $('#kSave').addEventListener('click', () => {
    const w = kWorkout();
    if (K.editIndex != null) S.mine[K.editIndex] = w; else S.mine.push(w);
    save(); renderLists(); closeSheet();
    toast(K.editIndex != null ? 'Allenamento aggiornato' : 'Salvato nei tuoi allenamenti');
  });
  $('#sheetBg').addEventListener('click', closeSheet);
}

/* ---------- rotella (come il timer dell'iPhone) ---------- */
const ITEM = 44;
const PK = { f: null, wheels: [] };
function makeWheel(values, labels, cur) {
  const w = el('div', 'wheel');
  values.forEach((v, i) => {
    const d = el('div'); d.textContent = labels[i];
    d.addEventListener('click', () => w.scrollTo({ top: i * ITEM, behavior: 'smooth' }));
    w.appendChild(d);
  });
  w._values = values;
  w._init = Math.max(0, values.indexOf(cur));
  let raf = 0;
  w.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paintWheel(w)); }, { passive: true });
  return w;
}
// Effetto tamburo 3D: le voci lontane dal centro ruotano, rimpiccioliscono e sbiadiscono
function paintWheel(w) {
  const st = w.scrollTop;
  [...w.children].forEach((d, i) => {
    const dd = (i * ITEM - st) / ITEM, a = Math.min(Math.abs(dd), 3);
    if (a > 2.9) { d.style.opacity = 0; return; }
    d.style.transform = `rotateX(${-dd * 22}deg) scale(${1 - a * .08})`;
    d.style.opacity = 1 - a * .3;
  });
}
const wheelVal = w => w._values[clamp(Math.round(w.scrollTop / ITEM), 0, w._values.length - 1)];
const unit = t => el('span', 'pk-unit', t);
function openPicker(f) {
  PK.f = f;
  const v = K.w[f.k], box = $('#pkWheels');
  $('#pkTitle').textContent = f.label;
  if (f.time) {
    const mins = [...Array(100).keys()], secs = [...Array(60).keys()];
    const wm = makeWheel(mins, mins.map(String), Math.floor(v / 60));
    const ws = makeWheel(secs, secs.map(pad), v % 60);
    box.replaceChildren(wm, unit('min'), ws, unit('sec'));
    PK.wheels = [wm, ws];
  } else {
    const vals = [...Array(99).keys()].map(i => i + 1);
    if (f.k === 'rounds') vals.push(0);  // ∞
    const w = makeWheel(vals, vals.map(x => x === 0 ? '∞' : String(x)), v);
    box.replaceChildren(w, unit(f.k === 'rounds' ? 'round' : 'cicli'));
    PK.wheels = [w];
  }
  $('#pickBg').hidden = false; $('#picker').hidden = false;
  PK.wheels.forEach(w => { w.scrollTop = w._init * ITEM; paintWheel(w); });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('#pickBg').classList.add('show'); $('#picker').classList.add('show');
  }));
}
function closePicker() {
  $('#pickBg').classList.remove('show'); $('#picker').classList.remove('show');
  setTimeout(() => {
    if (!$('#picker').classList.contains('show')) { $('#pickBg').hidden = true; $('#picker').hidden = true; }
  }, 450);
}
function confirmPicker() {
  const f = PK.f;
  if (f.time) {
    const s = wheelVal(PK.wheels[0]) * 60 + wheelVal(PK.wheels[1]);
    K.w[f.k] = clamp(s, f.min, 99 * 60 + 59);
    if (s < f.min) toast(`${f.label}: almeno ${f.min} secondo`);
  } else {
    K.w[f.k] = wheelVal(PK.wheels[0]);
  }
  renderK(); closePicker();
}

/* ---------- scelta del suono ---------- */
// Anteprima: 3-2-1, inizio lavoro, poi inizio riposo
function previewStyle(style) {
  if (!Sound.ok()) return;
  const t = 0.05;
  [0, 1, 2].forEach(i => setTimeout(() => Sound.cue('tick', style), (t + i * 0.55) * 1000));
  setTimeout(() => Sound.cue('work', style), (t + 1.65) * 1000);
  setTimeout(() => Sound.cue('rest', style), (t + 3.4) * 1000);
}
function renderSoundSheet() {
  $('#sndList').replaceChildren(...Object.entries(STYLES).map(([k, s]) => {
    const b = el('button', 'snd' + (k === Sound.style ? ' sel' : ''),
      `<span class="snd-ic">${s.ic}</span><span class="snd-tx"><b>${s.name}</b><small>${s.desc}</small></span><span class="snd-play">▶</span>`);
    b.addEventListener('click', () => {
      Sound.style = k; Sound.savePrefs(); renderSoundSheet();
      previewStyle(k);
    });
    return b;
  }));
  $('#sndVoice').classList.toggle('on', Sound.voice);
  $('#sndVoice').setAttribute('aria-checked', Sound.voice);
}
function openSoundSheet() {
  renderSoundSheet();
  $('#sndBg').hidden = false; $('#sndSheet').hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('#sndBg').classList.add('show'); $('#sndSheet').classList.add('show');
  }));
}
function closeSoundSheet() {
  $('#sndBg').classList.remove('show'); $('#sndSheet').classList.remove('show');
  setTimeout(() => {
    if (!$('#sndSheet').classList.contains('show')) { $('#sndBg').hidden = true; $('#sndSheet').hidden = true; }
  }, 500);
}

/* ---------- ciclo principale ---------- */
function frame() {
  if (S.ses && !RUN.el.hidden) updateRun(Date.now());
  else if (!WT.el.hidden && !WT.closing) updateWatch(Date.now());
  requestAnimationFrame(frame);
}

/* ---------- avvio ---------- */
function boot() {
  load();
  Sound.loadPrefs();
  renderLists();
  setupSheet();
  loadPresets();

  $$('[data-new]').forEach(b => b.addEventListener('click', () => openSheet(DEFAULTS[b.dataset.new])));
  $('#soundBtn').addEventListener('click', () => { Sound.unlock(); openSoundSheet(); });
  $('#sndBg').addEventListener('click', closeSoundSheet);
  $('#pickBg').addEventListener('click', closePicker);
  $('#pkCancel').addEventListener('click', closePicker);
  $('#pkOk').addEventListener('click', confirmPicker);
  $('#sndDone').addEventListener('click', closeSoundSheet);
  $('#sndVoice').addEventListener('click', () => {
    Sound.voice = !Sound.voice; Sound.savePrefs(); renderSoundSheet();
    if (Sound.voice) Sound.say('Lavoro');
  });
  $('#unlockBanner').addEventListener('click', () => Sound.unlock());

  $('#heroWatch').addEventListener('click', e => openWatch(e.clientX, e.clientY));
  $('#wClose').addEventListener('click', closeWatch);
  $('#wPlay').addEventListener('click', wToggle);
  $('#wReset').addEventListener('click', wReset);
  $('#wLap').addEventListener('click', wLap);

  updateHeroWatch();

  $('#rPlay').addEventListener('click', togglePause);
  $('#rNextBtn').addEventListener('click', () => {
    const ses = S.ses, i = locate(elapsed());
    if (i >= 0) seek(ses.cum[i + 1]);
  });
  $('#rPrev').addEventListener('click', () => {
    const ses = S.ses, e = elapsed(), i = locate(e);
    if (i < 0) return;
    seek(e - ses.cum[i] > 2000 || i === 0 ? ses.cum[i] : ses.cum[i - 1]);
  });
  $('#rClose').addEventListener('click', () => {
    if (!S.ses || S.ses.status === 'done') { closeRun(); return; }
    $('#confirm').hidden = false;
  });
  $('#cNo').addEventListener('click', () => { $('#confirm').hidden = true; });
  $('#cYes').addEventListener('click', () => { $('#confirm').hidden = true; closeRun(); });
  $('#rAgain').addEventListener('click', () => { const w = S.ses.w; startSession(w); });
  $('#rExit').addEventListener('click', closeRun);


  // iOS sblocca l'audio solo dopo un tocco: ogni tocco lo tiene pronto
  ['touchend', 'click', 'keydown'].forEach(ev =>
    document.addEventListener(ev, () => { Sound.unlock(); Wake.sync(); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Wake.sync(); });

  setInterval(() => {
    $('#unlockBanner').hidden = !(S.ses && S.ses.status === 'running' && !Sound.ok());
    updateHeroWatch();
    Wake.sync();
  }, 1000);

  // Allenamento lasciato aperto: si riprende da dove era
  if (S.ses) { prepSession(S.ses); openRun(); }

  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
}
boot();
