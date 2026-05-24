/* ── State ───────────────────────────────────────────────────────────────────── */
const state = {
  filePath: null,
  folderPath: null,
  selectedEl: null,       // last element-selected data
  changes: {},            // { 'selector': { 'property': 'value' } } current snapshot
  baseValues: {},         // { 'selector': { 'property': 'originalValue' } } for undo back to source
  history: [],            // [{ selector, property, prev, next }] applied operations
  redoStack: [],          // operations available for redo
  cssFiles: [],           // absolute paths of linked stylesheets
  zoom: 1,
  deviceWidth: 'auto',    // 'auto' | 320 | 768 | 1024 | 1440
  webviewReady: false,
  suppressTracking: false, // when applying undo/redo, don't push to history
};

/* ── DOM refs ────────────────────────────────────────────────────────────────── */
const webview = document.getElementById('webview');
const previewEmpty = document.getElementById('preview-empty');
const fileTree = document.getElementById('file-tree');
const propsContent = document.getElementById('props-content');
const noSel = document.getElementById('no-sel');
const statusMsg = document.getElementById('status-msg');
const statusSel = document.getElementById('status-sel');
const changeBadge = document.getElementById('change-badge');
const changeCount = document.getElementById('change-count');
const currentFilePath = document.getElementById('current-file-path');
const previewUrl = document.getElementById('preview-url');
const elTagChip = document.getElementById('el-tag-chip');
const btnExportCss = document.getElementById('btn-export-css');
const exportModal = document.getElementById('export-modal');
const zoomVal = document.getElementById('zoom-val');
const flexOpts = document.getElementById('flex-opts');
const deviceFrame = document.getElementById('device-frame');
const deviceSizeLabel = document.getElementById('device-size-label');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnSaveSource = document.getElementById('btn-save-source');

/* ── Helpers ─────────────────────────────────────────────────────────────────── */
function rgbToHex(rgb) {
  if (!rgb || rgb === 'transparent') return '';
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return rgb.startsWith('#') ? rgb : '';
  return '#' + [m[1], m[2], m[3]].map(n => parseInt(n).toString(16).padStart(2, '0')).join('');
}

function pxVal(str) {
  return parseFloat(str) || 0;
}

function setStatus(msg, sel = '') {
  statusMsg.textContent = msg;
  statusSel.textContent = sel;
}

function updateChangeBadge() {
  const total = Object.values(state.changes).reduce((s, props) => s + Object.keys(props).length, 0);
  if (total === 0) {
    changeBadge.style.display = 'none';
    btnExportCss.disabled = true;
    btnSaveSource.disabled = true;
  } else {
    changeBadge.style.display = 'flex';
    changeCount.textContent = total;
    btnExportCss.disabled = false;
    btnSaveSource.disabled = state.cssFiles.length === 0;
  }
  btnUndo.disabled = state.history.length === 0;
  btnRedo.disabled = state.redoStack.length === 0;
}

function recordBase(selector, property, value) {
  if (!state.baseValues[selector]) state.baseValues[selector] = {};
  if (!(property in state.baseValues[selector])) {
    state.baseValues[selector][property] = value;
  }
}

function setChange(selector, property, value) {
  if (!state.changes[selector]) state.changes[selector] = {};
  state.changes[selector][property] = value;
}

function clearChange(selector, property) {
  if (state.changes[selector]) {
    delete state.changes[selector][property];
    if (!Object.keys(state.changes[selector]).length) delete state.changes[selector];
  }
}

/**
 * Apply a style change with undo support.
 * Pushes inverse onto history, clears redo unless we're replaying.
 */
function applyStyle(property, value) {
  if (!state.webviewReady || !state.selectedEl) return;
  const selector = state.selectedEl.selector;

  // Capture previous value before mutating
  const prev = (state.changes[selector] && property in state.changes[selector])
    ? state.changes[selector][property]
    : (state.selectedEl.styles[property] ?? '');

  // Record base value (original computed style) the first time we touch this prop
  recordBase(selector, property, state.selectedEl.styles[property] ?? '');

  webview.send('apply-style', { property, value });
  setChange(selector, property, value);

  if (!state.suppressTracking) {
    state.history.push({ kind: 'style', selector, property, prev, next: value });
    state.redoStack = [];
  }
  updateChangeBadge();
}

