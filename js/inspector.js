/* Plot Canvas: the Format panel on the right. */
(function (PC) {
  'use strict';
  const st = () => PC.state;
  const SWATCHES = ['', '#ffffff', '#fff1a8', '#ffd9a8', '#f9d3de', '#e4d4f4', '#d8e7f7', '#d3eed4', '#e8e2d4', '#3a3a3a'];

  const html = `
  <section class="sec story" id="storyPanel" hidden></section>
  <section class="sec" data-show="notes">
    <h3>Text</h3>
    <div class="row btns">
      <button data-toggle="bold" title="Bold"><b>B</b></button>
      <button data-toggle="italic" title="Italic"><i>I</i></button>
      <button data-toggle="underline" title="Underline"><u>U</u></button>
      <button data-toggle="strike" title="Strikethrough"><s>S</s></button>
      <span class="gap"></span>
      <button data-align="left" title="Align left">⯇</button>
      <button data-align="center" title="Centre">≡</button>
      <button data-align="right" title="Align right">⯈</button>
    </div>
    <div class="row"><button data-cmd="addLink" class="wide" title="While typing in a note, select words and click this (or press Ctrl+K)">🔗 Add link to selected words…</button></div>
    <label class="row">Size <input type="number" id="fFontSize" min="6" max="120" step="1"></label>
    <label class="row">Text colour <input type="color" id="fColor"></label>
    <div class="row">Fill <span class="swatches" id="fFillSw"></span><input type="color" id="fFill" title="Custom fill colour"></div>
    <label class="row check"><input type="checkbox" id="fFaded"> Faded</label>
    <h3>Border</h3>
    <label class="row">Shape
      <select id="fShape"><option value="square">Square</option><option value="rounded">Rounded</option><option value="pill">Pill</option><option value="cloud">Cloud</option><option value="dashed">Dashed</option></select></label>
    <label class="row">Thickness
      <select id="fBW"><option value="0">None</option><option>1</option><option>2</option><option>3</option><option>4</option><option>6</option></select></label>
    <label class="row">Colour <input type="color" id="fBC"></label>
    <label class="row check"><input type="checkbox" id="fShadow"> Shadow</label>
  </section>

  <section class="sec" data-show="shapes">
    <h3>Background shape</h3>
    <label class="row">Label <input type="text" id="sLabel" placeholder="e.g. Act One"></label>
    <div class="row">Fill <span class="swatches" id="sFillSw"></span><input type="color" id="sFill"></div>
    <label class="row">Border
      <select id="sBW"><option value="0">None</option><option>1</option><option>2</option><option>3</option></select></label>
    <label class="row">Border colour <input type="color" id="sBC"></label>
    <label class="row">Corners
      <select id="sRad"><option value="0">Square</option><option value="10">Rounded</option><option value="40">Very round</option></select></label>
    <label class="row check"><input type="checkbox" id="sMag"> Magnetic: notes inside move with it</label>
  </section>

  <section class="sec" data-show="links">
    <h3>Connection</h3>
    <label class="row">Label <input type="text" id="lLabel" list="dl-rel" placeholder="e.g. kills, loves"></label>
    <datalist id="dl-rel">${['kills', 'wants dead', 'suspects', 'loves', 'hates', 'blackmails', 'lies to', 'is hiding', 'owes money to', 'married to', 'sibling of', 'parent of', 'works for', 'alibi for', 'witnessed', 'framed', 'leads to', 'causes', 'reveals'].map((x) => `<option value="${x}">`).join('')}</datalist>
    <div class="field long"><label for="lNotes">Details (method, motive, what happened)</label><textarea id="lNotes" rows="4"></textarea></div>
    <label class="row">Arrows
      <select id="lArrow"><option value="none">None</option><option value="end">One way →</option><option value="start">Other way ←</option><option value="both">Both ways ↔</option></select></label>
    <label class="row">Line
      <select id="lLine"><option value="">Automatic</option><option value="dotted">Dotted</option><option value="solid">Solid</option></select></label>
  </section>

  <section class="sec" data-show="notes">
    <h3>Note styles</h3>
    <div id="styleList" class="stylelist"></div>
    <button id="saveStyle" class="wide">Save this note's look as a style…</button>
    <div class="row two"><button data-cmd="exportStyles" title="Save your styles to a file you can import into other boards">Export styles…</button><button data-cmd="importStyles" title="Bring in styles from a styles file or another board">Import styles…</button></div>
  </section>

  <section class="sec" data-show="always">
    <h3>Board</h3>
    <div class="row">Background <span class="swatches" id="dBgSw"></span><input type="color" id="dBg"></div>
    <label class="row">Font
      <select id="dFont"><option value="sans">Sans serif</option><option value="serif">Serif</option><option value="mono">Typewriter</option><option value="hand">Handwriting</option></select></label>
    <label class="row check"><input type="checkbox" id="dSnap"> Snap to grid</label>
  </section>
  <p class="tip" data-show="none">Select a note to change how it looks. Double-click the board to make a note.</p>`;

  const $ = (id) => document.getElementById(id);

  function swatches(el, colors, onPick) {
    el.innerHTML = colors.map((c) => `<button class="sw${c ? '' : ' none'}" data-c="${c}" style="background:${c || 'transparent'}" title="${c || 'No fill'}"></button>`).join('');
    el.addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (b) onPick(b.dataset.c); });
  }

  function init() {
    const root = PC.$('#inspector');
    root.innerHTML = html;
    PC.Story.initPanel();
    root.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.toggle;
      const n = PC.selectedNotes()[0];
      if (n) PC.applyStyle({ [k]: !PC.styleOf(n)[k] });
    }));
    root.querySelectorAll('[data-align]').forEach((b) => b.addEventListener('click', () => PC.applyStyle({ align: b.dataset.align })));
    $('fFontSize').addEventListener('change', (e) => PC.applyStyle({ fontSize: PC.clamp(+e.target.value || 13, 6, 120) }));
    $('fColor').addEventListener('change', (e) => PC.applyStyle({ color: e.target.value }));
    $('fFill').addEventListener('change', (e) => PC.applyStyle({ fill: e.target.value }));
    swatches($('fFillSw'), SWATCHES, (c) => PC.applyStyle({ fill: c }));
    $('fFaded').addEventListener('change', (e) => PC.applyStyle({ faded: e.target.checked }));
    $('fShape').addEventListener('change', (e) => {
      const n = PC.selectedNotes()[0];
      PC.applyStyle({ borderShape: e.target.value, borderWidth: Math.max(1, n ? PC.styleOf(n).borderWidth : 1) });
    });
    $('fBW').addEventListener('change', (e) => PC.applyStyle({ borderWidth: +e.target.value }));
    $('fBC').addEventListener('change', (e) => PC.applyStyle({ borderColor: e.target.value }));
    $('fShadow').addEventListener('change', (e) => PC.applyStyle({ shadow: e.target.checked }));

    $('sLabel').addEventListener('change', (e) => PC.setShapeProps({ label: e.target.value }));
    swatches($('sFillSw'), SWATCHES, (c) => PC.setShapeProps({ fill: c }));
    $('sFill').addEventListener('change', (e) => PC.setShapeProps({ fill: e.target.value }));
    $('sBW').addEventListener('change', (e) => PC.setShapeProps({ borderWidth: +e.target.value }));
    $('sBC').addEventListener('change', (e) => PC.setShapeProps({ borderColor: e.target.value }));
    $('sRad').addEventListener('change', (e) => PC.setShapeProps({ radius: +e.target.value }));
    $('sMag').addEventListener('change', (e) => PC.setShapeProps({ magnetic: e.target.checked }));

    $('lLabel').addEventListener('change', (e) => PC.setLinkProps({ label: e.target.value.trim() }));
    $('lLabel').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); PC.$vp.focus(); } });
    $('lNotes').addEventListener('change', (e) => PC.setLinkProps({ notes: e.target.value.trim() || undefined }));
    $('lArrow').addEventListener('change', (e) => PC.setLinkProps({ arrow: e.target.value }));
    $('lLine').addEventListener('change', (e) => PC.setLinkProps({ line: e.target.value || undefined }));

    $('styleList').addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (del) {
        const s = st().doc.styles.find((x) => x.id === del.dataset.del);
        if (s && confirm(`Delete the style "${s.name}"? Notes already using it keep their look.`)) PC.change(() => { st().doc.styles = st().doc.styles.filter((x) => x !== s); });
        return;
      }
      const b = e.target.closest('[data-style]');
      if (b) PC.applyNamedStyle(b.dataset.style);
    });
    $('saveStyle').addEventListener('click', () => {
      const name = prompt('Name for this style:');
      if (name && name.trim()) PC.saveStyleFromSelection(name.trim());
    });

    const setDoc = (k, v) => PC.change(() => { st().doc.settings[k] = v; });
    swatches($('dBgSw'), ['#fbf8f1', '#ffffff', '#f4f1ea', '#eef3f7', '#f1f6ee', '#2b2d31'], (c) => setDoc('background', c));
    $('dBg').addEventListener('change', (e) => setDoc('background', e.target.value));
    $('dFont').addEventListener('change', (e) => setDoc('font', e.target.value));
    $('dSnap').addEventListener('change', (e) => setDoc('snap', e.target.checked));
  }

  function setVal(id, v) {
    const el = $(id);
    if (document.activeElement === el) return;
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v;
  }
  const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);

  function sync() {
    const root = PC.$('#inspector');
    if (!root.firstChild) return;
    const notes = PC.selectedNotes(), shapes = PC.selectedShapes(), links = PC.selectedLinks();
    root.querySelectorAll('[data-show]').forEach((el) => {
      const w = el.dataset.show;
      if (!w) return;
      el.hidden = !(w === 'always' || (w === 'notes' && notes.length) || (w === 'shapes' && shapes.length) || (w === 'links' && links.length) || (w === 'none' && !notes.length && !shapes.length && !links.length));
    });
    if (notes.length) {
      const s = PC.styleOf(notes[0]);
      root.querySelectorAll('[data-toggle]').forEach((b) => b.classList.toggle('on', !!s[b.dataset.toggle]));
      root.querySelectorAll('[data-align]').forEach((b) => b.classList.toggle('on', s.align === b.dataset.align));
      setVal('fFontSize', s.fontSize);
      setVal('fColor', hex(s.color, '#1f1f1f'));
      setVal('fFill', hex(s.fill, '#ffffff'));
      setVal('fFaded', s.faded);
      setVal('fShape', s.borderShape);
      setVal('fBW', String(s.borderWidth));
      setVal('fBC', hex(s.borderColor, '#4a4a4a'));
      setVal('fShadow', s.shadow);
      $('styleList').innerHTML = st().doc.styles.map((x) => {
        const css = Object.assign({}, PC.DEFAULT_STYLE, x.style);
        const look = `font-weight:${css.bold ? 700 : 400};font-style:${css.italic ? 'italic' : 'normal'};color:${css.color};background:${css.fill || 'transparent'};border:${css.borderWidth ? '1px solid ' + css.borderColor : '1px solid transparent'};border-radius:${css.borderShape === 'pill' ? '999px' : css.borderShape === 'square' ? '0' : '6px'}`;
        return `<div class="styleitem"><button data-style="${x.id}" style="${look}">${PC.esc(x.name)}</button><button class="del" data-del="${x.id}" title="Delete style">×</button></div>`;
      }).join('');
    }
    if (shapes.length) {
      const s = shapes[0];
      setVal('sLabel', s.label || '');
      setVal('sFill', hex(s.fill, '#f3ead2'));
      setVal('sBW', String(s.borderWidth || 0));
      setVal('sBC', hex(s.borderColor, '#c9b98e'));
      setVal('sRad', String(s.radius == null ? 10 : s.radius));
      setVal('sMag', s.magnetic !== false);
    }
    if (links.length) {
      const l = links[0];
      setVal('lLabel', l.label || '');
      setVal('lArrow', l.arrow || 'none');
      setVal('lLine', l.line || '');
      setVal('lNotes', l.notes || '');
    }
    PC.Story.syncPanel();
    const d = st().doc.settings;
    setVal('dBg', hex(d.background, '#fbf8f1'));
    setVal('dFont', d.font || 'sans');
    setVal('dSnap', d.snap);
  }

  function exportStyles() {
    const data = { format: 'plot-canvas-styles', version: 1, styles: st().doc.styles };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = 'My note styles.pcstyles';
    document.body.appendChild(a); a.click(); a.remove();
    PC.toast(`Exported ${data.styles.length} styles. Use Import styles in another board to bring them in.`);
  }
  async function importStyles(file) {
    let list;
    try {
      const d = JSON.parse(await file.text());
      list = Array.isArray(d.styles) ? d.styles : null;
    } catch (_) { list = null; }
    if (!list || !list.length) { alert('No note styles found in that file. Choose a .pcstyles file or a .pcanvas board.'); return; }
    let added = 0, replaced = 0;
    PC.change(() => {
      for (const s of list) {
        if (!s || !s.name || typeof s.style !== 'object') continue;
        const same = st().doc.styles.find((x) => x.name.toLowerCase() === String(s.name).toLowerCase());
        if (same) { same.style = Object.assign({}, s.style); replaced++; }
        else { st().doc.styles.push({ id: PC.uid(), name: String(s.name), style: Object.assign({}, s.style) }); added++; }
      }
    });
    if (!PC.isLocked()) PC.toast(`Imported styles: ${added} new, ${replaced} updated.`);
  }

  function focusLinkLabel() {
    if (!st().inspectorOpen) PC.toggleInspector(true);
    const i = $('lLabel');
    i.focus();
    i.select();
  }

  PC.Inspector = { init, sync, focusLinkLabel, exportStyles, importStyles };
})(window.PC);
