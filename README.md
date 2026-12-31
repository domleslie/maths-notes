# Maths Notes

Handwriting app for iPad and Apple Pencil. Plain HTML, CSS and JavaScript with no build step: serve this folder over HTTPS.

- `js/main.js`: toolbar, menus, sharing, stamps, start-up
- `js/canvas.js`: Pencil and finger input, drawing, scroll and zoom, undo
- `js/geometry.js`: strokes, eraser cutting, lasso
- `js/shapes.js`: ready-made shapes, tidying, scribble detection
- `js/graph.js`, `js/formula.js`, `js/charts.js`: axes, plotted functions, statistics charts
- `js/items.js`: pictures, text, video and answer covers on the page
- `js/instruments.js`: ruler, protractor, compass
- `js/media.js`: adding photos, video, text and sound; class timer
- `js/library.js`, `js/lessons.js`, `js/store.js`: lesson list, saving, device storage
- `js/assets.js`: pictures and PDF pages as bitmaps
- `js/export.js`, `js/backup.js`: PDF for sharing, backup file
- `js/overview.js`: all pages as small pictures
- `js/zoomwin.js`: the zoom window
- `js/viewport.js`: keeps the page in place after the iPad keyboard
- `js/extras.js`: lesson tools in modules of their own, see PLUGINS.md
- `js/values.js`: table of values
- `js/calc.js` and `js/calculator/`: pop-up calculator, an fx-991ZA simulator; fonts Lexend and Barlow under the SIL Open Font License
- `js/dice.js`, `coins`, `spinner`, `tree`, `venn`, `tiles`, `fractionbars`, `solids`: probability, algebra tile and 3D tools, with helpers `maths-kit`, `maths-chance`, `maths-mat`
- `js/questions*.js`: question generator; `js/formulas.js`: information sheets and formulas
- `js/check.js`: Check my working, with `js/recognise/working.js`
- `js/hand.js`: tells the writing hand from fingers; `js/pad.js`: write a function by hand
- `js/analyse.js`: roots, turning points, gradients and areas
- `js/dark.js`: dark pages
- `js/copies.js`: copy and paste, copies of lessons
- `js/templates.js`: ready-made page sets
- `js/dock.js`: the movable bar with the pens
- `js/paper.js`: choosing the paper
- `js/equation.js`: typed equations
- `js/reader.js`: loads the handwriting recogniser when needed, keeps it for offline use, reads pages for search
- `js/recognise/`: the handwriting recogniser, with its own README. Files over 5 MB are split into numbered pieces, which `worker.js` joins
- `vendor/pdfjs`: Mozilla PDF.js 6.5.438 (Apache 2.0), legacy build, files renamed to `.js`

Change `CACHE` in `sw.js` and `VERSION` in `js/main.js` with every release, or devices keep the old version. List new files there too.
If anything in `js/recognise/` changes, also change `STORE` in `js/reader.js` and `READER` in `sw.js`.

## Licences

- `js/recognise/models/maths.onnx` was trained on Google's MathWriting collection, CC BY-NC-SA 4.0. It may not be used commercially. See `js/recognise/README.md` for this and the other recogniser files.
- `vendor/pdfjs` is Apache 2.0.

## The class page

`class.html`, opened on another computer, shows only the page that is written on, while the iPad keeps its tools. The lesson goes straight from the iPad to that computer over WebRTC, with no server in between. To find each other the two use [ntfy.sh](https://ntfy.sh), a public message service that sees their internet addresses, the web address of the app and a few encrypted notes, or copy and paste. Nothing is sent until someone taps Start or Connect. See `js/link.js`, `js/cast.js` and `js/class.js`.
