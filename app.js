'use strict';

const $ = (s, r = document) => r.querySelector(s);
const KEY = 'clessidra.v1';
const COLORS = ['#7c5cff', '#ff6bcb', '#ff6b6b', '#ff9f43', '#feca57', '#1dd1a1', '#48dbfb', '#5f8bff'];
const EMOJIS = ['⏱️', '🍝', '🥚', '🍵', '☕', '🍕', '🥩', '🏋️', '🧘', '🧠', '📚', '🧺', '🎲', '🔥', '🌙', '🚿'];
const R = 170, C = 2 * Math.PI * R;       // anello grande
const MR = 23, MC = 2 * Math.PI * MR;     // anello mini

const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.6v12.8a1.1 1.1 0 0 0 1.7.94l10-6.4a1.1 1.1 0 0 0 0-1.88l-10-6.4A1.1 1.1 0 0 0 8 5.6z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.4" height="14" rx="1.4" fill="currentColor"/><rect x="13.6" y="5" width="4.4" height="14" rx="1.4" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
};

const S = { presets: [], mine: [], timers: [], focusId: null };

/* ---------- utilità ---------- */
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad = n => String(n).padStart(2, '0');
function hms(totalSec) {
  const h = Math.floor(totalSec / 3600), m = Math.floor(totalSec % 3600 / 60), s = totalSec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
const fmt = ms => hms(Math.max(0, Math.ceil(ms / 1000)));     // conto alla rovescia
const fmtUp = ms => hms(Math.max(0, Math.floor(ms / 1000)));  // tempo oltre la scadenza
const clock = ts => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const byId = id => S.timers.find(t => t.id === id);
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }

