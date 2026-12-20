// WeFaber annotate — herramienta de anotación de UI para feedback.
//
// Un plugin de Vite autocontenido: en `vite dev` inyecta un overlay (Shadow DOM)
// para marcar cualquier elemento de la página, escribir una nota y exportar
// todo como Markdown o JSON. En `vite build` no existe: no toca producción.
//
// Uso en vite.config.ts:
//   import { annotate } from './tools/annotate'
//   plugins: [annotate(), ...]
//
// Atajos: Alt+Shift+A alterna el modo de selección; Esc cancela.
// Estilos sobre los roles de @wefaber/tokens (--surface, --text, --accent, ...) con fallback.
// Las anotaciones viven en localStorage, namespaceadas por proyecto
// (`wefaber:annotate:v2:<proyecto>:<hash>`): varios proyectos en dev
// comparten origen (localhost:5173) y antes mezclaban sus anotaciones.
// Además, al guardar, el plugin escribe el estado en
// `fixes/annotations/<proyecto>.json` dentro del repo (solo en dev).

import type { Plugin } from 'vite'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

export interface AnnotateOptions {
  /** `false` desactiva el overlay aunque estés en dev. */
  enabled?: boolean
}

const ROUTE = '/__wefaber-annotate/client.js'
const SAVE_ROUTE = '/__wefaber-annotate/save'
const TAG = `<script type="module" src="${ROUTE}"></script>`