function performStyleOp(op, useNext) {
  // Re-apply an op from history (undo: prev, redo: next)
  const value = useNext ? op.next : op.prev;
  webview.send('apply-style', { property: op.property, value });

  // If reverting to original base value (undo to "nothing changed"), drop the change record
  const base = state.baseValues[op.selector]?.[op.property];
  if (!useNext && value === base) {
    clearChange(op.selector, op.property);
  } else {
    setChange(op.selector, op.property, value);
  }

  // Refresh inputs if the affected element is currently selected
  if (state.selectedEl?.selector === op.selector) {
    state.selectedEl.styles[op.property] = value;
    state.suppressTracking = true;
    showPropertiesPanel(state.selectedEl);
    state.suppressTracking = false;
  }
}

function undo() {
  const op = state.history.pop();
  if (!op) return;
  performStyleOp(op, false);
  state.redoStack.push(op);
  updateChangeBadge();
  setStatus(`실행 취소: ${op.property}`);
}

function redo() {
  const op = state.redoStack.pop();
  if (!op) return;
  performStyleOp(op, true);
  state.history.push(op);
  updateChangeBadge();
  setStatus(`다시 실행: ${op.property}`);
}

/* ── Open file / folder ──────────────────────────────────────────────────────── */
async function openFile() {
  const result = await window.electronAPI.openFile();
  if (!result) return;
  loadFileInPreview(result.filePath);
}

async function openFolder() {
  const result = await window.electronAPI.openFolder();
  if (!result) return;
  state.folderPath = result.folderPath;
  renderFileTree(result.files, result.folderPath);
}

function loadFileInPreview(filePath) {
  state.filePath = filePath;
  state.selectedEl = null;
  state.webviewReady = false;
  state.changes = {};
  state.baseValues = {};
  state.history = [];
  state.redoStack = [];
  state.cssFiles = [];
  updateChangeBadge();

  currentFilePath.textContent = filePath;
  previewUrl.textContent = filePath;

  previewEmpty.classList.add('hidden');     // reveal the (already-mounted) device frame

  // Set preload first, then src
  window.electronAPI.getWebviewPreloadPath().then(preloadPath => {
    const preloadUrl = 'file:///' + preloadPath.replace(/\\/g, '/');
    webview.setAttribute('preload', preloadUrl);
    webview.src = 'file:///' + filePath.replace(/\\/g, '/');
  });

  hidePropertiesPanel();
  setStatus('로딩 중…', filePath.split(/[\\/]/).pop());
}

/* ── File tree ───────────────────────────────────────────────────────────────── */
function renderFileTree(files, rootPath) {
  if (!files.length) {
    fileTree.innerHTML = '<div class="empty-hint"><p>HTML/CSS/JS 파일이<br>없습니다</p></div>';
    return;
  }

  const extIcon = { html: '📄', css: '🎨', js: '⚡' };
  const grouped = {};

  for (const f of files) {
    const rel = f.replace(rootPath + '\\', '').replace(rootPath + '/', '');
    const parts = rel.split(/[\\/]/);
    const folder = parts.length > 1 ? parts[0] : '';
    if (!grouped[folder]) grouped[folder] = [];
    grouped[folder].push({ full: f, name: parts[parts.length - 1] });
  }

  let html = '';
  for (const [folder, items] of Object.entries(grouped)) {
    if (folder) html += `<div class="file-tree-folder">${folder}</div>`;
    for (const item of items) {
      const ext = item.name.split('.').pop().toLowerCase();
      const cls = ['html', 'htm'].includes(ext) ? 'html' : ext;
      html += `<div class="file-tree-item ${cls}" data-path="${item.full}">${extIcon[cls] || '📄'} ${item.name}</div>`;
    }
  }

  fileTree.innerHTML = html;

  fileTree.querySelectorAll('.file-tree-item[data-path]').forEach(el => {
    el.addEventListener('click', () => {
      const p = el.getAttribute('data-path');
      if (/\.html?$/i.test(p)) {
        fileTree.querySelectorAll('.file-tree-item').forEach(i => i.classList.remove('active'));
        el.classList.add('active');
        loadFileInPreview(p);
      }
    });
  });
}

/* ── Webview events ──────────────────────────────────────────────────────────── */
webview.addEventListener('did-finish-load', () => {
  state.webviewReady = true;
  setStatus('준비', state.filePath ? state.filePath.split(/[\\/]/).pop() : '');
  applyZoom();
});

