import { PRODUCTS, HANGER } from './config.js';
import { createRenderer, MESH } from './gl.js';
import { createCloth } from './cloth.js';
import { sfx, unlock, setMuted, muted } from './audio.js';

const M = PRODUCTS.length;
const ORDER = [0,1,2,3,4,5, 3,5,1,0,4,2, 4,2,5,1,3,0];   // the rail repeats the six pieces, reshuffled
const N = ORDER.length;
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const money = (n) => '₹' + n.toLocaleString('en-IN');
const pad = (n) => String(n).padStart(2, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const asset = (p) => (window.__ASSETS__ && window.__ASSETS__[p]) || p;

// Hanger-space: the texture is TW x TH units, the hook rests on the rail at (600, PIVOT)
const TW = 1200, TH = 1300, PIVOT = 44;

const canvas = $('#gl');
const gfx = createRenderer(canvas);
const stage = $('#stage');

const state = { view: 'rail', index: 8, hover: -1, size: 'M', scroll: 8, scrollTarget: 8, side: 0 };
const q = new URLSearchParams(location.search);
const qItem = parseInt(q.get('item'), 10);
if (qItem >= 1 && qItem <= M) state.index = state.scroll = state.scrollTarget = ORDER.findIndex((pi, i) => pi === qItem - 1 && i >= 6);

const spring = (v) => ({ v, d: 0, t: v });
const flip = spring(0);
function step(s, dt, k, c) { s.d += ((s.t - s.v) * k - s.d * c) * dt; s.v += s.d * dt; }

const prod = PRODUCTS.map(() => ({ rail: null, shadow: null, front: null, back: null, imgF: null, imgB: null, heroF: null, heroB: null }));
const items = ORDER.map((pi, i) => ({
  p: PRODUCTS[pi], pi, i, tex: null, shadow: null,
  act: spring(i === state.index ? 1 : 0), hero: spring(0),
  theta: 0, omega: (i % 2 ? 1 : -1) * 0.6, bend: spring(0), px: null, vx: 0,
  drop: spring(reduced ? 0 : -1), cloth: createCloth(MESH.x, MESH.y, i * 1.7), pose: null,
}));

// ── layout ──────────────────────────────────────────────────────────────────
let L = {};
function layout() {
  const w = innerWidth, h = stage.clientHeight;
  const mobile = w < 760 && h > w * 1.05;
  const short = !mobile && h < 520;
  const dpr = Math.min(devicePixelRatio || 1, w < 900 ? 1.75 : 2);
  gfx.resize(w, h, dpr);
  L = { w, h, mobile };
  if (mobile) {
    L.railY = h * 0.34; L.activeH = Math.min(h * 0.34, w * 0.8); L.restH = Math.min(h * 0.22, w * 0.52);
    L.spacing = w * 0.17; L.push = w * 0.2;
    L.heroX = w * 0.5; L.heroY = h * 0.11; L.heroH = Math.min(h * 0.38, w * 0.98);
  } else {
    L.railY = h * (short ? 0.3 : 0.355); L.activeH = h * (short ? 0.5 : 0.4); L.restH = L.activeH * 0.64;
    L.spacing = w * 0.095; L.push = L.activeH * 0.36;
    L.heroX = w * 0.3; L.heroY = h * (short ? 0.12 : 0.13); L.heroH = Math.min(h * (short ? 0.7 : 0.74), w * 0.5);
  }
  const half = (w / 2) / L.spacing;
  L.lo = mobile ? Math.ceil(half - 0.25) : half - 0.25; L.lo = Math.min(L.lo, (N - 1) / 2); L.hi = N - 1 - L.lo;
  const root = document.documentElement.style;
  root.setProperty('--rail-y', L.railY + 'px');
  root.setProperty('--hero-x', L.heroX + 'px'); root.setProperty('--hero-y', L.heroY + 'px');
  root.setProperty('--label-y', Math.min(L.railY + L.activeH * 1.1, h - (mobile ? 150 : 170)) + 'px');
  document.body.classList.toggle('is-mobile', mobile);
  state.scrollTarget = clamp(state.scrollTarget, L.lo, L.hi); state.scroll = clamp(state.scroll, L.lo, L.hi);
}

function railSlots() {
  const sp = L.spacing;
  let act = 0, wi = 0;
  for (const it of items) { const a = clamp(it.act.v, 0, 1); act += a; wi += a * it.i; }
  const eng = clamp(act, 0, 1), idxF = act > 0.001 ? wi / act : state.index;
  return items.map((it) => L.w / 2 + (it.i - state.scroll) * sp + eng * L.push * Math.tanh((it.i - idxF) * 1.5));
}

// ── frame loop: one shared pendulum solver ──────────────────────────────────
let last = 0, time = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000 || 0.016, 0.033);
  last = now; time += dt;

  const piece = state.view === 'piece';
  // edge auto-scroll with the mouse, then glide scroll toward its target (phone: magnetic snap)
  if (!L.mobile && !piece && ptr.in && !drag.on) {
    const e = (ptr.x - L.w / 2) / (L.w / 2);
    if (Math.abs(e) > 0.74) state.scrollTarget = clamp(state.scrollTarget + Math.sign(e) * (Math.abs(e) - 0.74) / 0.26 * 3.4 * dt, L.lo, L.hi);
  }
  if (!drag.on) state.scroll += (state.scrollTarget - state.scroll) * Math.min(1, dt * (L.mobile ? 9 : 6.5));
  if (!L.mobile && !piece && ptr.in) updateHover();
  items.forEach((it) => {
    it.act.t = (piece ? it.i === state.index : it.i === state.hover) ? 1 : 0;
    it.hero.t = piece && it.i === state.index ? 1 : 0;
  });
  flip.t = state.side; step(flip, dt, 70, reduced ? 20 : 11);
  const slots = railSlots();
  const sub = 2, h = dt / sub;
  for (const it of items) for (let s = 0; s < sub; s++) {
    step(it.act, h, 130, reduced ? 26 : 19);
    step(it.hero, h, 85, reduced ? 20 : 14.5);
    step(it.drop, h, 60, 9);
  }

  gfx.clear();
  const ghost = items.reduce((m, it) => Math.max(m, it.hero.v), 0);
  const gm = clamp(ghost, 0, 1);
  

  const poses = items.map((it) => {
    const a = clamp(it.act.v, 0, 1), m = it.hero.v, mc = clamp(m, 0, 1);
    const railH = lerp(L.restH, L.activeH, a);
    const x = lerp(slots[it.i], L.heroX + (it.i === state.index ? heroDrag : 0), m);
    const y = lerp(L.railY, L.heroY, mc) + it.drop.v * L.h * 0.9;
    const H = lerp(railH, L.heroH, m);
    const restYaw = 1.12 + 0.07 * Math.sin(it.i * 2.1);
    const fy = it.i === state.index && piece ? (flip.v < 0.5 ? flip.v * Math.PI : (flip.v - 1) * Math.PI) : 0;
    const yaw = lerp(restYaw * (1 - a), 0, mc) + fy + clamp(it.vx * 0.00022, -0.55, 0.55);
    const alpha = it.i === state.index ? 1 : lerp(1, 0, gm);

    // pendulum: pivot acceleration drives the swing
    const vx = it.px === null ? 0 : (x - it.px) / dt;
    const ax = clamp((vx - it.vx) / dt, -14000, 14000);
    it.px = x; it.vx = lerp(it.vx, vx, 0.6);
    const amp = reduced ? 0.15 : 1;
    it.omega += (-22 * Math.sin(it.theta) - 2.3 * it.omega + ax / Math.max(H, 200) * 0.17 * amp) * dt;
    if (it.i === state.index && !reduced) it.omega += Math.sin(time * 1.9) * (piece ? 0.11 : 0.05) * dt;
    it.theta = clamp(it.theta + it.omega * dt, -0.36, 0.36);
    it.bend.t = -it.omega * 0.035;
    step(it.bend, dt, 110, 9);
    const turn = (it.omega - (it.prevOmega || 0)) / dt; it.prevOmega = it.omega;
    it.cloth.step(dt, {
      x: reduced ? 0 : clamp(-vx / Math.max(H, 200) * 5 - ax / Math.max(H, 200) * 0.12 - turn * 0.35, -9, 9),
      breeze: reduced ? 0 : it.i === state.index ? 1.1 : 0.25,
    });
    it.pose = { x, y, H };
    return { it, x, y, H, yaw, alpha, z: a * 0.5 + mc * 2 + it.i * 1e-4 };
  });

  for (const o of poses.sort((a, b) => a.z - b.z)) {
    const { it } = o;
    const P = prod[it.pi];
    if (!P.rail || o.alpha < 0.01) continue;
    const s = o.H / 1100;                       // screen px per hanger unit
    if (o.x < -TW * s || o.x > L.w + TW * s) continue;
    let tex = P.rail, shadow = P.shadow;
    if (it.hero.v > 0.3) { const ht = flip.v > 0.5 ? heroTex(it.pi, 1) : heroTex(it.pi, 0); if (ht) tex = ht; }
    gfx.draw(tex, {
      x: o.x, y: o.y, w: TW * s, h: TH * s, anchorY: PIVOT / TH,
      swing: it.theta, yaw: o.yaw, bend: clamp(it.bend.v, -0.09, 0.09),
      offsets: it.cloth.offsets, phase: it.i * 1.7, alpha: o.alpha,
    }, o.alpha > 0.5 ? shadow : null);
  }

  // label tracks under the hovered garment
  const hv = state.hover;
  const lb = $('#label'); lb.style.opacity = hv >= 0 && !piece ? 1 : 0;
  if (hv >= 0) { const lx = clamp(slots[hv], 100, L.w - 100); lb.style.transform = `translate3d(${lx}px,0,0) translateX(-50%)`; }
  const span = L.hi - L.lo || 1; $('#prog i').style.left = clamp((state.scroll - L.lo) / span, 0, 1) * 70 + '%';
  requestAnimationFrame(frame);
}

