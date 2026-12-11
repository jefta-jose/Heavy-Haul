// The Seasons stage (2026-12-10): every map as a card, the owned ones first; an owned one in the middle is the map at
// once, and the room behind changes with it.
import { formatCoins } from '../../format.js';

export function seasonStage(ctx, rebuild) {
  const n = ctx.seasonList.length;
  ctx.deck.set({
    key: 'seasons', items: ctx.seasonList, at: ctx.seasonAt, rebuild,
    make: x => ctx.card('slide', { label: x.name, pic: ctx.seasonPic(x.id), kind: 'scene', cardArt: ctx.hasCardArt(x.id), locked: x.status !== 'playable' ? 'Coming later' : ctx.ownsSeason(x) ? null : `${formatCoins(ctx.seasonPass.price(x.id))} coins` }),
    near: i => { ctx.setTitle(ctx.seasonList[i].name); if (ctx.seasonList[i].status === 'playable') ctx.setScene(ctx.seasonList[i].id); ctx.nearItem = ctx.seasonList[i]; ctx.renderPlay(); },
    land: i => landSeason(ctx, i),
  });
  ctx.setTitle(ctx.seasonList[ctx.seasonAt]?.name ?? '');
  if (!n) ctx.deck.clear();
}

// the map that lands in the middle is the map at once; a planned one is only shown
function landSeason(ctx, i) {
  ctx.nearItem = null; ctx.seasonAt = i; const s = ctx.seasonList[i];
  if (ctx.ownsSeason(s) && s.id !== ctx.seasonId) { ctx.seasonId = s.id; ctx.onSeason?.(s.id); }
  ctx.renderSpec(); ctx.renderPlay();
}
