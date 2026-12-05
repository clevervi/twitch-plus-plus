/** Buscador dentro del chat: filtra, cuenta y permite saltar entre coincidencias. */
import { qs } from '../core/dom.js';
import { defineFeature } from '../core/registry.js';
import { compilarSeguro } from '../core/regex.js';
import { declare, get as storeGet, set as storeSet } from '../core/store.js';
import { chatContainer, chatLines, messageText } from '../core/twitch.js';

declare('chatSearchQuery', 'string', '');

let bar = null;
let matches = [];
let cursor = -1;
/** Mensaje puntual en el contador, que se limpia al siguiente cambio. */
let aviso = '';

function clearMarks() {
  for (const line of document.querySelectorAll('.twpp-chat-hidden, .twpp-chat-dim, .twpp-chat-match, .twpp-chat-current')) {
    line.classList.remove('twpp-chat-hidden', 'twpp-chat-dim', 'twpp-chat-match', 'twpp-chat-current');
  }
  matches = [];
  cursor = -1;
  updateCounter();
}

function updateCounter() {
  if (!bar) return;
  const counter = qs('.twpp-search-count', bar);
  if (!counter) return;
  if (aviso) {
    counter.textContent = aviso;
    return;
  }
  const total = matches.length;
  counter.textContent = total ? `${cursor + 1}/${total}` : '';
}

function avisar(texto) {
  aviso = texto;
  updateCounter();
}

function jump(step) {
  if (!matches.length) return;
  cursor = (cursor + step + matches.length) % matches.length;
  for (const line of matches) line.classList.remove('twpp-chat-current');
  const target = matches[cursor];
  target.classList.add('twpp-chat-current');
  target.scrollIntoView({ block: 'center' });
  updateCounter();
}

export function buildMatcher(query) {
  const texto = query.toLowerCase();
  if (!storeGet('chatSearchRegex')) return { texto, regex: null, rechazado: '' };
  const { regex, rechazado } = compilarSeguro(query);
  return { texto, regex, rechazado };
}

function apply({ keepCursor = false } = {}) {
  const input = qs('.twpp-search-input', bar);
  if (!input) return;
  const raw = input.value.trim();
  const prevCursor = cursor;
  aviso = '';
  clearMarks();
  if (!raw) return;

  const container = chatContainer();
  if (!container) return;

  const mode = storeGet('chatSearchMode') === 'dim' ? 'dim' : 'hide';
  const matcher = buildMatcher(raw);
  const lines = chatLines(container);
  if (matcher.rechazado) avisar(`Búsqueda rechazada: ${matcher.rechazado}`);

  for (const line of lines) {
    const texto = messageText(line);
    const hit = matcher.regex ? matcher.regex.test(texto) : texto.toLowerCase().includes(matcher.texto);
    if (!hit) {
      line.classList.add(mode === 'dim' ? 'twpp-chat-dim' : 'twpp-chat-hidden');
      continue;
    }
    line.classList.add('twpp-chat-match');
    matches.push(line);
  }
  updateCounter();
  if (matches.length) {
    if (keepCursor && prevCursor >= 0 && prevCursor < matches.length) {
      cursor = prevCursor;
      matches[cursor].classList.add('twpp-chat-current');
      updateCounter();
    } else {
      // `clearMarks()` deja el cursor en -1. `jump(0)` hacía la vuelta
      // completa y seleccionaba la última coincidencia; desde -1 el primer
      // salto útil es hacia delante.
      jump(1);
    }
  }
}

function ensureUI() {
  if (bar && bar.isConnected) return bar;
  const container = chatContainer();
  const parent = container?.parentElement;
  if (!parent) return null;

  const node = document.createElement('div');
  node.className = 'twpp-search';
  node.innerHTML =
    '<input class="twpp-search-input" type="text" placeholder="Buscar en el chat…" spellcheck="false" autocomplete="off">' +
    '<span class="twpp-search-count"></span>' +
    '<button class="twpp-search-prev" title="Anterior">↑</button>' +
    '<button class="twpp-search-next" title="Siguiente">↓</button>' +
    '<button class="twpp-search-clear" title="Limpiar">✕</button>';

  parent.insertBefore(node, parent.firstChild);

  const input = qs('.twpp-search-input', node);
  input.value = storeGet('chatSearchQuery') || '';
  input.addEventListener('input', () => {
    storeSet('chatSearchQuery', input.value);
    apply();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      input.value = '';
      storeSet('chatSearchQuery', '');
      apply();
      input.blur();
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      jump(event.shiftKey ? -1 : 1);
    }
  });
  qs('.twpp-search-clear', node).addEventListener('click', () => {
    input.value = '';
    storeSet('chatSearchQuery', '');
    apply();
    input.focus();
  });
  qs('.twpp-search-next', node).addEventListener('click', () => jump(1));
  qs('.twpp-search-prev', node).addEventListener('click', () => jump(-1));

  bar = node;
  if (input.value.trim()) apply();
  return bar;
}