// ── views ───────────────────────────────────────────────────────────────────
let labelTimer;
function ripple(k, dir = 1) { if (!reduced) items[state.index].cloth.kick(k, dir); }
function touchCloth(x, y, dx, dy) {
  const it = items[state.index], o = it.pose;
  if (reduced || !o) return;
  const w = TW * o.H / 1100, h = TH * o.H / 1100;
  const u = (x - o.x) / w + 0.5, v = (y - o.y) / h + PIVOT / TH;
  if (u > 0 && u < 1 && v > 0 && v < 1.05) it.cloth.poke(u, v, dx / w, dy / h);
}
function syncText(animate = true) {
  const p = items[state.index].p, pi = items[state.index].pi;
  const apply = () => {
    $('#label-name').textContent = p.name;
    $('#label-price').textContent = money(p.price);
    $('#title').textContent = p.name;
    $('#colorway').textContent = p.colorway;
    $('#price').textContent = money(p.price);
    $('#cname').textContent = p.name;
    $('#idx').textContent = `${pad(pi + 1)} / ${pad(M)}`;
    $('#counter').textContent = `${pad(pi + 1)} / ${pad(M)}`;
    $('#live').textContent = `${p.name}, ${p.price} rupees`;
    document.body.classList.remove('swapping');
  };
  clearTimeout(labelTimer);
  if (!animate) return apply();
  document.body.classList.add('swapping');
  labelTimer = setTimeout(apply, 110);
}
function setIndex(i, sound = true) {
  i = clamp(i, 0, N - 1);
  if (i === state.index) return;
  state.index = i;
  ripple(1);
  resetAdd();
  syncText();
  if (sound) sfx.hover(items[i].pi);
}
function go(i) { i = clamp(Math.round(i), 0, N - 1); state.scrollTarget = clamp(i, L.lo, L.hi); state.hover = i; setIndex(i); }
function setSide(v) { state.side = v; document.querySelectorAll('#views button').forEach((b) => b.setAttribute('aria-selected', +b.dataset.v === v)); heroTex(items[state.index].pi, v); }
function cycle(dir) {
  const next = (state.index + dir + N) % N;
  state.scrollTarget = clamp(next, L.lo, L.hi);
  setIndex(next, false);
  ripple(1, -dir);
  state.size = 'M'; renderSizes(); setSide(0); flip.v = 0; flip.d = 0;
  items[state.index].omega += dir * 3;
  sfx.cycle(dir);
}
// hovered item from the un-parted slot geometry (stable: the parting never changes the choice)
function updateHover() {
  const inBand = ptr.y > L.railY - 36 && ptr.y < L.railY + L.activeH * 1.08;
  const i = inBand ? Math.round((ptr.x - L.w / 2) / L.spacing + state.scroll) : -1;
  const h = i >= 0 && i < N ? i : -1;
  if (h !== state.hover) { state.hover = h; if (h >= 0) { setIndex(h); } }
  $('#ring').classList.toggle('big', h >= 0);
}
function setView(view, sound = true) {
  if (state.view === view) return;
  state.view = view;
  const piece = view === 'piece';
  document.body.classList.toggle('view-piece', piece);
  $('#left').tabIndex = piece ? 0 : -1;
  $('#panel').inert = !piece;
  if (piece) { state.hover = -1; state.side = 0; flip.v = flip.t = 0; flip.d = 0; document.querySelectorAll('#views button').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === '0')); heroTex(items[state.index].pi, 0); }
  else { state.scrollTarget = clamp(state.index, L.lo, L.hi); state.hover = L.mobile ? Math.round(state.scrollTarget) : -1; }
  $('#rail-ui').inert = piece;
  resetAdd();
  if (sound) piece ? sfx.select() : sfx.back();
  ripple(1);
  if (piece) items[state.index].omega += 1.1;
}