function shiftHue(hex, deg) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return `hsl(${Math.round((h + deg + 360) % 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
}
function accent(node, color) {
  node.style.setProperty('--a1', color);
  node.style.setProperty('--a2', shiftHue(color, 45));
}

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- salvataggio locale ---------- */
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}');
    S.mine = Array.isArray(d.mine) ? d.mine : [];
    S.timers = Array.isArray(d.timers) ? d.timers : [];
  } catch { /* dati corrotti: si riparte puliti */ }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ mine: S.mine, timers: S.timers })); } catch { }
}

/* ---------- suono (Web Audio, nessun file) ---------- */
const Sound = {
  ctx: null, out: null, alarmT: null,
  unlock() {
    // "playback" = suona anche con l'iPhone in modalità silenziosa (Safari 17+)
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 4;
      this.out = this.ctx.createGain(); this.out.gain.value = 1;
      this.out.connect(comp); comp.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
    const b = this.ctx.createBuffer(1, 1, 22050), src = this.ctx.createBufferSource();
    src.buffer = b; src.connect(this.ctx.destination); src.start(0);
  },
  ok() { return !!this.ctx && this.ctx.state === 'running'; },
  bell(f, t, vol, dur) {
    const c = this.ctx;
    // parziali leggermente inarmoniche = timbro di campanella
    [[1, 1], [2.01, .4], [3.03, .18], [4.2, .08]].forEach(([m, a]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * a, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / Math.sqrt(m));
      o.connect(g); g.connect(this.out);
      o.start(t); o.stop(t + dur + 0.05);
    });
  },
  chime() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.03;
    [880, 1108.7, 1318.5].forEach((f, i) => this.bell(f, t + i * 0.12, 0.5, 0.9));
    this.bell(1760, t + 0.42, 0.55, 1.3);
  },
  blip() { if (this.ok()) this.bell(1318.5, this.ctx.currentTime + 0.01, 0.22, 0.25); },
  startAlarm() {
    if (this.alarmT) return;
    this.unlock(); this.chime();
    this.alarmT = setInterval(() => {
      if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => { });
      this.chime();
    }, 1600);
  },
  stopAlarm() { clearInterval(this.alarmT); this.alarmT = null; },
};

/* ---------- schermo sempre acceso ---------- */
const Wake = {
  s: null, pending: false,
  async sync() {
    if (!('wakeLock' in navigator) || this.pending) return;
    const need = S.timers.some(t => t.status !== 'paused');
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

/* ---------- timer ---------- */
function remaining(t, now = Date.now()) {
  return t.status === 'running' ? t.endAt - now : t.status === 'paused' ? t.remaining : 0;
}
function startTimer(def) {
  const t = {
    id: uid(), name: def.name || 'Timer', emoji: def.emoji || '⏱️', color: def.color || COLORS[0],
    duration: def.ms, endAt: Date.now() + def.ms, remaining: def.ms, status: 'running', doneAt: 0,
  };
  S.timers.push(t); save(); Wake.sync();
  return t;
}
function togglePause(t) {
  const now = Date.now();
  if (t.status === 'running') { t.remaining = Math.max(0, t.endAt - now); t.status = 'paused'; }
  else if (t.status === 'paused') { t.endAt = now + t.remaining; t.status = 'running'; }
  save(); Wake.sync();
}
function plusMinute(t) {
  const now = Date.now();
  if (t.status === 'running') t.endAt += 60000;
  else if (t.status === 'paused') t.remaining += 60000;
  else { t.status = 'running'; t.endAt = now + 60000; t.duration = 60000; t.doneAt = 0; }
  t.duration = Math.max(t.duration, remaining(t, now));
  save();
}
function restart(t) {
  t.status = 'running'; t.endAt = Date.now() + t.duration; t.remaining = t.duration; t.doneAt = 0;
  save(); Wake.sync();
}
function removeTimer(t) {
  S.timers = S.timers.filter(x => x !== t);
  save(); Wake.sync();
}
const blipped = new Map();
function checkTimers(now) {
  let finished = null;
  for (const t of S.timers) {
    if (t.status !== 'running') continue;
    const left = t.endAt - now;
    if (left <= 0) {
      t.status = 'done'; t.doneAt = t.endAt; finished = t;
    } else {
      const sec = Math.ceil(left / 1000);
      if (sec <= 3 && blipped.get(t.id) !== sec) { blipped.set(t.id, sec); Sound.blip(); }
    }
  }
  if (finished) {
    save();
    renderActive();
    if (!$('#sheet').hidden) closeSheet();
    if (S.focusId !== finished.id) openFocus(finished.id);
    setTimeout(() => burst(finished.color), 60);
  }
  if (S.timers.some(t => t.status === 'done')) Sound.startAlarm(); else Sound.stopAlarm();
}

/* ---------- home ---------- */
function normalize(p, i) {
  const color = p.colore || p.color;
  return {
    name: String(p.nome || p.name || 'Timer').slice(0, 30),
    emoji: p.emoji || '⏱️',
    color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : COLORS[i % COLORS.length],
    ms: ((+p.ore || 0) * 3600 + (+p.min || 0) * 60 + (+p.sec || 0)) * 1000,
  };
}
async function loadPresets() {
  try {
    const r = await fetch('timers.json', { cache: 'no-cache' });
    const j = await r.json();
    S.presets = (Array.isArray(j) ? j : j.timers || []).map(normalize).filter(p => p.ms > 0);
  } catch { S.presets = []; }
  renderTiles();
}

function makeTile(p, i, mineIndex) {
  const b = el('button', 'tile', '<span class="em"></span><span><span class="nm"></span><span class="du"></span></span>');
  b.style.setProperty('--c', p.color);
  b.style.setProperty('--i', i);
  $('.em', b).textContent = p.emoji;
  $('.nm', b).textContent = p.name;
  $('.du', b).textContent = fmt(p.ms);
  if (mineIndex != null) {
    const x = el('span', 'x', ICON.x);
    x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'Elimina');
    x.addEventListener('click', e => {
      e.stopPropagation();
      b.classList.add('bye');
      setTimeout(() => { S.mine.splice(mineIndex, 1); save(); renderTiles(); }, 380);
    });
    b.appendChild(x);
  }
  b.addEventListener('click', e => {
    Sound.unlock();
    const t = startTimer(p);
    renderActive();
    openFocus(t.id, e.clientX, e.clientY);
  });
  return b;
}
function renderTiles() {
  $('#presetGrid').replaceChildren(...S.presets.map((p, i) => makeTile(p, i, null)));
  $('#mineGrid').replaceChildren(...S.mine.map((p, i) => makeTile(p, S.presets.length + i, i)));
  $('#mineEmpty').hidden = S.mine.length > 0;
}

const homeRefs = new Map();
function renderActive() {
  const list = $('#activeList');
  homeRefs.clear(); list.replaceChildren();
  $('#activeSec').hidden = S.timers.length === 0;
  S.timers.forEach((t, i) => {
    const card = el('div', 'acard',
      `<svg class="mini" viewBox="0 0 56 56"><circle cx="28" cy="28" r="${MR}" class="mt"/><circle cx="28" cy="28" r="${MR}" class="ma" transform="rotate(-90 28 28)" stroke-dasharray="${MC}"/></svg>
       <div class="info"><div class="n"></div><div class="t"></div></div>
       <button class="pp"></button><button class="rm" aria-label="Elimina">${ICON.x}</button>`);
    card.style.setProperty('--c', t.color);
    card.style.setProperty('--i', i);
    $('.n', card).textContent = `${t.emoji} ${t.name}`;
    card.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      openFocus(t.id, e.clientX, e.clientY);
    });
    $('.pp', card).addEventListener('click', () => {
      if (t.status === 'done') { removeTimer(t); renderActive(); }
      else { togglePause(t); }
    });
    $('.rm', card).addEventListener('click', () => { removeTimer(t); renderActive(); });
    homeRefs.set(t.id, { card, txt: $('.t', card), arc: $('.ma', card), pp: $('.pp', card), str: '', status: '' });
    list.appendChild(card);
  });
}
function updateHome(now) {
  for (const [id, r] of homeRefs) {
    const t = byId(id);
    if (!t) continue;
    const rem = remaining(t, now), done = t.status === 'done';
    const str = done ? '+' + fmtUp(now - t.doneAt) : fmt(rem);
    if (str !== r.str) { r.txt.textContent = str; r.str = str; }
    const p = done ? 1 : clamp(rem / t.duration, 0, 1);
    r.arc.style.strokeDashoffset = MC * (1 - p);
    if (t.status !== r.status) {
      r.card.classList.toggle('done', done);
      r.card.classList.toggle('paused', t.status === 'paused');
      r.pp.innerHTML = done ? ICON.stop : t.status === 'running' ? ICON.pause : ICON.play;
      r.status = t.status;
    }
  }
}

/* ---------- vista a schermo intero ---------- */
const F = {
  el: $('#focus'), arc: $('#arc'), head: $('#head'), digits: $('#fDigits'), sub: $('#fSub'),
  play: $('#fPlay'), ticks: [], lastTicks: -1, lastSec: null, lastStatus: null, closing: null,
};
(function buildTicks() {
  const g = $('#ticks'), NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2 - Math.PI / 2, big = i % 5 === 0;
    const r1 = big ? 184 : 188, r2 = 196;
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', 200 + r1 * Math.cos(a)); l.setAttribute('y1', 200 + r1 * Math.sin(a));
    l.setAttribute('x2', 200 + r2 * Math.cos(a)); l.setAttribute('y2', 200 + r2 * Math.sin(a));
    l.setAttribute('class', 'tick' + (big ? ' big' : ''));
    l.style.setProperty('--i', i);
    g.appendChild(l); F.ticks.push(l);
  }
  F.arc.style.strokeDasharray = C;
})();

// Cifre che "rotolano" quando cambiano
function setDigits(box, str) {
  if (box._s === str) return;
  const prev = box._s || '';
  if (prev.length !== str.length) {
    box.replaceChildren();
    for (const ch of str) {
      const slot = el('span', 'd' + (ch === ':' ? ' c' : ch === '+' ? ' p' : ''));
      const inner = el('span'); inner.textContent = ch;
      slot.appendChild(inner); box.appendChild(slot);
    }
  } else {
    [...str].forEach((ch, i) => {
      if (prev[i] === ch) return;
      const slot = box.children[i];
      slot.querySelectorAll('.out').forEach(n => n.remove());
      const old = slot.lastElementChild;
      if (old) { old.className = 'out'; setTimeout(() => old.remove(), 420); }
      const n = el('span', 'in'); n.textContent = ch;
      slot.appendChild(n);
    });
  }
  box._s = str;
}

function reveal(node, x, y, open) {
  const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  return node.animate(
    [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${rad}px at ${x}px ${y}px)` }],
    { duration: open ? 750 : 520, easing: 'cubic-bezier(.75,0,.2,1)', direction: open ? 'normal' : 'reverse', fill: open ? 'none' : 'forwards' },
  );
}

