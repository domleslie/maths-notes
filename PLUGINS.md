# Lesson tools as modules

A tool is one file, `js/<name>.js` (plus helpers named `js/<name>-….js` if needed). No build step, no libraries from the internet, everything works offline. It is fetched the first time it is used and listed in the **+** menu.

```js
export const css = `#dice { … }`;             // optional; start every rule with your own id or class
export function open(app) { … }                // the person tapped it in the + menu

// Only if the tool puts something on the page that stays changeable:
export function draw(c, item) { … }            // canvas 2D context, page units, inside item.x, y, w, h
export function edit(item, app) { … }          // "Edit" in the bar above a selected item
export function actions(item, app) { return [['Roll again', () => …]]; }   // more buttons there, optional
export function hit(item, x, y) { return …; }  // truthy if a tap at this page point does something, optional
export function tap(item, x, y, app) { return { ...item, … }; }  // the item after that tap, optional
```

## What `app` gives you

| | |
|---|---|
| `app.place(items, { select, at })` | Puts items on the page in the middle of what is showing, or at the point `at` on the screen, as one undo step, and selects them. Give positions from 0, 0; it moves them. Ids are made for you. |
| `app.update(id, change)` | Changes one item as one undo step. |
| `app.preview(item)` / `app.keep(before)` | For sliders: take `const before = app.surface.pages`, call `preview` on every move, then `keep(before)` once at the end. |
| `app.find(id)` | The item as it is now. |
| `app.sheet(title, body, buttons)` | A dialog; returns a function that closes it. `body` and `buttons` are arrays of elements. |
| `app.panel(title, body, { id, w })` | A floating window that is dragged by its title and stays open while the person writes. Returns `{ el, body, close }`. Opening the same `id` again brings back the first one. |
| `app.toast(text, ms)`, `app.make(tag, props, ...kids)`, `app.icon(name)` | See `js/ui.js`. `press` acts on touch-down, `tap` on a full tap. |
| `app.textItem(text, { x, y, w, size, c })`, `app.equationItem(src, { x, y, size, c })` | Items for `place`. Equations use the same writing as the equation box, such as `x^2/3`. |
| `app.graphItem({ x, y, w, h, fns: ['x^2'], … })` | A graph. Limits as in `js/graph.js`. |
| `app.coverItem({ x, y, w, h })` | Hides what is under it until it is tapped. Good for answers. |
| `app.surface.marks` | `[{ page: id, box }]` puts a light band behind parts of a page, then `app.surface.redraw()`. Never saved or shared. Set it to `null` when your window closes. |
| `app.parseFormula`, `app.colours`, `app.surface`, `app.lesson()` | |

An item of your own is `{ t: 'w', kind: '<name>', x, y, w, h, … }`. Keep it to plain JSON and keep all sizes relative to `w` and `h`, because people resize items. Ordinary items (`x` text, `e` equation, `s` strokes, `g` graph, `k` cover) are better where they do the job: they can already be edited, searched and shared.

## Rules

- Never slow the Pencil: nothing on `pointermove` of the page, no timers or animation while a tool is closed.
- `draw` is called for every redraw, and for shared pages. It must be quick, synchronous and have no side effects. Anything animated belongs in a panel, not on the page.
- Colours on the page: write ordinary colours for white paper. Dark pages change them by themselves. Colours in panels: only the variables in `style.css` (`--ink --quiet --line --chrome --accent --tint --card --soft --edge --bad --on`).
- Buttons at least 44 px high, text inputs at least 16 px (Safari zooms otherwise). It has to work 820 px wide and by finger, not only with the Pencil.
- Settings: `localStorage`, key `extra-<name>`.
- Plain words, sentence case, no exclamation marks.

A fourth value in an `EXTRAS` line puts the tool behind one button for its group, listed in `EXTRA_GROUPS` as `[name, drawing]`.

## Handing it over

Put the files in `/mnt/project-files/canvas/<name>/` with a line for `EXTRAS` in `js/extras.js` (`['dice', 'Dice', '<path d="…"/>']`, 24 × 24, lines only), the list of files for `sw.js`, and a Playwright test.