// ── bag ─────────────────────────────────────────────────────────────────────
let bag = [];
try {
  bag = JSON.parse(localStorage.getItem('overt-bag') || '[]')
    .filter((l) => PRODUCTS[l.i] && l.qty > 0 && 'S M L XL'.split(' ').includes(l.size));
} catch { bag = []; }
const count = () => bag.reduce((a, l) => a + l.qty, 0);
function renderBag(pop) {
  try { localStorage.setItem('overt-bag', JSON.stringify(bag)); } catch { /* private mode */ }
  const n = count(), btn = $('#bag-btn');
  $('#bag-count').textContent = pad(n);
  btn.classList.toggle('filled', n > 0);
  btn.setAttribute('aria-label', `Open bag, ${n} items`);
  if (pop) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
  $('#lines').innerHTML = bag.length ? bag.map((l, k) => {
    const p = PRODUCTS[l.i];
    return `<li><img src="${asset(p.image)}" alt=""><div><b>${p.name}</b><span>Size ${l.size} · ${money(p.price)}</span>
      <div class="qty"><button data-k="${k}" data-a="-" aria-label="One less ${p.name}">−</button><i>${l.qty}</i>
      <button data-k="${k}" data-a="+" aria-label="One more ${p.name}">+</button>
      <button class="rm" data-k="${k}" data-a="x">Remove</button></div></div></li>`;
  }).join('') : '<li class="empty">Your bag is empty.</li>';
  $('#subtotal').textContent = money(bag.reduce((a, l) => a + l.qty * PRODUCTS[l.i].price, 0));
  $('#checkout').disabled = !bag.length;
}
function addToBag() {
  const pi = items[state.index].pi;
  const line = bag.find((l) => l.i === pi && l.size === state.size);
  line ? line.qty++ : bag.push({ i: pi, size: state.size, qty: 1 });
  $('#add').classList.add('done'); $('#add').textContent = 'In the bag';
  renderBag(true); sfx.latch();
}
function resetAdd() { $('#add').classList.remove('done'); $('#add').textContent = 'Add to bag'; }
const ptr = { x: 0, y: 0, in: false };
let opener;
function drawer(open) {
  if (open) opener = document.activeElement;
  document.body.classList.toggle('bag-open', open);
  $('#drawer').inert = !open;
  for (const s of ['#stage', '#top']) $(s).inert = open;
  $('#checkout').textContent = 'Checkout';
  (open ? $('#close') : opener)?.focus?.({ preventScroll: true });
  sfx.pop();
}
function renderSizes() {
  document.querySelectorAll('#sizes button').forEach((b) => b.setAttribute('aria-pressed', b.textContent === state.size));
}