function openFocus(id, x = innerWidth / 2, y = innerHeight / 2) {
  const t = byId(id);
  if (!t) return;
  const wasOpen = !F.el.hidden && !F.closing;
  if (F.closing) { F.closing.cancel(); F.closing = null; }
  S.focusId = id;
  accent(F.el, t.color);
  $('#fName').textContent = t.name;
  $('#fEmoji').textContent = t.emoji;
  F.lastTicks = -1; F.lastStatus = null; F.lastSec = null; F.digits._s = null;
  F.el.hidden = false;
  document.body.classList.add('focusing');
  updateFocus(Date.now());
  if (!wasOpen) {
    reveal(F.el, x, y, true);
    F.el.classList.remove('enter'); void F.el.offsetWidth; F.el.classList.add('enter');
  }
}
function closeFocus() {
  if (F.el.hidden || F.closing) return;
  const b = $('#fBack').getBoundingClientRect();
  S.focusId = null;
  renderActive();
  const a = reveal(F.el, b.left + b.width / 2, b.top + b.height / 2, false);
  F.closing = a;
  a.finished.then(() => {
    if (F.closing !== a) return;
    F.el.hidden = true; F.closing = null; a.cancel();
    document.body.classList.remove('focusing');
  }).catch(() => { });
}

function updateFocus(now) {
  const t = byId(S.focusId);
  if (!t) { closeFocus(); return; }
  const rem = remaining(t, now), done = t.status === 'done';
  const p = done ? 1 : clamp(rem / t.duration, 0, 1);

  F.arc.style.strokeDashoffset = C * (1 - p);
  const a = (p * 360 - 90) * Math.PI / 180;
  F.head.setAttribute('cx', 200 + R * Math.cos(a));
  F.head.setAttribute('cy', 200 + R * Math.sin(a));
  const n = Math.ceil(p * 60);
  if (n !== F.lastTicks) { F.ticks.forEach((l, i) => l.classList.toggle('on', i < n)); F.lastTicks = n; }

  const str = done ? '+' + fmtUp(now - t.doneAt) : fmt(rem);
  setDigits(F.digits, str);
  F.digits.classList.toggle('long', str.length > 6);

  if (t.status !== F.lastStatus) {
    F.el.classList.toggle('done', done);
    F.el.classList.toggle('paused', t.status === 'paused');
    F.play.innerHTML = t.status === 'running' ? ICON.pause : ICON.play;
    F.play.setAttribute('aria-label', t.status === 'running' ? 'Pausa' : 'Riprendi');
    F.lastStatus = t.status;
  }
  const final = t.status === 'running' && rem <= 10000;
  F.el.classList.toggle('final', final);
  const sec = Math.ceil(rem / 1000);
  if (final && F.lastSec !== null && sec !== F.lastSec) {
    F.digits.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  F.lastSec = sec;

  const sub = done ? 'Tempo scaduto' : t.status === 'paused' ? 'In pausa' : 'Fine alle ' + clock(t.endAt);
  if (F.sub.textContent !== sub) F.sub.textContent = sub;
  $('#wakeDot').classList.toggle('on', !!Wake.s);
}

function focused() { return byId(S.focusId); }
function stopFocused() {
  const t = focused();
  if (t) removeTimer(t);
  const other = S.timers.find(x => x.status === 'done');
  if (other) openFocus(other.id); else closeFocus();
}

// Esplosione di particelle quando il timer finisce
function burst(color) {
  const cv = $('#burst');
  if (F.el.hidden) return;
  const dpr = devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rc = $('.ring-wrap').getBoundingClientRect();
  const cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2, rad = rc.width * 0.42;
  const cols = [color, shiftHue(color, 45), shiftHue(color, -30), '#ffffff'];
  const ps = Array.from({ length: 160 }, () => {
    const ang = Math.random() * Math.PI * 2, v = 3 + Math.random() * 10;
    return { x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
      r: 1.5 + Math.random() * 3.5, c: cols[Math.random() * cols.length | 0], life: 1, decay: .008 + Math.random() * .012 };
  });
  (function step() {
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of ps) {
      if (p.life <= 0) continue;
      p.vx *= .975; p.vy = p.vy * .975 + .12; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0) continue;
      alive++;
      ctx.globalAlpha = p.life; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (.4 + p.life * .6), 0, 6.283); ctx.fill();
    }
    if (alive) requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H);
  })();
}

