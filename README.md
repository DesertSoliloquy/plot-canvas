# Plot Canvas

A freeform note board for plotting novels. Put notes anywhere, drag one onto another to connect them, group them on background shapes, and style them however you like. It runs in Chrome (or Edge) on Windows. It needs no installation and no internet connection.

## Running it

1. Download this repository: on GitHub, choose **Code > Download ZIP** and unzip it, or clone it in VS Code.
2. Double-click `index.html`. It opens in your browser.
3. To keep it handy, bookmark the page or pin the tab.

Your board is kept in the browser between visits. Use **Save** (Ctrl+S) to write a `.pcanvas` file anywhere on your PC, and **Open** (Ctrl+O) to load one. Chrome or Edge will ask once for permission to save to the file.

Press **?** in the top-right corner for every mouse and keyboard shortcut.

## Using it away from home (OneDrive)

`PlotCanvas.html` is the whole app in one file. Keep it in OneDrive next to your boards, and you can use it on any Windows PC.

1. In File Explorer, open your **OneDrive** folder and make a folder called **Plot Canvas**.
2. Copy `PlotCanvas.html` from this repository into it.
3. Save your boards into that same folder (Save as… and choose OneDrive > Plot Canvas).
4. On another PC that's signed in to your OneDrive, open that folder and double-click `PlotCanvas.html`, then Open your board.
5. On a PC without OneDrive, go to onedrive.live.com, download `PlotCanvas.html` and your `.pcanvas` board, and open them. When you're done, Save and upload the board back to OneDrive.

Things to know:
- **Recent ▾** lists the boards you opened or saved in this browser, for quick reopening.
- If a board was changed on another computer after you opened it, Plot Canvas warns you before saving over it, and lets you save your version as a separate file instead.
- Each computer's browser keeps its own unsaved copy. To move work between computers, Save to the file in OneDrive.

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
- Links: while typing in a note, select words and press Ctrl+K (or right-click > Add link) to link them to a web page or a file on your PC. Click a link to open it.
- Right-click > Paste here pastes at the pointer. Text on the clipboard becomes a new note there.
- Lock (Ctrl+Shift+L) protects a board from accidental moves, edits and deletions.
- Export styles and Import styles (in the Format panel) carry your note styles between boards.

### Novel tools

- **Characters, plot beats and scenes.** Add them from **+ Story**, or right-click any note and choose **Make into**. Each gets a coloured tag on the board.
- **Details in the Format panel.** Characters have role, age, appearance, personality, motive, method, secrets, alibi and notes. Plot beats have beat type, act, chapter, tension and what happens. Scenes have chapter, point of view, setting, when, goal, conflict and outcome. **+ Add a field** adds your own field to every note of that type on the board. Tick **Show details on the board** to see them under the name.
- **Plot beats to choose from:** hook, inciting incident, setback, complication, twist, crisis, dark moment, climax, resolution; Act One turning point, midpoint, Act Two turning point; and for mysteries the crime, body discovered, clue, red herring, suspect interview, second crime, sleuth in danger, reveal and confession. You can also type your own.
- **Connections with details.** Select a line to give it a label (kills, suspects, blackmails…) and notes such as the method and motive. A ✎ on the line means it has notes; hover to read them.
- **Focus.** Right-click a note and choose **Focus on its connections** to fade everything else. Esc shows everything again.
- **Story arc.** Any note can take a numbered place on the arc (Format panel > Story arc place, or drag it from the tray under the arc). Give a note place 2 and everything from 2 onward moves along one; move place 8 to place 3 and the rest renumber. New plot beats go to the end automatically. Drag a dot up or down to change its tension, or sideways to change its place.
- **Story bible export.** Export > Story bible writes your characters, plot, scenes and relationships to one Markdown file.

## Files

- `index.html`: the page. The board's own styles are inline here so exports can reuse them.
- `css/app.css`: toolbar, Format panel, menus.
- `js/core.js`: document model, helpers, undo.
- `js/render.js`: draws notes, shapes and lines.
- `js/commands.js`: actions such as connect, align, stack, copy and paste.
- `js/interact.js`: mouse, keyboard, zoom, search, right-click menu.
- `js/story.js`: note types, detail fields, focus, story arc, story bible.
- `js/inspector.js`: the Format panel.
- `js/io.js`: saving, opening, autosave, export.
- `js/main.js`: start-up and toolbar.
- `PlotCanvas.html`: the single-file build. Rebuild it with `node tools/build-single.js` after changing the source files.
