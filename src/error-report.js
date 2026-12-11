// Never leave a silent black screen (2026-12-10). Web builds have no crash reporter, so an uncaught error or a rejected
// promise shows a small, dismissible "reload" toast instead of nothing. Network failures are expected offline and stay quiet.
// Imported first from main.js, so it is listening before the rest of the game's modules run.
let shown = false;
const network = r => r?.name === 'AbortError' || /Failed to fetch|NetworkError|Load failed/i.test(r?.message ?? '');

function warn(err) {
  try { console.error(err); } catch (e) {}
  if (shown || network(err)) return;
  shown = true;
  const box = document.createElement('div');
  box.id = 'fatalBox'; box.setAttribute('role', 'alert'); box.textContent = 'Something went wrong. Tap to reload.';
  box.addEventListener('click', () => location.reload());
  document.body.append(box);
}

window.addEventListener('error', e => warn(e.error ?? e.message));
window.addEventListener('unhandledrejection', e => warn(e.reason));
