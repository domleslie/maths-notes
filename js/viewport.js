// Keeps the Pencil and the page lined up on iPad.
// iPadOS slides a home screen app up to make room for the keyboard. When the keyboard closes, it can go on
// reporting touches as if the app were still up there, so ink lands away from the Pencil
// (https://bugs.webkit.org/show_bug.cgi?id=254861). Scrolling the page a little and back makes it measure again.

const root = document.documentElement;
const types = el => !!el?.matches?.('textarea, input:not([type=range]):not([type=color]):not([type=checkbox])');
export const typing = () => types(document.activeElement);

// Noted before anything else hears of the touch, because closing a panel also ends the typing.
let was = false;
addEventListener('pointerdown', () => { was = typing(); }, true);
/** True if there was typing when the latest touch began. */
export const wasTyping = () => was;

/** What the browser says about how far the page is from where it should be. */
export function drift() {
  const v = window.visualViewport;
  const b = document.body, far = (...n) => Math.round(Math.max(...n.map(Math.abs)));
  return {
    scroll: far(scrollX, scrollY, root.scrollLeft, root.scrollTop, b.scrollLeft, b.scrollTop), view: far(v?.offsetLeft ?? 0, v?.offsetTop ?? 0),
    scale: Math.abs((v?.scale ?? 1) - 1) > 0.005 ? +v.scale.toFixed(3) : 0, short: Math.round(innerHeight - (v?.height ?? innerHeight)),
  };
}
const meta = document.querySelector('meta[name=viewport]'), plain = meta?.content;
function home() {
  scrollTo(0, 0);
  root.scrollTop = document.body.scrollTop = root.scrollLeft = document.body.scrollLeft = 0;
  if (drift().scale) { meta.content = `${plain}, minimum-scale=1`; setTimeout(() => (meta.content = plain), 60); } // zoomed by the browser
}

/** Everything on the page is fixed to the window, so this cannot be seen. */
export function settle(nudge = true) {
  if (!nudge) { home(); return; }
  root.style.height = 'calc(100% + 4px)';
  scrollTo(0, 2);
  requestAnimationFrame(() => { root.style.height = ''; home(); });
}

/** busy(): true while the Pencil is writing. after(): the page is back in place. */
export function watch({ busy, after }) {
  let timers = [];
  const soon = () => {
    timers.forEach(clearTimeout);
    // The keyboard takes a moment to go, and iPadOS may move the page once more at the end.
    timers = [0, 120, 400, 800].map(ms => setTimeout(() => { if (typing() || busy()) return; settle(ms > 0); after(); }, ms));
  };
  document.addEventListener('focusout', e => { if (types(e.target)) soon(); });
  let tall = window.visualViewport?.height ?? 0;
  window.visualViewport?.addEventListener('resize', () => { const h = visualViewport.height; if (h > tall + 40) soon(); tall = h; });
  document.addEventListener('visibilitychange', () => document.hidden || soon());
}
