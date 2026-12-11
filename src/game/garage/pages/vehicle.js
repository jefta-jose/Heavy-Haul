// The Trucks stage (2026-12-10): the class's trucks as the sliding row, an owned one in the middle being the truck PLAY
// drives. A truck only looked at (not owned) is let go when the page changes.
export function vehicleStage(ctx, rebuild) {
  const list = ctx.classCars(ctx.cls);
  if (!list.includes(ctx.browse)) ctx.browse = list[0];
  ctx.setTitle(ctx.browse ? ctx.nameOf(ctx.browse) : 'No trucks yet');
  if (ctx.browse) ctx.deck.set({
    key: `vehicle:${ctx.cls}`, items: list, at: list.indexOf(ctx.browse), rebuild,
    make: c => ctx.card('slide', { label: ctx.nameOf(c), sub: ctx.carSub(c), pic: c.artUri.master, kind: 'car', locked: ctx.carTag(c) }),
    near: i => { ctx.setTitle(ctx.nameOf(list[i])); ctx.nearItem = list[i]; ctx.renderPlay(); },
    land: i => landCar(ctx, list[i]),
  });
  else ctx.deck.clear();
}

// an owned truck that lands in the middle is the one PLAY drives
function landCar(ctx, c) {
  ctx.nearItem = null; ctx.browse = c;
  if (ctx.owns(c.id) && c.id !== ctx.car.id) ctx.choose(c);
  ctx.setTitle(ctx.nameOf(c)); ctx.renderTop(); ctx.renderSpec(); ctx.renderPlay();
}
