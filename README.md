# Plot Canvas

A freeform note board for plotting novels. Put notes anywhere, drag one onto another to connect them, group them on background shapes, and style them however you like. It runs in Chrome (or Edge) on Windows. It needs no installation and no internet connection.

## Running it

1. Download this repository: on GitHub, choose **Code > Download ZIP** and unzip it, or clone it in VS Code.
2. Double-click `index.html`. It opens in your browser.
3. To keep it handy, bookmark the page or pin the tab.

Your board is kept in the browser between visits. Use **Save** (Ctrl+S) to write a `.pcanvas` file anywhere on your PC, and **Open** (Ctrl+O) to load one. Chrome or Edge will ask once for permission to save to the file.

Press **?** in the top-right corner for every mouse and keyboard shortcut.

## What it does

- Double-click anywhere to make a note. Drag notes to move them.
- Drag a note onto another to connect them with a dotted line. Hold Shift as you drop for an arrow, or Alt for an arrow pointing back. Double-click a line to label it.
- Ctrl+Enter while typing makes a new note stacked underneath. Stacks reflow as notes grow.
- Format panel: bold, italic, underline, strikethrough, size, alignment, text colour, fill, faded, borders (square, rounded, pill, cloud, dashed), shadow, and reusable note styles.
- Background shapes group notes. Notes inside move with the shape. Alt-click a shape to select it along with its notes.
- Right-click menu: align, distribute, stack, make same width or height, bring to front or send to back, connect or disconnect, apply styles.
- Select with a box, Shift or Ctrl-click, or Ctrl+A. Arrow keys hop between notes. Press M for Movement mode, where the arrow keys move notes instead.
- Zoom with Ctrl+wheel or the slider. Hold Space and drag to pan. Ctrl+F finds text.
- Drop or paste images and text files onto the board.
- Export: PDF (through the print dialog), PNG, SVG, plain text, Markdown, and OPML for importing into Scrivener.
- Undo and redo for everything.

## Files

- `index.html`: the page. The board's own styles are inline here so exports can reuse them.
- `css/app.css`: toolbar, Format panel, menus.
- `js/core.js`: document model, helpers, undo.
- `js/render.js`: draws notes, shapes and lines.
- `js/commands.js`: actions such as connect, align, stack, copy and paste.
- `js/interact.js`: mouse, keyboard, zoom, search, right-click menu.
- `js/inspector.js`: the Format panel.
- `js/io.js`: saving, opening, autosave, export.
- `js/main.js`: start-up and toolbar.
