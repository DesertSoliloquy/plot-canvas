# Plot Canvas

Personal note-board app for plotting novels. Plain HTML, CSS and JavaScript with no build step and no dependencies. It must keep working when `index.html` is opened straight from disk (file://), so:

- Scripts are classic `<script>` files that share the global `window.PC`. ES modules and `fetch` of local files don't work over file://.
- Styles that affect how the board looks belong in the inline `<style id="canvas-css">` in `index.html`, because PNG, SVG and PDF export copy that block. App chrome goes in `css/app.css`.

Data flow: change `PC.state.doc` inside `PC.change(fn)` (one undo step, redraw, autosave). `PC.render()` redraws from the model. Board files are JSON with the `.pcanvas` extension; `PC.normalizeDoc` must keep reading older files.

After changing any source file, run `node tools/build-single.js` to regenerate `PlotCanvas.html` (the one-file copy David keeps in OneDrive), and commit it with the change.