/* ---------- pannello nuovo timer ---------- */
const K = { buf: '', color: COLORS[0], emoji: EMOJIS[0] };
const kSecs = () => { const b = K.buf.padStart(6, '0'); return +b.slice(0, 2) * 3600 + +b.slice(2, 4) * 60 + +b.slice(4, 6); };
function kFromSecs(s) {
  s = Math.min(s, 99 * 3600 + 59 * 60 + 59);
  K.buf = (pad(Math.floor(s / 3600)) + pad(Math.floor(s % 3600 / 60)) + pad(s % 60)).replace(/^0+/, '');
}
function renderK() {
  const b = K.buf.padStart(6, '0'), typed = K.buf.length;
  $('#kDisplay').querySelectorAll('span').forEach((sp, g) => {
    sp.innerHTML = [0, 1].map(j => { const i = g * 2 + j; return `<i class="${i >= 6 - typed ? '' : 'dim'}">${b[i]}</i>`; }).join('');
  });
  const ok = kSecs() > 0;
  $('#kStart').disabled = !ok; $('#kSave').disabled = !ok;
  $('#sheet').style.setProperty('--kc', K.color);
  document.querySelectorAll('.sw').forEach(s => s.classList.toggle('sel', s.dataset.c === K.color));
  document.querySelectorAll('.em-b').forEach(s => s.classList.toggle('sel', s.textContent === K.emoji));
}
function kDef() {
  const secs = kSecs();
  return { name: $('#kName').value.trim() || `Timer ${hms(secs)}`, emoji: K.emoji, color: K.color, ms: secs * 1000 };
}
function openSheet() {
  K.buf = ''; $('#kName').value = '';
  renderK();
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
  $('#kColors').replaceChildren(...COLORS.map(c => {
    const b = el('button', 'sw'); b.dataset.c = c; b.style.setProperty('--c', c); b.setAttribute('aria-label', 'Colore ' + c);
    b.addEventListener('click', () => { K.color = c; renderK(); });
    return b;
  }));
  $('#kEmojis').replaceChildren(...EMOJIS.map(em => {
    const b = el('button', 'em-b'); b.textContent = em;
    b.addEventListener('click', () => { K.emoji = em; renderK(); });
    return b;
  }));
  $('#keypad').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-del')) K.buf = K.buf.slice(0, -1);
    else for (const d of b.textContent) { if (K.buf.length < 6 && !(K.buf === '' && d === '0')) K.buf += d; }
    renderK();
  });
  document.querySelectorAll('.chips button').forEach(b =>
    b.addEventListener('click', () => { kFromSecs(kSecs() + +b.dataset.add); renderK(); }));
  $('#kStart').addEventListener('click', () => {
    const def = kDef();
    closeSheet();
    const t = startTimer(def);
    renderActive();
    openFocus(t.id);
  });
  $('#kSave').addEventListener('click', () => {
    S.mine.push(kDef()); save(); renderTiles(); closeSheet();
    toast('Salvato nei tuoi timer');
  });
  $('#sheetBg').addEventListener('click', closeSheet);
}