webview.addEventListener('did-fail-load', (e) => {
  setStatus('로드 실패: ' + e.errorDescription);
});

webview.addEventListener('ipc-message', async (event) => {
  if (event.channel === 'element-selected') {
    handleElementSelected(event.args[0]);
  } else if (event.channel === 'stylesheets-found') {
    const hrefs = event.args[0] || [];
    if (state.filePath && hrefs.length) {
      state.cssFiles = await window.electronAPI.resolveStylesheets(state.filePath, hrefs);
      setStatus(`준비 — 연결된 CSS ${state.cssFiles.length}개`, state.filePath.split(/[\\/]/).pop());
    } else {
      state.cssFiles = [];
    }
  }
});

/* ── Element selected ────────────────────────────────────────────────────────── */
function handleElementSelected(data) {
  state.selectedEl = data;
  showPropertiesPanel(data);
  setStatus('선택됨', `<${data.tagName}> ${data.selector}`);
}

function showPropertiesPanel(data) {
  noSel.style.display = 'none';
  propsContent.style.display = 'block';

  // Element info
  document.getElementById('info-tag').textContent = `<${data.tagName}>`;
  document.getElementById('info-id').textContent = data.id ? `#${data.id}` : '';
  document.getElementById('info-selector').textContent = data.selector;
  elTagChip.textContent = data.tagName;
  elTagChip.style.display = 'inline-block';

  const s = data.styles;

  // ── Colors ──────────────────────────────────────────────────────────────────
  const colorHex = rgbToHex(s.color);
  const bgHex = rgbToHex(s.backgroundColor);

  setColorPair('p-color', 'p-color-hex', colorHex || '#000000');
  setColorPair('p-bg', 'p-bg-hex', bgHex || '#ffffff');

  const opacity = parseFloat(s.opacity ?? 1);
  document.getElementById('p-opacity').value = opacity;
  document.getElementById('p-opacity-range').value = opacity;

  // ── Typography ───────────────────────────────────────────────────────────────
  setSelectValue('p-font-family', s.fontFamily);
  const fontSize = pxVal(s.fontSize);
  document.getElementById('p-font-size').value = fontSize;
  document.getElementById('p-font-size-r').value = Math.min(fontSize, 120);

  setSelectValue('p-font-weight', s.fontWeight);

  const lineH = s.lineHeight === 'normal' ? 1.5 : parseFloat(s.lineHeight) / pxVal(s.fontSize) || 1.5;
  document.getElementById('p-line-h').value = lineH.toFixed(2);
  document.getElementById('p-line-h-r').value = lineH;

  const letterSp = pxVal(s.letterSpacing);
  document.getElementById('p-letter').value = letterSp;
  document.getElementById('p-letter-r').value = Math.max(-5, Math.min(letterSp, 20));

  // text-align active state
  document.querySelectorAll('.align-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.align === s.textAlign);
  });

  // ── Spacing ───────────────────────────────────────────────────────────────────
  document.getElementById('bm-mt').value = pxVal(s.marginTop);
  document.getElementById('bm-mr').value = pxVal(s.marginRight);
  document.getElementById('bm-mb').value = pxVal(s.marginBottom);
  document.getElementById('bm-ml').value = pxVal(s.marginLeft);
  document.getElementById('bm-pt').value = pxVal(s.paddingTop);
  document.getElementById('bm-pr').value = pxVal(s.paddingRight);
  document.getElementById('bm-pb').value = pxVal(s.paddingBottom);
  document.getElementById('bm-pl').value = pxVal(s.paddingLeft);

  // ── Layout ────────────────────────────────────────────────────────────────────
  // Always show "유지" (keep) for display so a stray click can't override the
  // element's natural layout (e.g. flex → block). The element's actual computed
  // display is shown as a hint via the option label.
  document.getElementById('p-display').value = '';
  setDisplayHint(s.display);
  toggleFlexOpts(s.display);

  setSelectValue('p-flex-dir', s.flexDirection);
  setSelectValue('p-justify', s.justifyContent);
  setSelectValue('p-align', s.alignItems);
  document.getElementById('p-gap').value = pxVal(s.gap);

  document.getElementById('p-width').value = s.width !== 'auto' ? s.width : '';
  document.getElementById('p-height').value = s.height !== 'auto' ? s.height : '';

  const radius = pxVal(s.borderRadius);
  document.getElementById('p-radius').value = radius;
  document.getElementById('p-radius-r').value = Math.min(radius, 100);

  // ── HTML ──────────────────────────────────────────────────────────────────────
  document.getElementById('p-html').value = data.innerHTML || '';
}

