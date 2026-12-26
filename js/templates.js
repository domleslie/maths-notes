// Ready-made page sets for a new lesson. Your own are lessons marked `template: true`.
import { newPage } from './canvas.js';
import { textHeight } from './items.js';
import { uid } from './geometry.js';

const INK = '#1b2430', QUIET = '#5b6876';
const text = (s, x, y, w, size, c = INK) => ({ id: uid(), t: 'x', text: s, c, size, x, y, w, h: textHeight(s, w, size) });
const line = (x0, y0, x1, y1) => ({ id: uid(), t: 's', tool: 'pen', c: '#9aa5b1', pts: [x0, y0, 1.6, x1, y1, 1.6], poly: true });
const page = (paper, ...items) => ({ ...newPage(paper), items });
const head = s => text(s, 48, 36, 500, 30);

export const BUILT_IN = [
  ['starter', 'Starter to exit question', paper => [
    page(paper, head('Starter'), text('Today we are learning to:', 48, 560, 600, 20, QUIET)),
    page(paper, head('Examples')), page(paper, head('Practice')), page(paper, head('Exit question'), line(48, 560, 746, 560), text('Answer', 48, 580, 300, 20, QUIET)),
  ]],
  ['turns', 'My turn, your turn', paper => [1, 2].map(n => page(paper, head(`Example ${n}`), line(397, 100, 397, 1080), text('My turn', 48, 96, 300, 20, QUIET), text('Your turn', 420, 96, 300, 20, QUIET)))],
];