// ── input ───────────────────────────────────────────────────────────────────
const drag = { on: false, x: 0, y: 0, lx: 0, lt: 0, v: 0, moved: 0, start: 0 };
let heroDrag = 0;
function hit(x, y) {
  if (y < L.railY - 50 || y > L.railY + L.activeH * 1.08) return -1;
  const slots = railSlots();
  let best = -1, bd = 1e9;
  slots.forEach((sx, i) => { const d = Math.abs(sx - x); if (d < bd) { bd = d; best = i; } });
  return bd < Math.max(L.spacing * 0.9, L.activeH * 0.22) ? best : -1;
}

canvas.addEventListener('pointerdown', (e) => {
  Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, lx: e.clientX, lt: e.timeStamp, v: 0, moved: 0, start: state.scroll });
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const x = e.clientX, dx = x - drag.lx, dtm = Math.max(e.timeStamp - drag.lt, 8);
  drag.v = lerp(drag.v, dx / dtm, 0.5); drag.lx = x; drag.lt = e.timeStamp;
  drag.moved = Math.max(drag.moved, Math.hypot(x - drag.x, e.clientY - drag.y));
  ptr.x = x; ptr.y = e.clientY; ptr.in = e.pointerType === 'mouse';
  if (state.view === 'piece') { if (drag.on) heroDrag = (x - drag.x) * 0.45; touchCloth(x, e.clientY, dx, e.movementY || 0); return; }
  if (drag.on && drag.moved > 9) {
    state.scroll = clamp(drag.start - (x - drag.x) / L.spacing, L.lo - (L.mobile ? 0.35 : 0.2), L.hi + (L.mobile ? 0.35 : 0.2));
    state.scrollTarget = clamp(state.scroll, L.lo, L.hi);
    if (L.mobile) go(Math.round(state.scroll)); else { state.hover = -1; $('#ring').classList.remove('big'); }
  } else if (!L.mobile && e.pointerType === 'mouse') {
    updateHover();
    if (state.hover >= 0) { items[state.index].omega += clamp(dx * 0.006, -0.25, 0.25); touchCloth(x, e.clientY, dx, e.movementY || 0); }
  }
});
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { ptr.in = false; if (!drag.on) { state.hover = -1; $('#ring').classList.remove('big'); } } });
function release(e) {
  if (!drag.on) return;
  drag.on = false;
  const dx = e.clientX - drag.x, tap = drag.moved < 9 && e.type === 'pointerup';
  if (state.view === 'piece') {
    heroDrag = 0;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) cycle(dx < 0 ? 1 : -1);
    else if (tap) { items[state.index].omega += (e.clientX < L.heroX ? 1 : -1) * 1.2; touchCloth(e.clientX, e.clientY, (e.clientX < L.heroX ? 40 : -40), 0); }
  } else if (tap) {
    const i = hit(e.clientX, e.clientY);
    if (i < 0) return;
    if (!L.mobile || i === state.index && Math.abs(i - state.scroll) < 0.6) { setIndex(i, false); setView('piece'); }
    else go(i);
  } else {
    const fling = e.timeStamp - drag.lt > 90 ? 0 : clamp(-drag.v * 260 / L.spacing, -4, 4);
    if (L.mobile) go(state.scroll + fling); else state.scrollTarget = clamp(state.scroll + fling, L.lo, L.hi);
  }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

