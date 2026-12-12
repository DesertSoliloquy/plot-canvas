/* Plot Canvas: mouse, keyboard, zoom, search, context menu, drag-and-drop. */
(function (PC) {
  'use strict';
  const st = () => PC.state;
  const doc = () => PC.state.doc;
  let drag = null;
  let spaceDown = false;
  let lastLinkDown = null; // lines are redrawn on click, so remember which one a double-click started on

  PC.toWorld = function (cx, cy) {
    const r = PC.$vp.getBoundingClientRect();
    return { x: (cx - r.left - st().panX) / st().zoom, y: (cy - r.top - st().panY) / st().zoom };
  };

  // ---------- zoom & pan ----------
  PC.setZoom = function (z, cx, cy) {
    const r = PC.$vp.getBoundingClientRect();
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const before = PC.toWorld(cx, cy);
    st().zoom = PC.clamp(z, 0.1, 4);
    st().panX = cx - r.left - before.x * st().zoom;
    st().panY = cy - r.top - before.y * st().zoom;
    PC.applyView();
  };
  PC.zoomFit = function () {
    const b = PC.bounds();
    const r = PC.$vp.getBoundingClientRect();
    if (!b) { st().zoom = 1; st().panX = 0; st().panY = 0; PC.applyView(); return; }
    const z = PC.clamp(Math.min((r.width - 80) / b.w, (r.height - 80) / b.h), 0.1, 1.5);
    st().zoom = z;
    st().panX = r.width / 2 - (b.x + b.w / 2) * z;
    st().panY = r.height / 2 - (b.y + b.h / 2) * z;
    PC.applyView();
  };
  PC.zoomReset = function () { PC.setZoom(1); };
  PC.ensureVisible = function (id) {
    const r = PC.rects[id];
    if (!r) return;
    const v = PC.$vp.getBoundingClientRect();
    const sx = r.x * st().zoom + st().panX, sy = r.y * st().zoom + st().panY;
    const sw = r.w * st().zoom, sh = r.h * st().zoom;
    if (sx < 20 || sy < 20 || sx + sw > v.width - 20 || sy + sh > v.height - 20) {
      st().panX = v.width / 2 - (r.x + r.w / 2) * st().zoom;
      st().panY = v.height / 2 - (r.y + r.h / 2) * st().zoom;
      PC.applyView();
    }
  };

  // ---------- pointer ----------
  function onPointerDown(e) {
    if (e.button === 2) return;
    hideMenu();
    const target = e.target;
    if (st().editing) {
      const ed = target.closest('.note, .bgshape');
      if (ed && ed.dataset.id === st().editing && !target.classList.contains('rz')) {
        const a = target.closest('a[href]');
        if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); PC.openLink(a.getAttribute('href')); }
        return; // clicking inside the text being edited
      }
      PC.endEdit();
    }
    const p = PC.toWorld(e.clientX, e.clientY);
    if (e.button === 1 || spaceDown) {
      e.preventDefault();
      drag = { type: 'pan', x: e.clientX, y: e.clientY, px: st().panX, py: st().panY };
      PC.$vp.classList.add('panning');
      return;
    }
    const rz = target.closest('.rz');
    const noteEl = target.closest('.note');
    const shapeEl = target.closest('.bgshape');
    const linkId = target.dataset && target.dataset.link;

    if (rz) {
      if (PC.guardLocked()) return;
      const id = rz.parentElement.dataset.id;
      const it = PC.getItem(id);
      drag = { type: PC.getShape(id) ? 'resizeShape' : 'resizeNote', id, start: p, snap: PC.snapshot(), w0: it.w || PC.rects[id].w, h0: it.h };
      e.preventDefault();
      return;
    }
    if (linkId) {
      lastLinkDown = { id: linkId, t: Date.now() };
      if (e.shiftKey || e.ctrlKey) { st().selLinks.has(linkId) ? st().selLinks.delete(linkId) : st().selLinks.add(linkId); }
      else if (st().sel.size || st().selLinks.size !== 1 || !st().selLinks.has(linkId)) { st().sel.clear(); st().selLinks = new Set([linkId]); }
      else return; // already selected: leave the line in place so a double-click lands on it
      PC.render();
      return;
    }
    if (noteEl || shapeEl) {
      e.preventDefault();
      PC.$vp.focus({ preventScroll: true });
      const id = (noteEl || shapeEl).dataset.id;
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      const anchor = target.closest('a[href]');
      if (additive) {
        if (st().sel.has(id)) { st().sel.delete(id); PC.render(); return; }
        st().sel.add(id);
      } else if (!st().sel.has(id)) {
        st().sel = new Set([id]);
        st().selLinks.clear();
      }
      if (shapeEl && !noteEl && e.altKey) {
        PC.notesInShape(PC.getShape(id)).forEach((n) => st().sel.add(n.id));
      }
      const ids = PC.movingSet([...st().sel]);
      const orig = {};
      for (const i of ids) { const it = PC.getItem(i); orig[i] = { x: it.x, y: it.y, stack: it.stack }; }
      drag = { type: 'move', start: p, ids, orig, snap: PC.snapshot(), moved: false, hasNotes: [...st().sel].some((i) => PC.getNote(i)), anchor: anchor && anchor.getAttribute('href') };
      PC.render();
      return;
    }
    // empty board: rubber-band selection
    PC.$vp.focus({ preventScroll: true });
    if (!(e.shiftKey || e.ctrlKey)) { st().sel.clear(); st().selLinks.clear(); }
    drag = { type: 'marquee', start: p, cx: e.clientX, cy: e.clientY, base: new Set(st().sel) };
    PC.render();
  }

  function onPointerMove(e) {
    const vr = PC.$vp.getBoundingClientRect();
    PC.lastPointer = { cx: e.clientX, cy: e.clientY, inside: e.clientX >= vr.left && e.clientX <= vr.right && e.clientY >= vr.top && e.clientY <= vr.bottom && !e.target.closest('#inspector, #ctxmenu, #arcView') };
    if (!drag) return;
    const p = PC.toWorld(e.clientX, e.clientY);
    if (drag.type === 'pan') {
      st().panX = drag.px + (e.clientX - drag.x);
      st().panY = drag.py + (e.clientY - drag.y);
      PC.applyView();
      return;
    }
    if (drag.type === 'move') {
      let dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) * st().zoom < 4) return;
        if (PC.isLocked()) { drag = null; PC.guardLocked(); return; }
        drag.moved = true;
        // pulling a note out of the middle of a stack detaches it
        for (const id of drag.ids) { const n = PC.getNote(id); if (n && n.stack && !PC.wholeStackIn(n.stack, drag.ids)) delete n.stack; }
        PC.$vp.classList.add('dragging');
      }
      if (doc().settings.snap) { dx = Math.round(dx / 10) * 10; dy = Math.round(dy / 10) * 10; }
      for (const id of drag.ids) {
        const it = PC.getItem(id);
        it.x = Math.round(drag.orig[id].x + dx);
        it.y = Math.round(drag.orig[id].y + dy);
      }
      // dropping onto another note makes a connection
      let tgt = null;
      if (drag.hasNotes) {
        for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
          const ne = el.closest && el.closest('.note');
          if (ne && !drag.ids.has(ne.dataset.id)) { tgt = ne.dataset.id; break; }
        }
      }
      st().dropTarget = tgt;
      PC.$vp.classList.toggle('connecting', !!tgt);
      PC.render();
      return;
    }
    if (drag.type === 'marquee') {
      const x1 = Math.min(drag.start.x, p.x), y1 = Math.min(drag.start.y, p.y);
      const x2 = Math.max(drag.start.x, p.x), y2 = Math.max(drag.start.y, p.y);
      const sel = new Set(drag.base);
      for (const n of doc().notes) {
        const r = PC.rects[n.id];
        if (r.x < x2 && r.x + r.w > x1 && r.y < y2 && r.y + r.h > y1) sel.add(n.id);
      }
      for (const s of doc().shapes) if (s.x >= x1 && s.y >= y1 && s.x + s.w <= x2 && s.y + s.h <= y2) sel.add(s.id);
      st().sel = sel;
      const m = PC.$('#marquee');
      const vr = PC.$vp.getBoundingClientRect();
      Object.assign(m.style, {
        left: Math.min(drag.cx, e.clientX) - vr.left + 'px', top: Math.min(drag.cy, e.clientY) - vr.top + 'px',
        width: Math.abs(e.clientX - drag.cx) + 'px', height: Math.abs(e.clientY - drag.cy) + 'px',
      });
      m.hidden = false;
      PC.render();
      return;
    }
    if (drag.type === 'resizeNote') {
      const n = PC.getNote(drag.id);
      n.w = Math.max(30, Math.round(drag.w0 + p.x - drag.start.x));
      PC.render();
      return;
    }
    if (drag.type === 'resizeShape') {
      const s = PC.getShape(drag.id);
      s.w = Math.max(60, Math.round(drag.w0 + p.x - drag.start.x));
      s.h = Math.max(40, Math.round(drag.h0 + p.y - drag.start.y));
      PC.render();
    }
  }

  function onPointerUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    PC.$vp.classList.remove('panning', 'dragging', 'connecting');
    PC.$('#marquee').hidden = true;
    if (d.type === 'move' && !d.moved && d.anchor && !e.shiftKey && !e.ctrlKey) { PC.openLink(d.anchor); return; }
    if (d.type === 'move' && d.moved) {
      const tgt = st().dropTarget;
      st().dropTarget = null;
      if (tgt) {
        // snap back and connect instead of moving
        for (const id of d.ids) {
          const it = PC.getItem(id);
          it.x = d.orig[id].x; it.y = d.orig[id].y;
          if (d.orig[id].stack) it.stack = d.orig[id].stack;
        }
        const arrow = e.shiftKey ? 'end' : e.altKey ? 'start' : 'none';
        for (const id of st().sel) if (PC.getNote(id)) PC.connect(id, tgt, arrow);
      }
      PC.pushUndo(d.snap);
      PC.afterChange();
      return;
    }
    if (d.type === 'resizeNote' || d.type === 'resizeShape') {
      PC.pushUndo(d.snap);
      PC.afterChange();
    }
  }

  function onDblClick(e) {
    const t = e.target;
    if (t.classList.contains('rz')) {
      const id = t.parentElement.dataset.id;
      if (PC.getNote(id)) PC.change(() => { delete PC.getNote(id).w; });
      return;
    }
    if (PC.isLocked() && !(t.dataset && t.dataset.link)) { PC.guardLocked(); return; }
    if (lastLinkDown && Date.now() - lastLinkDown.t < 700) { const id = lastLinkDown.id; lastLinkDown = null; PC.editLinkLabel(id); return; }
    if (t.dataset && t.dataset.link) { PC.editLinkLabel(t.dataset.link); return; }
    const noteEl = t.closest('.note');
    if (noteEl) { if (st().editing !== noteEl.dataset.id) PC.startEdit(noteEl.dataset.id); return; }
    const shapeEl = t.closest('.bgshape');
    if (shapeEl) { PC.startEdit(shapeEl.dataset.id); return; }
    if (t === PC.$vp || t.closest('#world')) {
      const p = PC.toWorld(e.clientX, e.clientY);
      PC.createNoteAt(p.x, p.y);
    }
  }

  function onWheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      PC.setZoom(st().zoom * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY);
    } else {
      st().panX -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      st().panY -= e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      PC.applyView();
    }
  }

  // ---------- keyboard ----------
  function inField(t) {
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  }
  function onKeyDown(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (st().editing) {
      if (k === 'Escape' || (k === 'Enter' && ctrl && PC.getShape(st().editing))) { e.preventDefault(); PC.endEdit(); }
      else if (k === 'Enter' && ctrl) { e.preventDefault(); PC.stackNewNote(); }
      else if (ctrl && (k === 'k' || k === 'K')) { e.preventDefault(); PC.addLink(); }
      else if (k === 'Tab') { e.preventDefault(); PC.endEdit(); }
      return;
    }
    if (ctrl && k.toLowerCase() === 's') { e.preventDefault(); e.shiftKey ? PC.IO.saveAs() : PC.IO.save(); return; }
    if (ctrl && k.toLowerCase() === 'o') { e.preventDefault(); PC.IO.open(); return; }
    if (ctrl && k.toLowerCase() === 'p') { e.preventDefault(); PC.IO.printPdf(); return; }
    if (ctrl && k.toLowerCase() === 'f') { e.preventDefault(); PC.openSearch(); return; }
    if (inField(e.target)) {
      if (k === 'Escape') { e.target.blur(); if (e.target.id === 'searchInput') PC.closeSearch(); }
      return;
    }
    if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? PC.redo() : PC.undo(); return; }
    if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); PC.redo(); return; }
    if (ctrl && (k === 'a' || k === 'A')) { e.preventDefault(); PC.selectAll(); return; }
    if (ctrl && e.shiftKey && (k === 'l' || k === 'L')) { e.preventDefault(); PC.toggleLock(); return; }
    if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); PC.duplicate(); return; }
    if (ctrl && (k === '=' || k === '+')) { e.preventDefault(); PC.setZoom(st().zoom * 1.2); return; }
    if (ctrl && k === '-') { e.preventDefault(); PC.setZoom(st().zoom / 1.2); return; }
    if (ctrl && k === '0') { e.preventDefault(); PC.zoomReset(); return; }
    if (ctrl && k === '1') { e.preventDefault(); PC.zoomFit(); return; }
    if (ctrl) return;
    if (k === ' ') { e.preventDefault(); spaceDown = true; PC.$vp.classList.add('can-pan'); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); PC.deleteSelection(); return; }
    if (PC.isLocked() && (k === 'n' || k === 'N' || ((k === 'Enter') && PC.selectedNotes().length === 1))) { e.preventDefault(); PC.guardLocked(); return; }
    if (k === 'Enter') {
      const ns = PC.selectedNotes();
      if (ns.length === 1) { e.preventDefault(); PC.startEdit(ns[0].id, { selectAll: false }); }
      else if (PC.selectedLinks().length === 1) { e.preventDefault(); PC.editLinkLabel(PC.selectedLinks()[0].id); }
      return;
    }
    if (k === 'Escape') { st().sel.clear(); st().selLinks.clear(); st().moveMode = false; st().focus = null; PC.render(); return; }
    if (k === 'm' || k === 'M') { st().moveMode = !st().moveMode; PC.render(); return; }
    if (k === 'n' || k === 'N') { e.preventDefault(); PC.newNoteInView(); return; }
    const dirs = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    if (dirs[k]) {
      e.preventDefault();
      if (st().moveMode) {
        const step = e.shiftKey ? 10 : 1;
        const v = { left: [-step, 0], right: [step, 0], up: [0, -step], down: [0, step] }[dirs[k]];
        PC.nudge(v[0], v[1]);
      } else PC.selectNeighbour(dirs[k]);
    }
  }
  function onKeyUp(e) {
    if (e.key === ' ') { spaceDown = false; PC.$vp.classList.remove('can-pan'); }
  }

  // ---------- clipboard ----------
  function onCopy(e, cut) {
    if (st().editing || inField(e.target)) return;
    const c = PC.copySelection();
    if (!c) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', c.text);
    try { e.clipboardData.setData('web application/x-plot-canvas', c.json); } catch (_) { /* not supported */ }
    if (cut && !PC.isLocked()) PC.deleteSelection();
  }
  function onPaste(e) {
    if (st().editing) {
      // paste plain text only into a note
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain');
      document.execCommand('insertText', false, text);
      return;
    }
    if (inField(e.target)) return;
    e.preventDefault();
    const dt = e.clipboardData;
    for (const item of dt.items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        if (PC.guardLocked()) return;
        readAsDataUrl(item.getAsFile()).then((u) => PC.addImageNote(u));
        return;
      }
    }
    const text = dt.getData('text/plain');
    if (PC.guardLocked()) return;
    if (PC.clip && text === PC.clip.text) { PC.pasteClip(PC.clip.json, PC.lastPointer && PC.lastPointer.inside ? PC.pastePoint() : null); return; }
    PC.pasteText(text);
  }

  // ---------- drag files / text in from outside ----------
  const readAsDataUrl = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
  function onDrop(e) {
    e.preventDefault();
    const at = PC.toWorld(e.clientX, e.clientY);
    const files = [...e.dataTransfer.files];
    // keep a handle to a dropped board so Save can write back to it (Chrome, Edge)
    const boardItem = [...e.dataTransfer.items].find((it) => it.kind === 'file' && /\.pcanvas$/i.test((it.getAsFile() || {}).name || ''));
    const handleP = boardItem && boardItem.getAsFileSystemHandle ? boardItem.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null);
    if (files.length) {
      let dx = 0;
      for (const f of files) {
        const pos = { x: at.x + dx, y: at.y + dx };
        dx += 30;
        if (f.type.startsWith('image/')) readAsDataUrl(f).then((u) => PC.addImageNote(u, pos));
        else if (/\.(pcanvas)$/i.test(f.name)) handleP.then((h) => PC.IO.openFile(f, h && h.kind === 'file' ? h : null));
        else if (/^text\//.test(f.type) || /\.(txt|md|markdown)$/i.test(f.name)) f.text().then((t) => PC.pasteText(t, pos));
        else alert(`Plot Canvas can't place "${f.name}" on the board. Images, text files and .pcanvas boards work.`);
      }
      return;
    }
    const text = e.dataTransfer.getData('text/plain');
    if (text) PC.pasteText(text, at);
  }

  // ---------- search ----------
  PC.openSearch = function () {
    PC.$('#searchbar').hidden = false;
    const i = PC.$('#searchInput');
    i.focus();
    i.select();
  };
  PC.closeSearch = function () {
    PC.$('#searchbar').hidden = true;
    st().search = { q: '', hits: [], i: -1 };
    PC.$('#searchInput').value = '';
    PC.render();
  };
  PC.runSearch = function (q) {
    q = q.trim().toLowerCase();
    const hay = (n) => (PC.htmlToText(n.html) + ' ' + PC.Story.fieldText(n)).toLowerCase();
    const hits = q ? doc().notes.filter((n) => hay(n).includes(q)).map((n) => n.id) : [];
    st().search = { q, hits, i: hits.length ? 0 : -1 };
    showHit();
  };
  PC.searchStep = function (d) {
    const s = st().search;
    if (!s.hits.length) return;
    s.i = (s.i + d + s.hits.length) % s.hits.length;
    showHit();
  };
  function showHit() {
    const s = st().search;
    PC.$('#searchCount').textContent = s.q ? (s.hits.length ? `${s.i + 1} of ${s.hits.length}` : 'No matches') : '';
    if (s.i >= 0) { st().sel = new Set([s.hits[s.i]]); st().selLinks.clear(); }
    PC.render();
    if (s.i >= 0) PC.ensureVisible(s.hits[s.i]);
  }

  // ---------- context menu ----------
  const menuEl = () => PC.$('#ctxmenu');
  function hideMenu() { menuEl().hidden = true; }
  PC.hideMenu = hideMenu;
  function menuHtml(items) {
    return '<ul>' + items.map((it, i) => {
      if (it === '-') return '<li class="sep"></li>';
      const dis = it.disabled ? ' class="disabled"' : '';
      if (it.sub) return `<li${dis} class="has-sub${it.disabled ? ' disabled' : ''}"><span>${PC.esc(it.label)}</span><span class="arr">▸</span>${menuHtml(it.sub)}</li>`;
      return `<li${dis} data-i="${it._i}"><span>${it.check ? '✓ ' : ''}${PC.esc(it.label)}</span>${it.key ? `<kbd>${it.key}</kbd>` : ''}</li>`;
    }).join('') + '</ul>';
  }
  function showMenu(items, x, y, keepFocus) {
    const flat = [];
    const index = (arr) => arr.forEach((it) => { if (it === '-') return; if (it.sub) index(it.sub); else { it._i = flat.length; flat.push(it); } });
    index(items);
    const m = menuEl();
    m.innerHTML = menuHtml(items);
    m.hidden = false;
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.min(x, window.innerWidth - w - 8) + 'px';
    m.style.top = Math.min(y, window.innerHeight - h - 8) + 'px';
    m.classList.toggle('flip', x + w + 200 > window.innerWidth);
    m.onmousedown = keepFocus ? (ev) => ev.preventDefault() : null;
    m.onclick = (ev) => {
      const li = ev.target.closest('li[data-i]');
      if (!li || li.classList.contains('disabled')) return;
      hideMenu();
      flat[+li.dataset.i].action();
    };
  }
  function onContextMenu(e) {
    e.preventDefault();
    const t = e.target;
    const p = PC.toWorld(e.clientX, e.clientY);
    if (st().editing) {
      const ed = t.closest('.note, .bgshape');
      if (ed && ed.dataset.id === st().editing) {
        const hasSel = !window.getSelection().isCollapsed;
        showMenu([
          { label: 'Add link…', key: 'Ctrl+K', disabled: !PC.getNote(st().editing), action: PC.addLink },
          { label: 'Remove link', disabled: !PC.selectionInLink(), action: PC.removeLink },
          '-',
          { label: 'Cut', key: 'Ctrl+X', disabled: !hasSel, action: () => document.execCommand('cut') },
          { label: 'Copy', key: 'Ctrl+C', disabled: !hasSel, action: () => document.execCommand('copy') },
          { label: 'Paste', key: 'Ctrl+V', action: () => navigator.clipboard.readText().then((x) => document.execCommand('insertText', false, x)).catch(() => PC.toast('Press Ctrl+V to paste.')) },
          '-',
          { label: 'Bold', key: 'Ctrl+B', action: () => document.execCommand('bold') },
          { label: 'Italic', key: 'Ctrl+I', action: () => document.execCommand('italic') },
          { label: 'Underline', key: 'Ctrl+U', action: () => document.execCommand('underline') },
          '-',
          { label: 'Finish editing', key: 'Esc', action: PC.endEdit },
        ], e.clientX, e.clientY, true);
        return;
      }
      PC.endEdit();
    }
    const linkId = t.dataset && t.dataset.link;
    const itemEl = t.closest('.note, .bgshape');
    if (linkId && !st().selLinks.has(linkId)) { st().sel.clear(); st().selLinks = new Set([linkId]); }
    else if (itemEl && !st().sel.has(itemEl.dataset.id)) { st().sel = new Set([itemEl.dataset.id]); st().selLinks.clear(); }
    PC.render();
    const notes = PC.selectedNotes(), shapes = PC.selectedShapes(), links = PC.selectedLinks();
    const n = notes.length;
    const any = n + shapes.length + links.length > 0;
    const borderSub = ['none', 'square', 'rounded', 'pill', 'cloud', 'dashed'].map((b) => ({
      label: { none: 'No border', square: 'Square', rounded: 'Rounded', pill: 'Pill', cloud: 'Cloud', dashed: 'Dashed' }[b],
      action: () => PC.applyStyle(b === 'none' ? { borderWidth: 0 } : { borderShape: b, borderWidth: Math.max(1, PC.styleOf(notes[0]).borderWidth) }),
    }));
    const textNotes = notes.filter((x) => !x.img);
    const items = [
      { label: 'New note here', key: 'Double-click', action: () => PC.createNoteAt(p.x, p.y) },
      { label: 'New background shape', action: () => PC.addShape() },
      '-',
      { label: 'Edit text', key: 'Enter', disabled: n !== 1 && shapes.length !== 1, action: () => PC.startEdit((notes[0] || shapes[0]).id) },
      { label: 'Delete', key: 'Del', disabled: !any, action: PC.deleteSelection },
      { label: 'Cut', key: 'Ctrl+X', disabled: !n && !shapes.length, action: () => PC.copyToSystem(true) },
      { label: 'Copy', key: 'Ctrl+C', disabled: !n && !shapes.length, action: () => PC.copyToSystem(false) },
      { label: 'Paste here', key: 'Ctrl+V', action: () => PC.pasteFromSystem(p) },
      { label: 'Duplicate', key: 'Ctrl+D', disabled: !n && !shapes.length, action: PC.duplicate },
      '-',
      { label: 'Make into', disabled: !textNotes.length, sub: [
        { label: 'Character', check: textNotes.every((x) => x.kind === 'character'), action: () => PC.Story.setKind(textNotes.map((x) => x.id), 'character') },
        { label: 'Plot beat', check: textNotes.every((x) => x.kind === 'beat'), action: () => PC.Story.setKind(textNotes.map((x) => x.id), 'beat') },
        { label: 'Scene', check: textNotes.every((x) => x.kind === 'scene'), action: () => PC.Story.setKind(textNotes.map((x) => x.id), 'scene') },
        '-',
        { label: 'Plain note', action: () => PC.Story.setKind(textNotes.map((x) => x.id), '') },
      ] },
      { label: 'Focus on its connections', disabled: n !== 1, action: () => PC.Story.focusOn(notes[0].id) },
      { label: 'Show everything', disabled: !st().focus, action: () => PC.Story.focusOn(null) },
      '-',
      { label: 'Apply note style', disabled: !n, sub: doc().styles.map((s) => ({ label: s.name, action: () => PC.applyNamedStyle(s.id) })).concat(['-', { label: 'Plain (clear style)', action: () => PC.change(() => notes.forEach((x) => { x.style = {}; })) }]) },
      { label: 'Border', disabled: !n, sub: borderSub },
      '-',
      { label: 'Connect selected notes', disabled: n < 2, action: () => PC.connectAll('none') },
      { label: 'Connect in order with arrows', disabled: n < 2, action: PC.connectChain },
      { label: 'Disconnect', disabled: n < 2 && !links.length, action: PC.disconnectSelection },
      { label: 'Connection label…', disabled: links.length !== 1, action: () => PC.editLinkLabel(links[0].id) },
      { label: 'Arrows', disabled: !links.length, sub: [
        { label: 'No arrows', action: () => PC.setLinkProps({ arrow: 'none' }) },
        { label: 'Arrow one way', action: () => PC.setLinkProps({ arrow: 'end' }) },
        { label: 'Arrow the other way', action: () => PC.setLinkProps({ arrow: 'start' }) },
        { label: 'Arrows both ways', action: () => PC.setLinkProps({ arrow: 'both' }) },
      ] },
      '-',
      { label: 'Stack', disabled: n < 2, action: PC.stackSelection },
      { label: 'Unstack', disabled: !notes.some((x) => x.stack), action: PC.unstackSelection },
      { label: 'Fit width to text', disabled: !n, action: PC.autoFit },
      { label: 'Align', disabled: n < 2, sub: [
        { label: 'Left edges', action: () => PC.align('left') },
        { label: 'Centres', action: () => PC.align('center') },
        { label: 'Right edges', action: () => PC.align('right') },
        '-',
        { label: 'Top edges', action: () => PC.align('top') },
        { label: 'Middles', action: () => PC.align('middle') },
        { label: 'Bottom edges', action: () => PC.align('bottom') },
      ] },
      { label: 'Distribute', disabled: n < 3, sub: [
        { label: 'Horizontally', action: () => PC.distribute('h') },
        { label: 'Vertically', action: () => PC.distribute('v') },
      ] },
      { label: 'Make same width', disabled: n < 2, action: PC.sameWidth },
      { label: 'Make same height', disabled: n < 2, action: PC.sameHeight },
      '-',
      { label: 'Bring to front', disabled: !n && !shapes.length, action: () => PC.zOrder(true) },
      { label: 'Send to back', disabled: !n && !shapes.length, action: () => PC.zOrder(false) },
    ];
    items.push('-', { label: PC.isLocked() ? 'Unlock board' : 'Lock board', key: 'Ctrl+Shift+L', action: PC.toggleLock });
    if (shapes.length) items.push({ label: 'Magnetic (notes move with shape)', check: shapes[0].magnetic !== false, action: () => PC.setShapeProps({ magnetic: shapes[0].magnetic === false }) });
    showMenu(items, e.clientX, e.clientY);
  }

  PC.initInteract = function () {
    const vp = PC.$vp;
    vp.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    vp.addEventListener('dblclick', onDblClick);
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('contextmenu', onContextMenu);
    vp.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    vp.addEventListener('drop', onDrop);
    PC.$notes.addEventListener('input', PC.onEditInput);
    PC.$shapes.addEventListener('input', PC.onEditInput);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('copy', (e) => onCopy(e, false));
    document.addEventListener('cut', (e) => onCopy(e, true));
    document.addEventListener('paste', onPaste);
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#ctxmenu')) hideMenu(); }, true);
    window.addEventListener('blur', () => { spaceDown = false; });
    const si = PC.$('#searchInput');
    si.addEventListener('input', () => PC.runSearch(si.value));
    si.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); PC.searchStep(e.shiftKey ? -1 : 1); } });
  };
})(window.PC);