function destroy() {
  clearMarks();
  bar?.remove();
  bar = null;
  document.querySelectorAll('.twpp-search').forEach((el) => el.remove());
}

defineFeature({
  id: 'chatSearch',
  label: 'Buscador de chat',
  section: 'chat',
  default: false,
  interval: 1200,
  settings: [
    { key: 'chatSearchMode', label: 'Modo', type: 'select', options: [['hide', 'Ocultar no coincidencias'], ['dim', 'Atenuar']], default: 'hide' },
    { key: 'chatSearchRegex', label: 'Expresión regular', type: 'bool', default: false },
  ],
  css: `
    %SCOPE% .twpp-search {
      display: flex; align-items: center; gap: 6px;
      padding: 6px 8px;
      background: var(--color-background-alt, #18181b);
      border-bottom: 1px solid var(--color-border-base, #1b1b1b);
    }
    %SCOPE% .twpp-search-input {
      flex: 1; min-width: 0; padding: 5px 8px;
      background: var(--color-background-input, #0e0e0e);
      color: var(--color-text-base, #efeff1);
      border: 1px solid var(--color-border-base, #2a2a2d);
      border-radius: 6px; font-size: 12px; outline: none; font-family: inherit;
    }
    %SCOPE% .twpp-search-input::placeholder { color: var(--color-text-alt-2, #adadb8); }
    %SCOPE% .twpp-search-input:focus { border-color: var(--color-border-input-focus, #9147ff); }
    %SCOPE% .twpp-search-count {
      font-size: 11px; color: var(--color-text-alt-2, #adadb8);
      font-variant-numeric: tabular-nums; min-width: 38px; text-align: right;
    }
    %SCOPE% .twpp-search button {
      background: transparent; color: var(--color-text-alt-2, #adadb8);
      border: none; cursor: pointer; padding: 2px 6px; font-size: 12px;
      border-radius: 4px; line-height: 1;
    }
    %SCOPE% .twpp-search button:hover {
      background: var(--color-background-interactable-hover, #1f1f23);
      color: var(--color-text-base, #efeff1);
    }
    %SCOPE% .twpp-chat-hidden { display: none !important; }
    %SCOPE% .twpp-chat-dim { opacity: .2 !important; }
    %SCOPE% .twpp-chat-match {
      background: rgba(0, 212, 170, .12) !important;
      border-left: 2px solid #00d4aa !important;
      padding-left: 4px !important;
    }
    %SCOPE% .twpp-chat-current { box-shadow: inset 2px 0 0 #00d4aa !important; }

    %SCOPE%.tw-root--theme-light .twpp-search {
      background: var(--color-background-alt, #f7f7f8);
      border-bottom-color: var(--color-border-base, #d8d8de);
    }
    %SCOPE%.tw-root--theme-light .twpp-search-input {
      background: var(--color-background-input, #ffffff);
      color: var(--color-text-base, #0e0e10);
      border-color: var(--color-border-base, #d8d8de);
    }
    %SCOPE%.tw-root--theme-light .twpp-search-count { color: var(--color-text-alt-2, #53535f); }
    %SCOPE%.tw-root--theme-light .twpp-search button { color: var(--color-text-alt-2, #53535f); }
    %SCOPE%.tw-root--theme-light .twpp-search button:hover {
      background: var(--color-background-interactable-hover, #e6e6ea);
      color: var(--color-text-base, #0e0e10);
    }
    %SCOPE%.tw-root--theme-light .twpp-chat-match {
      background: rgba(0, 122, 99, .10) !important;
      border-left-color: #007a63 !important;
    }
    %SCOPE%.tw-root--theme-light .twpp-chat-current {
      box-shadow: inset 2px 0 0 #007a63 !important;
    }
  `,
  tick() {
    if (!ensureUI()) return;
    const input = qs('.twpp-search-input', bar);
    if (input && input.value.trim()) apply({ keepCursor: true });
  },
  onDisable: destroy,
  onRoute: destroy,
});