let wheelAt = 0;
canvas.addEventListener('wheel', (e) => {
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (state.view === 'piece') { if (Math.abs(d) < 8 || e.timeStamp - wheelAt < 260) return; wheelAt = e.timeStamp; cycle(Math.sign(d)); return; }
  e.preventDefault();
  const t = clamp(state.scrollTarget + d / L.spacing * 0.85, L.lo, L.hi);
  if (L.mobile) { if (Math.abs(d) < 8 || e.timeStamp - wheelAt < 260) return; wheelAt = e.timeStamp; go(Math.round(state.scrollTarget) + Math.sign(d)); return; }
  state.scrollTarget = t;
}, { passive: false });

addEventListener('keydown', (e) => {
  unlock();
  if (document.body.classList.contains('bag-open')) { if (e.key === 'Escape') drawer(false); return; }
  if (e.key === 'Escape') setView('rail');
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    state.view === 'piece' ? cycle(dir) : go((state.hover >= 0 ? state.hover : state.index) + dir);
  } else if (e.key === 'Enter' && e.target === document.body && state.view === 'rail') { if (state.hover < 0) state.hover = state.index; setView('piece'); }
});

addEventListener('pointerdown', unlock, true);
$('#left').onclick = () => setView('rail');
$('#view').onclick = () => { if (state.hover >= 0) setIndex(state.hover, false); else setIndex(clamp(Math.round(state.scroll), 0, N - 1), false); setView('piece'); };
document.querySelectorAll('#views button').forEach((b) => (b.onclick = () => { if (+b.dataset.v === state.side) return; setSide(+b.dataset.v); sfx.cycle(state.side ? 1 : -1); items[state.index].omega += state.side ? 2.2 : -2.2; }));
$('#vpp').onclick = () => { sfx.pop(); const b = $('#vpp'); b.textContent = 'Demo store'; setTimeout(() => (b.textContent = 'View product page'), 1400); };
$('#prev').onclick = () => cycle(-1);
$('#next').onclick = () => cycle(1);
$('#add').onclick = addToBag;
$('#bag-btn').onclick = () => drawer(true);
$('#close').onclick = $('#scrim').onclick = () => drawer(false);
$('#checkout').onclick = (e) => { e.target.textContent = 'Demo store, no payment taken'; sfx.latch(); };
$('#sfx').onclick = () => {
  setMuted(!muted);
  $('#sfx').classList.toggle('off', muted);
  $('#sfx').setAttribute('aria-pressed', !muted);
  sfx.pop();
};
$('#sizes').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  state.size = b.textContent; renderSizes(); resetAdd(); sfx.pop();
};
$('#lines').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const k = +b.dataset.k, a = b.dataset.a;
  if (a === '+') bag[k].qty++;
  if (a === '-') bag[k].qty--;
  if (a === 'x' || bag[k].qty < 1) bag.splice(k, 1);
  renderBag(); sfx.pop(); $('#close').focus();
};