function hidePropertiesPanel() {
  noSel.style.display = 'flex';
  propsContent.style.display = 'none';
  elTagChip.style.display = 'none';
}

function setColorPair(swatchId, hexId, hex) {
  if (hex) {
    document.getElementById(swatchId).value = hex.substring(0, 7);
    document.getElementById(hexId).value = hex;
  }
}

function setSelectValue(id, value) {
  const sel = document.getElementById(id);
  for (const opt of sel.options) {
    if (opt.value === value) { sel.value = value; return; }
  }
  // No match — just show computed value as fallback
  sel.value = '';
}

function toggleFlexOpts(display) {
  flexOpts.style.display = (display === 'flex' || display === 'inline-flex') ? 'block' : 'none';
}

/* ── Zoom ────────────────────────────────────────────────────────────────────── */
function applyZoom() {
  if (!state.webviewReady) return;
  webview.setZoomFactor(state.zoom);
  zoomVal.textContent = Math.round(state.zoom * 100) + '%';
}

document.getElementById('zoom-in').addEventListener('click', () => {
  state.zoom = Math.min(state.zoom + 0.1, 3);
  applyZoom();
});
document.getElementById('zoom-out').addEventListener('click', () => {
  state.zoom = Math.max(state.zoom - 0.1, 0.2);
  applyZoom();
});
document.getElementById('zoom-reset').addEventListener('click', () => {
  state.zoom = 1;
  applyZoom();
});

/* ── Responsive device toggle ────────────────────────────────────────────────── */
// Standard viewport heights matched to the chosen width (Chrome DevTools convention)
const DEVICE_HEIGHTS = { 320: 568, 768: 1024, 1024: 768, 1440: 900 };

function setDeviceWidth(w) {
  state.deviceWidth = w;
  document.querySelectorAll('.device-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.w === String(w));
  });
  if (w === 'auto') {
    deviceFrame.classList.remove('fixed-width');
    deviceFrame.style.width = '';
    deviceFrame.style.height = '';
    deviceFrame.style.maxWidth = '';
    deviceFrame.style.margin = '';
    webview.style.height = '100%';
  } else {
    const h = DEVICE_HEIGHTS[w] || 800;
    deviceFrame.classList.add('fixed-width');
    deviceFrame.style.width = w + 'px';
    deviceFrame.style.height = h + 'px';
    deviceFrame.style.maxWidth = w + 'px';
    webview.style.height = '100%';        // fills the fixed device frame; page scrolls inside
    deviceSizeLabel.textContent = `${w} × ${h}`;
  }
}

document.querySelectorAll('.device-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const w = btn.dataset.w === 'auto' ? 'auto' : parseInt(btn.dataset.w);
    setDeviceWidth(w);
  });
});

/* ── DevTools for the preview webview ────────────────────────────────────────── */
document.getElementById('btn-devtools').addEventListener('click', () => {
  if (!state.webviewReady) { setStatus('파일을 먼저 열어주세요'); return; }
  if (webview.isDevToolsOpened()) webview.closeDevTools();
  else webview.openDevTools();
});

/* ── Undo / Redo / Save to source ────────────────────────────────────────────── */
btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);

