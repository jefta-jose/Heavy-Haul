// Small DOM helpers shared by the garage and its page modules (2026-12-10): element making, and the page card the
// Upgrade, Missions and Shop rows all use (a framed picture with its name, a foot line, a ribbon and a corner badge).

export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// a page card (Upgrade, Missions, Shop): the Trucks card's rectangle and label, `body` centred in its frame, `sub` along
// its foot, `tag` a ribbon at its top left, `badge` a corner marker (On, Chosen, Owned). `footed` moves the name and the
// price into a footer inside the frame instead (the shop), so the row reads as one block and every card shows its price.
export function pageCard({ label, sub, body, kind, tag, badge, price, footed, on, onClick }) {
  const b = el('button', `hc-card slide pagecard${on ? ' on' : ''}${footed ? ' footed' : ''}`);
  if (!footed) b.append(el('span', 'hc-label', label ?? ''));
  const frame = el('span', `hc-frame page ${kind}`);
  if (tag) frame.append(el('span', 'stag', tag));
  if (badge) frame.append(el('span', 'pc-badge', badge));
  const inner = el('span', 'pc-body'); for (const x of [body].flat()) if (x) inner.append(x); frame.append(inner);
  if (footed) {
    const foot = el('span', 'hc-foot');
    if (label) foot.append(el('span', 'hc-foot-title', label));
    if (price) foot.append(el('b', 'hc-price', price));
    if (sub) foot.append(el('span', 'hc-foot-sub', sub));
    frame.append(foot);
  } else if (sub) frame.append(el('span', 'hc-sub', sub));
  b.append(frame);
  // only the card in the middle does anything when tapped (the deck turns a tap on a side card into a slide)
  if (onClick) b.addEventListener('click', onClick); else b.tabIndex = -1;
  return b;
}