// gentle tilt impulse on phones
let lastG = null, tiltOn = false;
function tilt(e) {
  if (e.gamma == null || reduced) return;
  if (lastG !== null) { const d = clamp(e.gamma - lastG, -6, 6); items.forEach((it) => { it.omega += d * 0.018; }); }
  lastG = e.gamma;
}
addEventListener('click', () => {
  if (tiltOn || !window.DeviceOrientationEvent || !matchMedia('(pointer: coarse)').matches) return;
  tiltOn = true;
  const listen = () => addEventListener('deviceorientation', tilt);
  if (DeviceOrientationEvent.requestPermission)
    DeviceOrientationEvent.requestPermission().then((r) => r === 'granted' && listen()).catch(() => {});
  else listen();
});

// cursor
if (matchMedia('(pointer: fine)').matches) {
  document.body.classList.add('fine');
  const ring = $('#ring');
  addEventListener('pointermove', (e) => {
    ring.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
    ring.classList.add('on');
    if (e.target !== canvas) ring.classList.toggle('big', !!e.target.closest('button,a'));
  });
  document.documentElement.addEventListener('pointerleave', () => ring.classList.remove('on'));
}

// ── boot ────────────────────────────────────────────────────────────────────
const load = (src) => new Promise((res, rej) => {
  const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Missing image: ' + src)); im.src = asset(src);
});
function trim(im) { // ignore transparent margins so any cutout drops in
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++)
    if (d[(j * c.width + i) * 4 + 3] > 10) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  return x1 > x0 ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : [0, 0, im.width, im.height];
}
function drawTag(x, p) { // white price tag hanging off the hook, in hanger units
  x.save(); x.lineCap = 'round';
  x.strokeStyle = 'rgba(25,25,25,.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(598, 112); x.quadraticCurveTo(584, 150, 556, 176); x.stroke();
  x.translate(556, 176); x.rotate(-0.13);
  x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 16; x.shadowOffsetY = 7;
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-70, 0, 140, 78, 8); x.fill();
  x.shadowColor = 'transparent'; x.strokeStyle = '#d6d6d6'; x.lineWidth = 2; x.stroke();
  x.fillStyle = '#c4c4c4'; x.beginPath(); x.arc(0, 13, 5.5, 0, 7); x.fill();
  x.fillStyle = '#0d0d0e'; x.font = '700 34px Inter, Helvetica, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(money(p.price), 0, 51); x.restore();
}
function compose(hanger, garment, p, size, opt = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.scale(size / TW, size / TH);
  const [sx, sy, sw, sh] = trim(garment);
  const h = p.height, w = Math.min(TW, h * sw / sh), left = (TW - w) / 2;
  const { half, drop } = p.hanger || { half: 170, drop: 0 };
  const hang = () => {                       // hook stays on the rail; only the wooden body moves down
    x.drawImage(hanger, 0, 0, TW, 140, 0, 0, TW, 140);
    if (drop) x.drawImage(hanger, 560, 120, 80, 25, 560, 120, 80, drop + 25);
    x.drawImage(hanger, 0, 140, TW, 260, 0, 140 + drop, TW, 260);
  };
  // 1. hanger behind the garment (arms trimmed so they stay inside the shoulders)
  x.save(); x.beginPath(); x.rect(TW / 2 - 60, 0, 120, 160 + drop); x.rect(TW / 2 - half, 140, half * 2, 260); x.clip(); hang(); x.restore();
  // 2. the garment (mirrored when no separate back photo exists)
  x.save(); if (opt.mirror) { x.translate(TW, 0); x.scale(-1, 1); }
  x.drawImage(garment, sx, sy, sw, sh, left, p.top, w, w * sh / sw); x.restore();
  // 3. the hanger again, only inside the neck opening, so it sits in the collar
  if (p.neck && !opt.back) {
    x.save(); x.beginPath();
    p.neck.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](left + u * w, p.top + v * h));
    x.closePath(); x.clip();
    x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 16 * size / TW; x.shadowOffsetY = 12 * size / TH;
    hang(); x.restore();
  }
  if (opt.tag) drawTag(x, p);
  return c;
}
let hangerImg = null;
const HSIZE = () => (innerWidth < 760 ? 1024 : 2048);
function heroTex(pi, side) { // built on demand (cached): clean version without the price tag
  const P = prod[pi], key = side ? 'heroB' : 'heroF';
  if (P[key]) return P[key];
  if (!hangerImg || !P.imgF) return null;
  const back = side && P.imgB;
  const c = compose(hangerImg, back ? P.imgB : P.imgF, PRODUCTS[pi], HSIZE(), { mirror: side && !P.imgB, back: !!side });
  return (P[key] = gfx.texture(c));
}
async function boot() {
  if (!gfx) throw new Error('This browser has WebGL turned off.');
  layout(); syncText(false); renderSizes(); renderBag();
  $('#panel').inert = true; $('#drawer').inert = true;
  const bar = $('#load-bar'), num = $('#load-num');
  let done = 0;
  const tick = () => { done++; const k = done / (M + 2); bar.style.transform = `scaleX(${k})`; num.textContent = String(Math.round(k * 100)).padStart(3, '0'); };
  try { await Promise.race([document.fonts.load('700 34px Inter'), new Promise((r) => setTimeout(r, 1500))]); } catch { /* offline: system font */ }
  tick();
  hangerImg = await load(HANGER); tick();
  const images = await Promise.all(PRODUCTS.map((p) => Promise.all([load(p.image), p.back ? load(p.back).catch(() => null) : null]).then((r) => (tick(), r))));
  images.forEach(([im, back], pi) => {
    const P = prod[pi]; P.imgF = im; P.imgB = back;
    const full = compose(hangerImg, im, PRODUCTS[pi], 1024, { tag: true });
    P.rail = gfx.texture(full);
    const tiny = document.createElement('canvas'); tiny.width = tiny.height = 48;
    tiny.getContext('2d').drawImage(full, 0, 0, 48, 48);
    const small = document.createElement('canvas'); small.width = small.height = 256;
    const sc = small.getContext('2d'); sc.imageSmoothingQuality = 'high'; sc.drawImage(tiny, 0, 0, 256, 256);
    P.shadow = gfx.texture(small);
  });
  requestAnimationFrame(frame);
  setTimeout(() => PRODUCTS.forEach((_, pi) => setTimeout(() => heroTex(pi, 0), 400 + pi * 350)), 1200);
  setTimeout(() => {
    document.body.classList.add('ready');
    items.forEach((it, i) => setTimeout(() => { it.drop.t = 0; }, reduced ? 0 : i * 55));
    if (L.mobile) state.hover = Math.round(state.scroll);
    if (q.get('view') === 'piece') { state.hover = state.index; setView('piece', false); }
    if (q.get('bag') === 'open') drawer(true);
  }, reduced ? 0 : 450);
}
addEventListener('resize', layout);
boot().catch((e) => { $('#load-num').textContent = e.message; });