window.addEventListener('keydown', (e) => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (!ctrl) return;
  if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((e.key === 'y') || (e.key === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
});

function camelToKebab(s) {
  return s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
}

function changesAsKebab() {
  const out = {};
  for (const [sel, props] of Object.entries(state.changes)) {
    out[sel] = {};
    for (const [k, v] of Object.entries(props)) {
      if (k === 'innerHTML') continue;
      out[sel][camelToKebab(k)] = v;
    }
  }
  return out;
}

btnSaveSource.addEventListener('click', async () => {
  if (!state.cssFiles.length) {
    setStatus('연결된 CSS 파일이 없습니다');
    return;
  }
  const ok = confirm(
    `다음 CSS 파일을 직접 수정합니다:\n\n` +
    state.cssFiles.map(f => '• ' + f).join('\n') +
    `\n\n계속하시겠습니까? (되돌릴 수 없습니다)`
  );
  if (!ok) return;

  const res = await window.electronAPI.applyCssChanges(state.cssFiles, changesAsKebab());
  if (res.updated.length) {
    setStatus(`원본 저장 완료 — ${res.updated.length}개 파일 수정`);
    // Reload preview so the saved CSS is the new baseline
    state.changes = {};
    state.baseValues = {};
    state.history = [];
    state.redoStack = [];
    updateChangeBadge();
    webview.reload();
  } else {
    setStatus('저장된 파일이 없습니다');
  }
});

/* ── Property listeners ──────────────────────────────────────────────────────── */
function bindSliderNum(rangeId, numId, cssProp, unit = 'px') {
  const range = document.getElementById(rangeId);
  const num = document.getElementById(numId);
  function apply() {
    applyStyle(cssProp, num.value + unit);
  }
  range.addEventListener('input', () => { num.value = range.value; apply(); });
  num.addEventListener('change', () => { range.value = num.value; apply(); });
}

function bindNum(numId, cssProp, unit = 'px') {
  document.getElementById(numId).addEventListener('change', (e) => {
    applyStyle(cssProp, e.target.value + unit);
  });
}

function bindSelect(selectId, cssProp) {
  document.getElementById(selectId).addEventListener('change', (e) => {
    const value = e.target.value;
    if (value === '') return;                  // "유지" — do nothing
    applyStyle(cssProp, value);
    if (cssProp === 'display') toggleFlexOpts(value);
  });
}

/** Show the element's current computed display in the "유지" option's label. */
function setDisplayHint(computed) {
  const sel = document.getElementById('p-display');
  const keep = sel.options[0];
  if (keep && keep.value === '') {
    keep.textContent = computed ? `— 유지 (현재: ${computed}) —` : '— 유지 —';
  }
}

function bindColorPair(swatchId, hexId, cssProp) {
  const swatch = document.getElementById(swatchId);
  const hex = document.getElementById(hexId);

  swatch.addEventListener('input', () => {
    hex.value = swatch.value;
    applyStyle(cssProp, swatch.value);
  });
  hex.addEventListener('change', () => {
    const val = hex.value.trim();
    if (/^#[0-9a-f]{3,6}$/i.test(val)) {
      swatch.value = val.substring(0, 7);
      applyStyle(cssProp, val);
    }
  });
}

function setupListeners() {
  // Open buttons
  document.getElementById('btn-open-file').addEventListener('click', openFile);
  document.getElementById('btn-open-file-2').addEventListener('click', openFile);
  document.getElementById('btn-open-file-3').addEventListener('click', openFile);
  document.getElementById('btn-open-folder').addEventListener('click', openFolder);

  // Colors
  bindColorPair('p-color', 'p-color-hex', 'color');
  bindColorPair('p-bg', 'p-bg-hex', 'backgroundColor');
  document.getElementById('p-bg-clear').addEventListener('click', () => {
    applyStyle('backgroundColor', 'transparent');
    document.getElementById('p-bg-hex').value = '';
  });
  bindSliderNum('p-opacity-range', 'p-opacity', 'opacity', '');

  // Typography
  document.getElementById('p-font-family').addEventListener('change', (e) => {
    applyStyle('fontFamily', e.target.value);
  });
  bindSliderNum('p-font-size-r', 'p-font-size', 'fontSize', 'px');
  document.getElementById('p-font-weight').addEventListener('change', (e) => {
    applyStyle('fontWeight', e.target.value);
  });
  bindSliderNum('p-line-h-r', 'p-line-h', 'lineHeight', '');
  bindSliderNum('p-letter-r', 'p-letter', 'letterSpacing', 'px');

  document.querySelectorAll('.align-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.align-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyStyle('textAlign', btn.dataset.align);
    });
  });

  // Box model
  const bm = [
    ['bm-mt', 'marginTop'], ['bm-mr', 'marginRight'], ['bm-mb', 'marginBottom'], ['bm-ml', 'marginLeft'],
    ['bm-pt', 'paddingTop'], ['bm-pr', 'paddingRight'], ['bm-pb', 'paddingBottom'], ['bm-pl', 'paddingLeft'],
  ];
  for (const [id, prop] of bm) bindNum(id, prop, 'px');

  // Layout
  bindSelect('p-display', 'display');
  bindSelect('p-flex-dir', 'flexDirection');
  bindSelect('p-justify', 'justifyContent');
  bindSelect('p-align', 'alignItems');
  bindNum('p-gap', 'gap', 'px');

  document.getElementById('p-width').addEventListener('change', (e) => {
    applyStyle('width', e.target.value || 'auto');
  });
  document.getElementById('p-height').addEventListener('change', (e) => {
    applyStyle('height', e.target.value || 'auto');
  });
  bindSliderNum('p-radius-r', 'p-radius', 'borderRadius', 'px');

  // HTML
  document.getElementById('btn-apply-html').addEventListener('click', () => {
    const html = document.getElementById('p-html').value;
    if (!state.webviewReady || !state.selectedEl) return;
    webview.send('apply-html', { html });
    trackChange(state.selectedEl.selector, 'innerHTML', html);
  });

  // Collapsible sections
  document.querySelectorAll('.toggle-trigger').forEach(trigger => {
    trigger.addEventListener('click', () => {
      const body = document.getElementById(trigger.dataset.target);
      const collapsed = body.classList.toggle('collapsed');
      trigger.classList.toggle('collapsed', collapsed);
    });
  });

  // Export CSS
  document.getElementById('btn-export-css').addEventListener('click', showExportModal);
  document.getElementById('modal-close').addEventListener('click', () => {
    exportModal.style.display = 'none';
  });
  exportModal.addEventListener('click', (e) => {
    if (e.target === exportModal) exportModal.style.display = 'none';
  });
  document.getElementById('btn-copy-css').addEventListener('click', () => {
    const content = document.getElementById('export-css-content').value;
    navigator.clipboard.writeText(content).then(() => setStatus('클립보드에 복사됨!'));
  });
  document.getElementById('btn-save-css').addEventListener('click', async () => {
    const content = document.getElementById('export-css-content').value;
    const defaultPath = state.filePath
      ? state.filePath.replace(/\.[^.]+$/, '-overrides.css')
      : 'overrides.css';
    const savePath = await window.electronAPI.saveDialog(defaultPath);
    if (!savePath) return;
    const res = await window.electronAPI.writeFile(savePath, content);
    if (res.success) {
      setStatus('저장 완료: ' + savePath.split(/[\\/]/).pop());
      exportModal.style.display = 'none';
    } else {
      setStatus('저장 실패: ' + res.error);
    }
  });
}

