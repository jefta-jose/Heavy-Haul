import { formatCoins } from './format.js';
// The garage ("Basecamp", 2026-11-18): the map being played, blurred, is the room. The buttons stand in a slanted rail down the left
// (SEASONS, TRUCKS, MISSIONS, UPGRADE), PLAY sits in the bottom right corner, and every page has the same arrangement: its title top
// left, a row of cards with the middle one large, the numbers under it. All of it is laid out in game.css.
//   Trucks: the page the garage opens on, always (user, 2026-11-19), and the one any other page closes back to. The class tabs at
//           the top; the class's trucks as cards, swiped left and right. An owned truck in the middle is the one PLAY drives; for
//           an open one PLAY becomes BUY with its price, a locked one shows the rank it needs. A truck once bought is
//           kept: there is no selling (user, 2026-11-22); only upgrades can be reset for their coins back.
//   Seasons: every map as a card, the owned ones first; swiping (or tapping a side card) moves to the next, and an owned one in
//            the middle is the map at once. Two maps are free; on any other PLAY becomes BUY with its price in coins (season-pass.js).
//            Planned maps show locked and are skipped over for PLAY. The room behind changes with it.
//   Shop: a sheet too (SHOP, or a tap on the coins): bundles, single trucks, coins and ranks (shop.js), bought through the
//         store (store.js; free while testing). A truck bought there is owned whatever its rank.
//   Upgrade and Missions: sheets over the stage (sheet()), four tall cards in a row: one per tuning knob with its level and the
//            price of the next step and the powers under them, or the missions on offer.
// Every car carries its own load (part of its art and weight). Each car can be tuned (tuning.js): the run uses the tuned copy,
// saved per car. Trucks open by rank (progress.js); each class's weakest truck is free. Picking a map is instant: the map itself is
// swapped behind the drive loading screen (main.js).

import { deriveSpecs } from '../../tools/lib/specs.js';
import { wallet } from './wallet.js';
import { seasonPass } from './season-pass.js';
import { FREE_SEASONS } from '../game-config.js';
import { trapFocus } from './focus-trap.js';
import { makeDeck, deckSize } from './garage/deck.js';
import { el } from './garage/ui.js';
import { applyTuning, withPower, clampLevel, loadTuning, saveTuning, validLevels, loadPowers, savePowers } from './tuning.js';
import { vehicleStage } from './garage/pages/vehicle.js';
import { seasonStage } from './garage/pages/seasons.js';
import { createTunePage } from './garage/pages/tune.js';
import { createMissionsPage } from './garage/pages/missions.js';
import { createShopPage } from './garage/pages/shop.js';

const $ = id => document.getElementById(id);
// a car's whole weight on the road: empty, wheels and load
const grossTonnes = c => (c.physics.mass + c.physics.wheelMass * c.rig.axles.length) / 1000 + (c.physics.load?.massT ?? 0);

