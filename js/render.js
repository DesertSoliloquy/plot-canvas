/* Plot Canvas: drawing the board from the document model. */
(function (PC) {
  'use strict';

  const STACK_GAP = 3;
  const noteEls = new Map();
  const shapeEls = new Map();
  PC.rects = {}; // id -> {x,y,w,h} in board units

  PC.noteEl = (id) => noteEls.get(id);
  PC.shapeEl = (id) => shapeEls.get(id);

  // ---------- notes ----------
  function makeNote(n) {
    const el = document.createElement('div');
    el.dataset.id = n.id;
    el._tag = document.createElement('div');
    el._tag.className = 'kind-wrap';
    el.appendChild(el._tag);
    const body = document.createElement('div');
    body.className = 'body';
    body.spellcheck = true;
    el.appendChild(body);
    el._body = body;
    el._details = document.createElement('div');
    el._details.className = 'details-wrap';
    el.appendChild(el._details);
    const rz = document.createElement('div');
    rz.className = 'rz rz-w';
    rz.title = 'Drag to set width (double-click to fit text)';
    el.appendChild(rz);
    return el;
  }

  let focus = null;
  function updateNote(el, n) {
    const st = PC.state;
    const s = PC.styleOf(n);
    const cls = ['note', 'shape-' + s.borderShape];
    if (!n.w) cls.push('autow');
    if (n.img) cls.push('image');
    if (s.faded) cls.push('faded');
    if (st.sel.has(n.id)) cls.push('selected');
    if (st.editing === n.id) cls.push('editing');
    if (st.dropTarget === n.id) cls.push('drop-target');
    if (st.search.hits.includes(n.id)) cls.push('match');
    if (st.search.hits[st.search.i] === n.id) cls.push('match-current');
    if (n.stack) cls.push('stacked');
    if (n.kind) cls.push('kind-' + n.kind);
    if (focus && !focus.has(n.id)) cls.push('unfocused');
    el.className = cls.join(' ');
    el.style.left = n.x + 'px';
    el.style.top = n.y + 'px';
    el.style.width = n.w ? n.w + 'px' : '';
    el.style.fontSize = s.fontSize + 'px';
    el.style.fontWeight = s.bold ? '700' : '';
    el.style.fontStyle = s.italic ? 'italic' : '';
    el.style.textDecoration = [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean).join(' ');
    el.style.textAlign = s.align;
    el.style.color = s.color;
    el.style.minHeight = s.minHeight ? s.minHeight + 'px' : '';
    const cloud = s.borderShape === 'cloud';
    if (cloud) {
      el.style.background = 'transparent';
      el.style.border = '';
      el.style.boxShadow = '';
      el.style.filter = s.shadow ? 'drop-shadow(2px 3px 3px rgba(0,0,0,.25))' : '';
    } else {
      el.style.background = s.fill || 'transparent';
      el.style.border = s.borderWidth ? `${s.borderWidth}px ${s.borderShape === 'dashed' ? 'dashed' : 'solid'} ${s.borderColor}` : '';
      el.style.boxShadow = s.shadow ? '2px 3px 6px rgba(0,0,0,.25)' : '';
      el.style.filter = '';
      const old = el.querySelector('svg.outline');
      if (old) old.remove();
    }
    const dec = PC.Story ? PC.Story.decor(n) : { tag: '', details: '' };
    if (el._tag._html !== dec.tag) { el._tag.innerHTML = dec.tag; el._tag._html = dec.tag; }
    if (el._details._html !== dec.details) { el._details.innerHTML = dec.details; el._details._html = dec.details; }
    const body = el._body;
    const html = n.img ? `<img src="${n.img}" alt="" draggable="false">` + (n.html ? `<div class="caption">${n.html}</div>` : '') : n.html;
    if (st.editing !== n.id && el._html !== html) {
      body.innerHTML = html;
      el._html = html;
    }
  }

  function cloudPath(w, h) {
    const b = 5;
    const nx = Math.max(2, Math.round(w / 16)), ny = Math.max(1, Math.round(h / 16));
    const sx = w / nx, sy = h / ny;
    let d = 'M0,0';
    for (let i = 0; i < nx; i++) d += ` q${sx / 2},${-b * 1.6} ${sx},0`;
    for (let i = 0; i < ny; i++) d += ` q${b * 1.6},${sy / 2} 0,${sy}`;
    for (let i = 0; i < nx; i++) d += ` q${-sx / 2},${b * 1.6} ${-sx},0`;
    for (let i = 0; i < ny; i++) d += ` q${-b * 1.6},${-sy / 2} 0,${-sy}`;
    return d + 'Z';
  }

  function drawCloud(el, n, w, h) {
    const s = PC.styleOf(n);
    let svg = el.querySelector('svg.outline');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'outline');
      svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      el.insertBefore(svg, el.firstChild);
    }
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    const p = svg.firstChild;
    p.setAttribute('d', cloudPath(w, h));
    p.setAttribute('fill', s.fill || 'none');
    p.setAttribute('stroke', s.borderWidth ? s.borderColor : 'none');
    p.setAttribute('stroke-width', s.borderWidth || 0);
  }

  // ---------- background shapes ----------
  function makeShape(s) {
    const el = document.createElement('div');
    el.dataset.id = s.id;
    const label = document.createElement('div');
    label.className = 'label';
    el.appendChild(label);
    const rz = document.createElement('div');
    rz.className = 'rz rz-se';
    rz.title = 'Drag to resize';
    el.appendChild(rz);
    return el;
  }
  function updateShape(el, s) {
    const st = PC.state;
    el.className = 'bgshape' + (st.sel.has(s.id) ? ' selected' : '') + (st.editing === s.id ? ' editing' : '') + (s.magnetic === false ? '' : ' magnetic');
    Object.assign(el.style, {
      left: s.x + 'px', top: s.y + 'px', width: s.w + 'px', height: s.h + 'px',
      background: s.fill || 'transparent',
      border: s.borderWidth ? `${s.borderWidth}px solid ${s.borderColor || '#999'}` : '1px dashed transparent',
      borderRadius: (s.radius == null ? 10 : s.radius) + 'px',
    });
    const label = el.firstChild;
    if (st.editing !== s.id && label.textContent !== (s.label || '')) label.textContent = s.label || '';
  }

  function sync(container, map, items, make, update) {
    const seen = new Set();
    items.forEach((it, i) => {
      let el = map.get(it.id);
      if (!el) { el = make(it); map.set(it.id, el); container.appendChild(el); }
      update(el, it);
      el.style.zIndex = i + 1;
      seen.add(it.id);
    });
    for (const [id, el] of map) if (!seen.has(id)) { el.remove(); map.delete(id); }
  }

  // ---------- layout pass: measure, stacks, clouds, links ----------
  function measure() {
    PC.rects = {};
    for (const n of PC.state.doc.notes) {
      const el = noteEls.get(n.id);
      PC.rects[n.id] = { x: n.x, y: n.y, w: el.offsetWidth, h: el.offsetHeight };
    }
    for (const s of PC.state.doc.shapes) PC.rects[s.id] = { x: s.x, y: s.y, w: s.w, h: s.h };
  }

  function reflowStacks() {
    const groups = {};
    for (const n of PC.state.doc.notes) if (n.stack) (groups[n.stack] = groups[n.stack] || []).push(n);
    for (const g of Object.values(groups)) {
      if (g.length < 2) { delete g[0].stack; continue; }
      g.sort((a, b) => a.y - b.y || a.x - b.x);
      const x0 = g[0].x;
      let y = g[0].y + PC.rects[g[0].id].h + STACK_GAP;
      for (let i = 1; i < g.length; i++) {
        const n = g[i];
        if (n.x !== x0 || n.y !== y) {
          n.x = x0; n.y = y;
          const el = noteEls.get(n.id);
          el.style.left = n.x + 'px';
          el.style.top = n.y + 'px';
          PC.rects[n.id].x = n.x; PC.rects[n.id].y = n.y;
        }
        y += PC.rects[n.id].h + STACK_GAP;
      }
    }
  }

  function clip(r, tx, ty) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const sx = dx ? (r.w / 2 + 4) / Math.abs(dx) : Infinity;
    const sy = dy ? (r.h / 2 + 4) / Math.abs(dy) : Infinity;
    const s = Math.min(sx, sy);
    return { x: cx + dx * s, y: cy + dy * s };
  }

  PC.linkMarkup = function (forExport) {
    const st = PC.state;
    let out = `<defs>
      <marker id="pc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 z" fill="#3d3d3d"/></marker>
      <marker id="pc-arrow-sel" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 z" fill="#2f7d86"/></marker>
    </defs>`;
    for (const l of st.doc.links) {
      const ra = PC.rects[l.a], rb = PC.rects[l.b];
      if (!ra || !rb) continue;
      const ca = { x: ra.x + ra.w / 2, y: ra.y + ra.h / 2 }, cb = { x: rb.x + rb.w / 2, y: rb.y + rb.h / 2 };
      const p1 = clip(ra, cb.x, cb.y), p2 = clip(rb, ca.x, ca.y);
      const sel = !forExport && st.selLinks.has(l.id);
      const dim = !forExport && st.focus && l.a !== st.focus && l.b !== st.focus && PC.getNote(st.focus);
      const arrow = l.arrow || 'none';
      const dotted = (l.line || (arrow === 'none' ? 'dotted' : 'solid')) === 'dotted';
      const m = sel ? 'pc-arrow-sel' : 'pc-arrow';
      const ms = arrow === 'start' || arrow === 'both' ? ` marker-start="url(#${m})"` : '';
      const me = arrow === 'end' || arrow === 'both' ? ` marker-end="url(#${m})"` : '';
      const d = `M${p1.x.toFixed(1)},${p1.y.toFixed(1)} L${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
      out += `<path class="link-line${dotted ? ' dotted' : ''}${sel ? ' sel' : ''}${dim ? ' unfocused' : ''}" d="${d}"${ms}${me}/>`;
      if (!forExport) out += `<path class="link-hit" data-link="${l.id}" d="${d}">${l.notes ? `<title>${PC.esc(l.notes)}</title>` : ''}</path>`;
      const text = (l.label || '') + (l.notes ? ' ✎' : '');
      if (text) {
        const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
        let ang = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI;
        if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
        out += `<text class="link-label${sel ? ' sel' : ''}${dim ? ' unfocused' : ''}" ${forExport ? '' : `data-link="${l.id}" `}x="${mx.toFixed(1)}" y="${my.toFixed(1)}" dy="-5" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})">${PC.esc(text.trim())}</text>`;
      }
    }
    return out;
  };

  /** Re-measure and redraw lines without touching note content (used while typing or dragging). */
  PC.layout = function () {
    measure();
    reflowStacks();
    for (const n of PC.state.doc.notes) {
      if (PC.styleOf(n).borderShape === 'cloud') {
        const r = PC.rects[n.id];
        drawCloud(noteEls.get(n.id), n, r.w, r.h);
      }
    }
    PC.$links.innerHTML = PC.linkMarkup(false);
  };

  PC.applyView = function () {
    const st = PC.state;
    PC.$world.style.transform = `translate(${st.panX}px, ${st.panY}px) scale(${st.zoom})`;
    const pct = Math.round(st.zoom * 100);
    PC.$('#zoomPct').textContent = pct + '%';
    PC.$('#zoomSlider').value = pct;
    // dot grid follows the board
    const g = 20 * st.zoom;
    PC.$vp.style.backgroundSize = `${g}px ${g}px`;
    PC.$vp.style.backgroundPosition = `${st.panX}px ${st.panY}px`;
  };

  PC.render = function () {
    const st = PC.state, doc = st.doc;
    const set = doc.settings;
    PC.$vp.style.backgroundColor = set.background;
    PC.$vp.classList.toggle('grid', !!set.snap);
    PC.$world.className = 'pc-world font-' + (set.font || 'sans');
    PC.$world.style.setProperty('--pc-bg', set.background);
    sync(PC.$shapes, shapeEls, doc.shapes, makeShape, updateShape);
    if (PC.Story) PC.Story.compactArc();
    focus = PC.Story ? PC.Story.focusSet() : null;
    PC.$('#focusBadge').hidden = !focus;
    if (focus) PC.$('#focusName').textContent = PC.Story.title(PC.getNote(st.focus));
    sync(PC.$notes, noteEls, doc.notes, makeNote, updateNote);
    PC.layout();
    PC.applyView();
    const nNotes = doc.notes.length, nSel = st.sel.size + st.selLinks.size;
    PC.$('#count').textContent = `${nNotes} note${nNotes === 1 ? '' : 's'}` + (doc.links.length ? `, ${doc.links.length} connection${doc.links.length === 1 ? '' : 's'}` : '') + (nSel ? ` (${nSel} selected)` : '');
    PC.$('#hint').hidden = nNotes > 0 || doc.shapes.length > 0;
    PC.$('#modeBadge').hidden = !st.moveMode;
    const locked = PC.isLocked();
    document.body.classList.toggle('locked', locked);
    const lb = PC.$('[data-cmd="toggleLock"]');
    lb.textContent = locked ? '🔒 Locked' : 'Lock';
    lb.classList.toggle('on', locked);
    lb.title = locked ? 'The board is locked against changes. Click to unlock (Ctrl+Shift+L)' : 'Lock the board so nothing gets moved, edited or deleted by accident (Ctrl+Shift+L)';
    if (PC.Inspector) PC.Inspector.sync();
    if (PC.Story && !PC.$('#arcView').hidden) PC.Story.drawArc();
  };

  /** Bounding box of everything on the board, in board units. */
  PC.bounds = function (ids) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    const all = ids || [...PC.state.doc.notes.map((n) => n.id), ...PC.state.doc.shapes.map((s) => s.id)];
    for (const id of all) {
      const r = PC.rects[id];
      if (!r) continue;
      x1 = Math.min(x1, r.x); y1 = Math.min(y1, r.y);
      x2 = Math.max(x2, r.x + r.w); y2 = Math.max(y2, r.y + r.h);
    }
    if (x1 === Infinity) return null;
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  };
})(window.PC);
