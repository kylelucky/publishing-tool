const { ipcRenderer } = require('electron');

function injectInspector() {
  if (document.__publisherInjected) return;
  document.__publisherInjected = true;

  // Report linked stylesheets so the host can resolve them to file paths
  const linkHrefs = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map(l => l.getAttribute('href'))
    .filter(Boolean);
  ipcRenderer.sendToHost('stylesheets-found', linkHrefs);

  // ── Overlay elements ───────────────────────────────────────────────────────
  const hoverOverlay = makeOverlay('rgba(56,139,253,0.12)', '1.5px solid #388bfd');
  const selectOverlay = makeOverlay('rgba(227,179,65,0.12)', '2px solid #e3b341');
  const hoverLabel = makeLabel('#388bfd');
  const selectLabel = makeLabel('#e3b341');

  function makeOverlay(bg, border) {
    const el = document.createElement('div');
    el.style.cssText = [
      'position:fixed', 'pointer-events:none', 'z-index:2147483646',
      `background:${bg}`, `border:${border}`, 'box-sizing:border-box',
      'display:none', 'transition:top .05s,left .05s,width .05s,height .05s',
    ].join(';');
    document.documentElement.appendChild(el);
    return el;
  }

  function makeLabel(bg) {
    const el = document.createElement('div');
    el.style.cssText = [
      'position:fixed', 'pointer-events:none', 'z-index:2147483647',
      `background:${bg}`, 'color:#fff', 'font:bold 10px/16px monospace',
      'padding:2px 6px', 'border-radius:3px 3px 3px 0', 'display:none',
      'max-width:240px', 'overflow:hidden', 'text-overflow:ellipsis', 'white-space:nowrap',
    ].join(';');
    document.documentElement.appendChild(el);
    return el;
  }

  function positionOverlay(overlay, label, el, labelColor) {
    const r = el.getBoundingClientRect();
    overlay.style.cssText += `;top:${r.top}px;left:${r.left}px;width:${r.width}px;height:${r.height}px;display:block`;
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const cls = el.className && typeof el.className === 'string'
      ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    label.textContent = `${tag}${id}${cls}`;
    const ly = r.top - 20 < 0 ? r.bottom + 2 : r.top - 20;
    label.style.top = ly + 'px';
    label.style.left = r.left + 'px';
    label.style.display = 'block';
  }

  // ── State ──────────────────────────────────────────────────────────────────
  let selectedEl = null;

  function isInternal(el) {
    return el === hoverOverlay || el === selectOverlay ||
      el === hoverLabel || el === selectLabel;
  }

  // ── Hover ──────────────────────────────────────────────────────────────────
  document.addEventListener('mousemove', (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || isInternal(el) || el === document.body || el === document.documentElement) {
      hoverOverlay.style.display = 'none';
      hoverLabel.style.display = 'none';
      return;
    }
    if (el !== selectedEl) {
      positionOverlay(hoverOverlay, hoverLabel, el);
    }
  }, true);

  document.addEventListener('mouseleave', () => {
    hoverOverlay.style.display = 'none';
    hoverLabel.style.display = 'none';
  }, true);

  // ── Click / Select ─────────────────────────────────────────────────────────
  document.addEventListener('click', (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || isInternal(el)) return;
    e.preventDefault();
    e.stopPropagation();

    selectedEl = el;
    hoverOverlay.style.display = 'none';
    hoverLabel.style.display = 'none';
    positionOverlay(selectOverlay, selectLabel, el);

    ipcRenderer.sendToHost('element-selected', buildElementData(el));
  }, true);

  // ── Apply style from panel ─────────────────────────────────────────────────
  ipcRenderer.on('apply-style', (_e, { property, value }) => {
    if (!selectedEl) return;
    selectedEl.style[property] = value;
    positionOverlay(selectOverlay, selectLabel, selectedEl);
  });

  ipcRenderer.on('apply-html', (_e, { html }) => {
    if (!selectedEl) return;
    selectedEl.innerHTML = html;
    positionOverlay(selectOverlay, selectLabel, selectedEl);
  });

  // ── Hover-state style injection ─────────────────────────────────────────────
  // Maintains a single <style id="__publisher-hover"> element with one rule per
  // (selector, pseudo) pair. Properties accumulate as the user edits.
  const hoverState = new Map(); // key: `${selector}::hover` → { prop: value, ... }
  let hoverSheet = null;

  function ensureHoverSheet() {
    if (hoverSheet) return hoverSheet;
    hoverSheet = document.createElement('style');
    hoverSheet.id = '__publisher-hover';
    document.head.appendChild(hoverSheet);
    return hoverSheet;
  }

  function rebuildHoverSheet() {
    const sheet = ensureHoverSheet();
    const rules = [];
    for (const [key, props] of hoverState.entries()) {
      const decls = Object.entries(props)
        .map(([k, v]) => `  ${camelToKebab(k)}: ${v} !important;`)
        .join('\n');
      rules.push(`${key.replace('::hover', ':hover')} {\n${decls}\n}`);
    }
    sheet.textContent = rules.join('\n\n');
  }

  function camelToKebab(s) { return s.replace(/[A-Z]/g, c => '-' + c.toLowerCase()); }

  ipcRenderer.on('apply-hover-style', (_e, { selector, property, value }) => {
    const key = `${selector}::hover`;
    if (!hoverState.has(key)) hoverState.set(key, {});
    hoverState.get(key)[property] = value;
    rebuildHoverSheet();
  });

  ipcRenderer.on('clear-hover-style', (_e, { selector }) => {
    hoverState.delete(`${selector}::hover`);
    rebuildHoverSheet();
  });

  ipcRenderer.on('request-element-data', () => {
    if (selectedEl) ipcRenderer.sendToHost('element-selected', buildElementData(selectedEl));
  });

  // ── Helpers ────────────────────────────────────────────────────────────────
  function buildElementData(el) {
    const c = window.getComputedStyle(el);
    return {
      selector: buildSelector(el),
      tagName: el.tagName.toLowerCase(),
      className: typeof el.className === 'string' ? el.className : '',
      id: el.id,
      innerHTML: el.innerHTML,
      styles: {
        color: c.color,
        backgroundColor: c.backgroundColor,
        fontFamily: c.fontFamily,
        fontSize: c.fontSize,
        fontWeight: c.fontWeight,
        lineHeight: c.lineHeight,
        letterSpacing: c.letterSpacing,
        textAlign: c.textAlign,
        display: c.display,
        width: c.width,
        height: c.height,
        marginTop: c.marginTop, marginRight: c.marginRight,
        marginBottom: c.marginBottom, marginLeft: c.marginLeft,
        paddingTop: c.paddingTop, paddingRight: c.paddingRight,
        paddingBottom: c.paddingBottom, paddingLeft: c.paddingLeft,
        borderRadius: c.borderRadius,
        flexDirection: c.flexDirection,
        justifyContent: c.justifyContent,
        alignItems: c.alignItems,
        gap: c.gap,
      },
    };
  }

  function buildSelector(el) {
    if (el === document.body) return 'body';
    const parts = [];
    let cur = el;
    while (cur && cur !== document.documentElement) {
      if (cur.id) { parts.unshift('#' + cur.id); break; }
      let tag = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(s => s.tagName === cur.tagName);
        if (siblings.length > 1) tag += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
      }
      parts.unshift(tag);
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectInspector);
} else {
  injectInspector();
}