/* ---------- ciclo principale ---------- */
function frame() {
  const now = Date.now();
  checkTimers(now);
  if (!F.el.hidden && S.focusId) updateFocus(now);
  else updateHome(now);
  requestAnimationFrame(frame);
}

/* ---------- avvio ---------- */
function boot() {
  load();
  renderTiles();
  renderActive();
  setupSheet();
  loadPresets();

  $('#fab').addEventListener('click', openSheet);
  $('#soundBtn').addEventListener('click', () => {
    Sound.unlock();
    setTimeout(() => Sound.chime(), 60);
    toast('🔔 Così suonerà. Non lo senti? Alza il volume.');
  });
  $('#unlockBanner').addEventListener('click', () => { Sound.unlock(); });

  $('#fBack').addEventListener('click', closeFocus);
  $('#fPlay').addEventListener('click', () => { const t = focused(); if (t) togglePause(t); });
  $('#fPlus').addEventListener('click', () => { const t = focused(); if (t) { plusMinute(t); toast('+1 minuto'); } });
  $('#fReset').addEventListener('click', () => { const t = focused(); if (t) restart(t); });
  $('#fRepeat').addEventListener('click', () => { const t = focused(); if (t) { restart(t); blipped.delete(t.id); } });
  $('#wakeDot').addEventListener('click', () => toast(Wake.s
    ? '☀️ Lo schermo resta acceso finché c\'è un timer attivo'
    : 'Schermo acceso non disponibile: imposta Blocco automatico su "Mai"'));
  // A timer scaduto, un tocco ovunque lo ferma (tranne "Ripeti" e "Indietro")
  F.el.addEventListener('click', e => {
    if (!F.el.classList.contains('done')) return;
    if (e.target.closest('#fRepeat, #fBack, #wakeDot')) return;
    stopFocused();
  });

  // iOS sblocca l'audio solo dopo un tocco: ogni tocco lo tiene pronto
  ['touchend', 'click', 'keydown'].forEach(ev =>
    document.addEventListener(ev, () => { Sound.unlock(); Wake.sync(); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Wake.sync(); });

  setInterval(() => {
    checkTimers(Date.now());
    const needSound = S.timers.some(t => t.status !== 'paused');
    $('#unlockBanner').hidden = !(needSound && !Sound.ok());
    Wake.sync();
  }, 1000);

  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
}
boot();