const CLIENT = String.raw`
(function () {
  if (window.__wefaberAnnotate) return;
  window.__wefaberAnnotate = true;
  var STORAGE_KEY = '__WF_ANNOTATE_STORAGE_KEY__';
  var HOST_ID = 'wf-annotate-host';

  var host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;';
  var root = host.attachShadow({ mode: 'open' });
  document.documentElement.appendChild(host);

  var style = document.createElement('style');
  style.textContent = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '.box{position:fixed;pointer-events:none;border:2px solid var(--accent,#4c9ffe);background:color-mix(in srgb,var(--accent,#4c9ffe) 16%,transparent);border-radius:var(--r-control,6px);z-index:5;display:none;transition:all var(--dur-fast,.05s) linear}',
    '.box span{position:absolute;left:0;top:-24px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--text,#101418);color:var(--bg,#fffdf6);font:500 11px/1.4 var(--font-ui,ui-sans-serif,system-ui,sans-serif);padding:2px 6px;border-radius:var(--r-control,5px)}',
    '.flash{position:fixed;pointer-events:none;border:3px solid var(--accent,#a4dd00);background:color-mix(in srgb,var(--accent,#a4dd00) 18%,transparent);border-radius:var(--r-control,8px);z-index:6;display:none;animation:wfflash 1.2s ease-out 1}',
    '@keyframes wfflash{from{opacity:1}to{opacity:.25}}',
    '.dock{position:fixed;right:16px;bottom:16px;display:flex;gap:8px;align-items:center;pointer-events:auto;font:500 12px/1 var(--font-ui,ui-sans-serif,system-ui,sans-serif);z-index:10}',
    'button{font:inherit;cursor:pointer;border:1px solid var(--border,#d7dcd2);background:var(--surface,#fffdf6);color:var(--text,#14210f);border-radius:999px;padding:9px 13px;box-shadow:var(--elev-float,0 6px 18px rgba(20,33,15,.14));display:inline-flex;align-items:center;gap:6px}',
    'button:hover{border-color:var(--accent,#7fa51a)}',
    'button:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--accent,#4c9ffe);outline-offset:2px}',
    'button.primary{background:var(--accent,#14210f);border-color:var(--accent,#14210f);color:var(--on-accent,#f4ffd1)}',
    'button.danger{color:var(--danger,#9a2a1c);border-color:color-mix(in srgb,var(--danger,#9a2a1c) 35%,var(--border,#e6c3bc))}',
    'button:disabled{opacity:.45;cursor:not-allowed}',
    '.pill-on{background:var(--accent,#a4dd00);border-color:var(--accent,#8dbf00);color:var(--on-accent,#14210f)}',
    '.panel{position:fixed;right:16px;bottom:64px;width:min(360px,calc(100vw - 32px));max-height:min(70vh,560px);display:none;flex-direction:column;pointer-events:auto;background:var(--surface,#fffdf6);color:var(--text,#14210f);border:1px solid var(--border,#d7dcd2);border-radius:var(--r-panel,16px);box-shadow:var(--elev-float,0 18px 48px rgba(20,33,15,.22));font:400 12px/1.45 var(--font-ui,ui-sans-serif,system-ui,sans-serif);z-index:9;overflow:hidden}',
    '.panel.open{display:flex}',
    '.panel header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid var(--border,#eceee6);font-weight:600;font-size:13px}',
    '.panel header button{border-radius:var(--r-control,8px);padding:4px 8px;box-shadow:none;background:transparent}',
    '.list{overflow:auto;padding:8px 10px;display:flex;flex-direction:column;gap:8px}',
    '.empty{color:var(--text-muted,#6b7264);padding:14px 6px;text-align:center}',
    '.item{border:1px solid var(--border,#e3e6dc);border-radius:var(--r-card,10px);padding:8px 10px;background:var(--bg,#fff)}',
    '.item .top{display:flex;align-items:center;gap:6px;font-weight:600;min-width:0}',
    '.item .top .label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.item .meta{color:var(--text-muted,#6b7264);font:400 10px/1.4 var(--font-code,ui-monospace,SFMono-Regular,Consolas,monospace);word-break:break-all;margin-top:2px}',
    '.item .note{margin-top:4px;white-space:pre-wrap;word-break:break-word}',
    '.item .actions{display:flex;gap:6px;margin-top:6px}',
    '.item .actions button{padding:4px 8px;border-radius:var(--r-control,7px);box-shadow:none;font-size:11px}',
    '.kind{font-size:10px;padding:2px 6px;border-radius:999px;background:color-mix(in srgb,var(--accent,#a4dd00) 22%,var(--surface,#eef3dc));color:var(--text,#33440a);font-weight:600}',
    '.panel footer{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px;border-top:1px solid var(--border,#eceee6);background:var(--surface-2,#f7f8f2)}',
    '.panel footer button{padding:6px 10px;border-radius:var(--r-control,8px);box-shadow:none;font-size:11px}',
    '.editor{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,calc(100vw - 24px));display:none;flex-direction:column;gap:8px;pointer-events:auto;background:var(--surface,#fffdf6);color:var(--text,#14210f);border:1px solid var(--border,#d7dcd2);border-radius:var(--r-panel,16px);box-shadow:var(--elev-float,0 24px 64px rgba(20,33,15,.28));padding:14px;font:400 12px/1.45 var(--font-ui,ui-sans-serif,system-ui,sans-serif);z-index:12}',
    '.editor.open{display:flex}',
    '.editor h3{margin:0;font-size:13px;font-weight:600}',
    '.editor .target{font:400 10px/1.4 var(--font-code,ui-monospace,SFMono-Regular,Consolas,monospace);color:var(--text-muted,#6b7264);word-break:break-all}',
    '.editor textarea{width:100%;min-height:84px;resize:vertical;border:1px solid var(--border,#d7dcd2);border-radius:var(--r-control,10px);padding:8px;font:400 12px/1.45 var(--font-ui,ui-sans-serif,system-ui,sans-serif);background:var(--bg,#fff);color:var(--text,#14210f)}',
    '.editor select{border:1px solid var(--border,#d7dcd2);border-radius:var(--r-control,8px);padding:6px 8px;font:inherit;background:var(--bg,#fff);color:var(--text,#14210f)}',
    '.editor .row{display:flex;gap:8px;align-items:center;justify-content:space-between}',
    '.editor .buttons{display:flex;gap:6px;justify-content:flex-end}',
    '.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--text,#14210f);color:var(--bg,#f4ffd1);padding:8px 14px;border-radius:999px;font:500 12px/1 var(--font-ui,ui-sans-serif,system-ui,sans-serif);opacity:0;transition:opacity var(--dur-panel,.18s) var(--ease,ease-out);pointer-events:none;z-index:20}',
    '.toast.on{opacity:1}',
    '@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}',
  ].join('\n');
  root.appendChild(style);

  function mk(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  var box = mk('div', 'box');
  var boxLabel = mk('span');
  box.appendChild(boxLabel);
  root.appendChild(box);
  var flash = mk('div', 'flash');
  root.appendChild(flash);

  var dock = mk('div', 'dock');
  var pickBtn = mk('button', 'primary', 'Anotar');
  pickBtn.title = 'Marcar un elemento de la UI (Alt+Shift+A)';
  var listBtn = mk('button', '', 'Anotaciones');
  dock.appendChild(pickBtn);
  dock.appendChild(listBtn);
  root.appendChild(dock);

  var panel = mk('section', 'panel');
  var head = mk('header');
  var headTitle = mk('span', '', 'Anotaciones de UI');
  var closeBtn = mk('button', '', 'Cerrar');
  head.appendChild(headTitle);
  head.appendChild(closeBtn);
  panel.appendChild(head);
  var list = mk('div', 'list');
  panel.appendChild(list);
  var foot = mk('footer');
  var mdBtn = mk('button', '', 'Exportar MD');
  var jsonBtn = mk('button', '', 'Exportar JSON');
  var copyBtn = mk('button', '', 'Copiar MD');
  var clearBtn = mk('button', 'danger', 'Limpiar');
  foot.appendChild(mdBtn);
  foot.appendChild(jsonBtn);
  foot.appendChild(copyBtn);
  foot.appendChild(clearBtn);
  panel.appendChild(foot);
  root.appendChild(panel);

  var editor = mk('div', 'editor');
  var edTitle = mk('h3', '', 'Nueva anotación');
  var edTarget = mk('div', 'target');
  var edText = mk('textarea');
  edText.placeholder = 'Qué está mal o qué habría que cambiar…';
  var edRow = mk('div', 'row');
  var edKind = mk('select');
  [['bug', 'Bug'], ['mejora', 'Mejora'], ['diseño', 'Diseño'], ['otro', 'Otro']].forEach(function (pair) {
    var opt = mk('option', '', pair[1]);
    opt.value = pair[0];
    edKind.appendChild(opt);
  });
  var edHint = mk('span', '', 'Guardá con Ctrl+Enter');
  edHint.style.color = 'var(--text-muted, #6b7264)';
  edHint.style.fontSize = '10px';
  edRow.appendChild(edKind);
  edRow.appendChild(edHint);
  var edButtons = mk('div', 'buttons');
  var edCancel = mk('button', '', 'Cancelar');
  var edSave = mk('button', 'primary', 'Guardar');
  edButtons.appendChild(edCancel);
  edButtons.appendChild(edSave);
  editor.appendChild(edTitle);
  editor.appendChild(edTarget);
  editor.appendChild(edText);
  editor.appendChild(edRow);
  editor.appendChild(edButtons);
  root.appendChild(editor);

  var toast = mk('div', 'toast');
  root.appendChild(toast);
  var toastTimer = 0;
  function say(msg) {
    toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('on'); }, 1600);
  }

  var annotations = load();
  var picking = false;
  var pending = null;
  var hovered = null;

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(annotations)); } catch (e) {}
  }
  function saveToDisk(done) {
    try {
      if (typeof fetch !== 'function') { if (done) done(null); return; }
      fetch('/__wefaber-annotate/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ annotations: annotations }),
      }).then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok) throw new Error(body && body.error ? body.error : 'save failed');
          return body;
        });
      }).then(function (body) {
        if (done) done(body);
      }, function () {
        if (done) done(null);
      });
    } catch (e) { if (done) done(null); }
  }

  function esc(value) {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }
  function selectorFor(el) {
    if (el.id) return '#' + esc(el.id);
    var parts = [];
    var cur = el;
    var depth = 0;
    while (cur && cur.nodeType === 1 && cur !== document.body && depth < 6) {
      var tag = cur.tagName.toLowerCase();
      if (cur.id) { parts.unshift('#' + esc(cur.id)); break; }
      var parent = cur.parentElement;
      if (!parent) { parts.unshift(tag); break; }
      var siblings = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === cur.tagName; });
      var index = siblings.indexOf(cur) + 1;
      parts.unshift(siblings.length > 1 ? tag + ':nth-of-type(' + index + ')' : tag);
      cur = parent;
      depth++;
    }
    return parts.join(' > ');
  }
  function textOf(el) {
    var raw = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw && el.value) raw = String(el.value);
    if (!raw) raw = el.getAttribute('placeholder') || '';
    if (!raw) raw = el.getAttribute('aria-label') || '';
    if (!raw) raw = el.getAttribute('title') || '';
    return raw.slice(0, 120);
  }
  function describe(el) {
    var rect = el.getBoundingClientRect();
    var classes = el.classList ? Array.prototype.slice.call(el.classList).slice(0, 6) : [];
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      classes: classes,
      role: el.getAttribute('role') || null,
      ariaLabel: el.getAttribute('aria-label') || null,
      testId: el.getAttribute('data-testid') || el.getAttribute('data-test') || null,
      name: el.getAttribute('name') || null,
      text: textOf(el),
      selector: selectorFor(el),
      rect: { x: Math.round(rect.left + window.scrollX), y: Math.round(rect.top + window.scrollY), width: Math.round(rect.width), height: Math.round(rect.height) },
    };
  }
  function labelOf(el) {
    var tag = el.tagName.toLowerCase();
    var base = el.id ? tag + '#' + el.id : tag;
    var txt = textOf(el);
    return txt ? base + ' · "' + txt.slice(0, 48) + '"' : base;
  }
  function pageKey() { return location.pathname + location.search; }

  function isOurs(el) {
    return el === host || (el && el.closest && el.closest('#' + HOST_ID));
  }
  function showBox(el) {
    if (!el) { box.style.display = 'none'; boxLabel.textContent = ''; return; }
    var r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
    boxLabel.textContent = labelOf(el);
  }
  function targetAt(event) {
    var el = document.elementFromPoint(event.clientX, event.clientY);
    if (el && el.shadowRoot) {
      var inner = el.shadowRoot.elementFromPoint(event.clientX, event.clientY);
      if (inner) el = inner;
    }
    return el;
  }

  function setPicking(next) {
    picking = next;
    pickBtn.classList.toggle('pill-on', picking);
    pickBtn.textContent = picking ? 'Seleccioná un elemento…' : 'Anotar';
    document.documentElement.style.cursor = picking ? 'crosshair' : '';
    if (!picking) showBox(null);
  }
  function onMove(event) {
    if (!picking) return;
    var el = targetAt(event);
    if (!el || isOurs(el)) return;
    hovered = el;
    showBox(el);
  }
  function onClick(event) {
    if (!picking) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    var el = targetAt(event);
    if (!el || isOurs(el)) return;
    openEditor(el);
  }
  function onKey(event) {
    if (event.altKey && event.shiftKey && (event.key === 'A' || event.key === 'a')) {
      event.preventDefault();
      setPicking(!picking);
      return;
    }
    if (event.key === 'Escape') {
      if (editor.classList.contains('open')) { closeEditor(); return; }
      if (picking) { setPicking(false); return; }
      if (panel.classList.contains('open')) panel.classList.remove('open');
    }
  }
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);

  function openEditor(el) {
    pending = el;
    setPicking(false);
    edText.value = '';
    edKind.value = 'bug';
    edTitle.textContent = 'Nueva anotación';
    var info = describe(el);
    edTarget.textContent = '<' + info.tag + (info.id ? '#' + info.id : '') + '> · ' + info.selector + (info.text ? ' · "' + info.text.slice(0, 60) + '"' : '');
    editor.classList.add('open');
    setTimeout(function () { edText.focus(); }, 30);
    showBox(null);
  }
  function closeEditor() {
    pending = null;
    editor.classList.remove('open');
  }
  edCancel.addEventListener('click', closeEditor);
  edSave.addEventListener('click', function () {
    if (!pending) return;
    var info = describe(pending);
    annotations.push({
      id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + '-' + Math.floor(Math.random() * 1e6),
      page: pageKey(),
      url: location.href,
      title: document.title,
      kind: edKind.value,
      note: edText.value.trim(),
      element: info,
      createdAt: new Date().toISOString(),
    });
    persist();
    closeEditor();
    render();
    panel.classList.add('open');
    say('Anotación guardada');
    saveToDisk(function (body) {
      if (body && body.file) say('Guardada en ' + body.file);
      else say('Guardada local (sin archivo en fixes/annotations)');
    });
  });
  edText.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); edSave.click(); }
  });

  pickBtn.addEventListener('click', function () { setPicking(!picking); });
  listBtn.addEventListener('click', function () { panel.classList.toggle('open'); render(); });
  closeBtn.addEventListener('click', function () { panel.classList.remove('open'); });

  function render() {
    listBtn.textContent = annotations.length ? 'Anotaciones (' + annotations.length + ')' : 'Anotaciones';
    list.textContent = '';
    if (!annotations.length) {
      list.appendChild(mk('div', 'empty', 'Todavía no hay anotaciones. Tocá "Anotar" y marcá un elemento.'));
      return;
    }
    annotations.forEach(function (item, index) {
      var card = mk('div', 'item');
      var top = mk('div', 'top');
      var kind = mk('span', 'kind', item.kind || 'bug');
      var label = mk('span', 'label', '#' + (index + 1) + ' ' + (item.element ? '<' + item.element.tag + '>' : 'elemento'));
      top.appendChild(kind);
      top.appendChild(label);
      card.appendChild(top);
      card.appendChild(mk('div', 'meta', item.page + (item.element ? ' · ' + item.element.selector : '')));
      if (item.note) card.appendChild(mk('div', 'note', item.note));
      var actions = mk('div', 'actions');
      var go = mk('button', '', 'Ir');
      go.addEventListener('click', function () {
        if (!item.element) return;
        var target = null;
        try { target = document.querySelector(item.element.selector); } catch (e) {}
        if (!target) { say('Elemento no encontrado en esta página'); return; }
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        var r = target.getBoundingClientRect();
        flash.style.display = 'block';
        flash.style.left = (r.left - 4) + 'px';
        flash.style.top = (r.top - 4) + 'px';
        flash.style.width = (r.width + 8) + 'px';
        flash.style.height = (r.height + 8) + 'px';
        setTimeout(function () { flash.style.display = 'none'; }, 1300);
      });
      var del = mk('button', 'danger', 'Eliminar');
      del.addEventListener('click', function () {
        annotations.splice(index, 1);
        persist();
        render();
        saveToDisk();
      });
      actions.appendChild(go);
      actions.appendChild(del);
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  function md() {
    var lines = [];
    var groups = {};
    var order = [];
    annotations.forEach(function (a) {
      if (!groups[a.page]) { groups[a.page] = []; order.push(a.page); }
      groups[a.page].push(a);
    });
    lines.push('# Anotaciones de UI — ' + (document.title || location.host));
    lines.push('');
    lines.push('Exportado: ' + new Date().toISOString() + ' · ' + annotations.length + ' anotaciones');
    lines.push('');
    var n = 0;
    order.forEach(function (page) {
      lines.push('## ' + page + ' (' + groups[page].length + ')');
      lines.push('');
      groups[page].forEach(function (a) {
        n++;
        var el = a.element || {};
        lines.push(n + '. **[' + (a.kind || 'bug') + ']** <' + (el.tag || '?') + '>' + (el.selector ? ' · ' + el.selector : ''));
        if (el.text) lines.push('   - Texto: "' + el.text.replace(/"/g, '\\"') + '"');
        if (a.note) lines.push('   - Nota: ' + a.note.replace(/\n/g, '\n     '));
        lines.push('   - URL: ' + a.url);
      });
      lines.push('');
    });
    return lines.join('\n');
  }
  function json() {
    return JSON.stringify({
      host: location.host,
      title: document.title,
      exportedAt: new Date().toISOString(),
      annotations: annotations,
    }, null, 2);
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime });
    var href = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = href;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(href); }, 500);
  }
  function stamp() { return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'); }
  mdBtn.addEventListener('click', function () { download('anotaciones-' + stamp() + '.md', md(), 'text/markdown'); say('Markdown exportado'); });
  jsonBtn.addEventListener('click', function () { download('anotaciones-' + stamp() + '.json', json(), 'application/json'); say('JSON exportado'); });
  copyBtn.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md()).then(function () { say('Markdown copiado'); }, function () { say('No se pudo copiar'); });
    } else { say('No se pudo copiar'); }
  });
  clearBtn.addEventListener('click', function () {
    if (!annotations.length) return;
    if (window.confirm('¿Borrar las ' + annotations.length + ' anotaciones?')) {
      annotations = [];
      persist();
      render();
      saveToDisk();
      say('Anotaciones borradas');
    }
  });

  render();
})();
`