export function createGarage({ content, progress, missions, onSelect, onStart, onBuy, onSeason }) {
  const classes = content.roster.classes, rank = Object.fromEntries(classes.map((c, i) => [c.id, i]));
  const rosterOf = id => content.roster.cars.find(c => c.id === id);
  const playable = new Map(content.cars.map(c => [c.id, c]));
  const unlockOf = id => rosterOf(id)?.unlockRank ?? rosterOf(id)?.tier ?? 0;
  const orderOf = id => rosterOf(id)?.order ?? 0;
  const order = [...content.cars].sort((a, b) => rank[a.class] - rank[b.class] || unlockOf(a.id) - unlockOf(b.id) || orderOf(a.id) - orderOf(b.id));
  const owns = id => progress?.owns(id) ?? true, isOpen = id => progress?.isOpen(id) ?? true;
  const nameOf = c => `${c.name}${c.number ? ' ' + c.number : ''}`;
  // the truck PLAY drives: the last one picked, kept on this device
  let saved = null; try { saved = localStorage.getItem('haul.car'); } catch (e) {}
  let car = [saved, content.defaultCar].map(id => playable.get(id)).find(c => c && owns(c.id)) || order.find(c => owns(c.id)) || order[0];
  const tuning = loadTuning();
  const tuneOf = id => (tuning[id] = validLevels(playable.get(id) ?? car, tuning[id] ?? {}));
  const powers = loadPowers();
  const tunedOf = c => withPower(applyTuning(c, tuning[c.id]), powers[c.id]);
  // all the screen art, for the style sheet
  for (const [id, uri] of Object.entries(content.hud)) document.documentElement.style.setProperty(`--hud-${id}`, `url("${uri}")`);
  const icon = id => $('classIcons').content.querySelector(`[data-icon="class-${id}"] svg`)?.cloneNode(true);
  const gIcon = id => $('garageIcons').content.querySelector(`[data-icon="garage-${id}"] svg`)?.cloneNode(true) ?? '';

  // ---------- seasons: every map, its card picture (its own card art if it has one, else its panorama) ----------
  const ownsSeason = s => s.status === 'playable' && seasonPass.owns(s.id);
  // owned maps first, then the ones to buy, then the planned ones, each group in the season order the build gives
  const seasonRank = s => ownsSeason(s) ? 0 : s.status === 'playable' ? 1 : 2;
  const allSeasons = (content.seasons ?? [{ id: content.season.id, name: content.season.name, status: 'playable' }]);
  let seasonList = [...allSeasons].sort((a, b) => seasonRank(a) - seasonRank(b));
  const sortSeasons = () => { seasonList = [...allSeasons].sort((a, b) => seasonRank(a) - seasonRank(b)); };
  const seasonPic = id => {
    const s = content.playableSeasons?.find(x => x.season.id === id);
    const path = s && (s.art.card ?? s.art.backdrop);
    return path ? content.seasonAssets?.[path] : null;
  };
  const hasCardArt = id => !!content.playableSeasons?.find(x => x.season.id === id)?.art.card;
  let seasonId = content.season.id;   // the map PLAY drives on (main.js swaps the world behind the drive loader)

  // ---------- pages ----------
  let page = 'vehicle', browse = car, cls = car.class, seasonAt = 0;
  // a class's trucks, the owned ones first (a rank 17 truck bought in the shop comes before a rank 2 one not yet bought), each
  // group weakest to strongest
  const classCars = c => order.filter(x => x.class === c).sort((a, b) => owns(b.id) - owns(a.id));
  const garageEl = $('garage');
  // Shop, Missions and Upgrade are pages (user, 2026-11-24): their cards live in the stage, in the same space as the Trucks
  // and Seasons cards, so the bottom bar is never covered and always moves between pages
  for (const id of ['tuneOv', 'missionsOv', 'shopOv']) $('hcStage').append($(id));
  // the stage's title, also written huge behind the truck (the stage's data-name, drawn by game.css)
  const setTitle = t => { $('hcTitle').textContent = t; $('hcStage').dataset.name = t; };
  // the room: the map PLAY drives on (or the one in the middle while browsing maps), blurred behind everything
  let sceneFor = null;
  const setScene = id => { if (id === sceneFor) return; sceneFor = id; const pic = seasonPic(id); garageEl.style.setProperty('--g-scene', pic ? `url("${pic}")` : 'none'); };
  // UPGRADE and MISSIONS open a sheet over the stage (laid out like a page by game.css); its rail button lights while it is open,
  // tapping it again closes it, and opening any other page closes it too
  const SHEETS = [['upgrade', 'tuneOv', 'gMenuTune'], ['missions', 'missionsOv', 'gMenuMissions'], ['shop', 'shopOv', 'gMenuShop']];
  const traps = new Map();
  function sheet(name) {
    for (const [id, ov, btn] of SHEETS) {
      $(ov).hidden = name !== id; $(btn).classList.toggle('on', name === id);
      // only the open dialog takes keyboard focus, and closing it puts focus back where it was (2026-12-10)
      if (name === id && !traps.has(id)) traps.set(id, trapFocus($(ov)));
      else if (name !== id && traps.has(id)) { traps.get(id)(); traps.delete(id); }
    }
    if (name) garageEl.dataset.sheet = name; else delete garageEl.dataset.sheet;
    if (name) requestAnimationFrame(() => decks[name]?.refresh());
    $('hcVehicle').classList.toggle('on', !name && page === 'vehicle');   // only the open sheet's button is lit
    renderPlay();   // PLAY offers what the open page's middle card needs, or plays again once it is closed
  }
  function go(next) {
    if (garageEl.dataset.sheet) sheet(null);
    if (next === page) next = 'vehicle';   // a page's own button closes it, back to the trucks
    page = next; garageEl.dataset.page = page;
    browse = car; cls = car.class;   // a truck only looked at (not owned) is let go
    if (page === 'seasons') seasonAt = Math.max(0, seasonList.findIndex(s => s.id === seasonId));
    render();
  }

  // one stage card: a label over a framed picture; `kind` picks how the picture fills the frame
  function card(where, { label, sub, pic, kind, locked, onClick, cardArt }) {
    const b = el('button', `hc-card ${where}${locked ? ' locked' : ''}`);
    b.append(el('span', 'hc-label', label ?? ''));
    const frame = el('span', `hc-frame ${kind}`);
    // a truck stands in its own box, so its lit floor line sits right under its wheels whatever its shape
    if (pic && kind === 'car') { const img = el('img'), stand = el('span', 'hc-truck'); img.src = pic; img.alt = ''; img.draggable = false; stand.append(img); frame.append(stand); }
    else if (pic) frame.style.backgroundImage = `url("${pic}")`;
    if (kind === 'scene' && cardArt) frame.classList.add('card-art');
    if (locked) { const lock = el('span', 'hc-lock'); lock.append(gIcon('lock'), el('b', null, locked)); frame.append(lock); }
    if (sub) frame.append(el('span', 'hc-sub', sub));
    b.append(frame);
    if (onClick) b.addEventListener('click', onClick); else b.tabIndex = -1;
    return b;
  }
  const carTag = c => !owns(c.id) ? (isOpen(c.id) ? null : `Rank ${unlockOf(c.id)}`) : null;
  const carSub = c => owns(c.id) ? `${classes[rank[c.class]]?.name ?? ''} · ${c.drive ?? ''}` : isOpen(c.id) ? `${formatCoins(progress.price(c.id))} coins` : 'Locked';

  // rebuild: false keeps the sliding row as it is (a swipe landing); true redraws its cards (a purchase, a new class)
  function renderStage(rebuild = true) {
    if (page === 'seasons') seasonStage(ctx, rebuild);
    else vehicleStage(ctx, rebuild);
    renderSpec();
  }
  // the numbers under the middle card: the truck's live specs, or nothing for a map
  function renderSpec() {
    const spec = $('gSpec'); spec.replaceChildren();
    const c = page === 'vehicle' ? browse : null;
    spec.hidden = !c; if (!c) return;
    const t = tunedOf(c), live = deriveSpecs(t), load = t.load ?? rosterOf(c.id)?.load;
    for (const [k, v] of [['Power', `${live.powerKw} kW`], ['Top speed', `${live.topSpeedKmh} km/h`], ['Gross', `${grossTonnes(t).toFixed(1)} t`], ...(load ? [['Load', load.name]] : [])]) {
      const cell = el('div', 'g-cell'); cell.append(el('dt', null, k), el('dd', null, v)); spec.append(cell);
    }
  }

  // ---------- moving through the cards: drag (the row follows the finger and a flick carries on), tap a side card, or the arrows ----------
  function showCar(c) { browse = c; if (owns(c.id) && c.id !== car.id) choose(c); render(); }
  const stepPage = d => deck.go(d);

  const deck = makeDeck($('hcCards'), {
    stage: $('hcStage'), track: $('hcTrack'),
    // a swipe on the Shop, Missions or Upgrade page moves that page, never the hidden truck or map row behind it
    guard: e => !garageEl.dataset.sheet && !e.target.closest('.g-classes, .hc-under, .hc-stage > .overlay'),   // not '.overlay': the garage itself is one
    size: deckSize,
  });
  // the pages' rows slide like Trucks and Seasons, one card in the middle and cards either side, but their cards are sized
  // for what is on them (user, 2026-11-24: the truck size was too big for an upgrade, a tiny one made no sense): an upright
  // card (width:height = 1:ratio) most of the row's height, never taller than `maxH`, never wider than most of a phone
  // (2026-11-24) the pages' cards are the Trucks and Seasons card: the same rectangle, its name over it, what it is in the
  // frame. The PLAY button does what the middle card offers (pageMid, pageAction).
  const pageDeck = id => makeDeck($(id), { circle: true, size: deckSize });
  const decks = { upgrade: pageDeck('tuneList'), missions: pageDeck('missionList'), shop: pageDeck('shopGrid') };
  const pageMid = { upgrade: null, missions: null, shop: null };   // the item in the middle of each page's row
  const midOf = (name, items) => i => { pageMid[name] = items[i]; renderPlay(); };
  {
    window.addEventListener('keydown', e => {
      if (garageEl.hidden) return;
      // Upgrade, Missions and Shop are overlays on the stage with their own rows: the arrows move those, Escape closes them
      const open = decks[garageEl.dataset.sheet];
      if (open) {
        if (e.key === 'ArrowLeft') open.go(-1); else if (e.key === 'ArrowRight') open.go(1);
        else if (e.key === 'Escape') { sheet(null); render(); }
        return;
      }
      if (document.querySelector('.garage .overlay:not([hidden])')) return;
      if (e.key === 'ArrowLeft') stepPage(-1); else if (e.key === 'ArrowRight') stepPage(1);
      else if (e.key === 'Escape' && page !== 'vehicle') go('vehicle');
    });
  }

  // ---------- the bar ----------
  $('hcSeasons').addEventListener('click', () => go('seasons'));
  $('hcVehicle').addEventListener('click', () => go('vehicle'));
  function renderClasses() {
    const box = $('gClasses'); box.replaceChildren();
    for (const c of classes) {
      const ready = classCars(c.id).length;
      const b = el('button', 'g-class' + (c.id === cls ? ' on' : '') + (ready ? '' : ' empty'));
      const ic = icon(c.id); if (ic) b.append(ic);
      b.append(el('b', null, c.name));
      b.setAttribute('aria-pressed', String(c.id === cls));
      if (!ready) b.disabled = true;
      b.addEventListener('click', () => { cls = c.id; const list = classCars(cls); showCar(list.find(x => x.id === car.id) ?? list.find(x => owns(x.id)) ?? list[0]); });
      box.append(b);
    }
  }
  // PLAY drives the truck in the middle; on the Vehicle page an open truck not owned turns it into BUY with the price, and a
  // locked one into the rank it needs.
  // PLAY says what the card in the middle needs the moment it gets there (user, 2026-11-24: it used to wait for the slide to
  // come to rest, about 3 s). `nearItem` is that card while a slide is under way; landing clears it.
  let nearItem = null;
  const seasonToBuy = () => { const s = page === 'seasons' ? (seasonList.includes(nearItem) ? nearItem : seasonList[seasonAt]) : null; return s && s.status === 'playable' && !ownsSeason(s) ? s : null; };
  // On Upgrade, Powers, Missions and Shop the PLAY button does what the middle card offers (user, 2026-11-24: thumbs reach the
  // bar, not the middle of the screen): UPGRADE with the next step's price (tap again for the next), EQUIP, CHOOSE, or BUY
  // with the price. Once there is nothing left to do it is PLAY again, but only after PLAY_LOCK_MS, so a player tapping
  // UPGRADE quickly never starts a run by accident with the tap after the last step.
  const PLAY_LOCK_MS = 700;
  let playLockUntil = 0, playLockT = 0;
  function lockPlay() { playLockUntil = performance.now() + PLAY_LOCK_MS; clearTimeout(playLockT); playLockT = setTimeout(renderPlay, PLAY_LOCK_MS + 20); }
  function pageAction() {
    const sheetName = garageEl.dataset.sheet; if (!sheetName) return null;
    const x = pageMid[sheetName]; if (!x) return null;
    if (sheetName === 'upgrade') return tunePage.action(x);
    if (sheetName === 'missions') return missionsPage.action(x);
    if (sheetName === 'shop') return shopPage.action(x);
    return null;
  }
  function renderPlay() {
    const act = pageAction();
    if (act) {
      const btn = $('startBtn'); btn.replaceChildren(); btn.className = 'hc-btn go buy'; btn.disabled = !!act.busy;
      btn.classList.toggle('poor', !!act.poor);
      if (act.label) btn.append(el('span', null, act.label));   // buying shows only the price (user, 2026-11-24)
      if (act.coins != null) btn.append(el('i', 'coinic'), el('b', null, formatCoins(act.coins)));
      else if (act.text) btn.append(el('b', null, act.text));
      return;
    }
    renderPlayButton();
    if (performance.now() < playLockUntil) { $('startBtn').disabled = true; $('startBtn').classList.add('cooling'); }
  }
  function renderPlayButton() {
    const near = page === 'vehicle' && nearItem && !seasonList.includes(nearItem) ? nearItem : null;
    const btn = $('startBtn'), c = page === 'vehicle' ? (near ?? browse) : car; btn.replaceChildren(); btn.className = 'hc-btn go';
    const map = seasonToBuy();
    if (map) { const price = seasonPass.price(map.id); btn.disabled = false; btn.classList.add('buy'); btn.classList.toggle('poor', wallet.coins < price); btn.append(el('i', 'coinic'), el('b', null, formatCoins(price))); return; }
    const mine = owns(c.id), open = isOpen(c.id);
    btn.disabled = !mine && !open;
    if (mine) btn.append(el('span', null, 'Play'));
    else if (open) { const price = progress.price(c.id); btn.classList.add('buy'); btn.classList.toggle('poor', wallet.coins < price); btn.append(el('i', 'coinic'), el('b', null, formatCoins(price))); }
    else { btn.classList.add('locked'); btn.append(gIcon('lock'), el('span', null, `Rank ${unlockOf(c.id)}`)); }
  }
  $('startBtn').addEventListener('click', () => {
    const sheetName = garageEl.dataset.sheet;
    if (sheetName) { decks[sheetName]?.settle(); const act = pageAction(); if (act) { act.run(); renderPlay(); return; } }
    if (performance.now() < playLockUntil) return;   // the tap after the last upgrade step does not start a run
    deck.settle();
    const map = seasonToBuy();
    if (map) {
      if (!seasonPass.buy(map.id, wallet)) { shake($('gCoinsBox')); return; }   // not enough coins
      onBuy?.(); seasonId = map.id; onSeason?.(map.id); sortSeasons(); seasonAt = seasonList.indexOf(map); render(); return;
    }
    const c = page === 'vehicle' ? browse : car;
    if (owns(c.id)) { onStart({ car: tunedOf(c) }); return; }
    if (!isOpen(c.id)) return;
    if (progress.buy(c.id, wallet)) { onBuy?.(); choose(c); render(); return; }
    shake($('gCoinsBox'));   // not enough coins
  });
  function choose(c) { car = c; try { localStorage.setItem('haul.car', c.id); } catch (e) {} onSelect(car); }
  const shake = box => { box.classList.remove('short'); void box.offsetWidth; box.classList.add('short'); };

  // only a truck the player owns can be upgraded: the button is off while an unbought one is in view
  const inView = () => page === 'vehicle' ? browse : car;

  // ---------- the pages and their shared wiring ----------
  // The five pages above live in garage/pages/: each factory gets this view of the garage's state and helpers, and returns
  // what the rest of the garage needs from it (the shop object, the PLAY action for its middle card). The getters keep the
  // single set of state variables here authoritative, so a page is always showing what the garage is showing.
  const ctx = {
    content, progress, wallet, missions, classes, rank, playable, owns, isOpen, ownsSeason, unlockOf, classCars, nameOf,
    seasonPass, tuneOf, tuning, saveTuning, powers, savePowers, gIcon, card, carSub, carTag, seasonPic, hasCardArt,
    $, deck, decks, pageMid, midOf, garageEl, setTitle, setScene, go, sheet, render, renderTop, renderSpec, renderPlay, lockPlay,
    choose, shake, formatCoins, inView, onBuy, onSeason,
    get car() { return car; },
    get page() { return page; },
    get browse() { return browse; }, set browse(v) { browse = v; },
    get cls() { return cls; }, set cls(v) { cls = v; },
    get nearItem() { return nearItem; }, set nearItem(v) { nearItem = v; },
    get seasonId() { return seasonId; }, set seasonId(v) { seasonId = v; },
    get seasonAt() { return seasonAt; }, set seasonAt(v) { seasonAt = v; },
    get seasonList() { return seasonList; },
  };
  const tunePage = createTunePage(ctx);
  const missionsPage = createMissionsPage(ctx);
  const shopPage = createShopPage(ctx);
  // the arrow keys move the open page's cards
  window.addEventListener('keydown', e => {
    const d = !garageEl.hidden && decks[garageEl.dataset.sheet]; if (!d) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { d.go(e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); }
  });

  // ---------- PLAY, and the player's rank and coins ----------
  function renderTop() {
    $('gCoins').textContent = formatCoins(wallet.coins);
    $('gMenuTune').disabled = !owns(inView().id);
    if (progress) {
      const pr = progress.progress;
      $('gRankNum').textContent = `Rank ${pr.rank}`;
      $('gRankFill').style.width = `${(pr.share * 100).toFixed(1)}%`;
      $('gRankXp').textContent = pr.top ? `${pr.xp.toLocaleString('en-US')} XP · top rank` : `${pr.xp.toLocaleString('en-US')} / ${pr.to.toLocaleString('en-US')} XP`;
    }
  }
  function render() {
    garageEl.dataset.page = page;
    for (const [id, p] of [['hcSeasons', 'seasons'], ['hcVehicle', 'vehicle']]) $(id).classList.toggle('on', page === p);
    if (page !== 'seasons') setScene(seasonId); renderTop(); if (page === 'vehicle') renderClasses(); renderStage(); renderPlay(); }
  garageEl.dataset.page = page;
  render(); onSelect(car);

  return {
    show() { garageEl.hidden = false; go('vehicle'); },
    // after a map switch elsewhere (a test, the stored season at launch)
    seasonChanged() { seasonId = content.season.id; render(); },
    hide() { garageEl.hidden = true; },
    // tests and quick starts: drive this truck
    select(carId) { const c = playable.get(carId); if (c) { car = c; browse = c; cls = c.class; onSelect(car); } render(); return { car: tunedOf(car) }; },
    tune(carId, knob, k) { tuneOf(carId)[knob] = clampLevel(k); saveTuning(tuning); render(); },
    get selection() { return { car: tunedOf(car) }; },
    openShop: shopPage.open, shop: shopPage.shop,
    // a class's trucks in the order the Trucks page shows them
    trucksOf: c => classCars(c).map(x => x.id),
    get seasonId() { return seasonId; },
    // Android's back button in the garage: closes an open card, then a page, back to the trucks; false when there is nothing to close
    back() {
      if (garageEl.hidden) return false;
      if (garageEl.dataset.sheet) { sheet(null); render(); return true; }
      if (page !== 'vehicle') { go('vehicle'); return true; }
      return false;
    },
  };
}
