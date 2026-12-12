/* Plot Canvas: actions on notes, shapes and connections. */
(function (PC) {
  'use strict';
  const st = () => PC.state;
  const doc = () => PC.state.doc;
  const STACK_GAP = 3;

  // ---------- creating ----------
  PC.addNote = function (x, y, opts) {
    opts = opts || {};
    const n = { id: PC.uid(), x: Math.round(x), y: Math.round(y), html: opts.html || '', style: Object.assign({}, opts.style || {}) };
    if (opts.w) n.w = opts.w;
    if (opts.img) n.img = opts.img;
    if (opts.stack) n.stack = opts.stack;
    if (opts.after) {
      const i = doc().notes.indexOf(opts.after);
      doc().notes.splice(i + 1, 0, n);
    } else doc().notes.push(n);
    return n;
  };

  /** Create a note where the user double-clicked and start typing in it. */
  PC.createNoteAt = function (x, y) {
    if (st().editing) PC.endEdit();
    if (PC.guardLocked()) return null;
    const snap = PC.snapshot();
    const s = doc().settings.snap;
    const n = PC.addNote(s ? Math.round(x / 10) * 10 : x - 8, s ? Math.round(y / 10) * 10 : y - 10);
    st().sel = new Set([n.id]);
    st().selLinks.clear();
    PC.render();
    PC.startEdit(n.id, { snap, isNew: true });
    return n;
  };

  PC.newNoteInView = function () {
    const r = PC.$vp.getBoundingClientRect();
    const p = PC.toWorld(r.left + r.width / 2 + (Math.random() * 60 - 30), r.top + r.height / 2 + (Math.random() * 60 - 30));
    PC.createNoteAt(p.x, p.y);
  };

  PC.addShape = function () {
    PC.change(() => {
      const sel = [...st().sel];
      let b = sel.length ? PC.bounds(sel) : null;
      if (b) b = { x: b.x - 24, y: b.y - 36, w: b.w + 48, h: b.h + 60 };
      else {
        const r = PC.$vp.getBoundingClientRect();
        const c = PC.toWorld(r.left + r.width / 2, r.top + r.height / 2);
        b = { x: c.x - 160, y: c.y - 100, w: 320, h: 200 };
      }
      const s = { id: PC.uid(), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), label: '', fill: '#f3ead2', borderColor: '#c9b98e', borderWidth: 1, radius: 10, magnetic: true };
      doc().shapes.push(s);
      st().sel = new Set([s.id]);
      st().selLinks.clear();
    });
  };

  // ---------- editing text ----------
  let editInfo = null;
  PC.startEdit = function (id, opts) {
    opts = opts || {};
    const it = PC.getItem(id);
    if (!it || it.img) return;
    if (PC.guardLocked()) return;
    if (st().editing && st().editing !== id) PC.endEdit();
    st().editing = id;
    st().sel = new Set([id]);
    st().selLinks.clear();
    PC.render();
    const isShape = !!PC.getShape(id);
    const el = isShape ? PC.shapeEl(id) : PC.noteEl(id);
    const body = isShape ? el.querySelector('.label') : el.querySelector('.body');
    editInfo = { id, snap: opts.snap || PC.snapshot(), isNew: !!opts.isNew, body, isShape };
    body.contentEditable = 'true';
    body.focus();
    const range = document.createRange();
    range.selectNodeContents(body);
    if (!opts.selectAll) range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };

  /** Called on every keystroke while editing. */
  PC.onEditInput = function () {
    if (!editInfo) return;
    const it = PC.getItem(editInfo.id);
    if (!it) return;
    if (editInfo.isShape) it.label = editInfo.body.textContent;
    else { it.html = editInfo.body.innerHTML; PC.noteEl(it.id)._html = it.html; }
    PC.layout();
  };

  PC.endEdit = function () {
    if (!editInfo) { st().editing = null; return; }
    const { id, snap, body, isShape } = editInfo;
    editInfo = null;
    st().editing = null;
    body.contentEditable = 'false';
    body.blur();
    const it = PC.getItem(id);
    if (it) {
      if (isShape) it.label = body.textContent.trim();
      else {
        it.html = PC.sanitize(body.innerHTML).replace(/(<br>|<div><br><\/div>)+$/, '');
        if (!PC.htmlToText(it.html).trim()) {
          PC.removeItems([id]);
          st().sel.delete(id);
        }
        const el = PC.noteEl(id);
        if (el) el._html = null;
      }
    }
    PC.pushUndo(snap);
    if (snap !== PC.snapshot()) PC.afterChange();
    else PC.render();
  };

  // ---------- links in note text ----------
  function linkAround(node, body) {
    while (node && node !== body) { if (node.nodeType === 1 && node.tagName === 'A') return node; node = node.parentNode; }
    return null;
  }
  /** While typing: turn the selected words into a link to a web page or a file (Ctrl+K). */
  PC.addLink = function () {
    if (!editInfo || editInfo.isShape) { PC.toast('Double-click a note, select the words to link, then choose Add link.'); return; }
    const body = editInfo.body;
    const sel = window.getSelection();
    if (!sel.rangeCount || !body.contains(sel.getRangeAt(0).commonAncestorContainer)) { PC.toast('Select the words in the note to turn into a link.'); return; }
    const range = sel.getRangeAt(0).cloneRange();
    const existing = linkAround(range.startContainer, body) || linkAround(range.endContainer, body);
    if (range.collapsed && !existing) { PC.toast('Select the words to turn into a link first.'); return; }
    const v = prompt('Link these words to a web page or a file on your computer.\n\nPaste a web address (https://…) or a file path (C:\\Users\\…\\Chapter 3.docx).\nTip: in File Explorer, right-click a file and choose "Copy as path".\n\nLeave it empty to remove the link.', existing ? PC.hrefForPeople(existing.getAttribute('href')) : '');
    if (v == null) return;
    body.focus();
    sel.removeAllRanges();
    sel.addRange(range);
    if (existing && (range.collapsed || !v.trim())) {
      const r = document.createRange();
      r.selectNodeContents(existing);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    if (!v.trim()) { document.execCommand('unlink'); PC.onEditInput(); return; }
    const url = PC.normalizeUrl(v);
    if (!url) { alert('That address can\'t be used as a link. Use a web address or a file path.'); return; }
    document.execCommand('createLink', false, url);
    PC.onEditInput();
  };
  PC.removeLink = function () {
    if (!editInfo) return;
    const sel = window.getSelection();
    if (!sel.rangeCount) return;
    const a = linkAround(sel.getRangeAt(0).startContainer, editInfo.body);
    if (a) { const r = document.createRange(); r.selectNodeContents(a); sel.removeAllRanges(); sel.addRange(r); }
    document.execCommand('unlink');
    PC.onEditInput();
  };
  PC.selectionInLink = function () {
    if (!editInfo) return false;
    const sel = window.getSelection();
    return !!(sel.rangeCount && linkAround(sel.getRangeAt(0).startContainer, editInfo.body));
  };
  /** file:///C:/Books/Logan.docx -> C:\Books\Logan.docx, so a link reads the way Windows writes it. */
  PC.hrefForPeople = function (href) {
    let s = href || '';
    try { s = decodeURI(s); } catch (_) { /* leave as is */ }
    if (/^file:\/\/\/[a-zA-Z]:/.test(s)) return s.slice(8).replace(/\//g, '\\');
    if (/^file:\/\//.test(s)) return '\\\\' + s.slice(7).replace(/\//g, '\\');
    return s;
  };
  PC.openLink = function (href) {
    if (!PC.safeHref(href)) return;
    window.open(href, '_blank', 'noopener');
  };

  /** Ctrl+Enter while typing: add a new note directly beneath, stacked. */
  PC.stackNewNote = function () {
    const id = st().editing;
    const n = PC.getNote(id);
    if (!n) return;
    const hasText = PC.htmlToText(editInfo.body.innerHTML).trim();
    if (!hasText) return;
    PC.endEdit();
    const snap = PC.snapshot();
    const cur = PC.getNote(id);
    const r = PC.rects[id];
    if (!cur.stack) cur.stack = PC.uid();
    if (PC.isLocked()) return;
    const nn = PC.addNote(cur.x, cur.y + r.h + STACK_GAP, { style: cur.style, w: cur.w || undefined, stack: cur.stack, after: cur });
    // push the rest of the stack down
    for (const m of doc().notes) if (m !== nn && m.stack === cur.stack && m.y > cur.y) m.y += 1000;
    PC.render();
    PC.startEdit(nn.id, { snap, isNew: true });
  };

  // ---------- removing ----------
  PC.removeItems = function (ids) {
    const del = new Set(ids);
    doc().notes = doc().notes.filter((n) => !del.has(n.id));
    doc().shapes = doc().shapes.filter((s) => !del.has(s.id));
    doc().links = doc().links.filter((l) => !del.has(l.id) && !del.has(l.a) && !del.has(l.b));
  };
  PC.deleteSelection = function () {
    const ids = [...st().sel, ...st().selLinks];
    if (!ids.length) return;
    PC.change(() => {
      PC.removeItems(ids);
      st().sel.clear();
      st().selLinks.clear();
    });
  };

  // ---------- connections ----------
  PC.findLink = (a, b) => doc().links.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
  /** Connect a to b. arrow: 'none' | 'end' (a→b) | 'start' (b→a) | 'both'. Plain drop on an existing plain link removes it. */
  PC.connect = function (a, b, arrow) {
    if (a === b) return;
    const ex = PC.findLink(a, b);
    if (ex) {
      let want = arrow;
      if (ex.a !== a && (arrow === 'end' || arrow === 'start')) want = arrow === 'end' ? 'start' : 'end';
      if ((ex.arrow || 'none') === want) doc().links = doc().links.filter((l) => l !== ex);
      else ex.arrow = want;
    } else doc().links.push({ id: PC.uid(), a, b, arrow: arrow || 'none', label: '' });
  };
  PC.connectAll = function (arrow) {
    const ns = PC.selectedNotes();
    PC.change(() => {
      for (let i = 0; i < ns.length; i++)
        for (let j = i + 1; j < ns.length; j++)
          if (!PC.findLink(ns[i].id, ns[j].id)) doc().links.push({ id: PC.uid(), a: ns[i].id, b: ns[j].id, arrow: arrow || 'none', label: '' });
    });
  };
  PC.connectChain = function () {
    const ns = PC.selectedNotes().sort((a, b) => a.y - b.y || a.x - b.x);
    PC.change(() => {
      for (let i = 0; i + 1 < ns.length; i++) {
        const ex = PC.findLink(ns[i].id, ns[i + 1].id);
        if (ex) { ex.a = ns[i].id; ex.b = ns[i + 1].id; ex.arrow = 'end'; }
        else doc().links.push({ id: PC.uid(), a: ns[i].id, b: ns[i + 1].id, arrow: 'end', label: '' });
      }
    });
  };
  PC.disconnectSelection = function () {
    const ids = st().sel;
    PC.change(() => {
      doc().links = doc().links.filter((l) => !st().selLinks.has(l.id) && !(ids.has(l.a) && ids.has(l.b)));
      st().selLinks.clear();
    });
  };
  PC.setLinkProps = function (props) {
    PC.change(() => { for (const l of PC.selectedLinks()) Object.assign(l, props); });
  };
  PC.editLinkLabel = function (id) {
    const l = PC.getLink(id);
    if (!l) return;
    st().sel.clear();
    st().selLinks = new Set([id]);
    PC.render();
    PC.Inspector && PC.Inspector.focusLinkLabel();
  };

  // ---------- styles ----------
  PC.applyStyle = function (props) {
    PC.change(() => { for (const n of PC.selectedNotes()) n.style = Object.assign({}, n.style, props); });
  };
  PC.applyNamedStyle = function (sid) {
    const s = doc().styles.find((x) => x.id === sid);
    if (!s) return;
    PC.change(() => { for (const n of PC.selectedNotes()) n.style = Object.assign({}, s.style); });
  };
  PC.saveStyleFromSelection = function (name) {
    const n = PC.selectedNotes()[0];
    if (!n || !name) return;
    PC.change(() => doc().styles.push({ id: PC.uid(), name, style: Object.assign({}, n.style) }));
  };
  PC.setShapeProps = function (props) {
    PC.change(() => { for (const s of PC.selectedShapes()) Object.assign(s, props); });
  };

  // ---------- arranging ----------
  const R = (n) => PC.rects[n.id];
  PC.align = function (how) {
    const ns = PC.selectedNotes();
    if (ns.length < 2) return;
    PC.change(() => {
      const b = PC.bounds(ns.map((n) => n.id));
      for (const n of ns) {
        const r = R(n);
        if (how === 'left') n.x = b.x;
        if (how === 'right') n.x = Math.round(b.x + b.w - r.w);
        if (how === 'center') n.x = Math.round(b.x + b.w / 2 - r.w / 2);
        if (how === 'top') n.y = b.y;
        if (how === 'bottom') n.y = Math.round(b.y + b.h - r.h);
        if (how === 'middle') n.y = Math.round(b.y + b.h / 2 - r.h / 2);
        delete n.stack;
      }
    });
  };
  PC.distribute = function (axis) {
    const ns = PC.selectedNotes();
    if (ns.length < 3) return;
    PC.change(() => {
      const k = axis === 'h' ? 'x' : 'y', dim = axis === 'h' ? 'w' : 'h';
      ns.sort((a, b) => a[k] - b[k]);
      const total = ns.reduce((s, n) => s + R(n)[dim], 0);
      const first = ns[0], last = ns[ns.length - 1];
      const span = last[k] + R(last)[dim] - first[k];
      const gap = (span - total) / (ns.length - 1);
      let pos = first[k];
      for (const n of ns) { n[k] = Math.round(pos); pos += R(n)[dim] + gap; delete n.stack; }
    });
  };
  PC.sameWidth = function () {
    const ns = PC.selectedNotes();
    if (ns.length < 2) return;
    const w = Math.max(...ns.map((n) => R(n).w));
    PC.change(() => ns.forEach((n) => { n.w = w; }));
  };
  PC.sameHeight = function () {
    // Notes grow with their text, so "same height" pads shorter notes with a minimum height.
    const ns = PC.selectedNotes();
    if (ns.length < 2) return;
    const h = Math.max(...ns.map((n) => R(n).h));
    PC.change(() => ns.forEach((n) => { n.style = Object.assign({}, n.style, { minHeight: h }); }));
  };
  PC.autoFit = function () {
    PC.change(() => PC.selectedNotes().forEach((n) => { delete n.w; if (n.style) delete n.style.minHeight; }));
  };
  PC.stackSelection = function () {
    const ns = PC.selectedNotes().sort((a, b) => a.y - b.y || a.x - b.x);
    if (ns.length < 2) return;
    PC.change(() => {
      const id = PC.uid();
      const w = Math.max(...ns.map((n) => R(n).w));
      let y = ns[0].y;
      for (const n of ns) { n.x = ns[0].x; n.y = y; n.w = w; n.stack = id; y += R(n).h + STACK_GAP; }
    });
  };
  PC.unstackSelection = function () {
    PC.change(() => PC.selectedNotes().forEach((n) => delete n.stack));
  };
  PC.zOrder = function (front) {
    PC.change(() => {
      for (const key of ['notes', 'shapes']) {
        const arr = doc()[key];
        const sel = arr.filter((x) => st().sel.has(x.id));
        const rest = arr.filter((x) => !st().sel.has(x.id));
        doc()[key] = front ? rest.concat(sel) : sel.concat(rest);
      }
    });
  };
  PC.nudge = function (dx, dy) {
    const ids = [...st().sel];
    if (!ids.length) return;
    PC.change(() => {
      const moving = PC.movingSet(ids);
      for (const id of moving) { const it = PC.getItem(id); it.x += dx; it.y += dy; }
      for (const n of PC.selectedNotes()) if (n.stack && !PC.wholeStackIn(n.stack, moving)) delete n.stack;
    });
  };

  /** Notes inside a magnetic background shape travel with it. */
  PC.notesInShape = function (s) {
    return doc().notes.filter((n) => {
      const r = PC.rects[n.id];
      if (!r) return false;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      return cx > s.x && cx < s.x + s.w && cy > s.y && cy < s.y + s.h;
    });
  };
  PC.movingSet = function (ids) {
    const moving = new Set(ids);
    for (const s of doc().shapes)
      if (moving.has(s.id) && s.magnetic !== false) PC.notesInShape(s).forEach((n) => moving.add(n.id));
    // a stack moves as a unit when its top note is moved
    for (const n of doc().notes) {
      if (!n.stack || !moving.has(n.id)) continue;
      const g = doc().notes.filter((m) => m.stack === n.stack).sort((a, b) => a.y - b.y);
      if (g[0] === n) g.forEach((m) => moving.add(m.id));
    }
    return moving;
  };
  PC.wholeStackIn = (stack, set) => doc().notes.filter((m) => m.stack === stack).every((m) => set.has(m.id));

  // ---------- selection & keyboard navigation ----------
  PC.selectAll = function () {
    st().sel = new Set(doc().notes.map((n) => n.id));
    st().selLinks.clear();
    PC.render();
  };
  PC.selectNeighbour = function (dir) {
    const cur = PC.selectedNotes()[0];
    const notes = doc().notes;
    if (!notes.length) return;
    if (!cur) { st().sel = new Set([notes[0].id]); PC.render(); return; }
    const c = R(cur), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    let best = null, bestScore = Infinity;
    for (const n of notes) {
      if (n === cur) continue;
      const r = R(n), dx = r.x + r.w / 2 - cx, dy = r.y + r.h / 2 - cy;
      const along = { left: -dx, right: dx, up: -dy, down: dy }[dir];
      const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (along <= 0) continue;
      const score = along + across * 2;
      if (score < bestScore) { bestScore = score; best = n; }
    }
    if (best) { st().sel = new Set([best.id]); PC.render(); PC.ensureVisible(best.id); }
  };

  // ---------- clipboard ----------
  PC.clip = null;
  PC.copySelection = function () {
    const ids = PC.movingSet([...st().sel]);
    const notes = doc().notes.filter((n) => ids.has(n.id));
    const shapes = doc().shapes.filter((s) => ids.has(s.id));
    if (!notes.length && !shapes.length) return null;
    const links = doc().links.filter((l) => ids.has(l.a) && ids.has(l.b));
    const text = notes.map((n) => PC.htmlToText(n.html)).join('\n\n');
    PC.clip = { json: JSON.stringify({ notes, shapes, links }), text };
    return PC.clip;
  };
  PC.pasteClip = function (json, at) {
    const data = JSON.parse(json);
    PC.change(() => {
      const map = {};
      const b = { x: Math.min(...[...data.notes, ...data.shapes].map((n) => n.x)), y: Math.min(...[...data.notes, ...data.shapes].map((n) => n.y)) };
      const off = at ? { x: at.x - b.x, y: at.y - b.y } : { x: 24, y: 24 };
      const stacks = {};
      st().sel.clear(); st().selLinks.clear();
      for (const s of data.shapes) {
        const ns = Object.assign({}, s, { id: PC.uid(), x: s.x + off.x, y: s.y + off.y });
        doc().shapes.push(ns); st().sel.add(ns.id);
      }
      for (const n of data.notes) {
        const nn = JSON.parse(JSON.stringify(n));
        nn.id = PC.uid(); map[n.id] = nn.id;
        nn.x += off.x; nn.y += off.y;
        if (nn.stack) nn.stack = stacks[nn.stack] = stacks[nn.stack] || PC.uid();
        delete nn.arcPos; // a copy doesn't take the original's place on the story arc
        doc().notes.push(nn); st().sel.add(nn.id);
      }
      for (const l of data.links) doc().links.push(Object.assign({}, l, { id: PC.uid(), a: map[l.a], b: map[l.b] }));
    });
  };
  /** Right-click > Paste: whatever is on the clipboard, placed at the given point. */
  PC.pasteFromSystem = async function (at) {
    if (PC.guardLocked()) return;
    try {
      if (navigator.clipboard && navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const type = it.types.find((t) => t.startsWith('image/'));
          if (type) {
            const blob = await it.getType(type);
            const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
            PC.addImageNote(url, at);
            return;
          }
        }
      }
      const text = await navigator.clipboard.readText();
      if (PC.clip && text === PC.clip.text) { PC.pasteClip(PC.clip.json, at); return; }
      if (text && text.trim()) { PC.pasteText(text, at); return; }
      if (PC.clip) { PC.pasteClip(PC.clip.json, at); return; }
      PC.toast('The clipboard is empty.');
    } catch (err) {
      // the browser said no to reading the clipboard
      if (PC.clip) PC.pasteClip(PC.clip.json, at);
      else PC.toast('The browser blocked pasting from this menu. Press Ctrl+V instead.');
    }
  };
  PC.copyToSystem = function (cut) {
    const c = PC.copySelection();
    if (!c) return;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c.text).catch(() => {});
    if (cut) PC.deleteSelection();
  };
  PC.duplicate = function () {
    const c = PC.copySelection();
    if (c) PC.pasteClip(c.json);
  };
  PC.pasteText = function (text, at) {
    if (!text.trim()) return;
    PC.change(() => {
      const p = at || PC.pastePoint();
      const n = PC.addNote(p.x, p.y, { html: PC.textToHtml(text.trim()), w: text.length > 60 ? 260 : undefined });
      st().sel = new Set([n.id]); st().selLinks.clear();
    });
  };
  PC.addImageNote = function (dataUrl, at) {
    const img = new Image();
    img.onload = () => {
      const w = Math.min(img.naturalWidth, 320);
      PC.change(() => {
        const p = at || PC.pastePoint();
        const n = PC.addNote(p.x, p.y, { img: dataUrl, w });
        st().sel = new Set([n.id]); st().selLinks.clear();
      });
    };
    img.src = dataUrl;
  };
  /** Where pasted things go: under the mouse if it is over the board, otherwise the middle of the view. */
  PC.pastePoint = function () {
    const lp = PC.lastPointer;
    if (lp && lp.inside) return PC.toWorld(lp.cx, lp.cy);
    return PC.viewCenter();
  };
  PC.viewCenter = function () {
    const r = PC.$vp.getBoundingClientRect();
    return PC.toWorld(r.left + r.width / 2, r.top + r.height / 2);
  };
})(window.PC);
