/**
 * Entrada "Streamline" en el menú de usuario de Twitch.
 *
 * Twitch pinta ese menú en un portal fuera del botón, así que no se puede
 * inyectar hasta que está abierto. Se engancha el clic del botón, se espera a
 * que aparezca la capa y se inserta un `menuitem` con los tokens nativos.
 * El FAB queda como respaldo: solo se oculta cuando esta entrada ya existe.
 */
import { log } from '../core/log.js';
import { select } from '../core/selectors.js';
import { isTwitchPage } from '../core/twitch.js';
import { BRAND_NAME, BRAND_SVG } from '../core/brand.js';

const ITEM_ATTR = 'data-twpp-menu-entry';
const STYLE_ID = 'twpp-menu-style';
const POLL_MS = 120;
const POLL_MAX_MS = 1500;
const USER_ROUTES = /\/(settings|subscriptions|wallet|drops|inventory|friends|messages|turbo|prime)(\/|$)/i;

let callbacks = { onOpen: null, onAvailability: null };
let toggle = null;
let pollTimer = null;
let pollUntil = 0;
let available = false;
let failed = false;
let sawMenu = false;

function visible(el) {
  if (!el || !el.isConnected) return false;
  try {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  } catch {
    return false;
  }
}

/** El menú que declara el propio botón con `aria-controls`, si existe. */
function controlledMenu() {
  const id = toggle?.getAttribute?.('aria-controls');
  if (!id) return null;
  const el = document.getElementById(id);
  if (!el || el === toggle || el.contains(toggle) || !visible(el)) return null;
  return el;
}

/** ¿Es el desplegable del usuario y no un menú contextual cualquiera? */
function looksLikeUserMenu(el) {
  if (el.matches?.('[data-test-selector*="user-menu"]')) return true;
  if (el.querySelector?.('[data-test-selector*="user-menu"]')) return true;
  return [...el.querySelectorAll('a[href]')].some((a) => USER_ROUTES.test(a.getAttribute('href') || ''));
}

/** El menú cuelga del botón: un menú contextual lejos no es el nuestro. */
function nearToggle(el) {
  if (!toggle || typeof toggle.getBoundingClientRect !== 'function') return false;
  try {
    const t = toggle.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const dx = Math.max(0, t.left - r.right, r.left - t.right);
    const dy = Math.max(0, t.top - r.bottom, r.top - t.bottom);
    return Math.hypot(dx, dy) <= 120;
  } catch {
    return false;
  }
}

/** La capa principal del menú de usuario, por delante de cualquier submenú. */
function knownUserMenu() {
  for (const el of document.querySelectorAll('[data-test-selector="user-menu-dropdown__main-menu"]')) {
    if (el === toggle || el.contains(toggle) || !visible(el)) continue;
    if (!el.querySelector('[role="menuitem"], a[href], button')) continue;
    return el;
  }
  return null;
}

