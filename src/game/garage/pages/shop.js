// The shop sheet (2026-12-10): bundles, single trucks, coins and ranks (shop.js), bought through the store (store.js;
// free while testing). Its cards are the garage's page cards, one offer in the middle and the rest either side.
import { createShop } from '../../shop.js';
import { FREE_SEASONS } from '../../../game-config.js';
import { el, pageCard } from '../ui.js';

export function createShopPage(ctx) {
  const { $, content, progress, wallet, seasonList, seasonPass, decks, midOf, garageEl, go, sheet, render, renderTop,
    renderPlay, lockPlay, choose, playable, formatCoins, gIcon, onBuy } = ctx;

  // a Google Play purchase that finished later (pending payment, app closed mid-purchase) shows up at once
  const shop = createShop({ content, progress, wallet, onLateGrant: () => { onBuy?.(); render(); },
    maps: { ids: seasonList.filter(s => s.status === 'playable' && !FREE_SEASONS.includes(s.id)).map(s => s.id), owns: id => seasonPass.owns(id), grant: id => seasonPass.grant(id), revoke: id => seasonPass.revoke(id) } });
  let tab = 'featured', buying = false;

  function renderShop() {
    $('shopCoins').textContent = formatCoins(wallet.coins);
    $('shopTest').hidden = !shop.test;
    const tabs = $('shopTabs'); tabs.replaceChildren();
    for (const [id, label] of shop.tabs) {
      const b = el('button', 'shop-tab' + (id === tab ? ' on' : ''), label); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === tab));
      b.addEventListener('click', () => { tab = id; renderShop(); }); tabs.append(b);
    }
    const list = shop.offers(tab), key = `shop:${tab}`;
    $('shopGrid').dataset.tab = tab;
    // the first offer still for sale starts in the middle; after a purchase the same card stays there
    decks.shop.set({ key, rebuild: true, items: list, make: offerCard, near: midOf('shop', list),
      at: decks.shop.key === key ? decks.shop.at : Math.max(0, list.findIndex(o => !shop.done(o))) });
    decks.shop.key = key;
  }
  // A coin pack's picture: a heap of coins that fills the frame, more rows and a wider heap for a bigger pack (2 rows for
  // the smallest, 7 for the biggest). Drawn as an SVG so it scales with the card; a soft gold glow under it.
  function coinPile(size) {
    const NS = 'http://www.w3.org/2000/svg', W = 160, H = 100, rows = 2 + size, fill = 0.6 + 0.065 * size;
    const r = Math.min(W * fill / (2 + 1.64 * (rows - 1)), H * 0.9 / (2 + 1.1 * (rows - 1)));
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'coinpile');
    const base = (H + 2 * r + (rows - 1) * r * 1.1) / 2 + 2;   // the heap's foot, so it sits centred in the picture
    const glow = document.createElementNS(NS, 'ellipse');
    Object.entries({ cx: W / 2, cy: base - r * 0.55, rx: r * (rows + 0.8), ry: r * 0.7, fill: 'rgba(242,194,26,0.22)' }).forEach(([k, v]) => glow.setAttribute(k, v));
    svg.append(glow);
    let n = 17 + size * 31; const rnd = () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
    for (let row = rows - 1; row >= 0; row--) {   // the top row first, so the lower, nearer coins overlap it
      const count = rows - row, y = base - r - row * r * 1.1 - 2;
      for (let i = 0; i < count; i++) {
        const x = W / 2 + (i - (count - 1) / 2) * r * 1.64 + (rnd() - 0.5) * r * 0.25, c = document.createElementNS(NS, 'image');
        c.setAttribute('href', content.hud['g2-coin']);
        const k = r * (0.94 + rnd() * 0.12);
        Object.entries({ x: x - k, y: y - k + (rnd() - 0.5) * r * 0.15, width: 2 * k, height: 2 * k }).forEach(([a, v]) => c.setAttribute(a, v.toFixed(2)));
        svg.append(c);
      }
    }
    return svg;
  }
  // an offer: its picture in the frame, what it gives along the foot; PLAY buys it (buyOffer)
  function offerCard(o) {
    const finished = shop.done(o), art = el('span', `sart pics${Math.min(3, o.pics.length)}`);
    if (o.pics.length) for (const p of o.pics.slice(0, 3)) { const img = el('img'); img.src = p; img.alt = ''; img.draggable = false; img.loading = 'lazy'; art.append(img); }
    else if (o.kind === 'coins') { art.classList.add('coins', `size${o.size}`); art.append(coinPile(o.size)); }
    else { const g = gIcon(o.kind === 'rank' ? 'rank' : o.kind === 'bundle' ? 'bundle' : 'cash'); art.append(g); if (o.kind === 'rank') art.append(el('b', 'srank', `+${o.ranks}`)); }
    const card = pageCard({ label: o.title, kind: `pc-offer pc-${o.kind}`, body: art, sub: o.sub, tag: o.tag || null, footed: true,
      price: finished ? null : shop.priceText(o),
      badge: finished ? (o.kind === 'rank' ? (progress.rank >= progress.maxRank ? 'Top rank' : `Max +${progress.maxRank - progress.rank}`) : 'Owned') : null });
    if (finished) card.classList.add('owned');
    return card;
  }
  async function buyOffer(o) {
    if (buying || shop.done(o)) return;
    buying = true; renderPlay();
    const res = await shop.buy(o);
    buying = false;
    if (!res.ok) { if (res.error) $('shopNote').textContent = res.error; renderPlay(); return; }
    onBuy?.(); lockPlay();
    const got = res.got ?? { coins: 0, ups: [], trucks: [] };
    $('shopNote').textContent = [got.coins ? `+${formatCoins(got.coins)} coins` : '', got.ups.length ? `Rank ${got.ups.at(-1).rank}` : '', got.trucks.length ? `+${got.trucks.length} truck${got.trucks.length === 1 ? '' : 's'}` : '', got.maps?.length ? `+${got.maps.length} map${got.maps.length === 1 ? '' : 's'}` : ''].filter(Boolean).join('  ·  ') || 'Bought';
    if (got.trucks.length === 1 && playable.has(got.trucks[0])) { const c = playable.get(got.trucks[0]); choose(c); ctx.browse = c; ctx.cls = c.class; }
    renderTop(); if (garageEl.dataset.sheet === 'shop') renderShop(); renderPlay();
  }
  function openShop(tabName) { go('vehicle'); if (tabName) tab = tabName; $('shopNote').textContent = 'Bundles, coins and ranks'; renderShop(); sheet('shop'); }
  // the PLAY button buys the middle card's offer
  const action = x => shop.done(x) ? null : { label: '', text: buying ? '…' : shop.priceText(x), busy: buying, run: () => buyOffer(x) };
  $('gMenuShop').addEventListener('click', () => { if (garageEl.dataset.sheet === 'shop') { sheet(null); render(); } else openShop(); });
  $('gCoinsBox').addEventListener('click', () => openShop('coins'));
  $('shopDone').addEventListener('click', () => { sheet(null); render(); });

  return { shop, render: renderShop, open: openShop, action };
}
