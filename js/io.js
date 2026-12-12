/* Plot Canvas: saving, opening, autosave and export. */
(function (PC) {
  'use strict';
  const st = () => PC.state;
  const EXT = '.pcanvas';
  const PICKER_TYPES = [{ description: 'Plot Canvas board', accept: { 'application/json': [EXT] } }];
  const canPick = typeof window.showSaveFilePicker === 'function';

  // ---------- tiny IndexedDB key/value store (autosave + last file) ----------
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('plot-canvas', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function kvGet(k) {
    const d = await db();
    return new Promise((res, rej) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  async function kvSet(k, v) {
    const d = await db();
    return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }

  let timer = null;
  PC.scheduleAutosave = function () {
    clearTimeout(timer);
    timer = setTimeout(autosaveNow, 500);
  };
  async function autosaveNow() {
    try {
      await kvSet('autosave', { json: PC.snapshot(), fileName: st().fileName, dirty: st().dirty, stamp: st().fileStamp || 0, view: { zoom: st().zoom, panX: st().panX, panY: st().panY } });
      await kvSet('handle', st().fileHandle || null);
    } catch (err) { console.warn('Autosave failed', err); }
  }
  async function restore() {
    try {
      const a = await kvGet('autosave');
      if (!a) return false;
      st().doc = PC.normalizeDoc(JSON.parse(a.json));
      st().fileName = a.fileName || 'Untitled';
      st().dirty = !!a.dirty;
      st().fileStamp = a.stamp || 0;
      if (a.view) Object.assign(st(), a.view);
      st().fileHandle = (await kvGet('handle')) || null;
      return true;
    } catch (err) { console.warn('Could not restore the last board', err); return false; }
  }

  PC.updateTitle = function () {
    const name = st().fileName;
    document.title = (st().dirty ? '• ' : '') + name + ' — Plot Canvas';
    const el = PC.$('#fileName');
    el.textContent = name + (st().dirty ? ' (unsaved)' : '');
    el.title = !canPick ? 'This browser downloads a new copy on each save. Use Chrome or Edge to save to the same file.'
      : st().fileHandle ? `Save (Ctrl+S) writes to ${st().fileHandle.name}. Save as… makes a new file.`
      : 'Not saved to a file yet. Save (Ctrl+S) asks where to put it.';
  };

  // ---------- save / open ----------
  const docJson = () => JSON.stringify(st().doc, null, 1);
  const stripExt = (n) => n.replace(/\.(pcanvas|json)$/i, '');

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async function writeHandle(h) {
    const w = await h.createWritable();
    await w.write(new Blob([docJson()], { type: 'application/json' }));
    await w.close();
    try { st().fileStamp = (await h.getFile()).lastModified; } catch (_) { st().fileStamp = Date.now(); }
  }

  // ---------- recent boards (kept in this browser) ----------
  async function getRecent() { try { return (await kvGet('recent')) || []; } catch (_) { return []; } }
  async function addRecent(h) {
    if (!h) return;
    let list = await getRecent();
    const keep = [];
    for (const r of list) { try { if (!(await r.handle.isSameEntry(h))) keep.push(r); } catch (_) { /* skip broken */ } }
    list = [{ name: stripExt(h.name), handle: h, when: Date.now() }].concat(keep).slice(0, 10);
    try { await kvSet('recent', list); } catch (err) { console.warn(err); }
  }
  async function fillRecentMenu() {
    const box = PC.$('#recentMenu');
    const list = await getRecent();
    box.innerHTML = list.length
      ? list.map((r, i) => `<button data-recent="${i}">${PC.esc(r.name)}<small>${new Date(r.when).toLocaleDateString()}</small></button>`).join('')
      : '<div class="dd-label">No recent boards yet</div>';
  }
  async function openRecent(i) {
    const list = await getRecent();
    const r = list[i];
    if (!r || !okToDiscard()) return;
    try {
      let perm = await r.handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') perm = await r.handle.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return;
      const f = await r.handle.getFile();
      load(await f.text(), f.name, r.handle, f.lastModified);
      addRecent(r.handle);
    } catch (err) {
      alert(`Could not open "${r.name}". It may have been moved, renamed or deleted. Use Open to find it.`);
      list.splice(i, 1);
      kvSet('recent', list);
    }
  }
  function markSaved(name) {
    st().fileName = name;
    st().dirty = false;
    PC.updateTitle();
    PC.scheduleAutosave();
    toast('Saved ' + name + EXT);
  }

  async function save() {
    if (st().editing) PC.endEdit();
    const h = st().fileHandle;
    if (!canPick) return downloadCopy();
    if (!h) return saveAs(); // never saved to a file yet: ask where
    {
      let perm;
      try {
        perm = await h.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') perm = await h.requestPermission({ mode: 'readwrite' });
      } catch (err) { perm = 'error'; console.warn(err); }
      if (perm !== 'granted') {
        alert(`Plot Canvas needs your permission to save to "${h.name}".\n\nClick Save again, and when the browser asks, choose "Save changes" or "Allow". Nothing has been saved yet.`);
        return;
      }
      try {
          // Was the file changed somewhere else (another computer, through OneDrive) since we opened it?
          const onDisk = await h.getFile();
          if (st().fileStamp && onDisk.lastModified > st().fileStamp + 2000) {
            const when = new Date(onDisk.lastModified).toLocaleString();
            if (!confirm(`"${h.name}" was changed on ${when}, after you opened it here. It may have been edited on another computer.\n\nOK: replace it with this version.\nCancel: keep both, and save this version as a new file.`)) return saveAs();
          }
          await writeHandle(h);
          markSaved(stripExt(h.name));
          return;
      } catch (err) {
        console.warn(err);
        if (confirm(`Could not save to "${h.name}": ${err.message}\n\nIt may have been moved or renamed, or OneDrive may be busy with it. Try Save again in a moment.\n\nOK: save this board to a new file instead.\nCancel: don't save now.`)) return saveAs();
      }
    }
  }
  function downloadCopy() {
    download(new Blob([docJson()], { type: 'application/json' }), st().fileName + EXT);
    markSaved(st().fileName);
    if (!downloadWarned) {
      downloadWarned = true;
      alert('This browser can only download a copy of your board (to your Downloads folder), so each save makes a new file.\n\nTo save straight back to the same file, open PlotCanvas.html in Google Chrome or Microsoft Edge: right-click it in File Explorer > Open with > Google Chrome.');
    }
  }
  let downloadWarned = false;
  async function saveAs() {
    if (st().editing) PC.endEdit();
    if (canPick) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: st().fileName + EXT, types: PICKER_TYPES });
        await writeHandle(h);
        st().fileHandle = h;
        markSaved(stripExt(h.name));
        addRecent(h);
      } catch (err) { if (err.name !== 'AbortError') alert('Could not save: ' + err.message); }
      return;
    }
    downloadCopy();
  }

  function okToDiscard() {
    return !st().dirty || confirm('This board has changes that are not saved to a file. Continue and lose them?');
  }
  function load(text, name, handle, stamp) {
    let d;
    try { d = PC.normalizeDoc(JSON.parse(text)); } catch (err) { alert('Could not open this file: ' + err.message); return; }
    st().doc = d;
    st().sel.clear(); st().selLinks.clear();
    st().fileHandle = handle || null;
    st().fileStamp = stamp || 0;
    st().focus = null;
    st().fileName = stripExt(name);
    st().dirty = false;
    PC.clearHistory();
    PC.render();
    PC.zoomFit();
    PC.updateTitle();
    PC.scheduleAutosave();
  }
  async function open() {
    if (!okToDiscard()) return;
    if (canPick && window.showOpenFilePicker) {
      try {
        const [h] = await window.showOpenFilePicker({ types: PICKER_TYPES, multiple: false });
        const f = await h.getFile();
        load(await f.text(), f.name, h, f.lastModified);
        addRecent(h);
      } catch (err) { if (err.name !== 'AbortError') alert('Could not open: ' + err.message); }
      return;
    }
    PC.$('#fileInput').click();
  }
  /** A board dropped onto the page. With a handle (Chrome, Edge) Save writes back to that same file. */
  async function openFile(f, handle) {
    if (!okToDiscard()) return;
    load(await f.text(), f.name, handle || null, f.lastModified);
    if (handle) addRecent(handle);
  }
  function newBoard() {
    if (!okToDiscard()) return;
    st().doc = PC.newDoc();
    st().sel.clear(); st().selLinks.clear();
    st().fileHandle = null;
    st().fileStamp = 0;
    st().focus = null;
    st().fileName = 'Untitled';
    st().dirty = false;
    st().zoom = 1; st().panX = 0; st().panY = 0;
    PC.clearHistory();
    PC.render();
    PC.updateTitle();
    PC.scheduleAutosave();
  }

  // ---------- export ----------
  /** A standalone copy of the board as SVG markup (notes drawn as HTML inside the SVG). */
  function boardSvg(pad) {
    if (st().editing) PC.endEdit();
    const savedSel = [st().sel, st().selLinks, st().search];
    st().sel = new Set(); st().selLinks = new Set(); st().search = { q: '', hits: [], i: -1 };
    PC.render();
    const b = PC.bounds();
    if (!b) { [st().sel, st().selLinks, st().search] = savedSel; PC.render(); return null; }
    const w = Math.ceil(b.w + pad * 2), h = Math.ceil(b.h + pad * 2);
    const world = PC.$world.cloneNode(true);
    world.removeAttribute('id');
    world.style.transform = `translate(${pad - b.x}px, ${pad - b.y}px)`;
    world.querySelectorAll('.rz, .link-hit').forEach((x) => x.remove());
    world.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable'));
    const links = world.querySelector('#links');
    links.innerHTML = PC.linkMarkup(true);
    const wrap = document.createElement('div');
    wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    wrap.style.cssText = `position:relative;width:${w}px;height:${h}px;overflow:hidden;background:${st().doc.settings.background}`;
    const style = document.createElement('style');
    style.textContent = PC.$('#canvas-css').textContent;
    wrap.appendChild(style);
    wrap.appendChild(world);
    const xml = new XMLSerializer().serializeToString(wrap);
    [st().sel, st().selLinks, st().search] = savedSel;
    PC.render();
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${xml}</foreignObject></svg>`, w, h };
  }

  function exportSvg() {
    const r = boardSvg(30);
    if (!r) return alert('The board is empty.');
    download(new Blob([r.svg], { type: 'image/svg+xml' }), st().fileName + '.svg');
  }
  function exportPng() {
    const r = boardSvg(30);
    if (!r) return alert('The board is empty.');
    const scale = Math.min(2, 16000 / Math.max(r.w, r.h));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(r.w * scale); c.height = Math.round(r.h * scale);
      const ctx = c.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      c.toBlob((blob) => download(blob, st().fileName + '.png'), 'image/png');
    };
    img.onerror = () => alert('Could not draw the PNG. Try SVG or PDF instead.');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg);
  }

  /** PDF goes through the browser's print dialog: choose "Save as PDF". */
  function printPdf() {
    const r = boardSvg(20);
    if (!r) return alert('The board is empty.');
    const area = PC.$('#printArea');
    // fit to a landscape page (about 1000 x 700 CSS px of printable space)
    const s = Math.min(1, 1000 / r.w, 700 / r.h);
    area.innerHTML = `<div style="width:${r.w * s}px;height:${r.h * s}px"><img alt="" style="width:100%;height:100%" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.svg)}"></div>`;
    const img = area.querySelector('img');
    const go = () => { window.print(); };
    if (img.complete) go(); else img.onload = go;
  }
  window.addEventListener('afterprint', () => { PC.$('#printArea').innerHTML = ''; });

  function readingOrder() {
    return [...st().doc.notes].filter((n) => !n.img).sort((a, b) => a.y - b.y || a.x - b.x);
  }
  const noteText = (n) => PC.htmlToText(n.html).trim();
  function connectionLines() {
    const name = (id) => { const n = PC.getNote(id); return n ? (noteText(n).split('\n')[0] || '(image)') : '?'; };
    return st().doc.links.map((l) => {
      const sym = { none: '—', end: '→', start: '←', both: '↔' }[l.arrow || 'none'];
      return `${name(l.a)} ${sym} ${name(l.b)}${l.label ? ` (${l.label})` : ''}`;
    });
  }
  function exportText() {
    let out = readingOrder().map(noteText).join('\n\n');
    const c = connectionLines();
    if (c.length) out += '\n\n---\nConnections\n' + c.join('\n');
    download(new Blob([out + '\n'], { type: 'text/plain' }), st().fileName + '.txt');
  }
  function exportMarkdown() {
    let out = `# ${st().fileName}\n\n`;
    for (const n of readingOrder()) {
      const lines = noteText(n).split('\n');
      out += `- ${lines[0]}\n` + lines.slice(1).map((l) => `  ${l}\n`).join('');
    }
    const c = connectionLines();
    if (c.length) out += `\n## Connections\n\n` + c.map((x) => `- ${x}\n`).join('');
    download(new Blob([out], { type: 'text/markdown' }), st().fileName + '.md');
  }
  /** OPML: Scrivener imports this as one document per note (File > Import > OPML). */
  function exportOpml() {
    const x = (s) => PC.esc(s).replace(/\n/g, '&#10;');
    let body = '';
    for (const n of readingOrder()) {
      const t = noteText(n);
      const title = t.split('\n')[0].slice(0, 80);
      body += `    <outline text="${x(title)}" _note="${x(t)}"/>\n`;
    }
    const out = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${x(st().fileName)}</title></head>\n  <body>\n${body}  </body>\n</opml>\n`;
    download(new Blob([out], { type: 'text/x-opml' }), st().fileName + '.opml');
  }

  // ---------- little status toast ----------
  let toastTimer = null;
  function toast(msg) {
    const t = PC.$('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  PC.toast = toast;

  PC.IO = { save, saveAs, open, openFile, newBoard, restore, fillRecentMenu, openRecent, exportSvg, exportPng, printPdf, exportText, exportMarkdown, exportOpml };

  window.addEventListener('beforeunload', (e) => {
    if (st().dirty && st().doc.notes.length) { e.preventDefault(); e.returnValue = ''; }
  });
})(window.PC);