/** El portal del menú: role=menu o los atributos que usa Twitch. */
function findMenu() {
  const controlled = controlledMenu();
  if (controlled) return controlled;

  // Si el usuario abre "Idioma" u otro submenú, el genérico podría inyectar
  // Streamline dentro de él. La capa principal manda mientras siga abierta.
  const known = knownUserMenu();
  if (known) return known;

  const candidates = new Set();
  for (const selector of [
    '[role="menu"]',
    '[data-a-target="dropdown-menu"]',
    '[data-a-target="dropdown-main"]',
    '[data-test-selector="user-menu__dropdown"]',
    '[data-test-selector*="user-menu"]',
  ]) {
    for (const el of document.querySelectorAll(selector)) {
      // El toggle y sus ancestros no son el menú: inyectar ahí dejaría la
      // entrada pegada a la barra superior todo el rato.
      if (el === toggle || el.contains(toggle)) continue;
      if (!visible(el)) continue;
      if (!el.querySelector('[role="menuitem"], a[href], button')) continue;
      if (!looksLikeUserMenu(el) && !nearToggle(el)) continue;
      candidates.add(el);
    }
  }

  // El menú más pequeño es el que contiene los items, no el contenedor de la
  // capa completa. Si se inyectara en el grande, la entrada aparecería fuera
  // del recuadro.
  return [...candidates].sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.width * ra.height - rb.width * rb.height;
  })[0] || null;
}

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .twpp-menu-item {
      display: flex; align-items: center; gap: 8px;
      width: 100%; margin: 0 0 2px; padding: 6px 10px;
      border: 0; border-radius: var(--border-radius-medium, 4px);
      background: transparent; color: var(--color-text-base, #efeff1);
      font: inherit; font-size: 13px; line-height: 1.4; text-align: left;
      cursor: pointer;
    }
    .twpp-menu-item:hover,
    .twpp-menu-item:focus-visible {
      background: var(--color-background-interactable-hover, rgba(83, 83, 95, 0.38));
      outline: none;
    }
    .twpp-menu-mark {
      display: inline-flex; align-items: center; justify-content: center;
      width: 20px; height: 20px; border-radius: 4px;
      background: var(--color-background-button-primary-default, #9147ff);
      color: #fff;
    }
    .twpp-menu-mark svg { width: 14px; height: 14px; display: block; }
  `;
  (document.head || document.documentElement).appendChild(style);
}

function setAvailable(value) {
  if (available === value) return;
  available = value;
  callbacks.onAvailability?.(value);
}

/** Un botón que abre un menú, no el perfil de la fixture ni un icono suelto. */
function isMenuToggle(el) {
  return !!el && (el.hasAttribute('aria-haspopup') || el.hasAttribute('aria-expanded'));
}

function closeMenu() {
  // Se pulsa el propio botón en vez de lanzar un Escape sintético: el panel
  // escucha Escape en `document` y se cerraría a sí mismo justo después de
  // abrirse. El clic sobre el toggle es lo que usa Twitch para cerrar la capa.
  if (toggle?.isConnected) toggle.click();
}

function inject(menu) {
  if (menu.querySelector(`[${ITEM_ATTR}]`)) {
    setAvailable(true);
    return true;
  }

  ensureStyle();
  const item = document.createElement('button');
  item.type = 'button';
  item.className = 'twpp-menu-item';
  item.setAttribute(ITEM_ATTR, '');
  item.setAttribute('role', 'menuitem');
  item.innerHTML = `<span class="twpp-menu-mark" aria-hidden="true">${BRAND_SVG}</span><span>${BRAND_NAME}</span>`;
  item.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    callbacks.onOpen?.();
  });

  // Se inserta al principio de la capa del menú, no antes del primer botón:
  // en Twitch ese botón vive anidado varias capas dentro y `insertBefore`
  // exige que la referencia sea hija directa.
  try {
    menu.insertBefore(item, menu.firstChild);
  } catch {
    // El menú pudo desmontarse entre la búsqueda y la inserción: se reintenta
    // en el siguiente sondeo.
    return false;
  }
  log(`entrada ${BRAND_NAME} montada en el menú de usuario`);
  setAvailable(true);
  return true;
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
  pollUntil = 0;
  sawMenu = false;
}

function tryInject() {
  const menu = findMenu();
  if (menu) sawMenu = true;
  if (menu && inject(menu)) {
    failed = false;
    stopPolling();
    return;
  }
  if (Date.now() > pollUntil) {
    // `stopPolling()` limpia `sawMenu`, así que se decide antes de llamarlo.
    // El aria-expanded cubre el caso de que Twitch cambie el menú y no
    // reconozcamos su capa: si dice que está abierto y no inyectamos, el FAB
    // debe volver para no dejar al usuario sin acceso.
    const abrio = toggle?.getAttribute?.('aria-expanded') === 'true';
    const aparecio = sawMenu;
    stopPolling();
    if (aparecio || abrio) {
      failed = true;
      setAvailable(false);
    }
  }
}

function startPolling() {
  pollUntil = Date.now() + POLL_MAX_MS;
  sawMenu = false;
  tryInject();
  if (!pollTimer) pollTimer = setInterval(tryInject, POLL_MS);
}

function onToggleClick() {
  // El clic puede abrir o cerrar. Se sondea igual: si era cierre, no aparece
  // ningún menú y `tryInject` no marca la entrada como rota.
  startPolling();
}

function bind(next) {
  if (!next || next === toggle) {
    if (!next && toggle) {
      toggle.removeEventListener('click', onToggleClick, true);
      toggle = null;
    }
    return;
  }
  if (toggle) toggle.removeEventListener('click', onToggleClick, true);
  toggle = next;
  toggle.addEventListener('click', onToggleClick, true);
}

/** Engancha el botón actual y, si el menú ya está abierto, lo rellena. */
export function ensureUserMenuEntry() {
  if (!isTwitchPage()) return false;
  // Sin `track`: este chequeo corre cada pocos segundos y no debe competir con
  // la salud real de los selectores de las features.
  bind(select('userMenu', document, { track: false }));
  if (toggle && !toggle.isConnected) bind(null);
  if (!toggle) {
    failed = false;
    if (available) setAvailable(false);
    return false;
  }
  // Con un botón que abre menú, la entrada es la vía principal: el FAB no debe
  // esperar a que el menú se abra una vez para desaparecer. Si el botón no
  // declara menú (la fixture, un icono suelto), el FAB sigue siendo el acceso.
  if (!failed && !available && isMenuToggle(toggle)) setAvailable(true);
  if (findMenu()) tryInject();
  return available;
}

export function attachUserMenu(options = {}) {
  callbacks = {
    onOpen: typeof options.onOpen === 'function' ? options.onOpen : null,
    onAvailability: typeof options.onAvailability === 'function' ? options.onAvailability : null,
  };
  ensureUserMenuEntry();
}

/** Solo para tests: desengancha el botón y olvida el estado. */
export function detachUserMenu() {
  stopPolling();
  if (toggle) toggle.removeEventListener('click', onToggleClick, true);
  toggle = null;
  available = false;
  failed = false;
}
