/* Plot Canvas: shared helpers, document model, undo history. */
window.PC = window.PC || {};
(function (PC) {
  'use strict';

  // ---------- helpers ----------
  PC.uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  PC.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  PC.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  PC.$ = (sel, root) => (root || document).querySelector(sel);

  const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'BR', 'DIV', 'P', 'A']);
  PC.safeHref = (h) => /^(https?:|mailto:|file:)/i.test((h || '').trim());
  /** Keep only simple inline formatting from note HTML. */
  PC.sanitize = function (html) {
    const t = document.createElement('template');
    t.innerHTML = html || '';
    const walk = (node) => {
      for (const ch of [...node.childNodes]) {
        if (ch.nodeType === 3) continue;
        if (ch.nodeType !== 1) { ch.remove(); continue; }
        walk(ch);
        if (!ALLOWED.has(ch.tagName)) ch.replaceWith(...ch.childNodes);
        else {
          const href = ch.tagName === 'A' ? ch.getAttribute('href') : null;
          for (const a of [...ch.attributes]) ch.removeAttribute(a.name);
          if (ch.tagName === 'A') {
            if (PC.safeHref(href)) { ch.setAttribute('href', href.trim()); ch.setAttribute('target', '_blank'); ch.setAttribute('title', (PC.hrefForPeople ? PC.hrefForPeople(href.trim()) : href.trim()) + ' (click to open)'); }
            else ch.replaceWith(...ch.childNodes);
          }
        }
      }
    };
    walk(t.content);
    const d = document.createElement('div');
    d.appendChild(t.content);
    return d.innerHTML;
  };

  /** Turn what someone typed or pasted into a link address: web page, file path or network path. */
  PC.normalizeUrl = function (v) {
    let s = (v || '').trim().replace(/^["']|["']$/g, '').trim();
    if (!s) return '';
    if (/^[a-zA-Z]:[\\/]/.test(s)) return 'file:///' + encodeURI(s.replace(/\\/g, '/'));
    if (/^\\\\/.test(s)) return 'file:' + encodeURI(s.replace(/\\/g, '/'));
    if (/^(https?:|mailto:|file:)/i.test(s)) return s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return ''; // other schemes (javascript: and the like) are not allowed
    if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s)) return 'mailto:' + s;
    return 'https://' + s;
  };

  /** Note HTML to plain text, keeping line breaks. */
  PC.htmlToText = function (html) {
    const t = document.createElement('template');
    t.innerHTML = html || '';
    let out = '';
    const walk = (n) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) out += c.nodeValue;
        else if (c.nodeType === 1) {
          if (c.tagName === 'BR') { out += '\n'; continue; }
          const block = c.tagName === 'DIV' || c.tagName === 'P';
          if (block && out && !out.endsWith('\n')) out += '\n';
          walk(c);
          if (block && !out.endsWith('\n')) out += '\n';
        }
      }
    };
    walk(t.content);
    return out.replace(/\n+$/, '');
  };
  PC.textToHtml = (s) => PC.esc(s).replace(/\r?\n/g, '<br>');

  // ---------- document model ----------
  PC.DEFAULT_STYLE = {
    fontSize: 13, bold: false, italic: false, underline: false, strike: false,
    align: 'left', color: '#1f1f1f', fill: '', faded: false,
    borderColor: '#4a4a4a', borderWidth: 0, borderShape: 'rounded', shadow: false,
  };
  PC.styleOf = (n) => Object.assign({}, PC.DEFAULT_STYLE, n.style || {});

  PC.defaultStyles = () => [
    { id: 'st-title', name: 'Title', style: { fontSize: 26, borderWidth: 1, borderShape: 'square', borderColor: '#222222' } },
    { id: 'st-heading', name: 'Heading', style: { fontSize: 16, bold: true } },
    { id: 'st-red', name: 'Red text', style: { color: '#c0392b' } },
    { id: 'st-sticky', name: 'Sticky note', style: { fill: '#fff1a8', borderWidth: 1, borderColor: '#b8941f', borderShape: 'cloud' } },
    { id: 'st-green', name: 'Green bubble', style: { fill: '#d3eed4', borderWidth: 1, borderColor: '#5a9a5e', borderShape: 'pill' } },
    { id: 'st-pink', name: 'Pink bubble', style: { fill: '#f9d3de', borderWidth: 1, borderColor: '#c0577a', borderShape: 'pill' } },
    { id: 'st-blue', name: 'Blue box', style: { fill: '#d8e7f7', borderWidth: 1, borderColor: '#4a78a8', borderShape: 'rounded' } },
  ];

  PC.newDoc = () => ({
    format: 'plot-canvas', version: 1,
    settings: { background: '#fbf8f1', font: 'sans', snap: false },
    notes: [], shapes: [], links: [], styles: PC.defaultStyles(),
    customFields: {},
  });

  /** Fill in anything missing from a loaded file. */
  PC.normalizeDoc = function (d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.notes)) throw new Error('This is not a Plot Canvas board.');
    const base = PC.newDoc();
    d.settings = Object.assign(base.settings, d.settings || {});
    d.shapes = Array.isArray(d.shapes) ? d.shapes : [];
    d.links = Array.isArray(d.links) ? d.links : [];
    d.styles = Array.isArray(d.styles) ? d.styles : base.styles;
    d.customFields = d.customFields && typeof d.customFields === 'object' ? d.customFields : {};
    d.format = 'plot-canvas';
    d.version = 1;
    for (const n of d.notes) { n.style = n.style || {}; if (n.html == null) n.html = ''; }
    if (PC.Story) PC.Story.migrateArc(d);
    const ids = new Set(d.notes.map((n) => n.id));
    d.links = d.links.filter((l) => ids.has(l.a) && ids.has(l.b));
    return d;
  };

  PC.state = {
    doc: PC.newDoc(),
    sel: new Set(),       // selected note and shape ids
    selLinks: new Set(),  // selected connection ids
    editing: null,        // id of the note/shape being edited
    zoom: 1, panX: 0, panY: 0,
    fileHandle: null, fileStamp: 0, fileName: 'Untitled', dirty: false,
    moveMode: false, dropTarget: null, focus: null,
    search: { q: '', hits: [], i: -1 },
    inspectorOpen: true,
  };

  PC.getNote = (id) => PC.state.doc.notes.find((n) => n.id === id);
  PC.getShape = (id) => PC.state.doc.shapes.find((s) => s.id === id);
  PC.getItem = (id) => PC.getNote(id) || PC.getShape(id);
  PC.getLink = (id) => PC.state.doc.links.find((l) => l.id === id);
  PC.selectedNotes = () => PC.state.doc.notes.filter((n) => PC.state.sel.has(n.id));
  PC.selectedShapes = () => PC.state.doc.shapes.filter((s) => PC.state.sel.has(s.id));
  PC.selectedLinks = () => PC.state.doc.links.filter((l) => PC.state.selLinks.has(l.id));

  // ---------- undo ----------
  const undoStack = [];
  const redoStack = [];
  const LIMIT = 150;
  PC.snapshot = () => JSON.stringify(PC.state.doc);
  PC.pushUndo = function (snap) {
    if (snap === PC.snapshot()) return;
    undoStack.push(snap);
    if (undoStack.length > LIMIT) undoStack.shift();
    redoStack.length = 0;
  };
  /** Run a mutation as one undoable step, then redraw and autosave. */
  PC.isLocked = () => !!(PC.state.doc.settings && PC.state.doc.settings.locked);
  /** True (and a reminder shown) when the board is locked against changes. */
  PC.guardLocked = function () {
    if (!PC.isLocked()) return false;
    PC.toast && PC.toast('This board is locked. Click Locked on the toolbar to unlock it.');
    return true;
  };
  PC.change = function (fn, opts) {
    if (!(opts && opts.evenIfLocked) && PC.guardLocked()) { PC.render(); return; }
    const snap = PC.snapshot();
    fn();
    PC.pushUndo(snap);
    PC.afterChange();
  };
  PC.afterChange = function () {
    PC.state.dirty = true;
    PC.render();
    PC.updateTitle && PC.updateTitle();
    PC.scheduleAutosave && PC.scheduleAutosave();
  };
  function restore(json) {
    PC.state.doc = PC.normalizeDoc(JSON.parse(json));
    const st = PC.state;
    st.sel = new Set([...st.sel].filter((id) => PC.getItem(id)));
    st.selLinks = new Set([...st.selLinks].filter((id) => PC.getLink(id)));
    PC.afterChange();
  }
  PC.undo = function () {
    if (PC.state.editing) PC.endEdit();
    if (PC.guardLocked()) return;
    if (!undoStack.length) return;
    redoStack.push(PC.snapshot());
    restore(undoStack.pop());
  };
  PC.redo = function () {
    if (PC.state.editing) PC.endEdit();
    if (PC.guardLocked()) return;
    if (!redoStack.length) return;
    undoStack.push(PC.snapshot());
    restore(redoStack.pop());
  };
  PC.clearHistory = () => { undoStack.length = 0; redoStack.length = 0; };
})(window.PC);
