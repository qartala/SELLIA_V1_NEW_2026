import { Router, Request, Response } from 'express';

const router = Router();

// Served at GET /widget.js
// Embedded in any website via:
//   <script>
//     window.SelliaFormId = "42";
//     var d = document.createElement('script');
//     d.async = true;
//     d.src = 'https://app.misellia.com/widget.js';
//     document.head.appendChild(d);
//   </script>

const WIDGET_JS = `
(function () {
  'use strict';

  var formId = window.SelliaFormId;
  if (!formId) return;
  if (document.getElementById('sellia-widget-root')) return;

  // Resolve API base from script tag src
  var scriptTags = document.querySelectorAll('script[src*="widget.js"]');
  var scriptSrc = scriptTags.length > 0
    ? scriptTags[scriptTags.length - 1].src
    : window.location.origin + '/widget.js';
  var apiBase = scriptSrc.replace(/\\/widget\\.js.*$/, '');

  // ─── CSS ─────────────────────────────────────────────────────────────────
  var CSS = [
    '#sellia-widget-root *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;margin:0;padding:0}',

    '#sellia-fab{position:fixed;bottom:24px;right:24px;z-index:2147483646;width:56px;height:56px;border-radius:50%;',
    'background:#4f46e5;border:none;cursor:pointer;box-shadow:0 4px 20px rgba(79,70,229,.45);',
    'display:flex;align-items:center;justify-content:center;transition:transform .2s,box-shadow .2s;color:#fff}',
    '#sellia-fab:hover{transform:scale(1.08);box-shadow:0 6px 28px rgba(79,70,229,.6)}',
    '#sellia-fab svg{pointer-events:none}',

    '#sellia-overlay{position:fixed;inset:0;z-index:2147483644;background:rgba(0,0,0,.35);',
    'opacity:0;transition:opacity .25s;pointer-events:none}',
    '#sellia-overlay.s-open{opacity:1;pointer-events:all}',

    '#sellia-modal{position:fixed;bottom:92px;right:24px;z-index:2147483647;width:360px;',
    'max-width:calc(100vw - 48px);background:#fff;border-radius:16px;',
    'box-shadow:0 20px 60px rgba(0,0,0,.18);',
    'transform:translateY(16px) scale(.97);opacity:0;transition:transform .28s cubic-bezier(.34,1.56,.64,1),opacity .2s;',
    'pointer-events:none;overflow:hidden}',
    '#sellia-modal.s-open{transform:translateY(0) scale(1);opacity:1;pointer-events:all}',

    '#s-header{background:#4f46e5;padding:16px 18px;color:#fff;display:flex;align-items:flex-start;justify-content:space-between;gap:10px}',
    '#s-title{font-weight:700;font-size:15px;line-height:1.3}',
    '#s-subtitle{font-size:12px;opacity:.8;margin-top:3px;line-height:1.4}',
    '#s-close{background:none;border:none;color:#fff;cursor:pointer;padding:2px 4px;border-radius:6px;opacity:.75;font-size:18px;line-height:1;flex-shrink:0}',
    '#s-close:hover{opacity:1}',

    '#s-body{padding:18px 18px 14px}',
    '.s-field{margin-bottom:13px}',
    '.s-label{display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:5px}',
    '.s-input{width:100%;padding:9px 11px;border:1.5px solid #e5e7eb;border-radius:8px;font-size:14px;color:#111827;outline:none;transition:border-color .15s;background:#fff}',
    '.s-input:focus{border-color:#4f46e5;box-shadow:0 0 0 3px rgba(79,70,229,.1)}',
    '.s-textarea{resize:vertical;min-height:72px}',
    '#s-submit{width:100%;padding:11px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;transition:background .15s;margin-top:2px}',
    '#s-submit:hover{background:#4338ca}',
    '#s-submit:disabled{opacity:.6;cursor:not-allowed}',
    '#s-err{color:#ef4444;font-size:12px;margin-top:8px;display:none}',

    '#s-success{padding:32px 20px;text-align:center;display:none}',
    '#s-ok-icon{font-size:42px;margin-bottom:10px}',
    '#s-ok-title{font-weight:700;font-size:16px;color:#111827;margin-bottom:6px}',
    '#s-ok-msg{font-size:13px;color:#6b7280}',

    '#s-powered{padding:8px 18px 14px;text-align:center;font-size:11px;color:#9ca3af}',
    '#s-powered a{color:#9ca3af;text-decoration:none}',
    '#s-powered a:hover{color:#4f46e5}',

    '@media(max-width:480px){',
    '#sellia-modal{right:10px;left:10px;width:auto;max-width:none;bottom:78px}',
    '#sellia-fab{right:14px;bottom:14px}}',
  ].join('');

  // ─── helpers ──────────────────────────────────────────────────────────────
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'className') e.className = attrs[k];
      else if (k === 'type') e.type = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    if (typeof children === 'string') e.innerHTML = children;
    return e;
  }

  // ─── render ───────────────────────────────────────────────────────────────
  function render(cfg) {
    var fields = cfg.fields || {};
    var headline = esc(cfg.headline || cfg.name || '¿En qué podemos ayudarte?');
    var subtitle = esc(cfg.description || 'Rellena el formulario y te contactamos en seguida.');

    // Style injection
    var style = document.createElement('style');
    style.id = 'sellia-widget-css';
    style.textContent = CSS;
    document.head.appendChild(style);

    var root = document.createElement('div');
    root.id = 'sellia-widget-root';

    // Overlay
    var overlay = el('div', { id: 'sellia-overlay' });

    // Modal
    var modal = document.createElement('div');
    modal.id = 'sellia-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    // Header
    var header = el('div', { id: 's-header' });
    var headerText = el('div', {});
    var titleEl = el('div', { id: 's-title' }, headline);
    var subtitleEl = el('div', { id: 's-subtitle' }, subtitle);
    headerText.appendChild(titleEl);
    headerText.appendChild(subtitleEl);
    var closeBtn = el('button', { id: 's-close', type: 'button', 'aria-label': 'Cerrar' }, '&#10005;');
    header.appendChild(headerText);
    header.appendChild(closeBtn);

    // Form body
    var formEl = document.createElement('form');
    formEl.id = 's-body';
    formEl.setAttribute('novalidate', '');

    function addField(labelText, inputTag, inputAttrs) {
      var wrap = el('div', { className: 's-field' });
      var lbl = el('label', { className: 's-label' }, labelText);
      var inp = el(inputTag, Object.assign({ className: inputTag === 'textarea' ? 's-input s-textarea' : 's-input' }, inputAttrs));
      wrap.appendChild(lbl);
      wrap.appendChild(inp);
      formEl.appendChild(wrap);
    }

    addField('Nombre *', 'input', { type: 'text', name: 'name', placeholder: 'Tu nombre completo', autocomplete: 'name' });
    if (fields.email)   addField('Correo electrónico', 'input',    { type: 'email', name: 'email',   placeholder: 'correo@ejemplo.com', autocomplete: 'email' });
    if (fields.phone)   addField('Teléfono',           'input',    { type: 'tel',   name: 'phone',   placeholder: '+56 9 XXXX XXXX',   autocomplete: 'tel' });
    if (fields.company) addField('Empresa',             'input',    { type: 'text',  name: 'company', placeholder: 'Nombre de tu empresa' });
    if (fields.message) addField('Mensaje',             'textarea', { name: 'message', placeholder: '¿En qué podemos ayudarte?' });

    var submitBtn = el('button', { id: 's-submit', type: 'submit' }, 'Enviar mensaje');
    var errEl = el('p', { id: 's-err' });
    formEl.appendChild(submitBtn);
    formEl.appendChild(errEl);

    // Success state
    var successEl = el('div', { id: 's-success' },
      '<div id="s-ok-icon">✅</div>' +
      '<p id="s-ok-title">¡Recibido!</p>' +
      '<p id="s-ok-msg">Nos pondremos en contacto contigo muy pronto.</p>'
    );

    // Powered by
    var powered = el('div', { id: 's-powered' },
      'Powered by <a href="https://sellia.io" target="_blank" rel="noopener noreferrer">Sellia</a>'
    );

    modal.appendChild(header);
    modal.appendChild(formEl);
    modal.appendChild(successEl);
    modal.appendChild(powered);

    // FAB button
    var fab = el('button', { id: 'sellia-fab', type: 'button', 'aria-label': 'Contactar' },
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' +
      '</svg>'
    );

    root.appendChild(overlay);
    root.appendChild(modal);
    root.appendChild(fab);
    document.body.appendChild(root);

    // ─── event wiring ─────────────────────────────────────────────────────
    var isOpen = false;

    function openModal() {
      isOpen = true;
      modal.classList.add('s-open');
      overlay.classList.add('s-open');
      var first = formEl.querySelector('input,textarea');
      if (first) setTimeout(function () { first.focus(); }, 260);
    }
    function closeModal() {
      isOpen = false;
      modal.classList.remove('s-open');
      overlay.classList.remove('s-open');
    }

    fab.addEventListener('click', function () { isOpen ? closeModal() : openModal(); });
    closeBtn.addEventListener('click', closeModal);
    overlay.addEventListener('click', closeModal);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen) closeModal(); });

    formEl.addEventListener('submit', function (e) {
      e.preventDefault();
      var nameVal = (formEl.querySelector('[name="name"]') || {}).value || '';
      if (!nameVal.trim()) {
        errEl.style.display = 'block';
        errEl.textContent = 'El nombre es obligatorio.';
        return;
      }
      errEl.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Enviando…';

      var body = { name: nameVal.trim() };
      ['email', 'phone', 'company', 'message'].forEach(function (f) {
        var inp = formEl.querySelector('[name="' + f + '"]');
        if (inp && inp.value.trim()) body[f] = inp.value.trim();
      });

      fetch(apiBase + '/api/lead-capture/submit/' + formId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data.error) throw new Error(data.error);
          formEl.style.display = 'none';
          successEl.style.display = 'block';
          if (data.redirect_url) {
            setTimeout(function () { window.location.href = data.redirect_url; }, 2200);
          } else {
            setTimeout(closeModal, 4500);
          }
        })
        .catch(function (err) {
          errEl.style.display = 'block';
          errEl.textContent = err.message || 'Error al enviar. Intenta de nuevo.';
          submitBtn.disabled = false;
          submitBtn.textContent = 'Enviar mensaje';
        });
    });
  }

  // ─── init ─────────────────────────────────────────────────────────────────
  function init() {
    if (document.getElementById('sellia-widget-root')) return;
    fetch(apiBase + '/api/lead-capture/form/' + formId)
      .then(function (r) { return r.json(); })
      .then(function (cfg) {
        if (!cfg || cfg.error) { console.warn('[Sellia] Form not found or inactive.'); return; }
        render(cfg);
      })
      .catch(function (e) { console.warn('[Sellia] Widget init error:', e.message); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
`.trim();

// GET /widget.js
router.get('/', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.send(WIDGET_JS);
});

export default router;
export { WIDGET_JS };