/* ── Generate CSS ────────────────────────────────────────────────────────────── */
function generateCSS() {
  const cssProps = {
    color: 'color', backgroundColor: 'background-color',
    fontFamily: 'font-family', fontSize: 'font-size',
    fontWeight: 'font-weight', lineHeight: 'line-height',
    letterSpacing: 'letter-spacing', textAlign: 'text-align',
    marginTop: 'margin-top', marginRight: 'margin-right',
    marginBottom: 'margin-bottom', marginLeft: 'margin-left',
    paddingTop: 'padding-top', paddingRight: 'padding-right',
    paddingBottom: 'padding-bottom', paddingLeft: 'padding-left',
    display: 'display', width: 'width', height: 'height',
    borderRadius: 'border-radius', flexDirection: 'flex-direction',
    justifyContent: 'justify-content', alignItems: 'align-items',
    gap: 'gap', opacity: 'opacity',
  };

  const lines = [
    `/* ── Publishing Tool 오버라이드 CSS ─────────────────────────────── */`,
    `/* 생성 시각: ${new Date().toLocaleString('ko-KR')} */`,
    '',
  ];

  for (const [selector, props] of Object.entries(state.changes)) {
    if (selector === 'innerHTML') continue;
    const decls = Object.entries(props)
      .filter(([k]) => k !== 'innerHTML')
      .map(([k, v]) => `  ${cssProps[k] || k}: ${v};`);
    if (!decls.length) continue;
    lines.push(`${selector} {`);
    lines.push(...decls);
    lines.push(`}`, '');
  }

  return lines.join('\n');
}

function showExportModal() {
  document.getElementById('export-css-content').value = generateCSS();
  exportModal.style.display = 'flex';
}

/* ── Init ────────────────────────────────────────────────────────────────────── */
setupListeners();
setDeviceWidth('auto');
setStatus('파일을 열어주세요');
