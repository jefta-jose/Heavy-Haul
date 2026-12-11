// The missions sheet (2026-12-10): a card per offer with its stars and XP; one can be chosen, and choosing it again puts
// it down. PLAY chooses the middle card (pageAction in garage.js).
import { el, pageCard } from '../ui.js';

export function createMissionsPage(ctx) {
  const { $, decks, midOf, garageEl, go, sheet, render, renderTop, renderPlay, lockPlay, missions, formatCoins, nameOf,
    classCars, playable, choose } = ctx;

  function renderMissions() {
    if (!missions) return;
    const car = ctx.car, active = missions.active, cards = [];
    const row = (m, tag) => {
      const on = active?.id === m.id, stars = missions.starsFor?.(m) ?? 1, need = missions.needsFor?.(m);
      const pay = `+${missions.xpFor(m).toLocaleString('en-US')} XP${m.coins ? ` · +${formatCoins(m.coins)} coins` : ''}`;
      const body = [el('em', 'mstars', '★'.repeat(stars) + '☆'.repeat(3 - stars)), el('b', 'pc-goal', m.text)];
      if (m.story) body.push(el('i', 'pc-story', m.story));
      if (need) body.push(el('span', 'mneed', need.rank ? `Rank ${need.rank}: ${nameOf(need.car)}` : `Buy the ${nameOf(need.buy)}`));
      return pageCard({ label: m.title, kind: 'pc-mission', body, sub: pay, on, badge: on ? 'Chosen' : null,
        tag: tag === 'sig' ? 'Signature' : m.daily ? 'Daily' : m.weekly ? 'Weekly' : m.featured ? 'Featured' : null,
        // tapping the chosen one puts it down; PLAY chooses
        onClick: e => { if (e.currentTarget.classList.contains('mid') && on) pickMission(m); } });
    };    // the chosen truck's signature haul, when this is its home map; only missions are shown, no hints about other maps
    // (user, 2026-11-24)
    const sig = car && missions.signatureFor?.(car);
    if (sig) cards.push(() => row(sig, 'sig'));
    const offers = missions.offers.filter(m => m.id !== sig?.id);
    for (const m of offers) cards.push(() => row(m, m.daily || m.weekly ? 'feat challenge' : m.featured ? 'feat' : ''));
    // the chosen mission (else the first) starts in the middle; after a choice the same card stays there
    const key = `missions:${car.id}:${offers.map(m => m.id).join(',')}`, first = cards.length - offers.length;
    const chosen = offers.findIndex(m => m.id === active?.id);
    const items = [...(sig ? [sig] : []), ...offers];
    decks.missions.set({ key, rebuild: true, items: cards, make: f => f(), near: midOf('missions', items),
      at: decks.missions.key === key ? decks.missions.at : chosen >= 0 ? first + chosen : Math.min(first, cards.length - 1) });
    decks.missions.key = key;
  }
  // choose a mission (or put the chosen one down); a mission for one truck or class picks that truck
  function pickMission(m) {
    missions.choose(m.id, ctx.car);
    const on = missions.active?.id === m.id, want = on && m.car ? playable.get(m.car) : null;
    if (want && want.id !== ctx.car.id) { ctx.cls = want.class; ctx.browse = want; if (ctx.owns(want.id)) choose(want); }
    else if (on && m.class && ctx.car.class !== m.class) { const mine = classCars(m.class).filter(c => ctx.owns(c.id)).at(-1); if (mine) { ctx.cls = m.class; ctx.browse = mine; choose(mine); } }
    ctx.nearItem = null; renderMissions(); renderTop(); renderPlay();
  }
  function openMissions() { go('vehicle'); renderMissions(); sheet('missions'); }
  const action = x => missions?.active?.id === x.id ? null : { label: 'Choose', run: () => { pickMission(x); lockPlay(); } };
  $('gMenuMissions').addEventListener('click', () => { if (garageEl.dataset.sheet === 'missions') { sheet(null); render(); } else openMissions(); });
  $('missionsDone').addEventListener('click', () => { sheet(null); render(); });

  return { render: renderMissions, open: openMissions, action };
}
