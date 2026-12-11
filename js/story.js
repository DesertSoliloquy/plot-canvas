/* Plot Canvas: novel tools. Note types (character, plot beat, scene), their detail fields,
   custom fields, focus on connections, the story-arc view and the story bible export. */
(function (PC) {
  'use strict';
  const st = () => PC.state;
  const doc = () => PC.state.doc;

  // ---------- note types ----------
  const ROLE_COLORS = {
    Sleuth: '#2f7d86', Suspect: '#b7791f', Victim: '#6b7178', Murderer: '#b3261e', Witness: '#5a6fb0',
    Ally: '#4f8a52', 'Love interest': '#c0577a', Antagonist: '#8e1b1b', Mentor: '#5a6fb0',
  };
  // Beat name -> [colour, typical tension 1-10]
  const BEATS = {
    // story arc
    'Hook': ['#2f7d86', 3], 'Inciting incident': ['#2f6fb0', 4], 'Setback': ['#c0392b', 5],
    'Complication': ['#d9822b', 6], 'Twist': ['#b0408a', 6], 'Crisis': ['#8e1b1b', 8],
    'Dark moment': ['#3b3b3b', 7], 'Climax': ['#6a3fb0', 10], 'Resolution': ['#4f8a52', 2],
    // three acts
    'Act One turning point': ['#5a6fb0', 5], 'Midpoint': ['#5a6fb0', 6], 'Act Two turning point': ['#5a6fb0', 8],
    // mystery
    'The crime': ['#8e1b1b', 5], 'Body discovered': ['#8e1b1b', 6], 'Clue': ['#4f8a52', 4],
    'Red herring': ['#c0392b', 4], 'Suspect interview': ['#b7791f', 4], 'Second crime': ['#8e1b1b', 7],
    'Sleuth in danger': ['#8e1b1b', 9], 'Reveal': ['#6a3fb0', 10], 'Confession': ['#6a3fb0', 8],
  };

  const KINDS = {
    character: {
      label: 'Character', color: '#7a5bb0',
      style: { fill: '#f1ecfb', borderWidth: 1, borderColor: '#8b74c4', borderShape: 'rounded' },
      fields: [
        { key: 'role', label: 'Role', type: 'pick', options: Object.keys(ROLE_COLORS).concat(['Other']) },
        { key: 'age', label: 'Age', type: 'text' },
        { key: 'appearance', label: 'Appearance', type: 'long' },
        { key: 'personality', label: 'Personality', type: 'long' },
        { key: 'motive', label: 'Motive', type: 'long' },
        { key: 'method', label: 'Method', type: 'long' },
        { key: 'secrets', label: 'Secrets', type: 'long' },
        { key: 'alibi', label: 'Alibi', type: 'long' },
        { key: 'notes', label: 'Notes', type: 'long' },
      ],
    },
    beat: {
      label: 'Plot beat', color: '#555555',
      style: { fill: '#ffffff', borderWidth: 2, borderColor: '#555555', borderShape: 'rounded' },
      fields: [
        { key: 'beat', label: 'Beat', type: 'pick', options: Object.keys(BEATS) },
        { key: 'act', label: 'Act', type: 'pick', options: ['1', '2', '3'] },
        { key: 'chapter', label: 'Chapter', type: 'text' },
        { key: 'tension', label: 'Tension (1–10)', type: 'number' },
        { key: 'summary', label: 'What happens', type: 'long' },
      ],
    },
    scene: {
      label: 'Scene', color: '#2f6fb0',
      style: { fill: '#e6effa', borderWidth: 1, borderColor: '#6b90c0', borderShape: 'square' },
      fields: [
        { key: 'chapter', label: 'Chapter', type: 'text' },
        { key: 'pov', label: 'Point of view', type: 'text' },
        { key: 'setting', label: 'Setting', type: 'text' },
        { key: 'time', label: 'When', type: 'text' },
        { key: 'goal', label: 'Goal', type: 'long' },
        { key: 'conflict', label: 'Conflict', type: 'long' },
        { key: 'outcome', label: 'Outcome', type: 'long' },
      ],
    },
  };

  const fieldsFor = (kind) => (KINDS[kind] ? KINDS[kind].fields.concat((doc().customFields || {})[kind] || []) : []);
  const F = (n, k) => ((n.fields || {})[k] || '').toString().trim();
  const title = (n) => PC.htmlToText(n.html).trim().split('\n')[0] || '(untitled)';

  function kindColor(n) {
    if (n.kind === 'character') return ROLE_COLORS[F(n, 'role')] || KINDS.character.color;
    if (n.kind === 'beat') return (BEATS[F(n, 'beat')] || [KINDS.beat.color])[0];
    return KINDS[n.kind] ? KINDS[n.kind].color : '#555';
  }
  function tagText(n) {
    if (n.kind === 'character') return F(n, 'role') || 'Character';
    if (n.kind === 'beat') {
      const bits = [F(n, 'beat') || 'Plot beat'];
      if (F(n, 'act')) bits.push('Act ' + F(n, 'act'));
      if (F(n, 'chapter')) bits.push('Ch ' + F(n, 'chapter'));
      return bits.join(' · ');
    }
    if (n.kind === 'scene') return 'Scene' + (F(n, 'chapter') ? ' · Ch ' + F(n, 'chapter') : '') + (F(n, 'pov') ? ' · ' + F(n, 'pov') : '');
    return '';
  }
  /** Extra HTML shown on the board above/below a typed note's text. */
  function decor(n) {
    if (!KINDS[n.kind]) return { tag: '', details: '' };
    const tag = `<div class="kind-tag" style="background:${kindColor(n)}">${PC.esc(tagText(n))}</div>`;
    let details = '';
    if (n.showDetails) {
      const skip = { role: 1, beat: 1, act: 1, chapter: 1 };
      const rows = fieldsFor(n.kind).filter((f) => !skip[f.key] && F(n, f.key)).map((f) => `<div><span>${PC.esc(f.label)}:</span> ${PC.esc(F(n, f.key))}</div>`);
      if (rows.length) details = `<div class="details">${rows.join('')}</div>`;
    }
    return { tag, details };
  }

  /** Turn a note into a character, beat, scene, or back into a plain note. */
  function setKind(ids, kind) {
    PC.change(() => {
      for (const id of ids) {
        const n = PC.getNote(id);
        if (!n || n.img) continue;
        if (!kind) { delete n.kind; if (n.autoStyle) { n.style = {}; delete n.autoStyle; } continue; }
        n.kind = kind;
        n.fields = n.fields || {};
        if (!n.style || !Object.keys(n.style).length || n.autoStyle) { n.style = Object.assign({}, KINDS[kind].style); n.autoStyle = true; }
        restyleBeat(n);
      }
    });
  }
  function restyleBeat(n) {
    if (n.kind === 'beat' && n.autoStyle) n.style = Object.assign({}, n.style, { borderColor: kindColor(n) });
  }
  function setField(id, key, value) {
    PC.change(() => {
      const n = PC.getNote(id);
      if (!n) return;
      n.fields = n.fields || {};
      if (value === '' || value == null) delete n.fields[key];
      else n.fields[key] = value;
      if (n.kind === 'beat' && key === 'beat' && BEATS[value] && !F(n, 'tension')) n.fields.tension = String(BEATS[value][1]);
      restyleBeat(n);
    });
  }
  function addCustomField(kind, label) {
    PC.change(() => {
      doc().customFields = doc().customFields || {};
      const list = (doc().customFields[kind] = doc().customFields[kind] || []);
      list.push({ key: 'c_' + PC.uid(), label, type: 'long', custom: true });
    });
  }
  function removeCustomField(kind, key) {
    PC.change(() => {
      const list = (doc().customFields || {})[kind] || [];
      doc().customFields[kind] = list.filter((f) => f.key !== key);
      for (const n of doc().notes) if (n.fields) delete n.fields[key];
    });
  }

  function newTypedNote(kind, preset) {
    const p = PC.viewCenter();
    const snap = PC.snapshot();
    const n = PC.addNote(p.x - 40 + Math.random() * 40, p.y - 20 + Math.random() * 40, { style: KINDS[kind].style });
    n.kind = kind; n.autoStyle = true; n.fields = {};
    if (preset) { n.fields.beat = preset; if (BEATS[preset]) n.fields.tension = String(BEATS[preset][1]); restyleBeat(n); }
    st().sel = new Set([n.id]); st().selLinks.clear();
    PC.render();
    PC.startEdit(n.id, { snap, isNew: true });
  }

  // ---------- detail panel (top of the Format panel) ----------
  let panelSig = '';
  function panelHtml(n) {
    const kinds = [['', 'Plain note'], ['character', 'Character'], ['beat', 'Plot beat'], ['scene', 'Scene']];
    let h = `<h3>Story</h3><label class="row">Type <select id="kKind">${kinds.map(([v, l]) => `<option value="${v}"${(n.kind || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if (!KINDS[n.kind]) return h + '<p class="tip">Make this note a character, plot beat or scene to give it details.</p>';
    for (const f of fieldsFor(n.kind)) {
      const id = 'kf-' + f.key;
      const del = f.custom ? `<button class="fdel" data-fdel="${f.key}" title="Remove this field from every ${KINDS[n.kind].label.toLowerCase()}">×</button>` : '';
      let input;
      if (f.type === 'long') input = `<textarea id="${id}" data-field="${f.key}" rows="2"></textarea>`;
      else if (f.type === 'number') input = `<input id="${id}" data-field="${f.key}" type="number" min="1" max="10">`;
      else if (f.type === 'pick') input = `<input id="${id}" data-field="${f.key}" list="dl-${f.key}" placeholder="Choose or type"><datalist id="dl-${f.key}">${f.options.map((o) => `<option value="${PC.esc(o)}">`).join('')}</datalist>`;
      else input = `<input id="${id}" data-field="${f.key}" type="text">`;
      h += `<div class="field ${f.type}"><label for="${id}">${PC.esc(f.label)}${del}</label>${input}</div>`;
    }
    h += `<button id="kAddField" class="wide">+ Add a field to every ${KINDS[n.kind].label.toLowerCase()}…</button>`;
    h += `<label class="row check"><input type="checkbox" id="kShow"> Show details on the board</label>`;
    return h;
  }
  function syncPanel() {
    const box = PC.$('#storyPanel');
    if (!box) return;
    const notes = PC.selectedNotes().filter((n) => !n.img);
    const n = notes.length === 1 && !PC.selectedShapes().length ? notes[0] : null;
    box.hidden = !n;
    if (!n) { panelSig = ''; return; }
    const sig = n.id + '|' + (n.kind || '') + '|' + fieldsFor(n.kind).map((f) => f.key).join(',');
    if (sig !== panelSig) { box.innerHTML = panelHtml(n); panelSig = sig; }
    box.querySelectorAll('[data-field]').forEach((el) => { if (document.activeElement !== el) el.value = F(n, el.dataset.field); });
    const show = box.querySelector('#kShow');
    if (show) show.checked = !!n.showDetails;
  }
  function initPanel() {
    const box = PC.$('#storyPanel');
    const cur = () => PC.selectedNotes()[0];
    box.addEventListener('change', (e) => {
      const n = cur();
      if (!n) return;
      if (e.target.id === 'kKind') setKind([n.id], e.target.value);
      else if (e.target.id === 'kShow') PC.change(() => { n.showDetails = e.target.checked; });
      else if (e.target.dataset.field) {
        let v = e.target.value.trim();
        if (e.target.type === 'number' && v) v = String(PC.clamp(Math.round(+v), 1, 10));
        setField(n.id, e.target.dataset.field, v);
      }
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
    });
    box.addEventListener('click', (e) => {
      const n = cur();
      if (!n) return;
      if (e.target.id === 'kAddField') {
        const label = prompt(`Name of the new field (it is added to every ${KINDS[n.kind].label.toLowerCase()} on this board):`);
        if (label && label.trim()) addCustomField(n.kind, label.trim());
      }
      const d = e.target.closest('[data-fdel]');
      if (d) {
        e.preventDefault();
        const f = fieldsFor(n.kind).find((x) => x.key === d.dataset.fdel);
        if (f && confirm(`Remove the field "${f.label}" and what you wrote in it, from every ${KINDS[n.kind].label.toLowerCase()}?`)) removeCustomField(n.kind, f.key);
      }
    });
  }

  // ---------- focus on one note's connections ----------
  function focusOn(id) {
    st().focus = id;
    PC.render();
  }
  function focusSet() {
    const id = st().focus;
    if (!id || !PC.getNote(id)) return null;
    const set = new Set([id]);
    for (const l of doc().links) { if (l.a === id) set.add(l.b); if (l.b === id) set.add(l.a); }
    return set;
  }

  // ---------- story arc view ----------
  function arcOrder() {
    const beats = doc().notes.filter((n) => n.kind === 'beat');
    const num = (v) => { const x = parseFloat(v); return isNaN(x) ? null : x; };
    return beats.sort((a, b) => {
      const aa = num(F(a, 'act')), ab = num(F(b, 'act'));
      if (aa != null && ab != null && aa !== ab) return aa - ab;
      const ca = num(F(a, 'chapter')), cb = num(F(b, 'chapter'));
      if (ca != null && cb != null && ca !== cb) return ca - cb;
      return a.x - b.x || a.y - b.y;
    });
  }
  function smoothPath(pts) {
    if (!pts.length) return '';
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x},${p2.y}`;
    }
    return d;
  }
  let arcDrag = null;
  function drawArc() {
    const view = PC.$('#arcView');
    const svg = view.querySelector('svg');
    const beats = arcOrder();
    const W = Math.max(view.clientWidth, 120 * beats.length + 120), H = view.clientHeight - 54;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    const top = 50, bottom = H - 110, left = 70, right = W - 130;
    const yOf = (t) => bottom - ((t - 1) / 9) * (bottom - top);
    const step = beats.length > 1 ? (right - left) / (beats.length - 1) : 0;
    const pts = beats.map((n, i) => {
      const t = parseFloat(F(n, 'tension'));
      return { n, x: Math.round(beats.length > 1 ? left + i * step : (left + right) / 2), y: Math.round(yOf(isNaN(t) ? 5 : PC.clamp(t, 1, 10))), unset: isNaN(t) };
    });
    let s = '';
    // grid
    for (let t = 1; t <= 10; t++) s += `<line x1="${left - 20}" x2="${right + 20}" y1="${yOf(t)}" y2="${yOf(t)}" class="grid${t % 5 === 0 ? ' major' : ''}"/><text x="${left - 30}" y="${yOf(t) + 4}" class="axis">${t}</text>`;
    s += `<text x="16" y="${(top + bottom) / 2}" class="axis-title" transform="rotate(-90 16 ${(top + bottom) / 2})">Tension</text>`;
    // act bands
    let i = 0;
    while (i < pts.length) {
      const act = F(pts[i].n, 'act');
      let j = i;
      while (j + 1 < pts.length && F(pts[j + 1].n, 'act') === act) j++;
      if (act) {
        const x1 = (i === 0 ? left - 30 : (pts[i - 1].x + pts[i].x) / 2), x2 = (j === pts.length - 1 ? right + 30 : (pts[j].x + pts[j + 1].x) / 2);
        s += `<rect x="${x1}" y="${top - 30}" width="${x2 - x1}" height="${bottom - top + 40}" class="act act${act.replace(/\W/g, '')}"/><text x="${x1 + 8}" y="${top - 14}" class="act-label">Act ${PC.esc(act)}</text>`;
      }
      i = j + 1;
    }
    s += `<path d="${smoothPath(pts)}" class="arc-line"/>`;
    for (const p of pts) {
      const c = kindColor(p.n);
      const name = title(p.n);
      const short = name.length > 22 ? name.slice(0, 21) + '…' : name;
      s += `<g class="beat" data-id="${p.n.id}">
        <line x1="${p.x}" x2="${p.x}" y1="${p.y}" y2="${bottom + 8}" class="stem"/>
        <circle cx="${p.x}" cy="${p.y}" r="9" fill="${p.unset ? '#fff' : c}" stroke="${c}" stroke-width="3"><title>${PC.esc(name)}\n${PC.esc(F(p.n, 'summary'))}\nDrag up or down to set tension. Click to find it on the board.</title></circle>
        <text x="${p.x}" y="${p.y - 16}" class="beat-type" fill="${c}">${PC.esc(F(p.n, 'beat') || 'Beat')}</text>
        <text x="${p.x}" y="${bottom + 26}" class="beat-name" transform="rotate(28 ${p.x} ${bottom + 26})">${PC.esc(short)}</text>
      </g>`;
    }
    svg.innerHTML = s;
    view.querySelector('.arc-empty').hidden = beats.length > 0;
    view._yToT = (y) => PC.clamp(Math.round(1 + ((bottom - y) / (bottom - top)) * 9), 1, 10);
  }
  function openArc() {
    if (st().editing) PC.endEdit();
    PC.$('#arcView').hidden = false;
    document.body.classList.add('arc-open');
    drawArc();
  }
  function closeArc() {
    PC.$('#arcView').hidden = true;
    document.body.classList.remove('arc-open');
  }
  function initArc() {
    const view = PC.$('#arcView');
    view.querySelector('[data-arc-close]').addEventListener('click', closeArc);
    const svg = view.querySelector('svg');
    svg.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('.beat');
      if (!g) return;
      e.preventDefault();
      arcDrag = { id: g.dataset.id, y0: e.clientY, moved: false, snap: PC.snapshot() };
    });
    window.addEventListener('pointermove', (e) => {
      if (!arcDrag) return;
      if (Math.abs(e.clientY - arcDrag.y0) < 3 && !arcDrag.moved) return;
      arcDrag.moved = true;
      const r = svg.getBoundingClientRect();
      const n = PC.getNote(arcDrag.id);
      n.fields = n.fields || {};
      n.fields.tension = String(view._yToT(e.clientY - r.top));
      drawArc();
    });
    window.addEventListener('pointerup', () => {
      if (!arcDrag) return;
      const d = arcDrag;
      arcDrag = null;
      if (d.moved) { PC.pushUndo(d.snap); PC.afterChange(); drawArc(); return; }
      closeArc();
      st().sel = new Set([d.id]); st().selLinks.clear();
      PC.render();
      PC.ensureVisible(d.id);
    });
    window.addEventListener('resize', () => { if (!view.hidden) drawArc(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !view.hidden) { e.stopPropagation(); closeArc(); } }, true);
  }

  // ---------- story bible export ----------
  function exportBible() {
    const notes = doc().notes;
    let out = `# ${st().fileName}: story bible\n`;
    const block = (n) => {
      let s = '';
      const skip = n.kind === 'beat' ? ['beat', 'act', 'chapter', 'tension'] : ['role'];
      for (const f of fieldsFor(n.kind)) if (F(n, f.key) && !skip.includes(f.key)) s += `- **${f.label}:** ${F(n, f.key).replace(/\n/g, '\n  ')}\n`;
      const more = PC.htmlToText(n.html).trim().split('\n').slice(1).join('\n').trim();
      if (more) s += `\n${more}\n`;
      return s;
    };
    const chars = notes.filter((n) => n.kind === 'character').sort((a, b) => title(a).localeCompare(title(b)));
    if (chars.length) {
      out += `\n## Characters\n`;
      for (const n of chars) out += `\n### ${title(n)}${F(n, 'role') ? ` (${F(n, 'role')})` : ''}\n\n` + block(n);
    }
    const beats = arcOrder();
    if (beats.length) {
      out += `\n## Plot\n`;
      beats.forEach((n, i) => {
        const meta = [F(n, 'act') && 'Act ' + F(n, 'act'), F(n, 'chapter') && 'Chapter ' + F(n, 'chapter'), F(n, 'tension') && 'tension ' + F(n, 'tension')].filter(Boolean).join(', ');
        out += `\n### ${i + 1}. ${F(n, 'beat') || 'Beat'}: ${title(n)}${meta ? ` (${meta})` : ''}\n\n` + block(n);
      });
    }
    const scenes = notes.filter((n) => n.kind === 'scene').sort((a, b) => (parseFloat(F(a, 'chapter')) || 999) - (parseFloat(F(b, 'chapter')) || 999) || a.x - b.x);
    if (scenes.length) {
      out += `\n## Scenes\n`;
      for (const n of scenes) out += `\n### ${title(n)}\n\n` + block(n);
    }
    const rel = doc().links.filter((l) => l.label || l.notes);
    if (rel.length) {
      out += `\n## Relationships and connections\n\n`;
      for (const l of rel) {
        const a = PC.getNote(l.a), b = PC.getNote(l.b);
        if (!a || !b) continue;
        const [from, to] = l.arrow === 'start' ? [b, a] : [a, b];
        out += `- **${title(from)}** ${l.label ? `*${l.label}*` : '—'} **${title(to)}**${l.notes ? `: ${l.notes.replace(/\n/g, ' ')}` : ''}\n`;
      }
    }
    const blob = new Blob([out], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = st().fileName + ' - story bible.md';
    document.body.appendChild(a); a.click(); a.remove();
  }

  /** Text of a note's fields, for Find. */
  const fieldText = (n) => Object.values(n.fields || {}).join(' ');

  PC.Story = {
    KINDS, BEATS, ROLE_COLORS, fieldsFor, decor, setKind, newTypedNote, focusOn, focusSet, fieldText, title,
    initPanel, syncPanel, initArc, openArc, closeArc, drawArc, exportBible,
  };
})(window.PC);
