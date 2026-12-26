// The paper types, and small pictures to choose one from.
import { drawPaper, A4 } from './canvas.js';
import { make } from './ui.js';

export const PAPERS = [['blank', 'Blank'], ['lines', 'Lines'], ['grid', 'Squares'], ['graph', 'Graph'], ['dots', 'Dots'], ['iso', 'Isometric']];

/** Six pictures of paper. `pick(type)` runs when one is tapped. */
export const paperPicker = (now, pick) => make('div', { className: 'papers' }, ...PAPERS.map(([k, name]) => {
  const c = make('canvas', { width: 210, height: 150 }), x = c.getContext('2d');
  x.scale(1.5, 1.5); // a corner of the page, larger than life so the pattern shows
  if (k === 'lines') x.translate(0, -100); // below the empty top margin
  drawPaper(x, { ...A4, paper: k });
  return make('button', { type: 'button', 'aria-pressed': k === now, tap: () => pick(k) }, c, name);
}));
