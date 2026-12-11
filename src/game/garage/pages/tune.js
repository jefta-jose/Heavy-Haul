// The upgrade sheet (2026-12-10): a card per tuning knob with its icon, level and the price of the next step, and the
// powers below. PLAY buys the next step (pageAction in garage.js), the small − sells one back.
import { KNOBS, POWERS, upgradeCost, STEP, MAX_LEVEL, clampLevel, saveTuning, savePowers } from '../../tuning.js';
import { el, pageCard } from '../ui.js';

export function createTunePage(ctx) {
  const { $, decks, midOf, garageEl, sheet, go, render, renderTop, renderSpec, renderPlay, lockPlay, shake, wallet,
    formatCoins, nameOf, gIcon, tuneOf, tuning, powers, onBuy, inView } = ctx;
  let tab = 'upgrades';
  const TUNE_TABS = [['upgrades', 'Upgrades', 'speed'], ['powers', 'Powers', 'power']];

  // one upgrade: its icon, level and pips; PLAY buys the next step (action), the small − sells one back
  function tuneTile(knob) {
    const t = tuneOf(ctx.car.id), n = MAX_LEVEL / STEP, level = clampLevel(t[knob.id]), full = level >= MAX_LEVEL;
    const bar = el('span', 'tbar');
    for (let i = 0; i < n; i++) bar.append(el('i', 'pip' + ((i + 1) * STEP <= level ? ' on' : '')));
    const pic = el('i', 'tpic'); pic.append(gIcon(knob.id));
    const card = pageCard({ label: knob.label, kind: 'pc-tune', body: [pic, bar], sub: full ? 'Max' : `Level ${level / STEP} / ${n}`, badge: full ? 'Max' : null, on: full });
    if (level > 0) {
      const minus = el('span', 'pc-minus', '−'); minus.setAttribute('role', 'button'); minus.setAttribute('aria-label', `Lower ${knob.label}`);
      minus.addEventListener('click', e => { if (!card.classList.contains('mid')) return; e.stopPropagation(); setLevel(knob, level - STEP); });
      card.querySelector('.hc-frame').append(minus);
    }
    return card;
  }
  // set a knob's level on the chosen truck, paying or refunding the difference; false when the coins are short
  function setLevel(knob, to) {
    const current = tuneOf(ctx.car.id), from = clampLevel(current[knob.id]), c = clampLevel(to), cost = upgradeCost(ctx.car, from, c);
    if (c === from) return false;
    if (cost > 0 && !wallet.spend(cost)) return false;
    if (cost < 0) wallet.add(-cost);
    if (c) current[knob.id] = c; else delete current[knob.id];
    saveTuning(tuning); if (cost > 0) onBuy?.(); renderTuning(); renderTop(); renderSpec();
    return true;
  }
  function renderTuneTabs() {
    const box = $('tuneTabs'); box.replaceChildren();
    for (const [id, label, ic] of TUNE_TABS) {
      const b = el('button', 'g-class' + (id === tab ? ' on' : ''));
      const svg = gIcon(ic); if (svg) b.append(svg);
      b.append(el('b', null, label));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === tab));
      b.addEventListener('click', () => { if (id !== tab) { tab = id; renderTuning(); } });
      box.append(b);
    }
  }
  function renderTuning() {
    const t = tuneOf(ctx.car.id), key = `upgrade:${ctx.car.id}:${tab}`;
    renderTuneTabs();
    // Engine (or the first power) starts in the middle; after a purchase the same card stays there
    const items = tab === 'powers' ? POWERS.map(power => ({ power })) : KNOBS.map(knob => ({ knob }));
    decks.upgrade.set({ key, rebuild: true, at: decks.upgrade.key === key ? decks.upgrade.at : 0, items,
      make: x => x.knob ? tuneTile(x.knob) : powerCard(x.power), near: midOf('upgrade', items) });
    decks.upgrade.key = key;
    $('tuneReset').disabled = !Object.keys(t).length;   // greyed out while the truck is stock
    $('tuneReset').style.visibility = tab === 'powers' ? 'hidden' : '';   // it resets upgrades only
    $('tuneCoins').textContent = formatCoins(wallet.coins);
    $('tuneFor').textContent = nameOf(ctx.car);
  }
  // powers: one at a time for this truck, kept until another is picked; tapping the one that is on turns it off
  function powerCard(power) {
    const on = power.id === powers[ctx.car.id], pic = el('i', 'tpic'); pic.append(gIcon(power.id));
    return pageCard({ label: power.label, kind: 'pc-power', body: [pic, el('small', 'pc-text', power.short ?? power.what)], badge: on ? 'On' : null, on,
      // tapping the one that is on takes it off; PLAY puts one on
      onClick: e => { if (!e.currentTarget.classList.contains('mid') || !on) return; delete powers[ctx.car.id]; savePowers(powers); renderTuning(); renderPlay(); } });
  }
  const equip = power => { powers[ctx.car.id] = power.id; savePowers(powers); renderTuning(); };

  // the PLAY button's offer for the middle card: the next upgrade step, or Equip
  function action(x) {
    if (x.knob) {
      const level = clampLevel(tuneOf(ctx.car.id)[x.knob.id]); if (level >= MAX_LEVEL) return null;
      const price = upgradeCost(ctx.car, level, level + STEP);
      return { label: '', coins: price, poor: wallet.coins < price, run: () => { if (setLevel(x.knob, level + STEP)) lockPlay(); else shake($('tuneCoins').parentElement); } };
    }
    if (x.power) return powers[ctx.car.id] === x.power.id ? null : { label: 'Equip', run: () => { equip(x.power); lockPlay(); } };
    return null;
  }

  $('tuneReset').addEventListener('click', () => {
    const t = tuneOf(ctx.car.id); for (const knob of KNOBS) wallet.add(-upgradeCost(ctx.car, clampLevel(t[knob.id]), 0));
    tuning[ctx.car.id] = {}; saveTuning(tuning); renderTuning(); render();
  });
  // only a truck the player owns can be upgraded: the button is off while an unbought one is in view
  $('gMenuTune').addEventListener('click', () => {
    if (!ctx.owns(inView().id)) { shake($('gMenuTune')); return; }
    if (garageEl.dataset.sheet === 'upgrade') { sheet(null); render(); return; }
    go('vehicle'); if (!ctx.owns(ctx.car.id)) return; tab = 'upgrades'; renderTuning(); sheet('upgrade');
  });
  $('tuneDone').addEventListener('click', () => { sheet(null); render(); });

  return { render: renderTuning, action, reset: () => { tab = 'upgrades'; } };
}
