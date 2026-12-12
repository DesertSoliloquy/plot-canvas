/* Plot Canvas: start-up and toolbar wiring. */
(function (PC) {
  'use strict';

  PC.toggleInspector = function (force) {
    const open = force == null ? !PC.state.inspectorOpen : force;
    PC.state.inspectorOpen = open;
    document.body.classList.toggle('no-inspector', !open);
    PC.$('[data-cmd="toggleInspector"]').classList.toggle('on', open);
  };

  PC.toggleLock = function () {
    if (PC.state.editing) PC.endEdit();
    const lock = !PC.isLocked();
    PC.change(() => { PC.state.doc.settings.locked = lock; }, { evenIfLocked: true });
    PC.toast(lock ? 'Board locked. Nothing can be moved, edited or deleted until you unlock it.' : 'Board unlocked.');
  };

  const commands = {
    toggleLock: () => PC.toggleLock(),
    exportStyles: () => PC.Inspector.exportStyles(),
    importStyles: () => PC.$('#stylesInput').click(),
    addLink: () => PC.addLink(),
    new: () => PC.IO.newBoard(),
    open: () => PC.IO.open(),
    save: () => PC.IO.save(),
    saveAs: () => PC.IO.saveAs(),
    exportPdf: () => PC.IO.printPdf(),
    exportPng: () => PC.IO.exportPng(),
    exportSvg: () => PC.IO.exportSvg(),
    exportText: () => PC.IO.exportText(),
    exportMarkdown: () => PC.IO.exportMarkdown(),
    exportOpml: () => PC.IO.exportOpml(),
    undo: () => PC.undo(),
    redo: () => PC.redo(),
    addNote: () => PC.newNoteInView(),
    addShape: () => PC.addShape(),
    find: () => PC.openSearch(),
    searchNext: () => PC.searchStep(1),
    searchPrev: () => PC.searchStep(-1),
    searchClose: () => PC.closeSearch(),
    toggleInspector: () => PC.toggleInspector(),
    help: () => PC.$('#helpDialog').showModal(),
    closeHelp: () => PC.$('#helpDialog').close(),
    zoomIn: () => PC.setZoom(PC.state.zoom * 1.2),
    zoomOut: () => PC.setZoom(PC.state.zoom / 1.2),
    zoomReset: () => PC.zoomReset(),
    zoomFit: () => PC.zoomFit(),
    newCharacter: () => PC.Story.newTypedNote('character'),
    newScene: () => PC.Story.newTypedNote('scene'),
    openArc: () => PC.Story.openArc(),
    exportBible: () => PC.Story.exportBible(),
    clearFocus: () => PC.Story.focusOn(null),
  };
  PC.commands = commands;

  async function start() {
    PC.$vp = PC.$('#viewport');
    PC.$world = PC.$('#world');
    PC.$shapes = PC.$('#shapes');
    PC.$links = PC.$('#links');
    PC.$notes = PC.$('#notes');

    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cmd]');
      if (!b) return;
      const dd = b.closest('.dropdown');
      if (dd) dd.classList.remove('open');
      commands[b.dataset.cmd] && commands[b.dataset.cmd]();
    });
    document.querySelectorAll('.dropdown > button').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      b.parentElement.classList.toggle('open');
    }));
    document.addEventListener('click', () => document.querySelectorAll('.dropdown.open').forEach((d) => d.classList.remove('open')));

    PC.$('#zoomSlider').addEventListener('input', (e) => PC.setZoom(+e.target.value / 100));
    PC.$('#stylesInput').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) PC.Inspector.importStyles(f); e.target.value = ''; });
    // keep the words selected in a note when the Add link button is pressed
    document.addEventListener('mousedown', (e) => { if (e.target.closest('[data-cmd="addLink"]')) e.preventDefault(); });
    PC.$('#fileInput').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) PC.IO.openFile(f); e.target.value = ''; });

    PC.$('#beatMenu').innerHTML = Object.keys(PC.Story.BEATS).map((b) => `<button data-beat="${PC.esc(b)}"><i style="background:${PC.Story.BEATS[b][0]}"></i>${PC.esc(b)}</button>`).join('');
    PC.$('#beatMenu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-beat]');
      if (!b) return;
      b.closest('.dropdown').classList.remove('open');
      PC.Story.newTypedNote('beat', b.dataset.beat);
    });
    PC.$('#recentDrop > button').addEventListener('click', () => PC.IO.fillRecentMenu());
    PC.$('#recentMenu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-recent]');
      if (!b) return;
      PC.$('#recentDrop').classList.remove('open');
      PC.IO.openRecent(+b.dataset.recent);
    });
    PC.Story.initArc();
    PC.Inspector.init();
    PC.initInteract();
    PC.toggleInspector(window.innerWidth > 900);

    const restored = await PC.IO.restore();
    PC.render();
    if (!restored) { PC.state.panX = 0; PC.state.panY = 0; }
    PC.applyView();
    PC.updateTitle();
    PC.$vp.focus({ preventScroll: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window.PC);