function packageSlug(projectDir: string): string {
  let name = ''
  try {
    const raw = readFileSync(join(projectDir, 'package.json'), 'utf8')
    const pkg = JSON.parse(raw) as { name?: unknown }
    if (typeof pkg.name === 'string') name = pkg.name
  } catch {
    // sin package.json legible: el hash del path alcanza
  }
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}
function projectSlug(projectDir: string): string {
  const slug = packageSlug(projectDir)
  if (slug) return slug
  const folder = basename(projectDir)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return folder || 'proyecto'
}
function storageKeyFor(projectDir: string): string {
  const normalized = projectDir
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase()
  const hash = createHash('sha256')
    .update(normalized)
    .digest('hex')
    .slice(0, 10)
  const slug = packageSlug(projectDir)
  return `wefaber:annotate:v2:${slug ? slug + ':' : ''}${hash}`
}
function readBody(req: import('node:http').IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let failed = false
    req.on('data', (chunk: Buffer) => {
      if (failed) return
      size += chunk.length
      if (size > 2_000_000) {
        failed = true
        reject(new Error('payload too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!failed) resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', (error) => {
      if (!failed) reject(error)
    })
  })
}
function saveAnnotations(
  projectDir: string,
  raw: string,
): { file: string; count: number } {
  const body = JSON.parse(raw) as { annotations?: unknown }
  if (!Array.isArray(body.annotations))
    throw new Error('annotations must be an array')
  const slug = projectSlug(projectDir)
  const outDir = join(projectDir, 'fixes', 'annotations')
  mkdirSync(outDir, { recursive: true })
  const rel = `fixes/annotations/${slug}.json`
  const payload = {
    project: slug,
    savedAt: new Date().toISOString(),
    annotations: body.annotations,
  }
  writeFileSync(join(projectDir, rel), `${JSON.stringify(payload, null, 2)}\n`)
  return { file: rel, count: body.annotations.length }
}

function clientFor(storageKey: string): string {
  return CLIENT.replace('__WF_ANNOTATE_STORAGE_KEY__', () => storageKey)
}
export function annotate(options: AnnotateOptions = {}): Plugin {
  const enabled = options.enabled !== false
  return {
    name: 'wefaber:annotate',
    apply: 'serve',
    configureServer(server) {
      if (!enabled) return
      const configFile = server.config.configFile
      const projectDir = configFile ? dirname(configFile) : server.config.root
      const storageKey = storageKeyFor(projectDir)
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        if (req.method === 'POST' && url === SAVE_ROUTE) {
          readBody(req)
            .then((raw) => {
              const saved = saveAnnotations(projectDir, raw)
              res.statusCode = 200
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ ok: true, ...saved }))
            })
            .catch((error) => {
              res.statusCode = 400
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(
                JSON.stringify({
                  ok: false,
                  error: error instanceof Error ? error.message : String(error),
                }),
              )
            })
          return
        }
        if (url !== ROUTE) return next()
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(clientFor(storageKey))
      })
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!enabled) return html
        if (html.includes(ROUTE)) return html
        if (html.includes('</body>'))
          return html.replace('</body>', `${TAG}\n</body>`)
        return html + TAG
      },
    },
  }
}

export default annotate
