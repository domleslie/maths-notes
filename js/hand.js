// The hand that holds the Pencil. It rests on the glass while writing, and iPadOS passes its touches on like any others,
// so everything that listens to fingers asks here first.

// last: when ink was last written. down: Pencils on the glass anywhere in the app, also in a panel.
// near: the last contact anywhere, hover: last seen above the glass. x, y: where. side: 1 if the hand lies to its right.
export const hand = { last: -1e9, seen: false, down: new Set(), near: -1e9, hover: -1e9, x: 0, y: 0, side: 0 };

for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(n, e => {
  const now = performance.now();
  if (e.pointerType === 'pen') {
    hand.x = e.clientX; hand.y = e.clientY;
    if (n === 'pointerdown') hand.down.add(e.pointerId);
    else if (n !== 'pointermove') hand.down.delete(e.pointerId);
    if (n !== 'pointermove' || e.buttons) hand.near = now; else hand.hover = now;
  } else if (n === 'pointerdown' && e.pointerType === 'touch' && hand.down.size && Math.abs(e.clientX - hand.x) > 20) {
    // Touches that come while the Pencil is down show which side the hand is on.
    hand.side = Math.max(-3, Math.min(3, hand.side + Math.sign(e.clientX - hand.x)));
  }
}, { capture: true, passive: true });

const ago = t => performance.now() - t;
/** The Pencil is touching something now, or was a moment ago. */
export const pencilBusy = ms => hand.down.size > 0 || ago(hand.near) < ms;
/** The Pencil is in someone's hand: used in the last few seconds. Fingers then have to be clearer about what they want. */
export const inHand = () => hand.down.size > 0 || ago(Math.max(hand.last, hand.near, hand.hover)) < 10000;
/** The Pencil hovers just above the glass (newer iPads), or this touch is where the writing hand lies. */
export function besidePencil(e) {
  if (ago(hand.hover) < 250) return true;
  if (ago(hand.near) > 1200) return false;
  const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
  return dy > -70 && dy < 420 && Math.abs(dx) < 400 && (Math.abs(hand.side) < 2 || dx * hand.side > -60);
}

/** Touches on buttons and panels while the Pencil is writing are the hand, so nothing there hears of them. */
export function guard(isPage) {
  const held = new Set();
  let until = -1e9;
  const stop = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !isPage(e.target) && pencilBusy(300)) { held.add(e.pointerId); stop(e); } }, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (held.delete(e.pointerId)) { until = performance.now() + 400; stop(e); } }, true);
  addEventListener('click', e => { if (performance.now() < until && e.pointerType !== 'pen') stop(e); }, true);
}
