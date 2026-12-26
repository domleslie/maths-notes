# Handwriting recognition

Reads handwritten maths and words on the device, in a Web Worker. No build step, no outside requests.

```js
const R = await import('./recognise/index.js');           // load on first use only
const r = await R.recogniseMaths(items, parseFormula);     // items: app strokes in the order written
// r = { text, latex, confidence, plottable, sliders, candidates: [same shape, next best first] }
const { text, index } = await R.recogniseWords(items);     // whole page; store index with the page
const { score, boxes } = R.searchPage(index, 'gradient');  // score 0 = not on this page; boxes in page units
```

- `text` can go straight to `parseFormula` when `plottable` is true. When it is false, show `latex` as an equation.
- 2x + 3y = 6 comes back as y = -(2/3)x + 2, and f(x) = … or g(t) = … as y = … in x. `latex` keeps what was written.
- `confidence` runs from 0 to 1. Always show the reading before drawing, with `candidates` as one-tap choices.
- `R.prepare('maths')` loads the model early, for example when the lasso is picked up.
- `R.FILES` lists every file for the offline cache. Add them in the background after opening, not in the install step.
- Strokes on one lasso should be one equation. Highlighter strokes are ignored.
- `index` is plain data, about 400 bytes a line of writing. Search it without loading any model.

Tests: `node test/formula.test.mjs <app's formula.js>`.

## Where the parts come from
- `ort/`: ONNX Runtime Web 1.31.1, MIT licence.
- `models/words.onnx`: PP-OCRv6 small by PaddleOCR (Apache 2.0), cut down to Latin letters, digits and maths signs.
- `models/maths.onnx`: trained for this app on Google's MathWriting collection (CC BY-NC-SA 4.0) and on expressions built from its symbols. Non-commercial use only. The training scripts are in `training/`; they still have the paths of the machine they ran on.
