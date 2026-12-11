// The sliding card row (2026-12-10): the spring, the drag and fling, the tilt and dim of the side cards, and the small
// set of cards it keeps in the DOM. Used by the Trucks and Seasons stage and by the Shop, Missions and Upgrade pages.
//
// The sliding row: every card sits at a float position, the middle one at 0; side cards shrink, tilt and dim.
// `wrap` rows go round (Trucks, Seasons); the pages' rows stop at their ends. `circle` rows (the pages) go round too, but
// draw each of their cards once, at its nearest place to the middle, so there are always cards to the left and right of
// the middle one and never the same card twice.

export function makeDeck(box, { stage = box, track = null, wrap: wraps = true, circle = false, guard = () => true, size }) {
  const slots = new Map();   // index (unbounded when the row wraps) -> card element
  let cfg = null, key = null, pos = 0, vel = 0, target = null, raf = 0, last = 0, near = null;
  let m = { step1: 1, step2: 1, side: .55 };
  const n = () => cfg?.items.length ?? 0, wrap = k => wraps ? ((k % n()) + n()) % n() : Math.max(0, Math.min(n() - 1, k));
  function measure() {
    const W = box.clientWidth || 1, H = box.clientHeight || 1, { w, h, side, gap } = size(W, H), sw = w * side;
    m = { step1: w / 2 + gap + sw / 2, step2: sw + gap, side };
    box.style.setProperty('--w', `${w}px`); box.style.setProperty('--h', `${h}px`);
  }
  // a card d places from the middle: moved out, tilted, shrunk and dimmed
  function pose(e, d) {
    const ad = Math.abs(d), a = Math.min(ad, 1), sc = 1 - (1 - m.side) * a, sign = Math.sign(d);
    const x = sign * (a * m.step1 + Math.max(ad - 1, 0) * m.step2);
    e.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) rotateY(${(-sign * a * 16).toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    e.style.opacity = ad <= 1.5 ? 1 : Math.max(0, 1 - (ad - 1.5) / 1.1);
    e.style.zIndex = String(100 - Math.round(ad * 10));
    e.style.setProperty('--a', a.toFixed(3)); e.style.setProperty('--s', sc.toFixed(4));
    e.classList.toggle('mid', ad < 0.5);
    e.style.visibility = ad > 2.6 ? 'hidden' : '';
  }
  // how far card i is from the middle, the short way round
  const offset = i => { const c = n(); let d = (((i - pos) % c) + c) % c; if (d > c / 2) d -= c; return d; };
  function draw() {
    if (!cfg) return;
    const count = n(), reach = count > 1 ? 3 : 0, base = Math.round(pos), keep = new Set();
    if (circle) {
      // draw only the cards near the middle (2026-12-10): a page's row can have dozens of offers and pictures, and the
      // ones more than three places out are hidden anyway (pose), so they need no element or image until they come in.
      // Elements stay in item order (not approach order), so the row reads and tests the same as when every card was drawn.
      const seen = new Set();
      for (let d = -reach; d <= reach && count; d++) {
        const i = wrap(base + d); if (seen.has(i)) continue; seen.add(i); keep.add(i);
      }
      for (let i = 0; i < count; i++) {
        if (!keep.has(i)) continue;
        let e = slots.get(i);
        if (!e) {
          e = cfg.make(cfg.items[i]); e.dataset.k = i; e.tabIndex = -1;
          // a side card only comes to the middle: its buttons do nothing until it is there
          e.addEventListener('click', ev => { const dd = offset(i); if (Math.abs(dd) >= 0.5) { ev.stopPropagation(); ev.preventDefault(); to(Math.round(target ?? pos) + Math.round(dd)); } }, true);
          slots.set(i, e); box.append(e);
        }
        pose(e, offset(i));
      }
    } else
    // a row that wraps draws the cards near the middle
    for (let k = wraps ? base - reach : 0; k <= (wraps ? base + reach : count - 1); k++) {
      const d = k - pos, ad = Math.abs(d);
      if (wraps && ad > 2.6) continue;
      keep.add(k);
      let e = slots.get(k);
      if (!e) {
        e = cfg.make(cfg.items[wrap(k)]); e.dataset.k = k; e.tabIndex = -1;
        // a side card only comes to the middle: its buttons do nothing until it is there
        e.addEventListener('click', ev => { if (k !== Math.round(target ?? pos)) { ev.stopPropagation(); ev.preventDefault(); to(k); } }, true);
        slots.set(k, e); box.append(e);
      }
      pose(e, d);
    }
    for (const [k, e] of slots) if (!keep.has(k)) { e.remove(); slots.delete(k); }
    const thumb = track?.firstElementChild;
    if (thumb && count > 1) { thumb.style.width = `${100 / count}%`; thumb.style.transform = `translateX(${(((pos % count) + count) % count * 100).toFixed(1)}%)`; }
    const at = count ? wrap(base) : null;
    if (at !== near) { near = at; if (at != null) cfg.near?.(at); }
  }
  // a critically damped spring: no bounce, and a flick's speed carries straight into it
  function tick(t) {
    const dt = Math.min(32, t - (last || t)); last = t;
    if (target != null) {
      const w = 0.018, acc = w * w * (target - pos) - 2 * w * vel;
      vel += acc * dt; pos += vel * dt;
      if (Math.abs(target - pos) < 0.0015 && Math.abs(vel) < 0.0002) {
        pos = target; vel = 0; const k = target; target = null; raf = 0; last = 0; draw(); cfg?.land?.(wrap(k)); return;
      }
    }
    draw(); raf = requestAnimationFrame(tick);
  }
  const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
  function to(k) { if (n() < 2) return; target = wraps ? k : Math.max(0, Math.min(n() - 1, k)); run(); }
  // dragging
  let drag = null;
  stage.addEventListener('pointerdown', e => {
    if (!cfg || n() < 2 || e.button > 0 || !guard(e)) return;
    drag = { id: e.pointerId, x0: e.clientX, pos0: pos, moving: false, pts: [[e.timeStamp, e.clientX]] };
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moving) {
      if (Math.abs(dx) < 6) return;
      drag.moving = true; drag.x0 = e.clientX; drag.pos0 = pos; target = null; vel = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    }
    pos = drag.pos0 - (e.clientX - drag.x0) / m.step1;
    if (!wraps) pos = Math.max(-0.35, Math.min(n() - 0.65, pos));
    drag.pts.push([e.timeStamp, e.clientX]); if (drag.pts.length > 8) drag.pts.shift();
    draw();
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moving) return;
    swallowClick();
    // finger speed over the last ~90 ms, in cards per ms
    const now = e.timeStamp, recent = d.pts.filter(p => now - p[0] < 90), p0 = recent[0] ?? d.pts[0];
    const v = now > p0[0] ? -(e.clientX - p0[1]) / (now - p0[0]) / m.step1 : 0;
    const fling = v * 260 * (1 + Math.abs(v) * 160);
    let k = Math.round(pos + Math.max(-14, Math.min(14, fling)));
    const start = Math.round(d.pos0);
    if (k === start && Math.abs(pos - d.pos0) > 0.12) k += Math.sign(pos - d.pos0);   // a short drag still moves one card
    vel = v; to(k);
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  // a drag must not also count as a tap on the card under the finger
  const swallowClick = () => { const stop = ev => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 400); };
  window.addEventListener('resize', () => { if (cfg && box.clientWidth) { measure(); draw(); } });
  // a card still sliding to the middle counts as picked: leaving the page or pressing PLAY mid-slide used to drop the pick
  // (the title and scene had already changed, but `land` never ran, so the map did not switch)
  function settle() {
    if (target == null || !cfg) return;
    if (raf) cancelAnimationFrame(raf); raf = 0; last = 0;
    const k = target, c = cfg; pos = k; vel = 0; target = null; draw(); c.land?.(wrap(k));
  }
  return {
    settle,
    set(next) {
      if (next.key !== key) settle();
      const same = next.key === key && cfg;
      cfg = next; box.classList.add('deck'); if (track) track.hidden = n() < 2;
      if (same && !next.rebuild) return;
      if (!same || target == null) { if (raf) cancelAnimationFrame(raf); raf = 0; target = null; vel = 0; pos = Math.max(0, next.at); }
      key = next.key; near = null;
      box.replaceChildren(); slots.clear();
      measure(); draw();
    },
    clear() {
      settle();
      if (raf) cancelAnimationFrame(raf); raf = 0; cfg = null; key = null; target = null; vel = 0; drag = null;
      slots.clear(); box.classList.remove('deck'); if (track) track.hidden = true;
    },
    go(d) { if (n() > 1) to(Math.round(target ?? pos) + d); },
    // the card in the middle (or on its way there), to keep it there when the row is redrawn
    get at() { return cfg ? wrap(Math.round(target ?? pos)) : 0; },
    // after the page opens: its real size is known only once it is shown
    refresh() { if (cfg && box.clientWidth) { measure(); draw(); } },
  };
}

export function deckSize(W, H) {
  const tall = W < H * 1.3, w = tall ? W * 0.8 : Math.min(W * 0.44, H * 1.6), h = Math.min(H - 30, w * (tall ? 0.78 : 0.76));   // room for the label above and the specs below
  return { w, h, side: tall ? 0.62 : 0.56, gap: Math.max(10, W * 0.02) };
}
