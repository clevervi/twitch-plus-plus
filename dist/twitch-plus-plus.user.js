// ==UserScript==
// @name         Streamline
// @namespace    https://github.com/clevervi
// @version      2.4.2
// @description  Streamline — panel modular para Twitch: OLED, sidebar, chat, analítica de viewers, auto Channel Points y pausa de chat.
// @author       clevervi
// @license      MIT
// @homepageURL  https://github.com/clevervi/twitch-plus-plus/blob/main/README.md
// @supportURL   https://github.com/clevervi/twitch-plus-plus/issues
// @downloadURL  https://raw.githubusercontent.com/clevervi/twitch-plus-plus/main/dist/twitch-plus-plus.user.js
// @updateURL    https://raw.githubusercontent.com/clevervi/twitch-plus-plus/main/dist/twitch-plus-plus.user.js
// @icon         data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%239147ff'/><path d='M8 9l7 7-7 7M16 9l7 7-7 7' fill='none' stroke='%23fff' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'/></svg>
// @match        https://www.twitch.tv/*
// @match        https://twitch.tv/*
// @match        https://m.twitch.tv/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @grant        GM_info
// @connect      raw.githubusercontent.com
// @connect      gql.twitch.tv
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
'use strict';
/* Twitch++ — bundle generado por scripts/build.mjs. No editar a mano. */

/* ---- src/core/bus.js ---- */
const __m0 = (function () {
/** Bus mínimo de eventos internos (sin dependencias). */
const handlers = new Map();

function on(event, fn) {
  if (!handlers.has(event)) handlers.set(event, new Set());
  handlers.get(event).add(fn);
  return () => off(event, fn);
}

function off(event, fn) {
  handlers.get(event)?.delete(fn);
}

function emit(event, payload) {
  const set = handlers.get(event);
  if (!set) return;
  for (const fn of [...set]) {
    try {
      fn(payload);
    } catch {
      /* un listener roto no puede tumpar al resto */
    }
  }
}
return {
  on: on,
  off: off,
  emit: emit,
};
})();

/* ---- src/core/gm.js ---- */
const __m1 = (function () {
/** Adaptador de las APIs GM_* con fallback a localStorage (así el bundle también arranca fuera de Tampermonkey). */

const has = (name) => typeof globalThis[name] === 'function';
// GM_info es un objeto, no una función: para comprobarlo basta con que exista.
const exists = (name) => globalThis[name] !== undefined && globalThis[name] !== null;

const memory = new Map();
const PREFIX = 'twpp:';

function localGet(key) {
  // La memoria es el fallback cuando localStorage no está disponible o falla.
  // Si hay un valor guardado ahí, tiene prioridad sobre un getItem que devuelva
  // null o que lance.
  if (memory.has(key)) return memory.get(key);

  try {
    if (globalThis.localStorage) return globalThis.localStorage.getItem(PREFIX + key);
  } catch {
    /* caída a memoria */
  }
  return null;
}

function localSet(key, value) {
  let guardado = false;
  try {
    if (globalThis.localStorage) {
      globalThis.localStorage.setItem(PREFIX + key, value);
      guardado = true;
    }
  } catch {
    /* caída a memoria */
  }
  if (guardado) memory.delete(key);
  else memory.set(key, value);
}

function getValue(key, fallback) {
  try {
    if (has('GM_getValue')) {
      const value = globalThis.GM_getValue(key, undefined);
      return value === undefined ? fallback : value;
    }
  } catch {
    /* caída a localStorage */
  }
  const raw = localGet(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function setValue(key, value) {
  try {
    if (has('GM_setValue')) return globalThis.GM_setValue(key, value);
  } catch {
    /* caída a localStorage */
  }
  localSet(key, JSON.stringify(value));
  return value;
}

function deleteValue(key) {
  try {
    if (has('GM_deleteValue')) return globalThis.GM_deleteValue(key);
  } catch {
    /* ignore */
  }
  try {
    globalThis.localStorage && globalThis.localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
  memory.delete(key);
}

function addValueChangeListener(key, fn) {
  try {
    if (has('GM_addValueChangeListener')) {
      return globalThis.GM_addValueChangeListener(key, (name, oldV, newV, remote) => {
        if (!remote) return;
        fn(newV);
      });
    }
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    const handler = (event) => {
      if (event.key === PREFIX + key) {
        try {
          fn(event.newValue ? JSON.parse(event.newValue) : null);
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }
  return () => {};
}

function openInTab(url) {
  if (has('GM_openInTab')) return globalThis.GM_openInTab(url, { active: true });
  globalThis.open(url, '_blank', 'noopener');
  return null;
}

/** GET/POST JSON con timeout. Devuelve `null` en cualquier fallo (sin lanzar). */
function requestJson({ url, method = 'GET', body, timeout = 10000, headers }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    if (!has('GM_xmlhttpRequest')) {
      // El fallback tambien necesita timeout. Sin el, un fetch que no responde
      // dejaba la promesa colgada para siempre y con ella el arranque.
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller && timeout > 0 ? setTimeout(() => controller.abort(), timeout) : null;
      try {
        fetch(url, { method, headers, body, signal: controller?.signal })
          .then((res) => (res.ok ? res.json() : null))
          .then(done)
          .catch(() => done(null))
          .finally(() => {
            if (timer !== null) clearTimeout(timer);
          });
      } catch {
        if (timer !== null) clearTimeout(timer);
        done(null);
      }
      return;
    }

    try {
      globalThis.GM_xmlhttpRequest({
        method,
        url,
        timeout,
        headers,
        data: body,
        onload(res) {
          try {
            if (!res || res.status < 200 || res.status >= 300) return done(null);
            done(JSON.parse(res.responseText));
          } catch {
            done(null);
          }
        },
        onerror: () => done(null),
        ontimeout: () => done(null),
      });
    } catch {
      done(null);
    }
  });
}

function getJson(url, { timeout = 10000, headers } = {}) {
  return requestJson({ url, timeout, headers });
}

/** POST con cuerpo JSON. El `Content-Type` se puede sobrescribir desde `headers`. */
function postJson(url, payload, { timeout = 10000, headers } = {}) {
  return requestJson({
    url,
    method: 'POST',
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    timeout,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

const PROBE_KEY = 'twpp:storageProbe';

/**
 * Comprueba que el almacén sobrevive: lee el valor de la ejecución anterior y
 * escribe uno nuevo. La primera vez `persisted` es false; tras una recarga,
 * true si el gestor (o localStorage) conservó el valor.
 */
function storageProbe() {
  const backend = has('GM_setValue') ? 'GM' : 'localStorage';
  const previous = getValue(PROBE_KEY, null);
  const at = Date.now();
  const value = `${at}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    setValue(PROBE_KEY, { value, at });
  } catch (error) {
    return { backend, persisted: false, error: String(error?.message || error) };
  }
  return {
    backend,
    persisted: Boolean(previous && typeof previous === 'object' && previous.value),
    previousAt: previous?.at || null,
  };
}

function managerName() {
  try {
    if (exists('GM_info')) return String(globalThis.GM_info.scriptHandler || 'otro');
  } catch {
    /* ignore */
  }
  return 'desconocido';
}

/**
 * Qué APIs de usuario hay disponibles y qué se pierde sin cada una.
 * Sin `@grant` correspondiente, un gestor de scripts no expone la función, así
 * que el fallo se manifesta como "no pasa nada" en lugar de como un error.
 */
const APIS = {
  GM_getValue: 'leer y guardar la configuración',
  GM_setValue: 'leer y guardar la configuración',
  GM_deleteValue: 'restablecer la configuración',
  GM_addValueChangeListener: 'sincronizar la configuración entre pestañas',
  GM_xmlhttpRequest: 'leer el catálogo remoto y buscar actualizaciones',
  GM_info: 'identificar el gestor de scripts',
};

function capabilities() {
  const ausentes = Object.entries(APIS)
    .filter(([name]) => (name === 'GM_info' ? !exists(name) : !has(name)))
    .map(([name, para_que_sirve]) => `${name} (${para_que_sirve})`);
  return { gestor: managerName(), ausentes };
}
return {
  getValue: getValue,
  setValue: setValue,
  deleteValue: deleteValue,
  addValueChangeListener: addValueChangeListener,
  openInTab: openInTab,
  getJson: getJson,
  postJson: postJson,
  storageProbe: storageProbe,
  managerName: managerName,
  capabilities: capabilities,
};
})();

/* ---- src/core/log.js ---- */
const __m2 = (function () {
const NS = 'twpp';
const MAX_REPORTS = 50;

const reports = [];
let debugEnabled = false;

function paint(color) {
  return `color:${color};font-weight:bold`;
}

function fmt(args) {
  return [`%c[${NS}]`, paint('#9147ff'), ...args];
}

function setDebug(value) {
  debugEnabled = !!value;
}

function isDebug() {
  return debugEnabled;
}

function log(...args) {
  if (debugEnabled) console.log(...fmt(args));
}

function warn(...args) {
  console.warn(...fmt(args));
}

function err(...args) {
  console.error(...fmt(args));
}

function track(scope, error) {
  const entry = {
    scope,
    message: String((error && error.message) || error),
    stack: String((error && error.stack) || '').split('\n').slice(0, 4).join('\n'),
    at: new Date().toISOString(),
    url: typeof location !== 'undefined' ? location.pathname : '',
  };
  reports.push(entry);
  if (reports.length > MAX_REPORTS) reports.shift();
  err(scope, error);
  return entry;
}

function trackedErrors() {
  return reports.slice();
}

function clearTrackedErrors() {
  reports.length = 0;
}
return {
  setDebug: setDebug,
  isDebug: isDebug,
  log: log,
  warn: warn,
  err: err,
  track: track,
  trackedErrors: trackedErrors,
  clearTrackedErrors: clearTrackedErrors,
};
})();

/* ---- src/core/selectors.js ---- */
const __m3 = (function () {
const { log: log, warn: warn } = __m2;

/**
 * Registro central de selectores.
 *
 * Cada clave tiene una lista de candidatos: se prueban en orden hasta que uno
 * funciona. El catálogo remoto del repo puede anteponer candidatos nuevos
 * (los fixes de la comunidad entran sin publicar una release del script) y el
 * fallback local sigue funcionando si el repo no responde o algo se rompe.
 */


const BASE = {
  'chat.container': [
    '[data-test-selector="chat-scrollable-area__message-container"]',
    '.chat-scrollable-area__message-container',
  ],
  'chat.root': [
    '[data-test-selector="chat-room-component-layout"]',
    '.chat-room-component-layout',
    '[data-a-target="chat-room-component-layout"]',
  ],
  'chat.line': ['[data-a-target="chat-line-message"]', '.chat-line__message'],
  'chat.username': ['.chat-line__username', '[data-a-target="chat-message-username"]'],
  'chat.input': [
    '[data-a-target="chat-input"]',
    'div[contenteditable="true"][data-a-target="chat-input"]',
    '.chat-input__textarea-container textarea',
    '.chat-input textarea',
    '.chat-input__textarea [contenteditable="true"]',
    '[data-a-target="chat-input"] textarea',
  ],
  'sideNav.root': ['.side-nav', '[data-test-selector="side-nav"]', '[data-a-target="side-nav-bar"]'],
  'sideNav.card': ['.side-nav-card', '[data-a-target="side-nav-card"]'],
  'sideNav.group': ['.side-nav .tw-transition-group', '.side-nav__section', '[data-a-target="side-nav-bar"] .tw-transition-group'],
  'sideNav.more': [
    '[data-a-target="side-nav-more"]',
    'button[data-a-target="side-nav-show-more-button"]',
    'button[data-a-target="side-nav-more-toggle"]',
    '[data-test-selector="ShowMore"] button',
    'button[data-test-selector="ShowMore"]',
    '.side-nav__more',
    'button.side-nav-show-more',
    'button[aria-label*="más" i]',
    'button[aria-label*="more" i]',
  ],
  'sideNav.link': [
    '.side-nav-card a',
    'a.side-nav-card',
    '.side-nav a[href^="/"]',
    'a[data-test-selector="followed-channel"]',
    'a[data-test-selector="recommended-channel"]',
    '[data-a-target="side-nav-link"]',
    '[data-a-target="side-nav-card-link"]',
    'a.side-nav-card__link',
  ],
  'player': ['[data-a-target="video-player"]', '.video-player', '.persistent-player'],
  'topNav': ['[data-a-target="top-nav-container"]', '.top-nav'],
  'offline': ['[class*="channel-status-info--offline"]'],
  'viewerCount': [
    'strong[data-a-target="animated-channel-viewers-count"]',
    '[data-test-selector="viewer-count"]',
    '.channel-info-bar__viewers',
  ],
  'channelPoints': [
    '[data-test-selector="community-points-summary"]',
    '.community-points-summary',
    '[data-a-target="community-points-summary"]',
  ],
  'claimBonus': [
    'button:has([data-test-selector="claimable-bonus-icon"])',
    'button:has(.claimable-bonus__icon)',
    '[data-test-selector="community-points-summary"] button[aria-label*="Bonus" i]',
    '[data-test-selector="community-points-summary"] button[aria-label*="bonificación" i]',
    '[data-a-target="community-points-summary"] button[aria-label*="Bonus" i]',
    '[data-a-target="community-points-summary"] button[aria-label*="bonificación" i]',
    '.claimable-bonus__icon',
    '[data-test-selector="claimable-bonus-icon"]',
  ],
  'pauseChat': [
    '[data-a-target="chat-pause-menu"]',
    'button[data-a-target="chat-pause-button"]',
    '[data-test-selector="chat-pause-button"]',
    'button[aria-label*="pause chat" i]',
    'button[aria-label*="pausar chat" i]',
    'button[aria-label*="reanudar chat" i]',
    'button[aria-label*="resume chat" i]',
    '[data-a-target="chat-pause-indicator"] button',
    '.chat-paused-footer button',
  ],
  'upNext': ['[data-a-target="up-next-queue"]', '.up-next-queue', '[data-test-selector="up-next-queue"]', '[class*="up-next-queue"]'],
  'stories': ['[data-a-target="stories-tray"]', '.stories-tray', '[data-test-selector="stories-tray"]', '[class*="stories-tray"]'],
  'userMenu': [
    '[data-test-selector="user-menu__toggle"]',
    '[data-a-target="user-menu-toggle"]',
    '[data-a-target="user-menu-button"]',
  ],
};

/**
 * Claves que pueden faltar sin que nada esté roto: el cofre solo existe cuando
 * hay bonificación, el botón de pausa solo dentro del menú de ajustes, el menú
 * de usuario no está si Twitch aún no lo ha montado. `brokenSelectors()` las
 * ignora para que el diagnóstico no grite por algo normal.
 */
const OPTIONAL = new Set([
  'chat.root',
  'sideNav.group',
  'sideNav.more',
  'claimBonus',
  'pauseChat',
  'channelPoints',
  'upNext',
  'stories',
  'userMenu',
  'offline',
]);

// En móvil Twitch no monta la sidebar ni el player de escritorio. Esos
// selectores no están rotos: simplemente no forman parte de esa página.
const MOBILE_HOST = /^m\.twitch\.tv$/i;
const MOBILE_OPTIONAL = new Set([
  'chat.container',
  'chat.line',
  'chat.username',
  'chat.input',
  'sideNav.root',
  'sideNav.card',
  'sideNav.group',
  'sideNav.more',
  'sideNav.link',
  'player',
  'topNav',
  'viewerCount',
]);

// Un canal offline no tiene mensajes ni contador de viewers. Marcarlos como
// rotos hacía que el diagnóstico pareciera averiado en canales desconectados.
const OFFLINE_OPTIONAL = new Set(['chat.line', 'chat.username', 'viewerCount']);

function contextoDe(root) {
  return {
    movil: MOBILE_HOST.test(String(globalThis.location?.hostname || '')),
    offline: !!select('offline', root, { track: false }),
  };
}

function requeridoEnContexto(key, contexto) {
  if (OPTIONAL.has(key)) return false;
  if (contexto.movil && MOBILE_OPTIONAL.has(key)) return false;
  if (contexto.offline && OFFLINE_OPTIONAL.has(key)) return false;
  return true;
}

const MAX_CANDIDATES = 8;
const MAX_LENGTH = 300;
const FORBIDDEN = /[{};@]|url\(|expression\(|javascript:|\\|\/\*/i;

const state = new Map();
for (const [key, list] of Object.entries(BASE)) state.set(key, { local: list, remote: [] });

/**
 * Salud POR CANDIDATO, no por clave.
 *
 * Con la salud por clave no se puede distinguir "el candidato remoto funciona"
 * de "funciona el local". Y como los remotos se prueban siempre primero, un
 * selector nuevo del catálogo que acierta una vez se queda como campeón para
 * siempre, aunque sea el elemento equivocado.
 *
 * Cada candidato lleva su propio historial: aciertos, fallos, y sobre todo la
 * racha de fallos seguidos, que es lo que permite degradarlo sin esperar.
 */
const MAX_RACHA_FALLOS = 3;

const salud = new Map();

function ficha(key, selector) {
  let porClave = salud.get(key);
  if (!porClave) {
    porClave = new Map();
    salud.set(key, porClave);
  }
  let ficha = porClave.get(selector);
  if (!ficha) {
    ficha = { selector, aciertos: 0, fallos: 0, rachaFallos: 0, ultimoAcierto: 0, coincidencias: 0 };
    porClave.set(selector, ficha);
  }
  return ficha;
}

/** Un candidato con racha de fallos ya no es de fiar. */
function degradado(ficha) {
  return ficha.rachaFallos >= MAX_RACHA_FALLOS;
}

/**
 * Ordena los candidatos por confianza, no por llegada.
 *
 * 1. Los que han fallado pero aún no agotan la racha, delante: están a prueba
 *    y merecen sus tres intentos antes de perder el sitio.
 * 2. Los que ya han acertado, por número de aciertos. Es la prueba de que el
 *    candidato engancha lo que debe.
 * 3. Los que no tienen historial, en su orden original. Sin datos no se
 *    inventa nada: el comportamiento del primer arranque es idéntico al de
 *    siempre, con los remotos delante.
 * 4. Los que llevan tres fallos seguidos, al final. Siguen probándose, pero
 *    ya no pueden tapar a los que funcionan.
 */
function ordenar(fichas) {
  const probados = [];
  const nuevos = [];
  const aPrueba = [];
  const caidos = [];
  fichas.forEach((registro) => {
    if (degradado(registro)) caidos.push(registro);
    else if (registro.aciertos > 0) probados.push(registro);
    else if (registro.rachaFallos > 0) aPrueba.push(registro);
    else nuevos.push(registro);
  });
  probados.sort((a, b) => b.aciertos - a.aciertos);
  // Un candidato que ya falló alguna vez sigue a prueba hasta agotar la racha:
  // se le dan tres intentos antes de dar por buena la alternativa. Si no, un
  // fallo transitorio (el DOM aún no estaba montado) lo enterraba para siempre.
  return [...aPrueba, ...probados, ...nuevos, ...caidos].map((registro) => registro.selector);
}

function list(key) {
  const entry = state.get(key);
  if (!entry) return [];
  // El catálogo remoto suele repetir selectores que ya están en local. Sin
  // deduplicar, el mismo selector se prueba dos veces y acumula el doble de
  // fallos, así que la salud deja de ser comparable.
  const todos = [...new Set(entry.remote.concat(entry.local))];
  // `ordenar` trabaja con las fichas, no con las cadenas: el criterio es el
  // historial de cada candidato, que vive en la ficha.
  return ordenar(todos.map((selector) => ficha(key, selector)));
}

function anotar(key, selector, acierto, coincidencias = 1) {
  // El registro se llama `registro` y no `ficha` a propósito: `const ficha =
  // ficha(...)` se referencia a sí mismo en el inicializador y revienta con
  // ReferenceError por zona muerta temporal.
  const registro = ficha(key, selector);
  if (acierto) {
    registro.aciertos += 1;
    registro.rachaFallos = 0;
    registro.ultimoAcierto = Date.now();
    registro.coincidencias = Math.max(registro.coincidencias, coincidencias);
  } else {
    registro.fallos += 1;
    registro.rachaFallos += 1;
  }
}

function candidates(key) {
  return list(key);
}

function select(key, root = document, { track = true } = {}) {
  const candidatos = list(key);
  for (let i = 0; i < candidatos.length; i += 1) {
    const selector = candidatos[i];
    try {
      const found = root.querySelector(selector);
      if (found) {
        if (track) {
          // Solo fallan los candidatos que se han probado ANTES del ganador.
          // Los de detrás ni siquiera se han consultado: penalizarlos era lo
          // que marcaba como "degradado" un selector de respaldo válido.
          for (let j = 0; j < i; j += 1) anotar(key, candidatos[j], false);
          anotar(key, selector, true);
        }
        return found;
      }
      if (track) anotar(key, selector, false);
    } catch {
      /* candidato inválido: se ignora */
    }
  }
  return null;
}

function selectAll(key, root = document) {
  const candidatos = list(key);
  for (const selector of candidatos) {
    try {
      const encontrados = root.querySelectorAll(selector);
      if (encontrados && encontrados.length) {
        anotar(key, selector, true, encontrados.length);
        return Array.from(encontrados);
      }
    } catch {
      /* ignorar */
    }
    anotar(key, selector, false);
  }
  return [];
}

const TOO_BROAD = [
  /^\*$/,                          // universal
  /^[a-z]+$/i,                     // solo un tag: button, div, span, a
  /^\[[a-z-]+\]$/i,                // solo un atributo: [class], [id], [href]
  /^\.\w+$/,                       // una sola clase sin contexto: .foo
  /^#\w+$/,                        // un solo id sin contexto: #bar
  /^[a-z]+\s*>\s*\*$/i,            // button > * , div > *
  /^[a-z]+\s+\*$/i,                // button * , div *
];

function isTooBroad(selector) {
  const s = selector.trim();
  if (s.length < 6) return true;   // demasiado corto para ser específico
  for (const re of TOO_BROAD) if (re.test(s)) return true;
  return false;
}

function isValidSelector(selector) {
  if (typeof selector !== 'string') return false;
  const s = selector.trim();
  if (!s || s.length > MAX_LENGTH) return false;
  if (FORBIDDEN.test(s)) return false;
  if (isTooBroad(s)) return false;
  return true;
}

/** Aplica selectores remotos. Devuelve cuántos se aceptaron y cuáles se rechazaron. */
function applyRemote(map) {
  const applied = [];
  const rejected = [];
  const rejectedBroad = [];
  if (!map || typeof map !== 'object') return { applied, rejected, rejectedBroad };

  // El catálogo es la lista completa de overrides remotos, no un parche que se
  // acumula. Si una clave deja de venir, su override anterior también deja de
  // valer: si no, un selector retirado seguiría mandando hasta recargar.
  for (const entry of state.values()) entry.remote = [];

  for (const [key, raw] of Object.entries(map)) {
    const entry = state.get(key);
    if (!entry) {
      rejected.push(key);
      continue;
    }
    const items = Array.isArray(raw) ? raw : [raw];
    const incoming = items.filter(isValidSelector);
    const broad = items.filter((s) => typeof s === 'string' && !FORBIDDEN.test(s) && isTooBroad(s));

    if (!incoming.length) {
      rejected.push(key);
      if (broad.length) rejectedBroad.push(`${key}: ${broad.join(', ')}`);
      continue;
    }
    entry.remote = incoming.slice(0, MAX_CANDIDATES);
    applied.push(key);
  }

  if (applied.length) log('selectores remotos aplicados:', applied.join(', '));
  if (rejected.length) warn('selectores remotos rechazados:', rejected.join(', '));
  if (rejectedBroad.length) warn('selectores remotos demasiado amplios:', rejectedBroad.join(' | '));
  return { applied, rejected, rejectedBroad };
}

function clearRemote() {
  for (const entry of state.values()) entry.remote = [];
}

function snapshot() {
  const out = {};
  for (const [key, entry] of state) out[key] = list(key);
  return out;
}

/**
 * Estado de todas las claves: qué selector sigue funcionando y cuáles han
 * dejado de existir. Es el dato que dice "qué se rompió" sin adivinar.
 *
 * Ahora incluye el detalle por candidato, que es lo que permite ver por qué
 * uno funciona mejor que otro: cuántos aciertos lleva, si está degradado, y
 * cuántos elementos encuentra cuando encuentra.
 */
function selectorReport(root = document) {
  const contexto = contextoDe(root);
  return [...state.keys()].map((key) => {
    const entry = state.get(key);
    const optional = OPTIONAL.has(key);
    const required = requeridoEnContexto(key, contexto);
    const porCandidato = list(key).map((selector) => {
      const registro = salud.get(key)?.get(selector);
      let resuelve = false;
      try {
        resuelve = root.querySelector(selector) !== null;
      } catch {
        /* selector inválido: no resuelve */
      }
      return {
        selector,
        remoto: entry.remote.includes(selector),
        resuelve,
        aciertos: registro?.aciertos ?? 0,
        fallos: registro?.fallos ?? 0,
        degradado: registro ? degradado(registro) : false,
        ultimoAcierto: registro?.ultimoAcierto ?? 0,
      };
    });
    // `candidato` es el que resuelve AHORA, no el que más aciertos acumuló en
    // el pasado. Antes podía señalar un selector que ya no estaba en la página.
    const elegido =
      porCandidato.find((c) => c.resuelve) ||
      porCandidato.find((c) => c.aciertos > 0 && !c.degradado) ||
      porCandidato[0] ||
      null;
    return {
      key,
      ok: porCandidato.some((c) => c.resuelve),
      optional,
      required,
      candidato: elegido?.selector ?? null,
      total: porCandidato.length,
      remoto: entry.remote.length,
      candidatos: porCandidato,
    };
  });
}

/**
 * Claves requeridas que no resuelven. Las opcionales se omiten a propósito:
 * `claimBonus` ausente no es un fallo, es que no hay bonus que reclamar.
 */
function brokenSelectors(root = document) {
  return selectorReport(root).filter((row) => !row.ok && row.required);
}

/** Claves cuyo candidato ganador es remoto, para ver qué ha cambiado de golpe. */
function promovidosRemotamente() {
  const out = [];
  for (const [key, porCandidato] of salud) {
    const ganador = [...porCandidato.values()]
      .filter((f) => f.aciertos > 0 && !degradado(f))
      .sort((a, b) => b.aciertos - a.aciertos)[0];
    if (!ganador) continue;
    const entry = state.get(key);
    if (ganador.selector && entry?.remote.includes(ganador.selector) && entry.local.length) {
      out.push({ key, candidato: ganador.selector, aciertos: ganador.aciertos });
    }
  }
  return out;
}

function resetHealth() {
  salud.clear();
}
return {
  candidates: candidates,
  select: select,
  selectAll: selectAll,
  isValidSelector: isValidSelector,
  applyRemote: applyRemote,
  clearRemote: clearRemote,
  snapshot: snapshot,
  selectorReport: selectorReport,
  brokenSelectors: brokenSelectors,
  promovidosRemotamente: promovidosRemotamente,
  resetHealth: resetHealth,
};
})();

/* ---- src/core/migrations.js ---- */
const __m4 = (function () {
/** Migraciones de configuración. Añadir una entrada nueva es lo único que hay que tocar al tocar el formato. */

const CONFIG_VERSION = 5;

const MIGRATIONS = [
  {
    to: 1,
    run(cfg) {
      if (cfg.hideExt !== undefined && cfg.hideExtensions === undefined) {
        cfg.hideExtensions = cfg.hideExt;
        delete cfg.hideExt;
      }
      if (cfg.cleanMode === undefined) cfg.cleanMode = true;
    },
  },
  { to: 2, run: (cfg) => void (cfg.viewerAnalytics ??= false) },
  { to: 3, run: (cfg) => void (cfg.sidebarThumbnailPreview ??= false) },
  {
    to: 4,
    run: (cfg) => {
      cfg.sidebarCompact ??= false;
      cfg.hideOfflineChannels ??= false;
      cfg.chatSearch ??= false;
    },
  },
  {
    to: 5,
    run: (cfg) => {
      cfg.chatKeywordHighlight ??= false;
      cfg.mentionHighlight ??= false;
      cfg.catalog ??= true;
      cfg.autoUpdate ??= true;
      cfg.debug ??= false;
      if (!cfg.keybinds || typeof cfg.keybinds !== 'object') cfg.keybinds = {};
    },
  },
];

function migrate(input) {
  const cfg = { ...(input || {}) };
  let from = Number.isFinite(cfg._v) ? cfg._v : 0;
  if (from > CONFIG_VERSION) from = 0; // config de una versión futura: se normaliza a los defaults

  for (const step of MIGRATIONS) {
    if (step.to <= from) continue;
    try {
      step.run(cfg);
    } catch {
      /* una migración rota no debe tumbar el arranque */
    }
    from = step.to;
  }

  cfg._v = CONFIG_VERSION;
  return cfg;
}
return {
  CONFIG_VERSION: CONFIG_VERSION,
  MIGRATIONS: MIGRATIONS,
  migrate: migrate,
};
})();

/* ---- src/core/store.js ---- */
const __m5 = (function () {
const { addValueChangeListener: addValueChangeListener, deleteValue: deleteValue, getValue: getValue, setValue: setValue } = __m1;
const { log: log, warn: warn } = __m2;
const { CONFIG_VERSION: CONFIG_VERSION, migrate: migrate } = __m4;

/**
 * Store con esquema declarado: cada clave tiene tipo y default, así una config
 * corrupta, de una versión vieja o editada a mano nunca rompe el arranque.
 */




const KEY = 'twpp.config';
const LEGACY_KEYS = ['twpp'];

const schema = new Map();
const listeners = new Set();
let cache = null;
let importedFromLegacy = null;

addValueChangeListener(KEY, (newValue) => {
  if (!newValue || typeof newValue !== 'object') return;
  const prev = cache;
  cache = null;
  const next = all();
  if (!prev) {
    for (const key of schema.keys()) changed(key);
    return;
  }
  for (const key of schema.keys()) {
    if (prev[key] !== next[key]) changed(key);
  }
});

function coerce(value, type) {
  switch (type) {
    case 'bool':
      if (typeof value === 'boolean') return value;
      if (value === 'true') return true;
      if (value === 'false') return false;
      return undefined;
    case 'string':
      return typeof value === 'string' ? value : undefined;
    case 'number':
      return Number.isFinite(value) ? value : undefined;
    case 'object':
      return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
    case 'array':
      return Array.isArray(value) ? value : undefined;
    default:
      return value;
  }
}

function applyValidate(key, value) {
  const def = schema.get(key);
  if (!def?.validate || value === undefined) return value;
  try {
    return def.validate(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function declare(key, type, fallback, validate) {
  // La primera declaracion manda. Si una feature tardia (o una remota, si
  // alguna vez aceptase settings) repite la clave, no puede cambiar su tipo ni
  // su default: `catalog` dejaria de ser un bool y la config se volveria otra.
  if (schema.has(key)) return;
  schema.set(key, { type, fallback, validate });
  if (cache) {
    const raw = coerce(cache[key], type);
    const valid = validate && raw !== undefined ? (validate(raw) ? raw : undefined) : raw;
    cache[key] = valid ?? (typeof fallback === 'object' && fallback !== null ? clone(fallback) : fallback);
  }
}

function all() {
  if (cache) return cache;
  const migrated = migrate(readConfig());
  importedFromLegacy = importedFromLegacy || { imported: false, from: null };

  const next = {};
  let repaired = 0;
  for (const [key, { type, fallback }] of schema) {
    const value = applyValidate(key, coerce(migrated[key], type));
    if (value === undefined) {
      if (migrated[key] !== undefined) {
        repaired += 1;
        log('valor inválido reemplazado por default:', key);
      }
      next[key] = typeof fallback === 'object' && fallback !== null ? clone(fallback) : fallback;
    } else {
      next[key] = value;
    }
  }
  next._v = CONFIG_VERSION;
  if (repaired) warn('claves reparadas:', repaired);

  cache = next;
  if (importedFromLegacy.imported) {
    log(`configuración migrada desde "${importedFromLegacy.from}"`);
    persist();
  }
  return cache;
}

/** Lee la config actual y, si no hay, la del script de un solo archivo (v1). */
function readConfig() {
  const current = getValue(KEY, null);
  if (current && typeof current === 'object') return current;

  for (const legacy of LEGACY_KEYS) {
    const old = getValue(legacy, null);
    if (!old || typeof old !== 'object' || Array.isArray(old)) continue;
    importedFromLegacy = { imported: true, from: legacy };
    return { ...old, _v: Number.isFinite(old._v) ? old._v : 0 };
  }
  return current;
}

/** `true` si esta sesión importó la configuración del script anterior. */
function migratedFrom() {
  return importedFromLegacy?.imported ? importedFromLegacy.from : null;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function get(key) {
  return all()[key];
}

function changed(key) {
  for (const fn of listeners) {
    try {
      fn(key, cache[key]);
    } catch (error) {
      warn('listener de store falló', error);
    }
  }
}

function set(key, value) {
  const current = all();
  const def = schema.get(key);
  const coerced = def ? applyValidate(key, coerce(value, def.type)) : value;
  const final = coerced === undefined ? (def ? (typeof def.fallback === 'object' && def.fallback !== null ? clone(def.fallback) : def.fallback) : value) : coerced;
  if (current[key] === final) return final;
  current[key] = final;
  persist();
  changed(key);
  return final;
}

function setMany(entries) {
  const current = all();
  const cambios = new Map();

  // Se coacciona antes de comparar. Comparando el valor crudo, `setMany({
  // autoClaim: 'false' })` notificaba el cambio aunque el valor final fuera el
  // mismo que ya habia, y eso despertaba a las features sin motivo.
  for (const [key, value] of Object.entries(entries)) {
    const def = schema.get(key);
    const coerced = def ? applyValidate(key, coerce(value, def.type)) : value;
    const final = coerced === undefined ? (def ? (typeof def.fallback === 'object' && def.fallback !== null ? clone(def.fallback) : def.fallback) : value) : coerced;
    if (current[key] !== final) cambios.set(key, final);
  }
  if (!cambios.size) return current;

  for (const [key, final] of cambios) current[key] = final;
  persist();
  for (const key of cambios.keys()) changed(key);
  return current;
}

function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Cuántas suscripciones hay ahora mismo.
 *
 * Existe para poder testear las fugas. Varias features se apuntan con
 * `onChange()` y se dan de baja en `onDisable`; si una de ellas se olvidara,
 * cada cambio de configuración quedaría con N escuchas y el síntoma sería
 * «a veces va lento», que es imposible de atribuir.
 *
 * Sin esto había que deducirlo contando efectos en el DOM, y eso fue
 * exactamente lo que se intentó: no distingue una fuga de una función
 * idempotente.
 */
function subscriptions() {
  return listeners.size;
}

function persist() {
  try {
    setValue(KEY, cache);
  } catch (error) {
    warn('no se pudo guardar la configuración', error);
  }
}

function exportJSON() {
  return JSON.stringify({ ...all(), _v: CONFIG_VERSION }, null, 2);
}

function importJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('JSON inválido');
  cache = all();
  for (const [key, { type, fallback }] of schema) {
    const value = applyValidate(key, coerce(parsed[key], type));
    cache[key] = value === undefined ? (typeof fallback === 'object' && fallback !== null ? clone(fallback) : fallback) : value;
  }
  cache._v = CONFIG_VERSION;
  persist();
  for (const key of Object.keys(cache)) changed(key);
  return cache;
}

function reset() {
  deleteValue(KEY);
  const fresh = { _v: CONFIG_VERSION };
  for (const [key, { fallback }] of schema) {
    fresh[key] = typeof fallback === 'object' && fallback !== null ? clone(fallback) : fallback;
  }
  cache = fresh;
  persist();
  for (const key of Object.keys(cache)) changed(key);
  return cache;
}

function schemaSnapshot() {
  return Object.fromEntries([...schema].map(([key, def]) => [key, def.type]));
}
return {
  declare: declare,
  all: all,
  migratedFrom: migratedFrom,
  get: get,
  set: set,
  setMany: setMany,
  onChange: onChange,
  subscriptions: subscriptions,
  exportJSON: exportJSON,
  importJSON: importJSON,
  reset: reset,
  schemaSnapshot: schemaSnapshot,
};
})();

/* ---- src/core/registry.js ---- */
const __m6 = (function () {
const { emit: emit } = __m0;
const { log: log, track: track, warn: warn } = __m2;
const { declare: declare, get: storeGet, set: storeSet } = __m5;

/**
 * Registro y ciclo de vida de features.
 *
 * Cada feature es un objeto declarativo; el registry se encarga de:
 *  - declarar la clave en el store (con default y tipo bool)
 *  - activar/desactivar (clase CSS en <html> + hooks)
 *  - ejecutarla en el scheduler respetando su `interval`
 *  - aislar errores: una feature rota se apaga sola tras varios fallos seguidos
 */




const SECTIONS = [
  { id: 'visual', title: 'Visual' },
  { id: 'clean', title: 'Limpieza' },
  { id: 'sidebar', title: 'Sidebar' },
  { id: 'chat', title: 'Chat' },
  { id: 'auto', title: 'Automatización' },
  { id: 'advanced', title: 'Avanzado' },
];

const features = [];
const byId = new Map();
const failures = new Map();
const lastRun = new Map();
const guards = new Map();
const MAX_FAILURES = 3;

function scopeClass(id) {
  return `twpp-${id}`;
}

/**
 * `when()` permite que una feature esté activa solo bajo una condición (por
 * ejemplo, OLED solo con el tema oscuro de Twitch). Si el resultado cambia, la
 * feature se (des)aplica sola sin tocar la config del usuario.
 */
function allowed(feature) {
  if (typeof feature.when !== 'function') return true;
  try {
    return !!feature.when();
  } catch (error) {
    track(`when:${feature.id}`, error);
    return false;
  }
}

function defineFeature(spec) {
  if (!spec || !spec.id) throw new Error('Feature sin id');
  if (byId.has(spec.id)) throw new Error(`Feature duplicada: ${spec.id}`);
  const section = SECTIONS.some((s) => s.id === spec.section) ? spec.section : 'advanced';
  const feature = { interval: 0, default: false, ...spec, section };
  byId.set(feature.id, feature);
  features.push(feature);
  declare(feature.id, 'bool', !!feature.default);
  for (const setting of feature.settings || []) {
    declare(setting.key, setting.type || 'string', setting.default ?? '');
  }
  return feature;
}

function all() {
  return features;
}

function get(id) {
  return byId.get(id) || null;
}

/**
 * Sustituye una feature remota manteniendo su sitio en el registro. El catálogo
 * puede cambiar el CSS sin recargar la página; las features locales nunca se
 * pisan desde la red.
 */
function replaceRemote(spec) {
  if (!spec || !spec.id) return null;
  const feature = byId.get(spec.id);
  if (!feature || !feature.remote) return null;

  const section = SECTIONS.some((s) => s.id === spec.section) ? spec.section : 'advanced';
  const next = {
    id: feature.id,
    label: spec.label,
    section,
    css: spec.css,
    interval: spec.interval || 0,
    remote: true,
    default: false,
  };
  for (const key of Object.keys(feature)) {
    if (!(key in next)) delete feature[key];
  }
  Object.assign(feature, next);
  apply(feature.id);
  return feature;
}

/** Retira una feature remota y su clase; la preferencia del usuario se conserva. */
function removeRemote(id) {
  const feature = byId.get(id);
  if (!feature || !feature.remote) return false;

  const index = features.indexOf(feature);
  if (index >= 0) features.splice(index, 1);
  byId.delete(id);
  failures.delete(id);
  lastRun.delete(id);
  guards.delete(id);
  reasons.delete(id);
  document.documentElement.classList.remove(scopeClass(id));
  emit('feature:toggled', { id, on: false, enabled: false });
  return true;
}

function isEnabled(id) {
  return !!storeGet(id);
}

function apply(id) {
  const feature = byId.get(id);
  if (!feature) return;
  const enabled = !!storeGet(id);
  const on = enabled && allowed(feature);
  const wasOn = document.documentElement.classList.contains(scopeClass(id));
  document.documentElement.classList.toggle(scopeClass(id), on);
  if (on) {
    // el contador de fallos se reinicia al (re)activar, no al apagar
    failures.delete(id);
    lastRun.delete(id);
  }
  try {
    if (on && !wasOn && feature.onEnable) feature.onEnable();
    if (!on && wasOn && feature.onDisable) feature.onDisable();
  } catch (error) {
    track(`enable:${id}`, error);
  }
  emit('feature:toggled', { id, on, enabled });
}

function applyAll() {
  for (const feature of features) apply(feature.id);
}

/** `true` si la feature está habilitada y su condición se cumple. */
function isActive(id) {
  const feature = byId.get(id);
  return !!feature && !!storeGet(id) && allowed(feature);
}

function fail(feature, error) {
  const count = (failures.get(feature.id) || 0) + 1;
  failures.set(feature.id, count);
  track(`tick:${feature.id}`, error);
  if (count >= MAX_FAILURES && isEnabled(feature.id)) {
    storeSet(feature.id, false);
    apply(feature.id);
    warn(`feature "${feature.id}" desactivada tras ${count} errores seguidos`);
    emit('feature:disabled', { id: feature.id, reason: 'errores' });
  }
}

function tickAll(now = Date.now(), { force = false } = {}) {
  for (const feature of features) {
    if (!storeGet(feature.id)) continue;
    if (typeof feature.when === 'function') {
      const state = allowed(feature);
      if (guards.get(feature.id) !== state) {
        guards.set(feature.id, state);
        apply(feature.id);
      }
      if (!state) continue;
    }
    if (!feature.tick) continue;
    const last = lastRun.get(feature.id);
    if (!force && feature.interval && last !== undefined && now - last < feature.interval) continue;
    lastRun.set(feature.id, now);
    try {
      feature.tick(now);
      failures.delete(feature.id);
    } catch (error) {
      fail(feature, error);
    }
  }
}

function onRouteAll(route) {
  for (const feature of features) {
    if (!feature.onRoute) continue;
    if (!storeGet(feature.id)) continue;
    try {
      feature.onRoute(route);
    } catch (error) {
      track(`route:${feature.id}`, error);
    }
  }
}

function disableAll() {
  for (const feature of features) {
    storeSet(feature.id, false);
    apply(feature.id);
  }
  log('todas las features desactivadas');
}

function statuses() {
  return features.map((feature) => ({
    id: feature.id,
    section: feature.section,
    enabled: !!storeGet(feature.id),
    active: isActive(feature.id),
    blocked: typeof feature.when === 'function' && !allowed(feature),
    remote: !!feature.remote,
    failures: failures.get(feature.id) || 0,
    motivo: reasons.get(feature.id) || '',
  }));
}

function sectionOf(id) {
  return byId.get(id)?.section || 'advanced';
}

function failureCount(id) {
  return failures.get(id) || 0;
}

/* ------------------------------------------------------------------ *
 * Motivo de inactividad.
 *
 * `failures` cuenta excepciones: la feature se rompió. Esto es otra cosa, la
 * feature esta activa, no ha petado y aun asi no ha hecho su trabajo. Sin esto
 * los dos casos se ven igual desde fuera, que es como se colaron #102 y #109.
 * ------------------------------------------------------------------ */

const reasons = new Map();

/** Anota por que una feature activa no esta haciendo nada ahora mismo. */
function anotarMotivo(id, motivo) {
  reasons.set(id, String(motivo).slice(0, 120));
}

/** Lo llama la feature cuando por fin hace su trabajo. */
function limpiarMotivo(id) {
  reasons.delete(id);
}

function motivoDe(id) {
  return reasons.get(id) || '';
}

/** `{ id, motivo }` de las features activas que no estan haciendo nada. */
function motivos() {
  return [...reasons].map(([id, motivo]) => ({ id, motivo }));
}
return {
  SECTIONS: SECTIONS,
  defineFeature: defineFeature,
  all: all,
  get: get,
  replaceRemote: replaceRemote,
  removeRemote: removeRemote,
  isEnabled: isEnabled,
  apply: apply,
  applyAll: applyAll,
  isActive: isActive,
  tickAll: tickAll,
  onRouteAll: onRouteAll,
  disableAll: disableAll,
  statuses: statuses,
  sectionOf: sectionOf,
  failureCount: failureCount,
  anotarMotivo: anotarMotivo,
  limpiarMotivo: limpiarMotivo,
  motivoDe: motivoDe,
  motivos: motivos,
};
})();

/* ---- src/core/styles.js ---- */
const __m7 = (function () {
const { log: log } = __m2;
const { all: all } = __m6;

const STYLE_ID = 'twpp-style';
let current = '';

function sheet() {
  const root = document.head || document.documentElement;
  if (!root) return null;
  let node = document.getElementById(STYLE_ID);
  if (!node) {
    node = document.createElement('style');
    node.id = STYLE_ID;
    root.appendChild(node);
  }
  return node;
}

function build() {
  const chunks = [];
  for (const feature of all()) {
    if (!feature.css) continue;
    chunks.push(feature.css.replace(/%SCOPE%/g, `html.twpp-${feature.id}`));
  }
  return chunks.join('\n');
}

/** Reconstruye el CSS consolidado (llamar tras añadir features remotas). */
function rebuild() {
  current = build();
  const node = sheet();
  if (node) node.textContent = current;
  log('CSS reconstruido:', `${(current.length / 1024).toFixed(1)} KB`);
  return current;
}

function css() {
  if (!current) rebuild();
  return current;
}
return {
  rebuild: rebuild,
  css: css,
};
})();

/* ---- src/core/version.js ---- */
const __m8 = (function () {
/** Sustituido en build. Fuente única de verdad: package.json + header del userscript. */
const VERSION = '2.4.2';
const REPO_URL = 'https://github.com/clevervi/twitch-plus-plus';
const RAW_URL = 'https://raw.githubusercontent.com/clevervi/twitch-plus-plus/main';
const BRANCH = 'main';
const CATALOG_URL = `${RAW_URL}/catalog.json`;
const LATEST_URL = `${RAW_URL}/dist/latest.json`;
const SCRIPT_URL = `${RAW_URL}/dist/twitch-plus-plus.user.js`;
return {
  VERSION: VERSION,
  REPO_URL: REPO_URL,
  RAW_URL: RAW_URL,
  BRANCH: BRANCH,
  CATALOG_URL: CATALOG_URL,
  LATEST_URL: LATEST_URL,
  SCRIPT_URL: SCRIPT_URL,
};
})();

/* ---- src/core/catalog.js ---- */
const __m9 = (function () {
const { emit: emit } = __m0;
const { getJson: getJson, getValue: getValue, setValue: setValue } = __m1;
const { log: log, warn: warn } = __m2;
const { applyRemote: applyRemoteSelectors, clearRemote: clearRemoteSelectors } = __m3;
const { SECTIONS: SECTIONS, all: all, apply: apply, defineFeature: defineFeature, removeRemote: removeRemote, replaceRemote: replaceRemote } = __m6;
const { rebuild: rebuildStyles } = __m7;
const { get: storeGet } = __m5;
const { CATALOG_URL: CATALOG_URL } = __m8;

/**
 * Catálogo remoto: el repo (no el script) es la fuente de estabilidad.
 *
 * Permite (a) que la comunidadlice selectores nuevos cuando Twitch cambia el DOM
 * y (b) publicar features experimentales en CSS sin sacar una release del
 * userscript. Todo es opcional y validado: si el repo no responde, si el JSON es
 * inválido o si un selector es sospechoso, se ignora y se sigue con lo local.
 */









const CACHE_KEY = 'twpp.catalog.cache';
const SCHEMA = 1;
const TTL = 6 * 60 * 60 * 1000;
const MAX_CSS = 20000;
const CSS_FORBIDDEN = /<\/style|@import|expression\(|javascript:|url\(/i;
const ID_RE = /^[a-z][a-z0-9-]{2,40}$/;

let last = { revision: 0, updatedAt: 0, selectors: 0, features: 0, note: '', error: '' };

function readCache() {
  const raw = getValue(CACHE_KEY, null);
  if (!raw || typeof raw !== 'object') return null;
  return raw;
}

function writeCache(data) {
  setValue(CACHE_KEY, { data, fetchedAt: Date.now() });
}

function validFeature(spec) {
  if (!spec || typeof spec !== 'object') return false;
  if (!ID_RE.test(String(spec.id || ''))) return false;
  if (typeof spec.label !== 'string' || !spec.label || spec.label.length > 60) return false;
  if (!SECTIONS.some((s) => s.id === spec.section)) return false;
  // Las features del repo son solo CSS. `settings` podría redeclarar el tipo de
  // una clave existente (por ejemplo `catalog`) y convertir la config en otra
  // cosa, así que no se acepta desde la red.
  if (spec.settings !== undefined) return false;
  if (typeof spec.css !== 'string' || !spec.css.trim() || spec.css.length > MAX_CSS) return false;
  if (CSS_FORBIDDEN.test(spec.css)) return false;
  if (spec.interval !== undefined && (!Number.isFinite(spec.interval) || spec.interval < 0)) return false;
  return true;
}

/** Copia solo los campos que el catálogo puede definir; nada de hooks ni settings. */
function remoteFeature(spec) {
  return {
    id: spec.id,
    label: spec.label,
    section: spec.section,
    css: spec.css,
    interval: spec.interval || 0,
    remote: true,
    default: false,
  };
}

/** Aplica un catálogo ya validado. Devuelve un resumen de lo aplicado. */
function applyCatalog(data) {
  const summary = { revision: data.revision, selectors: 0, features: 0, removed: 0, rejected: 0 };

  // Aunque el catálogo no traiga selectores, se aplica el mapa vacío: es lo que
  // retira los overrides de una revisión anterior.
  const remoteSelectors = data.selectors && typeof data.selectors === 'object' ? data.selectors : {};
  const result = applyRemoteSelectors(remoteSelectors);
  summary.selectors = result.applied.length;
  summary.rejected += result.rejected.length;

  const listed = new Set();
  const specs = Array.isArray(data.features) ? data.features : [];
  for (const spec of specs) {
    if (spec && typeof spec.id === 'string') listed.add(spec.id);
    if (!validFeature(spec)) {
      summary.rejected += 1;
      continue;
    }
    const existing = all().find((feature) => feature.id === spec.id);
    if (!existing) {
      defineFeature(remoteFeature(spec));
      apply(spec.id);
      summary.features += 1;
      continue;
    }
    if (!existing.remote) continue;
    replaceRemote(remoteFeature(spec));
    summary.features += 1;
  }

  for (const feature of all().filter((item) => item.remote)) {
    if (listed.has(feature.id)) continue;
    if (removeRemote(feature.id)) summary.removed += 1;
  }

  const totalFeatures = all().filter((feature) => feature.remote).length;
  last = {
    revision: Number(data.revision) || 0,
    updatedAt: Date.now(),
    selectors: summary.selectors,
    features: totalFeatures,
    note: String(data.note || data.notes || '').slice(0, 400),
    error: '',
  };
  writeCache(data);
  if (summary.selectors || summary.features || summary.removed) rebuildStyles();
  emit('catalog:updated', summary);
  log('catálogo aplicado:', summary);
  return summary;
}

function status() {
  return {
    ...last,
    remote: !!(last.revision || last.selectors || last.features),
    enabled: !!storeGet('catalog'),
    local: all().filter((f) => f.remote).map((f) => f.id),
  };
}

function needsFetch(force) {
  if (!storeGet('catalog')) return false;
  const cached = readCache();
  if (force || !cached) return true;
  return Date.now() - (cached.fetchedAt || 0) > TTL;
}

/** Descarga y aplica el catálogo del repo. Devuelve `null` si no había nada que hacer. */
async function refresh({ force = false, timeout = 8000 } = {}) {
  if (!needsFetch(force)) return null;

  const data = await getJson(CATALOG_URL, { timeout });
  if (!data || typeof data !== 'object') {
    last.error = 'no se pudo leer el catálogo';
    return { error: last.error };
  }
  if (Number(data.schema) !== SCHEMA) {
    last.error = `esquema no soportado: ${data.schema}`;
    warn(last.error);
    return { error: last.error };
  }
  if (Number(data.revision) <= last.revision && !force) return null;

  return applyCatalog(data);
}

/** Aplica el catálogo cacheado (arranque instantáneo, sin red). */
function warm() {
  if (!storeGet('catalog')) return null;
  const cached = readCache();
  if (!cached || !cached.data) return null;
  if (Date.now() - (cached.fetchedAt || 0) > TTL * 6) return null;
  try {
    return applyCatalog(cached.data);
  } catch (error) {
    warn('catálogo cacheado inválido', error);
    return null;
  }
}

function clearCache() {
  let removed = false;
  for (const feature of all().filter((item) => item.remote)) {
    removed = removeRemote(feature.id) || removed;
  }
  clearRemoteSelectors();
  setValue(CACHE_KEY, null);
  last = { revision: 0, updatedAt: 0, selectors: 0, features: 0, note: '', error: '' };
  if (removed) rebuildStyles();
}
return {
  applyCatalog: applyCatalog,
  status: status,
  refresh: refresh,
  warm: warm,
  clearCache: clearCache,
};
})();

/* ---- src/core/perf.js ---- */
const __m10 = (function () {
/**
 * Contadores de coste, de bajo coste.
 *
 * Un userscript puede parecer ligero y estar recorriendo el DOM cada latido.
 * Aquí se cuentan las cosas que de verdad se pagan: ticks del scheduler,
 * consultas al DOM y ráfagas de mutación.
 *
 * Todos los contadores son incrementos enteros en un objeto plano. Nada de
 * `performance.mark`, nada de listas, nada que limpiar.
 */

/** Ticks recientes, para sacar una media en vez de un pico. */
const VENTANA = 20;

const contadores = {
  /** Ciclos del scheduler que llegaron a `tickAll`. */
  ticks: 0,
  /** Consultas al DOM lanzadas desde `dom.js`. */
  consultas: 0,
  /** Ráfagas de mutación que despertaron al scheduler. */
  mutaciones: 0,
  /** Arranque hasta la primera feature activa, en ms. */
  arranqueMs: null,
};

const ticksRecientes = [];

function contar(clave, delta = 1) {
  if (contadores[clave] === undefined) return;
  contadores[clave] += delta;
}

function registrarTick() {
  const ahora = Date.now();
  contadores.ticks += 1;
  ticksRecientes.push(ahora);
  if (ticksRecientes.length > VENTANA) ticksRecientes.shift();
}

function registrarArranque(ms) {
  if (contadores.arranqueMs === null) contadores.arranqueMs = ms;
}

function snapshot() {
  const total = ticksRecientes.length;
  let porSegundo = 0;
  if (total > 1) {
    const span = ticksRecientes[total - 1] - ticksRecientes[0];
    if (span > 0) porSegundo = Math.round(((total - 1) / span) * 1000 * 10) / 10;
  }
  return {
    ticks: contadores.ticks,
    ticksPorSegundo: porSegundo,
    consultas: contadores.consultas,
    mutaciones: contadores.mutaciones,
    arranqueMs: contadores.arranqueMs,
  };
}

function reset() {
  contadores.ticks = 0;
  contadores.consultas = 0;
  contadores.mutaciones = 0;
  contadores.arranqueMs = null;
  ticksRecientes.length = 0;
}
return {
  contar: contar,
  registrarTick: registrarTick,
  registrarArranque: registrarArranque,
  snapshot: snapshot,
  reset: reset,
};
})();

/* ---- src/core/dom.js ---- */
const __m11 = (function () {
const { contar: contar } = __m10;

function $(selector, root = document) {
  contar('consultas');
  return root.querySelector(selector);
}

function $$(selector, root = document) {
  contar('consultas');
  return Array.from(root.querySelectorAll(selector));
}

function qsAll(selector, root = document) {
  contar('consultas');
  try {
    return Array.from(root.querySelectorAll(selector));
  } catch {
    return [];
  }
}

function qs(selector, root = document) {
  contar('consultas');
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}

function findFirst(selectors, root = document) {
  for (const selector of selectors) {
    const el = qs(selector, root);
    if (el) return el;
  }
  return null;
}

function isVisible(el) {
  if (!el || !el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (!rect.width && !rect.height) return false;
  const style = getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

function throttle(fn, wait) {
  let last = 0;
  let timer = null;
  let pending = null;
  let context = null;

  const invoke = () => {
    timer = null;
    last = Date.now();
    const args = pending;
    const ctx = context;
    pending = null;
    context = null;
    if (args) fn.apply(ctx, args);
  };

  return function throttled(...args) {
    pending = args;
    context = this;
    if (timer) return;
    const remaining = wait - (Date.now() - last);
    if (remaining <= 0) {
      invoke();
    } else {
      timer = setTimeout(invoke, remaining);
    }
  };
}

function debounce(fn, wait) {
  let timer = null;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

function onIdle(fn, timeout = 900) {
  if (typeof requestIdleCallback === 'function') return requestIdleCallback(fn, { timeout });
  return setTimeout(fn, 250);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'style') node.setAttribute('style', value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (value !== null && value !== undefined) node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child) node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function ready(fn) {
  if (document.readyState !== 'loading') return fn();
  return document.addEventListener('DOMContentLoaded', fn, { once: true });
}
return {
  $: $,
  $$: $$,
  qsAll: qsAll,
  qs: qs,
  findFirst: findFirst,
  isVisible: isVisible,
  throttle: throttle,
  debounce: debounce,
  onIdle: onIdle,
  sleep: sleep,
  el: el,
  ready: ready,
};
})();

/* ---- src/core/keybinds.js ---- */
const __m12 = (function () {
const { get: storeGet, onChange: onChange, set: storeSet } = __m5;
const { warn: warn } = __m2;

const actions = new Map();

const MODIFIERS = {
  alt: 'alt',
  option: 'alt',
  ctrl: 'ctrl',
  control: 'ctrl',
  shift: 'shift',
  mayus: 'shift',
  meta: 'meta',
  cmd: 'meta',
  command: 'meta',
  super: 'meta',
};

const NAMED_KEYS = new Set([
  'escape', 'enter', 'return', 'space', 'spacebar', 'tab', 'backspace', 'delete', 'insert', 'home', 'end',
  'pageup', 'pagedown', 'up', 'down', 'left', 'right', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
  'pause', 'printscreen', 'capslock', 'numlock', 'scrolllock', ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`),
]);

// `NAMED_KEYS` acepta estos nombres, pero el navegador manda el valor canónico
// en `event.key`: sin normalizar, el atajo se guarda y nunca coincide.
const KEY_ALIASES = {
  return: 'enter',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
};

function normalizeKey(key) {
  const value = String(key || '').toLowerCase();
  if (value === ' ' || value === 'spacebar') return 'space';
  return KEY_ALIASES[value] || value;
}

/** Una tecla válida: un carácter, un nombre de tecla o F1–F12. */
function isKeyPart(part) {
  if (/^[a-z0-9]$/.test(part)) return true;
  if (NAMED_KEYS.has(part)) return true;
  return /^f([1-9]|1[0-2])$/.test(part);
}

/** `Alt+Shift+P` → {alt:true,shift:true,…,key:'p'} · cualquier basura → null */
function parseKeybind(str) {
  if (typeof str !== 'string' || !str.trim()) return null;
  const parts = String(str)
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (!parts.length) return null;

  const combo = { alt: false, ctrl: false, shift: false, meta: false, key: '' };
  for (const part of parts) {
    if (MODIFIERS[part]) combo[MODIFIERS[part]] = true;
    else if (isKeyPart(part)) {
      // `A+B` no es un atajo: antes se quedaba con la última tecla y el usuario
      // creía haber guardado una combinación que nunca podía coincidir.
      if (combo.key) return null;
      combo.key = normalizeKey(part);
    } else return null;
  }
  return combo.key ? combo : null;
}

function matchKeybind(combo, event) {
  if (!combo) return false;
  // `event.key` usa valores canónicos (`Enter`, `ArrowUp`), mientras que el
  // parser también acepta alias (`Return`, `Up`). Ambos lados se normalizan.
  const normalizada = normalizeKey(event.key);
  return (
    combo.alt === event.altKey &&
    combo.ctrl === event.ctrlKey &&
    combo.shift === event.shiftKey &&
    combo.meta === event.metaKey &&
    combo.key === normalizada
  );
}

function isTypingTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable === true) return true;
  const role = target.getAttribute?.('role');
  return role === 'textbox' || role === 'searchbox';
}

let comboCache = null;

function buildComboCache() {
  const keybinds = storeGet('keybinds') || {};
  const map = new Map();
  for (const id of actions.keys()) map.set(id, parseKeybind(keybinds[id]));
  return map;
}

function combos() {
  if (!comboCache) comboCache = buildComboCache();
  return comboCache;
}

function invalidateComboCache() {
  comboCache = null;
}

function register(id, label, fallback, options = {}) {
  actions.set(id, {
    id,
    label,
    fallback,
    allowWhileTyping: options.allowWhileTyping ?? (id === 'panel'),
  });
  const keybinds = storeGet('keybinds') || {};
  if (typeof keybinds[id] === 'string') return;
  setCombo(id, fallback);
}

function list() {
  return [...actions.values()];
}

function comboOf(id) {
  return combos().get(id) || null;
}

function bindGlobal(run) {
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat) return; // mantener pulsado no debe repetir la acción
      const map = combos();
      for (const action of actions.values()) {
        const combo = map.get(action.id);
        if (!combo) continue;
        if (!matchKeybind(combo, event)) continue;
        if (isTypingTarget(event.target) && !action.allowWhileTyping) continue;
        event.preventDefault?.();
        event.stopPropagation?.();
        run(action.id);
        return;
      }
    },
    true,
  );
}

function setCombo(id, value) {
  const current = storeGet('keybinds') || {};
  const combo = parseKeybind(value);
  if (value && !combo) {
    warn('atajo inválido, se ignora:', value);
    return false;
  }
  const next = combo ? String(value).trim() : '';
  if (current[id] === next) return true;
  storeSet('keybinds', { ...current, [id]: next });
  invalidateComboCache();
  return true;
}

function describe(value) {
  return parseKeybind(value) ? String(value).trim() : '—';
}

onChange((key) => {
  if (key === 'keybinds') invalidateComboCache();
});
return {
  invalidateComboCache: invalidateComboCache,
  register: register,
  list: list,
  comboOf: comboOf,
  bindGlobal: bindGlobal,
  setCombo: setCombo,
  describe: describe,
};
})();

/* ---- src/core/probe.js ---- */
const __m13 = (function () {
const { trackedErrors: trackedErrors } = __m2;
const { all: all, apply: apply, applyAll: applyAll, failureCount: failureCount, isActive: isActive, tickAll: tickAll } = __m6;
const { selectorReport: selectorReport } = __m3;
const { get: storeGet, set: storeSet } = __m5;

/**
 * Sonda de diagnóstico: fuerza todas las features contra el DOM que hay ahora
 * mismo y devuelve qué funcionó y qué se rompió. Se usa desde probe.html (con un
 * volcado del HTML de Twitch) y desde `TwitchPP.diagnostics.probe()`.
 * Restaura la configuración del usuario al terminar.
 */





function probe({ ticks = 2, root = document, dryRun = true } = {}) {
  const before = trackedErrors().length;
  const lista = all();
  const snapshot = lista.map((feature) => [feature.id, !!storeGet(feature.id)]);
  const porId = new Map(lista.map((feature) => [feature.id, feature]));
  const skipped = new Set();

  // La restauración va en un finally: si algo lanza a mitad, el panel se
  // queda con todas las features encendidas y la config del usuario persistida.
  try {
    for (const [id] of snapshot) {
      const feature = porId.get(id);
      // Una feature con efectos reales (pulsar Channel Points, navegar, llamar
      // a play()) no se enciende durante el diagnóstico: la sonda mediría el
      // DOM pero también reclamaría el cofre del usuario o lo sacaría del canal.
      if (dryRun && feature?.sideEffects) {
        skipped.add(id);
        if (storeGet(id)) {
          storeSet(id, false);
          apply(id);
        }
        continue;
      }
      storeSet(id, true);
    }
    applyAll(); // reactivar limpia los contadores de fallos
    for (let i = 0; i < ticks; i += 1) tickAll(Date.now() + i * 60_000, { force: true });

    const features = lista.map((feature) => ({
      id: feature.id,
      section: feature.section,
      hasTick: !!feature.tick,
      active: !skipped.has(feature.id) && isActive(feature.id),
      blocked: !skipped.has(feature.id) && typeof feature.when === 'function' && !isActive(feature.id),
      skipped: skipped.has(feature.id),
      errors: failureCount(feature.id),
    }));

    const selectors = selectorReport(root);
    const requiredSelectors = selectors.filter((row) => row.required);
    const errors = trackedErrors().slice(before);
    const evaluadas = features.filter((feature) => !feature.skipped);

    return {
      at: new Date().toISOString(),
      url: root.location?.href ?? '',
      features,
      selectors,
      errors,
      summary: {
        featuresOk: evaluadas.filter((feature) => feature.errors === 0).length,
        featuresTotal: evaluadas.length,
        featuresSkipped: features.length - evaluadas.length,
        // Los selectores opcionales (cofre, pausa, menú de usuario) no cuentan
        // como fallo cuando no existen: su ausencia es normal.
        selectorsOk: requiredSelectors.filter((row) => row.ok).length,
        selectorsTotal: requiredSelectors.length,
      },
    };
  } finally {
    for (const [id, enabled] of snapshot) storeSet(id, enabled);
    applyAll();
  }
}
return {
  probe: probe,
};
})();

/* ---- src/core/brand.js ---- */
const __m14 = (function () {
/** Identidad visible de la marca. Las URLs y las clases internas no cambian. */
const BRAND_NAME = 'Streamline';

/** Doble chevrón: el mismo símbolo en panel, menú, FAB e icono del userscript. */
const BRAND_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M8 9l7 7-7 7M16 9l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
return {
  BRAND_NAME: BRAND_NAME,
  BRAND_SVG: BRAND_SVG,
};
})();

/* ---- src/core/twitch.js ---- */
const __m15 = (function () {
const { qs: qs, qsAll: qsAll, isVisible: isVisible } = __m11;
const { select: select, selectAll: selectAll } = __m3;

/** Utilidades específicas de Twitch: nombres de canal, miniaturas, tooltips, contadores. */



const CDN = 'https://static-cdn.jtvnw.net/previews-ttv';
const RESERVED = new Set([
  'about', 'activate', 'admin', 'analytics', 'browse', 'clips', 'collections', 'community',
  'creators', 'dashboard', 'directory', 'downloads', 'drops', 'embed', 'friends', 'inventory',
  'jobs', 'legal', 'login', 'logout', 'messages', 'moderator', 'oauth', 'p', 'popout', 'prime',
  'privacy', 'revenue', 'roles', 'schedule', 'search', 'security', 'settings', 'signup', 'store',
  'subscriptions', 'team', 'teams', 'turbo', 'u', 'unban-requests', 'videos', 'wallet',
]);

const ALLOWED_HOSTS = new Set(['www.twitch.tv', 'twitch.tv', 'm.twitch.tv']);

/** `true` solo en las páginas donde el script tiene algo que hacer. */
function isTwitchPage(hostname = globalThis.location?.hostname || '') {
  return ALLOWED_HOSTS.has(String(hostname).toLowerCase());
}

function channelFromHref(href) {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return null;
  const first = href.split(/[\/?#]/).filter(Boolean)[0];
  if (!first) return null;

  let decoded;
  try {
    decoded = decodeURIComponent(first);
  } catch {
    // Un `%` suelto o una secuencia truncada no puede tumbar el router ni la
    // búsqueda de canales de la sidebar.
    return null;
  }

  // El segmento ya decodificado es el que se valida: `%2F` no es un nombre de
  // canal y `%64irectory` no puede colarse como si fuera un canal.
  if (!decoded || /[\/?#]/.test(decoded) || RESERVED.has(decoded.toLowerCase())) return null;
  return decoded.toLowerCase();
}

/** `true` si la URL lleva el marcador que Twitch pone al entrar en una raid. */
function isRaidUrl(href) {
  if (!href) return false;
  try {
    return new URL(href, 'https://www.twitch.tv').searchParams.get('referrer') === 'raid';
  } catch {
    return false;
  }
}

function channelFromCard(card) {
  const link =
    (card?.matches?.('a[href]') && card) ||
    (card &&
      (qs('a[href^="/"]', card) ||
        qs('[data-a-target="side-nav-link"], [data-a-target="side-nav-card-link"]', card)));
  return channelFromHref(link ? link.getAttribute('href') : null);
}

function sidebarTooltips() {
  return qsAll('.online-side-nav-channel-tooltip__body, [class*="online-side-nav-channel-tooltip"]')
    .filter((node) => {
      if (!node || !node.isConnected) return false;
      // Twitch reutiliza el tooltip anterior durante la transicion de salida y
      // lo deja aria-hidden. Sin este filtro nos enganchamos al viejo, el canal
      // no coincide y la miniatura no reaparece al volver al mismo canal.
      if (node.closest?.('[aria-hidden="true"]')) return false;
      try {
        const r = node.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      } catch {
        return false;
      }
    });
}

function visibleChannels(limit = 8) {
  const out = [];
  const seen = new Set();
  for (const link of qsAll('nav a[href^="/"]')) {
    const channel = channelFromHref(link.getAttribute('href'));
    if (!channel || seen.has(channel)) continue;
    seen.add(channel);
    out.push(channel);
    if (out.length >= limit) break;
  }
  return out;
}

function thumbnailUrl(channel, width = 320) {
  const user = String(channel || '').trim().toLowerCase();
  const w = Math.max(160, Math.min(1280, Math.round(Number(width) || 320)));
  const h = Math.round((w * 9) / 16);
  return `${CDN}/live_user_${user}-${w}x${h}.jpg`;
}

/**
 * ¿Twitch está en tema oscuro? Primero la clase que Twitch usa y, si no está,
 * se deduce del color de fondo real (sirve para cuando cambian el marcado).
 */
function isDarkTheme() {
  const html = document.documentElement;
  const body = document.body;

  // La clase explicita del documento manda. Twitch deja nodos ocultos con
  // `tw-root--theme-dark` (sus CSS vars por capas); buscarlos hacia abajo daba
  // un falso positivo y aplicaba OLED sobre el tema claro. Por eso ya no se
  // usa `qs('.tw-root--theme-dark')`.
  if (html?.classList.contains('tw-root--theme-light')) return false;
  if (body?.classList.contains('tw-root--theme-light')) return false;
  if (html?.classList.contains('tw-root--theme-dark')) return true;
  if (body?.classList.contains('tw-root--theme-dark')) return true;

  // La luminancia se lee del <html> y NO del <body>, a proposito.
  //
  // `dark-mode` pone `%SCOPE% body { background-color: #000000 !important }`
  // cuando esta activa, asi que leer el cuerpo era leerse a si mismo: el script
  // pintaba la pagina de negro y la deteccion contestaba "es oscuro", con lo
  // cual la feature no podia apagarse nunca y el ajuste "solo en tema oscuro de
  // Twitch" no podia cumplirse.
  //
  // El <html> si lo deja intacto. Pero suele ser transparente, y un fondo
  // transparente no dice nada del tema, asi que se comprueba que sea opaco.
  // Si no se sabe, se devuelve true, que es lo que se hacia antes y lo mas
  // conservador: sin pruebas, no se toca.
  const raw = String(getComputedStyle(document.documentElement)?.backgroundColor || '');
  const partes = raw.match(/[\d.]+/g) || [];
  if (partes.length >= 3) {
    const alfa = partes.length > 3 ? Number(partes[3]) : 1;
    const [r, g, b] = partes.map(Number);
    if (alfa !== 0 && ![r, g, b].some(Number.isNaN)) {
      return (r * 299 + g * 587 + b * 114) / 1000 < 128;
    }
  }
  return true;
}

function hoverDialog() {
  // 1. Selector directo para el tooltip moderno de la sidebar de Twitch
  // 1. Tooltip vivo: el primero que no este siendo retirado por la transicion
  const live = sidebarTooltips()[0];
  if (live) {
    return live.closest('[tabindex="0"], .tw-dialog-layer, [role="dialog"], [role="tooltip"]') || live.parentElement || live;
  }

  const tooltipBody = qs('.online-side-nav-channel-tooltip__body, [class*="online-side-nav-channel-tooltip"]');
  if (tooltipBody && tooltipBody.isConnected) {
    return tooltipBody.closest('[tabindex="0"], .tw-dialog-layer, [role="dialog"], [role="tooltip"]') || tooltipBody.parentElement || tooltipBody;
  }

  // 2. Globos y capas de diálogo estándar
  const layers = qsAll('.tw-balloon, [data-a-target="tw-balloon"], [role="tooltip"], .tw-dialog-layer, [role="dialog"]');
  for (const layer of layers) {
    if (layer.offsetParent === null && layer !== document.body) continue;
    if (isVisible(layer)) return layer;
  }
  return null;
}

let cachedUser = null;
let cachedUserAt = 0;
const USER_TTL = 30_000;

/**
 * Usuario conectado, con varias fuentes.
 *
 * El menú de usuario ya no lleva `img[alt]` y su `aria-label` en español es
 * solo "Menú de usuario": el nombre no está ahí. La fuente fiable es
 * `localStorage.twilight-user`, que Twitch mantiene con `login` y
 * `displayName`. El DOM queda como respaldo para cuando la clave no existe o
 * el navegador la bloquea.
 */
function currentUser() {
  const now = Date.now();
  if (cachedUser && now - cachedUserAt < USER_TTL) return cachedUser;

  let login = '';
  let display = '';
  let source = '';

  try {
    const raw = globalThis.localStorage?.getItem('twilight-user');
    if (raw) {
      const data = JSON.parse(raw);
      login = String(data?.login || '').trim();
      display = String(data?.displayName || data?.display_name || '').trim();
      if (login || display) source = 'storage';
    }
  } catch {
    /* localStorage bloqueado o JSON inválido: se sigue con el DOM */
  }

  if (!login && !display) {
    // No es una feature: que el menú falte no debe degradar su salud.
    const toggle = select('userMenu', document, { track: false });
    if (toggle) {
      const img = qs('img[alt]', toggle);
      if (img?.alt) {
        display = img.alt.trim();
        source = 'dom';
      }
      const labelled = toggle.querySelector?.('[data-a-user]');
      if (!display && labelled) {
        display = String(labelled.getAttribute('data-a-user') || '').trim();
        source = 'dom';
      }
      const label = toggle.getAttribute('aria-label') || '';
      const match =
        label.match(/^(.+?)[''\u2019]s\s+user\s+menu/i) ||
        label.match(/^User menu\s*[-–]\s*(.+)/i) ||
        label.match(/^Menú de usuario\s*[-–]\s*(.+)/i) ||
        label.match(/^Menu utilisateur\s*[-–]\s*(.+)/i) ||
        label.match(/^Benutzermenü\s*[-–]\s*(.+)/i);
      if (!display && match) {
        display = match[1].trim();
        source = 'dom';
      }
    }
  }

  if (!login && !display) {
    cachedUser = null;
    cachedUserAt = now;
    return null;
  }

  cachedUser = {
    login: (login || display).toLowerCase(),
    display: display || login,
    source,
  };
  cachedUserAt = now;
  return cachedUser;
}

/** Nombre de usuario del usuario conectado (para menciones). */
function currentUsername() {
  return currentUser()?.login || null;
}

/** Se llama al cambiar de cuenta o de ruta para no arrastrar el nombre anterior. */
function resetUserCache() {
  cachedUser = null;
  cachedUserAt = 0;
}

function usernameOf(message) {
  const node = qs('.chat-line__username, [data-a-target="chat-message-username"]', message);
  const text = node ? (node.textContent || '').trim() : '';
  return text ? text.toLowerCase() : null;
}

function chatLines(root = document) {
  return selectAll('chat.line', root);
}

function chatContainer() {
  return select('chat.container');
}

function messageText(message) {
  const body = qs('.chat-line__message, [data-a-target="chat-line-message-body"]', message);
  return (body ? body.textContent : message.textContent) || '';
}

/**
 * Contador de viewers parseado a número.
 * Soporta: "1.2K", "12.3K", "1.2M", "1,2 mil", "1.234", etc.
 */
function viewerCount() {
  const node = select('viewerCount');
  if (!node) return null;
  const text = (node.textContent || '').trim();
  return parseViewerText(text);
}

/**
 * Parsea texto de viewers con multiplicadores (K, M, mil).
 * Maneja separadores decimales y de miles correctamente.
 */
function parseViewerText(txt) {
  if (!txt) return null;

  const t = txt.toLowerCase().replace(/\s+/g, '');
  const m = t.match(/^([\d.,]+)\s*(mil|k|m|b)?$/);
  if (!m) return null;

  let num = m[1];
  const suf = m[2] || '';

  // Decidir si coma/punto es decimal o miles
  const lastComma = num.lastIndexOf(',');
  const lastDot = num.lastIndexOf('.');

  if (lastComma > -1 && lastDot > -1) {
    // Ambos presentes: la última ocurrencia es el decimal
    if (lastComma > lastDot) {
      num = num.replace(/\./g, '').replace(',', '.');
    } else {
      num = num.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    // Solo coma: si son 3 dígitos después, es miles; si no, es decimal
    const after = num.length - lastComma - 1;
    if (after === 3) num = num.replace(/,/g, '');
    else num = num.replace(',', '.');
  } else if (lastDot > -1) {
    // Solo punto: si son 3 dígitos después y hay más números, es miles
    const after = num.length - lastDot - 1;
    if (after === 3 && num.length > 4) num = num.replace(/\./g, '');
  }

  const base = parseFloat(num);
  if (!isFinite(base)) return null;

  const mult = { mil: 1e3, k: 1e3, m: 1e6, b: 1e9 }[suf] || 1;
  return Math.round(base * mult);
}
return {
  isTwitchPage: isTwitchPage,
  channelFromHref: channelFromHref,
  isRaidUrl: isRaidUrl,
  channelFromCard: channelFromCard,
  sidebarTooltips: sidebarTooltips,
  visibleChannels: visibleChannels,
  thumbnailUrl: thumbnailUrl,
  isDarkTheme: isDarkTheme,
  hoverDialog: hoverDialog,
  currentUser: currentUser,
  currentUsername: currentUsername,
  resetUserCache: resetUserCache,
  usernameOf: usernameOf,
  chatLines: chatLines,
  chatContainer: chatContainer,
  messageText: messageText,
  viewerCount: viewerCount,
  parseViewerText: parseViewerText,
};
})();

/* ---- src/core/report.js ---- */
const __m16 = (function () {
const { BRAND_NAME: BRAND_NAME } = __m14;
const { status: catalogStatus } = __m9;
const { capabilities: capabilities, storageProbe: storageProbe } = __m1;
const { trackedErrors: trackedErrors } = __m2;
const { snapshot: perfSnapshot } = __m10;
const { statuses: statuses } = __m6;
const { brokenSelectors: brokenSelectors, promovidosRemotamente: promovidosRemotamente } = __m3;
const { currentUsername: currentUsername, isDarkTheme: isDarkTheme } = __m15;
const { VERSION: VERSION } = __m8;

/** Informe de una línea por dato, pensado para pegar en un issue. */










function report() {
  const list = statuses();
  const active = list.filter((feature) => feature.active).map((feature) => feature.id);
  const blocked = list.filter((feature) => feature.enabled && !feature.active).map((feature) => feature.id);
  const failing = list.filter((feature) => feature.failures > 0).map((feature) => `${feature.id} (${feature.failures})`);
  const dead = brokenSelectors().map((row) => row.key);
  // Solo las claves donde el catálogo remoto ha cambiado el ganador. Es la
  // información que hace falta para decidir si un fix del repo era acertado.
  const promovidos = promovidosRemotamente()
    .map((p) => `${p.key}=${p.candidato}`)
    .join(', ');
  const catalog = catalogStatus();
  const apis = capabilities();
  const perf = perfSnapshot();
  const storage = storageProbe();
  const brave = Boolean(globalThis.navigator?.brave);
  const online = globalThis.navigator?.onLine !== false;
  const login = currentUsername();
  const theme = isDarkTheme() ? 'oscuro' : 'claro';

  const lines = [
    `${BRAND_NAME} v${VERSION}`,
    `gestor de scripts: ${apis.gestor}`,
    `navegador: ${globalThis.navigator?.userAgent || 'desconocido'} · Brave: ${brave ? 'sí' : 'no'}`,
    `conexión: ${online ? 'online' : 'offline'}`,
    `sesión: ${login || 'no detectada'}`,
    `tema: ${theme}`,
    `persistencia: ${storage.backend}; ${storage.persisted ? 'sobrevive a recargas' : 'no verificada (recarga y vuelve a mirar)'}`,
    `página: ${location.pathname}`,
    `arranque: ${perf.arranqueMs === null ? 'no medido' : `${perf.arranqueMs} ms`}`,
    `ticks: ${perf.ticks} (${perf.ticksPorSegundo}/s) · consultas: ${perf.consultas} · mutaciones: ${perf.mutaciones}`,
    `features activas: ${active.join(', ') || '—'}`,
    `features bloqueadas por condición: ${blocked.join(', ') || '—'}`,
    `features con errores: ${failing.join(', ') || '—'}`,
    `selectores sin resolver: ${dead.join(', ') || '—'}`,
    `ganadores remotos: ${promovidos || 'ninguno'}`,
    `APIs ausentes: ${apis.ausentes.join(', ') || 'ninguna'}`,
    `catálogo: rev. ${catalog.revision || 'local'}${catalog.remote ? '' : ' (sin remoto)'}${catalog.error ? ` — ${catalog.error}` : ''}`,
  ];
  for (const entry of trackedErrors().slice(-5)) lines.push(`error: ${entry.scope}: ${entry.message}`);
  return lines.join('\n');
}
return {
  report: report,
};
})();

/* ---- src/core/router.js ---- */
const __m17 = (function () {
const { emit: emit } = __m0;
const { log: log } = __m2;
const { getValue: getValue, setValue: setValue } = __m1;
const { channelFromHref: channelFromHref } = __m15;

/** Detección de navegación SPA (Twitch no recarga la página al cambiar de canal). */





const CLAVE = 'nav.log';
const MAX = 30;

let routeSeq = 0;
let bound = false;
let lastRoute = null;

/**
 * Historial de navegacion, para averiguar que hace Twitch cuando nos saca de
 * donde estamos. Vive en memoria y solo se escribe al almacenamiento cuando la
 * pagina se va, que es justo cuando hay que conservarlo: si no, un salto con
 * recarga se llevaria por delante la evidencia.
 */
let entradas = [];
let salida = null;

function cargar() {
  const guardado = getValue(CLAVE, null);
  if (!guardado) return;
  if (Array.isArray(guardado.entradas)) entradas = guardado.entradas.slice(-MAX);
  if (guardado.salida) salida = guardado.salida;
}

/** Ultimo estado conocido: las rutas y, si hubo recarga, de donde salimos. */
function navegacion() {
  return {
    entradas: [...entradas],
    salida,
    actual: lastRoute ? { path: lastRoute.path, canal: lastRoute.channel } : null,
  };
}

function currentRoute(razon = 'navigation') {
  const path = typeof location !== 'undefined' ? location.pathname : '/';
  // `/directory` o `/settings` no son canales. Antes se tomaba el primer
  // segmento tal cual, así que features como el resaltado de menciones creían
  // estar en el canal "directory".
  const channel = channelFromHref(path) || '';
  const now = Date.now();
  const route = {
    seq: ++routeSeq,
    path,
    channel,
    canal: channel,
    anterior: lastRoute ? lastRoute.channel : null,
    tiempoVisible: lastRoute ? now - lastRoute.at : 0,
    razon,
    at: now,
  };
  lastRoute = route;
  return route;
}

function notify(razon = 'navigation') {
  const route = currentRoute(razon);
  entradas.push({ seq: route.seq, path: route.path, razon, at: route.at });
  if (entradas.length > MAX) entradas = entradas.slice(-MAX);
  log('ruta:', route.path);
  emit('route', route);
  if (typeof window !== 'undefined' && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent('twpp:route', { detail: route }));
  }
}

function patch(type) {
  if (typeof history === 'undefined') return;
  const original = history[type];
  if (typeof original !== 'function') return;
  history[type] = function patched(...args) {
    const result = original.apply(this, args);
    notify(type);
    return result;
  };
}

/**
 * Al irse la pagina se guarda de donde salimos. Si luego el script arranca
 * otra vez en otro canal, la comparacion de las dos rutas dice si Twitch
 * recarga la pagina o solo cambia la ruta.
 */
function alSalir() {
  salida = {
    path: lastRoute ? lastRoute.path : null,
    canal: lastRoute ? lastRoute.channel : null,
    at: Date.now(),
  };
  setValue(CLAVE, { entradas, salida });
}

function start() {
  if (bound) return;
  bound = true;
  cargar();
  patch('pushState');
  patch('replaceState');
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('popstate', () => notify('popstate'));
    window.addEventListener('hashchange', () => notify('hashchange'));
    window.addEventListener('pagehide', alSalir);
  }
  notify('initial');
}
return {
  navegacion: navegacion,
  currentRoute: currentRoute,
  start: start,
};
})();

/* ---- src/core/scheduler.js ---- */
const __m18 = (function () {
const { debounce: debounce, onIdle: onIdle, throttle: throttle } = __m11;
const { log: log, track: track } = __m2;
const { contar: contar, registrarTick: registrarTick } = __m10;
const { tickAll: tickAll } = __m6;
const { select: select } = __m3;
const { emit: emit } = __m0;

/**
 * Scheduler: un único latido en vez de un bucle agresivo por feature.
 * Se despierta por eventos (mutaciones, cambio de ruta, visibilidad) y cada
 * feature decide su frecuencia con `interval`. Se detiene con la pestaña oculta.
 */







const HEARTBEAT = 400;
const MIN_RUN_GAP = 200;

let timer = null;
let observer = null;
let queued = false;
let running = false;
let lastRunTime = 0;

const tareas = new Set();

/**
 * Tarea periódica que no pertenece a ninguna feature (por ejemplo, reconciliar
 * la UI con un botón nativo de Twitch). Se ejecuta con el mismo latido y se
 * detiene con la pestaña oculta, sin sumar otro `setInterval`. Devuelve la
 * funcion para darla de baja.
 */
function every(intervalo, fn) {
  const tarea = { intervalo: Math.max(100, Number(intervalo) || 1000), fn, ultima: 0 };
  tareas.add(tarea);
  return () => tareas.delete(tarea);
}

function runTasks(now) {
  for (const tarea of tareas) {
    if (now - tarea.ultima < tarea.intervalo) continue;
    tarea.ultima = now;
    try {
      tarea.fn(now);
    } catch (error) {
      track('scheduler:task', error);
    }
  }
}

function run() {
  if (running || document.hidden) return;
  const now = Date.now();
  if (now - lastRunTime < MIN_RUN_GAP) return;
  lastRunTime = now;
  running = true;
  try {
    // Reenganchar en cada latido cubre el caso de que Twitch sustituya una
    // raíz sin cambiar de ruta. Son tres `querySelector` cada 400 ms, mucho
    // más barato que el escaneo que hacen las features.
    attachTargets();
    registrarTick();
    tickAll(now);
    runTasks(now);
  } finally {
    running = false;
  }
}

function request() {
  if (queued) return;
  queued = true;
  onIdle(() => {
    queued = false;
    run();
  });
}

// Los nodos observados se recuerdan para no registrar el mismo target dos
// veces. Tiene que ser un Set y no un WeakSet: al parar (pestaña oculta) el
// observer se destruye, y un WeakSet no se puede vaciar, así que al volver los
// nodos seguían "vistos" y el nuevo observer no observaba ninguno.
let observedTargets = new Set();

function attachTargets() {
  if (!observer || typeof document === 'undefined') return;

  // Las raíces vivas de Twitch no son las que estaban cuando se escribió esto:
  // `[data-a-target="side-nav-bar"]` y `[data-a-target="chat-room-component-layout"]`
  // devuelven 0 nodos. Se resuelven por el registro central para que un cambio
  // de Twitch o del catálogo remoto se arregle en un solo sitio.
  const chatRoot = select('chat.root', document, { track: false });
  const targets = [
    select('sideNav.root', document, { track: false }),
    chatRoot || select('chat.container', document, { track: false }),
    select('player', document, { track: false }),
  ].filter(Boolean);

  // Un nodo reemplazado por Twitch deja de estar conectado. Si no se retira,
  // el Set crece durante toda la sesión y conserva DOM muerto.
  for (const target of observedTargets) {
    if (!target.isConnected) observedTargets.delete(target);
  }

  for (const target of targets) {
    if (!observedTargets.has(target)) {
      observedTargets.add(target);
      observer.observe(target, { childList: true, subtree: true });
    }
  }
}

function observe() {
  if (observer || typeof MutationObserver !== 'function') return;
  const signal = throttle(() => {
    contar('mutaciones');
    attachTargets();
    request();
  }, 400);
  observer = new MutationObserver(signal);
  attachTargets();
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: false });
  }
}

function start() {
  if (timer) return;
  observe();
  timer = setInterval(run, HEARTBEAT);
  document.addEventListener('visibilitychange', onVisibility);
  request();
  log('scheduler iniciado');
}

function stop() {
  clearInterval(timer);
  timer = null;
  observer?.disconnect();
  observer = null;
  observedTargets.clear();
}

function onVisibility() {
  if (document.hidden) {
    stop();
    return;
  }
  start();
  request();
  emit('scheduler:resumed');
}

function kick() {
  request();
}

const scheduleRoute = debounce(() => {
  attachTargets();
  request();
}, 120);

function isRunning() {
  return !!timer;
}
return {
  every: every,
  request: request,
  start: start,
  stop: stop,
  kick: kick,
  scheduleRoute: scheduleRoute,
  isRunning: isRunning,
};
})();

/* ---- src/core/toast.js ---- */
const __m19 = (function () {
const { BRAND_NAME: BRAND_NAME } = __m14;
const { log: log } = __m2;

let host = null;
const queue = [];

function setHost(node) {
  host = node;
  while (queue.length && host) {
    const item = queue.shift();
    if (Array.isArray(item)) show(item[0], item[1]);
    else show(item);
  }
}

function show(message, duration = 1800) {
  if (!host) {
    console.info(`[${BRAND_NAME}] ${message}`);
    log('toast (sin host):', message);
    queue.push([message, duration]);
    return;
  }
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = String(message);
  host.appendChild(node);
  requestAnimationFrame(() => node.classList.add('in'));
  setTimeout(() => {
    node.classList.remove('in');
    setTimeout(() => node.remove(), 220);
  }, duration);
}
return {
  setHost: setHost,
  show: show,
};
})();

/* ---- src/core/updater.js ---- */
const __m20 = (function () {
const { getJson: getJson, getValue: getValue, openInTab: openInTab, setValue: setValue } = __m1;
const { log: log } = __m2;
const { get: storeGet } = __m5;
const { LATEST_URL: LATEST_URL, REPO_URL: REPO_URL, SCRIPT_URL: SCRIPT_URL, VERSION: VERSION } = __m8;

/**
 * Auto-actualización.
 *
 * Tampermonkey/Greasemonkey resuelven la instalación con @updateURL/@downloadURL.
 * Este módulo sirve para dos cosas:
 *  - avisar en el panel en cuanto hay una versión nueva (sin recargar Twitch)
 *  - abrir el instalador con un clic
 * Compara contra dist/latest.json, que genera `npm run build`.
 */





const LAST_CHECK_KEY = 'twpp.update.lastCheck';
const DAY = 24 * 60 * 60 * 1000;

function parseVersion(value) {
  const parts = String(value || '')
    .split('-')[0]
    .split('.')
    .map((part) => parseInt(String(part).replace(/[^\d]/g, ''), 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

/** `true` si `candidate` es más reciente que `current`. */
function isNewer(candidate, current) {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

async function check({ force = false, timeout = 6000 } = {}) {
  if (!force) {
    const last = getValue(LAST_CHECK_KEY, 0);
    if (last && Date.now() - last < DAY) return { skipped: true, version: VERSION };
  }

  const data = await getJson(LATEST_URL, { timeout });
  // Solo se marca la comprobación cuando el repo contestó. Si se marca antes,
  // un fallo de red deja al usuario sin reintentar hasta el día siguiente.
  if (!data) return { error: 'sin respuesta del repo' };
  setValue(LAST_CHECK_KEY, Date.now());

  const latest = String(data.version || '');
  const result = {
    version: VERSION,
    latest,
    update: !!latest && isNewer(latest, VERSION),
    notes: String(data.notes || '').slice(0, 1200),
    publishedAt: String(data.publishedAt || ''),
    repo: REPO_URL,
  };
  log('actualización', result);
  return result;
}

/** Abre el instalador de Tampermonkey con la versión publicada. */
function install() {
  openInTab(SCRIPT_URL);
}

function shouldCheck() {
  return !!storeGet('autoUpdate');
}
return {
  parseVersion: parseVersion,
  isNewer: isNewer,
  check: check,
  install: install,
  shouldCheck: shouldCheck,
};
})();

/* ---- src/features/chat-pause.js ---- */
const __m21 = (function () {
const { emit: emitBus } = __m0;
const { isVisible: isVisible } = __m11;
const { select: select } = __m3;
const { show: toast } = __m19;

/**
 * Pausa de chat.
 *
 * Usa el botón nativo de Twitch cuando existe; si no, congela el scroll del
 * contenedor de mensajes. Se mantiene vivo aunque Twitch recree el nodo.
 */





const RESET_AFTER_MISSES = 5;

const state = {
  active: false,
  mode: null, // 'native' | 'scroll' | null
  el: null,
  top: 0,
  userScrolling: false,
  onScroll: null,
  onUser: null,
  userTimer: null,
  native: null,
  missedChecks: 0,
};

function emitChange() {
  try {
    emitBus('chatPause:change', { active: state.active, mode: state.mode });
  } catch {
    /* ignore */
  }
}

function nativeButton() {
  const button = select('pauseChat');
  return button && isVisible(button) ? button : null;
}

/** Twitch cambia el aria-label cuando el chat está pausado por su propio botón. */
function nativeSaysPaused(button) {
  return /resume|reanudar/i.test(button?.getAttribute('aria-label') || '');
}

function findScrollable() {
  const container = select('chat.container');
  if (!container) return null;
  // El recorrido empieza en el contenedor y NO en su padre. El contenedor es
  // justamente el elemento con scroll (`chat-scrollable-area__message-container`),
  // así que empezarlo en el padre lo saltaba entero: el bucle no encontraba
  // nada deslizable y caía al fallback, que devolvía un nodo que no tiene
  // scroll. Forzar `scrollTop` sobre un nodo que no desliza no hace nada, así
  // que pausar el chat no pausaba nada.
  let node = container;
  while (node && node !== document.body) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return container;
}

function detach() {
  if (!state.el) return;
  state.el.removeEventListener('scroll', state.onScroll);
  state.el.removeEventListener('wheel', state.onUser);
  state.el.removeEventListener('touchmove', state.onUser);
  clearTimeout(state.userTimer);
  state.userTimer = null;
  // El temporizador de la rueda es lo único que devolvía este flag a false.
  // Si se cancela al reanudar, la siguiente pausa se quedaría creyendo que el
  // usuario sigue moviendo el scroll y no volvería a bloquearlo.
  state.userScrolling = false;
  state.el = null;
}

function attach() {
  const node = findScrollable();
  if (!node) return false;
  if (node === state.el) return true;
  detach();

  state.el = node;
  state.onScroll = () => {
    if (!state.active || !state.el || state.userScrolling) return;
    if (Math.abs(state.el.scrollTop - state.top) > 1) state.el.scrollTop = state.top;
  };
  state.onUser = () => {
    state.userScrolling = true;
    clearTimeout(state.userTimer);
    state.userTimer = setTimeout(() => {
      state.userScrolling = false;
      if (state.el) state.top = state.el.scrollTop;
    }, 150);
  };
  node.addEventListener('scroll', state.onScroll, { passive: true });
  node.addEventListener('wheel', state.onUser, { passive: true });
  node.addEventListener('touchmove', state.onUser, { passive: true });
  return true;
}

const ChatPause = {
  isActive() {
    return state.active;
  },

  pause() {
    const native = nativeButton();
    if (native) {
      // `pause()` debe asegurar que el chat queda pausado, no alternar. Si Twitch
      // ya lo tenía pausado, pulsar el botón lo reanudaría.
      if (nativeSaysPaused(native)) {
        state.active = true;
        state.mode = 'native';
        state.native = native;
        state.missedChecks = 0;
        emitChange();
        return true;
      }
      native.click();
      state.active = true;
      state.mode = 'native';
      state.native = native;
      state.missedChecks = 0;
      toast('Chat pausado');
      emitChange();
      return true;
    }
    if (!attach()) return false;
    state.top = state.el.scrollTop;
    state.active = true;
    state.mode = 'scroll';
    state.missedChecks = 0;
    toast('Chat pausado');
    emitChange();
    return true;
  },

  resume() {
    if (state.mode === 'native') {
      // Twitch puede reemplazar el botón entre dos ticks de `ensure()`. Si se
      // pulsa la referencia vieja, que ya está desconectada, el chat sigue
      // pausado y el panel vuelve a marcarlo como pausado al siguiente tick.
      const current = nativeButton();
      const button = current || (state.native?.isConnected ? state.native : null);
      if (button && nativeSaysPaused(button)) button.click();
    }
    state.native = null;
    state.active = false;
    state.mode = null;
    state.missedChecks = 0;
    detach();
    toast('Chat reanudado');
    emitChange();
    return true;
  },

  toggle() {
    return state.active ? this.resume() : this.pause();
  },

  /** Lo llama el scheduler: reconcilia con Twitch y recoloca el scroll si recreó el contenedor. */
  ensure() {
    if (!state.active) {
      if (state.mode === null) {
        const native = nativeButton();
        if (native && nativeSaysPaused(native)) {
          state.active = true;
          state.mode = 'native';
          state.native = native;
          state.missedChecks = 0;
          emitChange();
        }
      }
      return;
    }
    if (state.mode === 'native') {
      const current = nativeButton();
      if (current && nativeSaysPaused(current)) {
        state.native = current;
        state.missedChecks = 0;
        return;
      }
      state.missedChecks += 1;
      if (state.missedChecks < RESET_AFTER_MISSES) {
        return; // Twitch re-renderizó el botón temporalmente
      }
      // El botón nativo desapareció o ya no dice "Resume": Twitch desbloqueó el chat
      state.native = null;
      state.active = false;
      state.mode = null;
      state.missedChecks = 0;
      detach();
      emitChange();
      return;
    }
    if (state.mode === 'scroll') {
      if (!state.el || !state.el.isConnected) {
        attach();
        if (state.el) state.top = state.el.scrollTop;
      }
    }
  },
};
return {
  ChatPause: ChatPause,
};
})();

/* ---- src/features/auto-claim.js ---- */
const __m22 = (function () {
const { isVisible: isVisible, qs: qs } = __m11;
const { log: log } = __m2;
const { defineFeature: defineFeature } = __m6;
const { select: select, selectAll: selectAll } = __m3;
const { show: toast } = __m19;
const { get: storeGet } = __m5;

/** Reclamo automático de Channel Points. */







const CLAIM_HINT = /bonificaci[oó]n|b[oóô]nus|bonus|бонус|claim|reclamar|resgatar|abholen|réclamer/i;
const FORBIDDEN_HINT = /saldo|balance|potenciador|reward|recompensa|suscripci[oó]n|subscription/i;
const FORBIDDEN_CONTEXT = '[data-a-target="top-nav-container"], [data-a-target="user-menu-toggle"], [data-a-target="user-menu-button"], nav[aria-label*="Primary" i]';
const CLAIM_CONTEXT = '[data-a-target="community-points-summary"], [data-test-selector="community-points-summary"], .community-points-summary';

let lastClick = 0;

function cooldown() {
  const seconds = Number(storeGet('claimCooldown'));
  return (Number.isFinite(seconds) ? seconds : 2.5) * 1000;
}

function isClaimButton(btn) {
  if (!btn) return false;
  const target = btn.tagName === 'BUTTON' ? btn : btn.closest?.('button') || btn;
  if (!target) return false;

  // Nunca pulsar botones en la barra superior o menús de usuario
  if (target.closest?.(FORBIDDEN_CONTEXT)) return false;

  const label = (target.getAttribute?.('aria-label') || target.textContent || '').trim();
  if (FORBIDDEN_HINT.test(label)) return false;

  // El icono del cofre es prueba suficiente, esté donde esté.
  if (target.querySelector?.('.claimable-bonus__icon, [data-test-selector="claimable-bonus-icon"]')) return true;
  if (target.classList?.contains?.('claimable-bonus__icon') || target.className?.includes?.('claimable-bonus__icon')) return true;

  // Una coincidencia solo por texto no basta: un botón de recompensa puede
  // decir "Reclamar" y no ser el cofre. Sin icono, exigimos el contexto de
  // puntos de canal, que es donde Twitch pinta la bonificación.
  if (!target.closest?.(CLAIM_CONTEXT)) return false;
  if (CLAIM_HINT.test(label)) return true;

  return false;
}

function findButton() {
  const direct = select('claimBonus');
  if (direct) {
    const btn = direct.tagName === 'BUTTON' ? direct : direct.closest('button') || qs('button', direct);
    if (btn && isClaimButton(btn)) return btn;
  }

  for (const summary of selectAll('channelPoints')) {
    for (const button of summary.querySelectorAll('button')) {
      if (isClaimButton(button)) return button;
    }
  }
  return null;
}

defineFeature({
  id: 'autoClaim',
  label: 'Auto Channel Points',
  section: 'auto',
  default: true,
  sideEffects: true,
  interval: 1200,
  settings: [
    { key: 'claimDryRun', label: 'Solo detectar (no pulsar)', type: 'bool', default: false },
    { key: 'claimCooldown', label: 'Espera mínima (s)', type: 'number', default: 2.5, min: 0.5, max: 60, step: 0.5 },
  ],
  tick(now) {
    if (storeGet('claimDryRun')) return;
    const button = findButton();
    if (!button || !isVisible(button)) return;
    if (now - lastClick < cooldown()) return;
    lastClick = now;

    try {
      button.click();
    } catch {
      return;
    }

    setTimeout(() => {
      const still = findButton();
      if (still === button && isVisible(still)) return;
      log('channel points reclamados');
      toast('Channel Points reclamados');
    }, 250);
  },
  onDisable() {
    lastClick = 0;
  },
});
return {
  isClaimButton: isClaimButton,
};
})();

/* ---- src/features/auto-reconnect.js ---- */
const __m23 = (function () {
const { log: log } = __m2;
const { defineFeature: defineFeature, anotarMotivo: anotarMotivo, limpiarMotivo: limpiarMotivo } = __m6;
const { selectAll: selectAll } = __m3;
const { get: storeGet } = __m5;

/**
 * Reconexion cuando el directo se corta a mitad.
 *
 * Detecta que el player se ha congelado y lo despierta. NO evita que un directo
 * termine: eso no puede hacerse desde un navegador, porque el video viene del
 * servidor del streamer y cuando deja de emitir no hay datos que reproducir.
 * Aqui solo se recupera de un corte mientras el canal sigue emitiendo.
 */





const ID = 'autoReconnect';

const SONDEO = 1000;
const GRACIA = 8000;
const MAX_INTENTOS = 4;

/**
 * `document.hidden` para el heartbeat del scheduler (`scheduler.js`), asi que un
 * tick no serviria de nada justo cuando mas hace falta: el directo se corta
 * mientras se esta haciendo otra cosa. Por eso esta feature lleva su propio
 * temporizador en vez de usar `tick`.
 */
let temporizador = null;
let ultimoVideo = null;
let ultimoTiempo = -1;
let ultimoAvance = 0;
let reintentando = false;
let proximoIntento = 0;
let intentos = 0;
let agotado = false;

function opcion(clave, defecto) {
  const valor = Number(storeGet(clave));
  return Number.isFinite(valor) && valor > 0 ? valor : defecto;
}

function esperaBase() {
  return opcion('reconnectBase', 5) * 1000;
}

function esperaTope() {
  return opcion('reconnectMax', 60) * 1000;
}

/** Espera del siguiente intento: 5s, 10s, 20s, 40s... hasta el tope. */
function espera(intento) {
  return Math.min(esperaBase() * 2 ** (intento - 1), esperaTope());
}

function sinIntento() {
  reintentando = false;
  proximoIntento = 0;
  intentos = 0;
  agotado = false;
}

/** El player esta bien: se olvida cualquier intento en curso. */
function funcionando() {
  sinIntento();
  limpiarMotivo(ID);
}

function recargarPagina() {
  log('reconexion: se recarga la pagina como ultimo recurso');
  location.reload();
  return true;
}

/**
 * Intenta despertar el player. Primero `play()`, que resuelve casi todos los
 * cortes. La recarga es el ultimo recurso y va apagada por defecto: recargar en
 * bucle puede provocar que Twitch bloquee la IP, y eso no debe pasar sin que
 * quien lo usa lo haya pedido.
 */
function intentar(video, ahora) {
  // Sin esto, al agotar los intentos se reiniciaba el contador y vuelta a
  // empezar: un bucle infinito con pausas entre lotes.
  if (agotado) return;

  if (intentos >= MAX_INTENTOS) {
    if (!storeGet('reconnectReload')) {
      agotado = true;
      anotarMotivo(
        ID,
        `el directo lleva congelado y se han agotado los ${MAX_INTENTOS} intentos`,
      );
      return;
    }
    recargarPagina();
    return;
  }

  intentos += 1;
  reintentando = true;
  proximoIntento = ahora + espera(intentos);

  const prometido = video.play();
  if (prometido && typeof prometido.catch === 'function') {
    prometido.catch(() => {
      // play() rechaza cuando el player todavia no puede. El siguiente
      // reintento lo recoge.
    });
  }
  log('reconexion: intento', intentos, 'en', espera(intentos) / 1000, 's');
}

/**
 * Elige el video del reproductor principal, no el primero del documento.
 *
 * En la pagina puede haber miniaturas o previews con `<video>` propio. Quedarse
 * con el primero podía vigilar un preview que nunca avanza y dejar el directo
 * real congelado sin tocar. Si hay varios dentro del player, gana el de mayor
 * area visible; si el player no tiene ninguno, se usa el mayor de la pagina.
 */
function pickPlayerVideo(root = document) {
  let videos = [];
  for (const player of selectAll('player', root)) {
    videos.push(...(player.querySelectorAll?.('video') || []));
  }
  if (!videos.length) {
    videos = [...(root.querySelectorAll?.('video') || [])];
  }
  if (!videos.length) return null;

  let mejor = videos[0];
  let mejorArea = -1;
  for (const video of videos) {
    let area = 0;
    try {
      const rect = video.getBoundingClientRect?.();
      area = rect ? Math.max(0, rect.width) * Math.max(0, rect.height) : 0;
    } catch {
      area = 0;
    }
    if (area > mejorArea) {
      mejor = video;
      mejorArea = area;
    }
  }
  return mejor;
}

function comprobar() {
  const video = pickPlayerVideo();
  if (!video) return;

  if (video !== ultimoVideo) {
    ultimoVideo = video;
    ultimoTiempo = -1;
    ultimoAvance = Date.now();
    sinIntento();
  }

  // El usuario ha pausado a proposito, o no hay nada que reproducir: no es cosa
  // nuestra y recargarle en esa situacion seria molesto.
  if (video.paused || video.ended || video.readyState < 2) {
    sinIntento();
    return;
  }

  // Solo directos. En un VOD la duracion es finita y el "corte" suele ser otra
  // cosa; ademas recargar a mitad de un VOD perderia la posicion.
  if (video.duration !== Infinity) {
    funcionando();
    return;
  }

  const ahora = Date.now();

  if (video.currentTime !== ultimoTiempo) {
    ultimoTiempo = video.currentTime;
    ultimoAvance = ahora;
    funcionando();
    return;
  }

  if (!reintentando) {
    if (ahora - ultimoAvance < GRACIA) return;
    intentar(video, ahora);
  } else if (ahora >= proximoIntento) {
    intentar(video, ahora);
  }
}

function arrancar() {
  if (temporizador !== null) return;
  ultimoAvance = Date.now();
  temporizador = setInterval(comprobar, SONDEO);
}

function parar() {
  if (temporizador !== null) clearInterval(temporizador);
  temporizador = null;
  ultimoVideo = null;
  sinIntento();
  limpiarMotivo(ID);
}

/** Sin timer: solo olvida el estado. Cambiar de canal no es un corte. */
function reiniciar() {
  sinIntento();
  ultimoVideo = null;
  ultimoTiempo = -1;
  ultimoAvance = Date.now();
  limpiarMotivo(ID);
}

defineFeature({
  id: ID,
  label: 'Reconectar si se corta el directo',
  section: 'auto',
  default: false,
  sideEffects: true,
  onEnable: arrancar,
  onDisable: parar,
  onRoute: reiniciar,
  settings: [
    {
      key: 'reconnectBase',
      label: 'Espera inicial',
      type: 'select',
      options: [['5', '5 s'], ['10', '10 s'], ['30', '30 s']],
      default: '5',
    },
    {
      key: 'reconnectMax',
      label: 'Espera maxima',
      type: 'select',
      options: [['60', '1 min'], ['120', '2 min'], ['300', '5 min']],
      default: '60',
    },
    {
      key: 'reconnectReload',
      label: 'Recargar la pagina si no basta con play()',
      type: 'bool',
      default: false,
    },
  ],
});
return {
  pickPlayerVideo: pickPlayerVideo,
};
})();

/* ---- src/core/regex.js ---- */
const __m24 = (function () {
/**
 * Compilación de expresiones regulares que el usuario puede escribir.
 *
 * Existe por un motivo concreto: un patrón con cuantificadores anidados como
 * `(a+)+$` compila bien y luego se pasa **minutos** calculando. Comprobado en
 * este repo: 137 segundos contra una única línea de chat de 41 caracteres.
 *
 * Y como el script corre en la pestaña de Twitch, eso no congela una página:
 * congela Twitch.
 *
 * No se intenta interrumpir una expresión en curso. El daño ocurre dentro de
 * un solo `regex.test()`, así que cuando se vuelve a mirar el reloj ya es
 * tarde. El corte va ANTES de compilar, que es el único sitio donde sirve.
 */

/** Patrón más largo que se acepta. */
const MAX_PATRON = 200;

/**
 * Cuantificador anidado: un grupo que se repite y dentro del grupo hay otro
 * cuantificador.
 *
 *   NESTADO             (a+)+   (a*)*   (\w+)*
 *   NESTADO_ALTERNATIVA (a|b)+  (x|y)*
 *   REPETICION_AGRUPADA (a){2,} (x){3,5}
 *
 * No es una lista exhaustiva, y no pretende serlo. Quien escribe el patrón no
 * es un atacante, es alguien copiando una expresión de internet. Esto corta
 * los casos reales, no todos los posibles.
 */
const NESTADO = /\((?:\?[:=!]?)?[^()]*[+*][^()]*\)[+*{]/;
const NESTADO_ALTERNATIVA = /\([^()]*\|[^()]*\)[+*{]/;
const REPETICION_AGRUPADA = /\((?:\?[:=!]?)?[^()]*\)\{\d+,\}/;
const CUANTIFICADO = /[+*]|\{\d+,\d*\}/;

function patronPeligroso(patron) {
  if (typeof patron !== 'string' || !patron) return false;
  if (patron.length > MAX_PATRON) return true;
  if (NESTADO.test(patron)) return true;
  if (NESTADO_ALTERNATIVA.test(patron) && CUANTIFICADO.test(patron)) return true;
  if (REPETICION_AGRUPADA.test(patron)) return true;
  return false;
}

/**
 * Compila un patrón escrito por el usuario.
 *
 * Devuelve siempre un objeto:
 *   { regex, rechazado }
 *
 * - `rechazado` es `''` si todo va bien, o el motivo si no.
 * - Un patrón con **sintaxis** inválida no se marca como rechazado: no es un
 *   problema de rendimiento, y el llamante puede caer a texto plano sin
 *   avisar de nada.
 */
function compilarSeguro(patron, flags = 'i') {
  const vacio = { regex: null, rechazado: '' };
  if (typeof patron !== 'string' || !patron) return vacio;

  if (patron.length > MAX_PATRON) {
    return { regex: null, rechazado: `patrón de más de ${MAX_PATRON} caracteres` };
  }
  if (patronPeligroso(patron)) {
    return { regex: null, rechazado: 'patrón con repetición anidada, se cuelga el navegador' };
  }
  try {
    return { regex: new RegExp(patron, flags), rechazado: '' };
  } catch {
    return vacio;
  }
}
return {
  MAX_PATRON: MAX_PATRON,
  patronPeligroso: patronPeligroso,
  compilarSeguro: compilarSeguro,
};
})();

/* ---- src/features/chat-keywords.js ---- */
const __m25 = (function () {
const { defineFeature: defineFeature } = __m6;
const { warn: warn } = __m2;
const { compilarSeguro: compilarSeguro } = __m24;
const { get: storeGet, onChange: onChange } = __m5;
const { chatContainer: chatContainer, chatLines: chatLines, messageText: messageText } = __m15;

/** Resalta mensajes que contienen palabras clave (por defecto o regex). */






const CLASS = 'twpp-keyword';
let cache = { key: '', matcher: null };
let stop = null;

function keywords() {
  return String(storeGet('chatKeywords') || '')
    .split(/[,\n]/)
    .map((word) => word.trim())
    .filter(Boolean);
}

function buildMatcher() {
  const list = keywords();
  // Separador escapado, no un NUL literal: un byte 0 en el fuente hace que
  // herramientas como grep o los visores traten el archivo como binario.
  const key = `${list.join('\u0000')}|${storeGet('chatKeywordRegex') ? 're' : 'plain'}`;
  if (key === cache.key) return cache.matcher;
  cache = { key, matcher: null };
  if (!list.length) return null;

  if (storeGet('chatKeywordRegex')) {
    // Las palabras se unen con `|`, así que un usuario que escriba `(a+)+$`
    // construye un patrón catastrófico sin querer. Pasa por el mismo
    // comprobador que el buscador: el corte va antes de compilar.
    const unido = list.map((word) => word.replace(/[\\|]/g, (char) => `\\${char}`)).join('|');
    const { regex, rechazado } = compilarSeguro(unido);
    if (rechazado) warn('palabras clave rechazadas:', rechazado);
    cache.matcher = regex;
    return cache.matcher;
  }

  const needles = list.map((word) => word.toLowerCase());
  cache.matcher = (text) => {
    const lower = text.toLowerCase();
    return needles.some((needle) => lower.includes(needle));
  };
  return cache.matcher;
}

const ATTR = 'data-twpp-kw';

function clear() {
  for (const line of document.querySelectorAll(`.${CLASS}, [${ATTR}]`)) {
    line.classList.remove(CLASS);
    line.removeAttribute(ATTR);
  }
}

// La clase y atributo ES el estado, y la caché de keywords se invalida al cambiarlas:
// editar la lista reevalúa los mensajes que ya están en pantalla.
function sweep() {
  const match = buildMatcher();
  if (!match) {
    clear();
    return;
  }
  const container = chatContainer();
  if (!container) return;

  for (const line of chatLines(container)) {
    if (line.classList.contains(CLASS) || line.hasAttribute(ATTR)) continue;
    line.setAttribute(ATTR, '1');
    const text = messageText(line);
    const hit = match instanceof RegExp ? match.test(text) : match(text);
    if (hit) line.classList.add(CLASS);
  }
}

defineFeature({
  id: 'chatKeywordHighlight',
  label: 'Resaltar palabras clave',
  section: 'chat',
  default: false,
  interval: 1000,
  settings: [
    { key: 'chatKeywords', label: 'Palabras (separadas por coma)', type: 'text', placeholder: 'hola, clip, raid' },
    { key: 'chatKeywordRegex', label: 'Tratar como regex', type: 'bool', default: false },
  ],
  css: `
    %SCOPE% .twpp-keyword {
      background: rgba(255, 176, 32, .14) !important;
      border-left: 2px solid #ffb020 !important;
      padding-left: 4px !important;
    }
  `,
  tick: sweep,
  onEnable() {
    cache = { key: '', matcher: null };
    clear();
    stop = onChange((key) => {
      if (key !== 'chatKeywords' && key !== 'chatKeywordRegex') return;
      cache = { key: '', matcher: null };
      clear();
      sweep();
    });
    sweep();
  },
  onDisable() {
    stop?.();
    stop = null;
    cache = { key: '', matcher: null };
    clear();
  },
  onRoute() {
    cache = { key: '', matcher: null };
  },
});
return {
  buildMatcher: buildMatcher,
};
})();

/* ---- src/features/mention-highlight.js ---- */
const __m26 = (function () {
const { defineFeature: defineFeature } = __m6;
const { chatContainer: chatContainer, chatLines: chatLines, currentUsername: currentUsername, messageText: messageText } = __m15;

/** Resalta los mensajes que te mencionan. */



const CLASS = 'twpp-mention';
const ATTR = 'data-twpp-mention';
let username = null;
let pattern = null;

/**
 * Patrón de mención para un nombre concreto. Es puro para poder reutilizarlo
 * desde el modo concentración sin depender de que esta feature esté activa.
 */
function buildMentionPattern(name) {
  const value = String(name || '').trim();
  if (!value) return null;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-zA-Z0-9_])@?${escaped}(?:[^a-zA-Z0-9_]|$)`, 'i');
}

function detectUsername() {
  if (username) return username;
  username = currentUsername();
  if (!username) return null;
  pattern = buildMentionPattern(username);
  return username;
}

// La clase ES el estado: si el usuario se detecta tarde o cambia de cuenta,
// los mensajes ya marcados se reevalúan solos.
function sweep() {
  if (!detectUsername()) return;
  const container = chatContainer();
  if (!container) return;
  for (const line of chatLines(container)) {
    if (line.hasAttribute(ATTR)) continue;
    line.setAttribute(ATTR, '1');
    if (pattern.test(messageText(line))) line.classList.add(CLASS);
  }
}

// Se buscan los DOS marcadores, no solo los que tienen la clase. Con
// `.twpp-mention` como único criterio, los nodos que ya tenían el atributo
// puesto pero no llegaron a resaltarse se quedaban marcados para siempre: en el
// siguiente sweep() la línea se saltaba por tener el atributo y no se reevaluaba
// nunca más.
function clear() {
  for (const line of document.querySelectorAll(`.${CLASS}, [${ATTR}]`)) {
    line.classList.remove(CLASS);
    line.removeAttribute(ATTR);
  }
}

defineFeature({
  id: 'mentionHighlight',
  label: 'Resaltar menciones',
  section: 'chat',
  default: false,
  interval: 700,
  css: `
    %SCOPE% .twpp-mention {
      background: rgba(145, 71, 255, .18) !important;
      border-left: 3px solid #9147ff !important;
      padding-left: 6px !important;
    }
  `,
  tick: sweep,
  onEnable() {
    username = null;
    pattern = null;
    sweep();
  },
  onDisable: clear,
  onRoute() {
    username = null;
    pattern = null;
    clear();
  },
});
return {
  buildMentionPattern: buildMentionPattern,
};
})();

/* ---- src/features/chat-focus.js ---- */
const __m27 = (function () {
const { anotarMotivo: anotarMotivo, defineFeature: defineFeature, limpiarMotivo: limpiarMotivo } = __m6;
const { get: storeGet, onChange: onChange } = __m5;
const { chatContainer: chatContainer, chatLines: chatLines, currentUsername: currentUsername, messageText: messageText, usernameOf: usernameOf } = __m15;
const { buildMatcher: buildMatcher } = __m25;
const { buildMentionPattern: buildMentionPattern } = __m26;

/** Modo concentración: deja solo las menciones y las palabras clave. */






const ID = 'chatFocus';
const HIDE = 'twpp-focus-hidden';
const DIM = 'twpp-focus-dim';
const ATTR = 'data-twpp-focus';

let username = null;
let mention = null;
let stop = null;

/**
 * Una línea se queda si te menciona o si contiene alguna palabra clave. Sin
 * ningún criterio se queda todo: ocultar el chat entero por no haber
 * configurado nada sería peor que no hacer nada.
 */
function isRelevant(text, mention, matcher) {
  if (!mention && !matcher) return true;
  if (mention?.test(text)) return true;
  if (matcher instanceof RegExp ? matcher.test(text) : matcher?.(text)) return true;
  return false;
}

function clear() {
  for (const line of document.querySelectorAll(`.${HIDE}, .${DIM}, [${ATTR}]`)) {
    line.classList.remove(HIDE, DIM);
    line.removeAttribute(ATTR);
  }
}

function sweep() {
  const actual = currentUsername();
  if (actual !== username) {
    username = actual;
    mention = buildMentionPattern(actual);
    clear();
  }

  const matcher = buildMatcher();
  if (!mention && !matcher) {
    anotarMotivo(ID, 'sin menciones ni palabras clave que buscar');
    clear();
    return;
  }

  const container = chatContainer();
  if (!container) {
    anotarMotivo(ID, 'chat no disponible en esta pagina');
    return;
  }
  limpiarMotivo(ID);

  const mode = storeGet('chatFocusMode') === 'dim' ? 'dim' : 'hide';
  const mark = mode === 'dim' ? DIM : HIDE;
  const other = mode === 'dim' ? HIDE : DIM;
  for (const line of chatLines(container)) {
    if (line.hasAttribute(ATTR)) continue;
    line.setAttribute(ATTR, '1');
    // Tus propios mensajes se quedan: ocultarlos haría dudar de si se enviaron.
    if (username && usernameOf(line) === username.toLowerCase()) continue;
    if (isRelevant(messageText(line), mention, matcher)) continue;
    line.classList.remove(other);
    line.classList.add(mark);
  }
}

defineFeature({
  id: ID,
  label: 'Modo concentración',
  section: 'chat',
  default: false,
  interval: 700,
  settings: [
    {
      key: 'chatFocusMode',
      label: 'Qué hacer con el resto',
      type: 'select',
      options: [['hide', 'Ocultar'], ['dim', 'Atenuar']],
      default: 'hide',
    },
    {
      key: 'chatKeywords',
      label: 'Palabras clave (separadas por coma)',
      type: 'text',
      placeholder: 'hola, clip, raid',
    },
    { key: 'chatKeywordRegex', label: 'Tratar como regex', type: 'bool', default: false },
  ],
  css: `
    %SCOPE% .twpp-focus-hidden {
      display: none !important;
    }
    %SCOPE% .twpp-focus-dim {
      opacity: .2 !important;
    }
  `,
  tick: sweep,
  onEnable() {
    username = null;
    mention = null;
    clear();
    stop = onChange((key) => {
      if (key !== 'chatKeywords' && key !== 'chatKeywordRegex' && key !== 'chatFocusMode') return;
      clear();
      sweep();
    });
    sweep();
  },
  onDisable() {
    stop?.();
    stop = null;
    username = null;
    mention = null;
    limpiarMotivo(ID);
    clear();
  },
  onRoute() {
    username = null;
    mention = null;
    clear();
  },
});
return {
  isRelevant: isRelevant,
};
})();

/* ---- src/features/chat-search.js ---- */
const __m28 = (function () {
const { qs: qs } = __m11;
const { defineFeature: defineFeature } = __m6;
const { compilarSeguro: compilarSeguro } = __m24;
const { declare: declare, get: storeGet, set: storeSet } = __m5;
const { chatContainer: chatContainer, chatLines: chatLines, messageText: messageText } = __m15;

/** Buscador dentro del chat: filtra, cuenta y permite saltar entre coincidencias. */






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

function buildMatcher(query) {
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
return {
  buildMatcher: buildMatcher,
};
})();

/* ---- src/features/clean-mode.js ---- */
const __m29 = (function () {
const { defineFeature: defineFeature } = __m6;

defineFeature({
  id: 'cleanMode',
  label: 'Modo limpio',
  section: 'clean',
  default: true,
  css: `
    %SCOPE% [data-a-target="prime-offer"],
    %SCOPE% .prime-offer,
    %SCOPE% .prime-offer-offer,
    %SCOPE% [data-test-selector="prime-offer"],
    %SCOPE% [data-a-target="upsell-banner"],
    %SCOPE% [data-test-selector="subscription-upsell"],
    %SCOPE% [data-a-target="chat-input-upsell"],
    %SCOPE% .chat-input__upsell,
    %SCOPE% [data-a-target="chat-room-header-prime-offer"],
    %SCOPE% [data-test-selector="chat-room-header-prime-offer"],
    %SCOPE% [data-a-target="gift-sub-banner"],
    %SCOPE% [data-test-selector="gift-sub-banner"],
    %SCOPE% [data-a-target="bits-upsell"],
    %SCOPE% [data-test-selector="bits-upsell-banner"],
    %SCOPE% [data-a-target="watch-streak-notification"],
    %SCOPE% [data-a-target="prime-gaming-button"],
    %SCOPE% [data-test-selector="prime-gaming"] { display: none !important; }
  `,
});
return {

};
})();

/* ---- src/features/dark-mode.js ---- */
const __m30 = (function () {
const { defineFeature: defineFeature } = __m6;
const { get: storeGet } = __m5;
const { isDarkTheme: isDarkTheme } = __m15;

defineFeature({
  id: 'darkMode',
  label: 'Tema OLED',
  section: 'visual',
  default: true,
  // Si el usuario está con el tema claro de Twitch, OLED no se impone: se
  // respeta su elección y el tick reevalúa la condición al cambiar el tema.
  when: () => !storeGet('respectTwitchTheme') || isDarkTheme(),
  interval: 1500,
  settings: [
    { key: 'respectTwitchTheme', label: 'Solo en tema oscuro de Twitch', type: 'bool', default: true },
  ],
  css: `
    %SCOPE% {
      --color-background-body: #000000 !important;
      --color-background-base: #000000 !important;
      --color-background-alt: #060606 !important;
      --color-background-alt-2: #0b0b0b !important;
      --color-background-float: #0b0b0b !important;
      --color-background-overlay: #000000 !important;
      --color-background-input: #0e0e0e !important;
      --color-background-input-hover: #141414 !important;
      --color-background-input-focus: #141414 !important;
      --color-background-button-secondary-default: #101010 !important;
      --color-background-button-secondary-hover: #1a1a1a !important;
      --color-background-button-secondary-active: #1f1f23 !important;
      --color-background-interactable-default: rgba(255,255,255,0.04) !important;
      --color-background-interactable-hover: rgba(255,255,255,0.08) !important;
      --color-background-interactable-active: rgba(255,255,255,0.12) !important;
      --color-background-tag-default: #1f1f23 !important;
      --color-border-base: #1b1b1b !important;
      --color-border-alt: #141414 !important;
      --color-border-input: #2a2a2d !important;
      --color-border-input-hover: #3a3a3d !important;
      --color-border-input-focus: #9147ff !important;
      --color-text-base: #efeff1 !important;
      --color-text-alt: #adadb8 !important;
      --color-text-alt-2: #7d7d88 !important;
      --color-text-link: #bf94ff !important;
      --color-text-link-hover: #d0b3ff !important;
      --shadow-elevation-1: 0 1px 2px rgba(0,0,0,0.9) !important;
      --shadow-elevation-2: 0 4px 8px rgba(0,0,0,0.9) !important;
      background-color: #000000 !important;
    }
    %SCOPE% body,
    %SCOPE% #root,
    %SCOPE% .tw-root--theme-dark { background-color: #000000 !important; }
    %SCOPE% [data-a-target="top-nav-container"],
    %SCOPE% .top-nav {
      background-color: #000000 !important;
      border-bottom-color: #1b1b1b !important;
    }
    %SCOPE% [data-a-target="side-nav-bar"],
    %SCOPE% .side-nav,
    %SCOPE% [data-test-selector="side-nav"] {
      background-color: #000000 !important;
      border-right-color: #1b1b1b !important;
    }
    %SCOPE% .side-nav-card:hover,
    %SCOPE% [data-a-target="side-nav-card"]:hover { background-color: #0b0b0b !important; }
    %SCOPE% [data-a-target="video-player"],
    %SCOPE% .video-player,
    %SCOPE% .persistent-player,
    %SCOPE% [data-a-target="persistent-player"] { background-color: #000000 !important; }
    %SCOPE% .video-player__container { border-radius: 0 !important; }
    %SCOPE% .chat-scrollable-area__message-container,
    %SCOPE% [data-test-selector="chat-scrollable-area__message-container"],
    %SCOPE% [data-a-target="chat-scrollable-area"] { background-color: #000000 !important; }
    %SCOPE% .chat-input,
    %SCOPE% [data-a-target="chat-input"] {
      background-color: #0e0e0e !important;
      border-color: #2a2a2d !important;
    }
    %SCOPE% [role="menu"],
    %SCOPE% [role="dialog"],
    %SCOPE% [role="listbox"],
    %SCOPE% .tw-dialog-layer,
    %SCOPE% .tw-balloon,
    %SCOPE% .tw-tooltip {
      background-color: #0b0b0b !important;
      border-color: #2a2a2d !important;
      color: #efeff1 !important;
    }
    %SCOPE% *::-webkit-scrollbar-track { background: #060606 !important; }
    %SCOPE% *::-webkit-scrollbar-thumb { background: #1b1b1b !important; border-radius: 4px; }
    %SCOPE% *::-webkit-scrollbar-thumb:hover { background: #2a2a2d !important; }
  `,
});

defineFeature({
  id: 'oledContrast',
  label: 'Contraste OLED alto',
  section: 'visual',
  default: false,
  // El CSS de aquí fuerza texto blanco sobre variables de Twitch. Sin esta
  // condición, con el tema claro de Twitch se aplicaba igual y ponía texto
  // blanco sobre fondo blanco: `darkMode` respeta la elección del usuario,
  // pero esta feature no dependía de él y se colaba por detrás.
  when: () => !storeGet('respectTwitchTheme') || isDarkTheme(),
  css: `
    %SCOPE% {
      --color-text-base: #ffffff !important;
      --color-text-alt: #d3d3d9 !important;
      --color-text-alt-2: #a4a4ae !important;
      --color-border-base: #2a2a2d !important;
      --color-border-alt: #1f1f23 !important;
    }
    %SCOPE% a,
    %SCOPE% button { font-weight: 500 !important; }
  `,
});
return {

};
})();

/* ---- src/features/hide-blocks.js ---- */
const __m31 = (function () {
const { defineFeature: defineFeature } = __m6;

defineFeature({
  id: 'hideSidebar',
  label: 'Sin barra lateral',
  section: 'clean',
  default: false,
  css: `
    %SCOPE% [data-a-target="side-nav-bar"],
    %SCOPE% .side-nav,
    %SCOPE% [data-test-selector="side-nav"] { display: none !important; }
  `,
});

defineFeature({
  id: 'hideViewerCount',
  label: 'Sin contador de viewers',
  section: 'clean',
  default: false,
  css: `
    %SCOPE% strong[data-a-target="animated-channel-viewers-count"],
    %SCOPE% [data-test-selector="viewer-count"],
    %SCOPE% .channel-info-bar__viewers,
    %SCOPE% [data-a-target="channel-viewer-count"],
    %SCOPE% [data-a-target="animated-channel-viewers-count"] { display: none !important; }
  `,
});

defineFeature({
  id: 'hideUpNext',
  label: 'Sin "A continuación"',
  section: 'clean',
  default: true,
  css: `
    %SCOPE% [data-a-target="up-next-queue"],
    %SCOPE% [data-test-selector="up-next-queue"],
    %SCOPE% [data-a-target="autoplay-toggle"],
    %SCOPE% [data-test-selector="autoplay"],
    %SCOPE% [data-a-target="recommended-channels"],
    %SCOPE% [data-test-selector="recommended-channels"],
    %SCOPE% [data-a-target="recommended-streams"],
    %SCOPE% [data-test-selector="recommended-streams"],
    %SCOPE% .up-next-queue { display: none !important; }
  `,
});

defineFeature({
  id: 'hideStories',
  label: 'Sin Stories',
  section: 'clean',
  default: true,
  css: `
    %SCOPE% [data-a-target="stories-tray"],
    %SCOPE% .stories-tray,
    %SCOPE% [data-test-selector="stories-tray"],
    %SCOPE% [data-a-target="stories-button"],
    %SCOPE% [data-test-selector="stories"] { display: none !important; }
  `,
});
return {

};
})();

/* ---- src/features/hide-chat-extras.js ---- */
const __m32 = (function () {
const { defineFeature: defineFeature } = __m6;

defineFeature({
  id: 'hideChatExtras',
  label: 'Sin Bits / normas chat',
  section: 'chat',
  default: true,
  css: `
    %SCOPE% [data-a-target="bits-button"],
    %SCOPE% [data-test-selector="bits-button"],
    %SCOPE% [data-a-target="chat-rules-button"],
    %SCOPE% [data-test-selector="chat-rules-button"],
    %SCOPE% [data-a-target="chat-commands-button"],
    %SCOPE% [data-test-selector="chat-commands-button"] { display: none !important; }
  `,
});
return {

};
})();

/* ---- src/features/hide-extensions.js ---- */
const __m33 = (function () {
const { qsAll: qsAll } = __m11;
const { log: log } = __m2;
const { defineFeature: defineFeature } = __m6;
const { selectAll: selectAll } = __m3;
const { get: storeGet } = __m5;

/**
 * Sin extensiones.
 *
 * El CSS se encarga de los casos conocidos. La parte JS cubre lo que Twitch
 * renderiza dinámicamente (iframes y overlays de extensiones) y, de forma
 * opt-in, los botones desconocidos del player mediante una allowlist de iconos
 * que se puede ampliar sin tocar código.
 */






const EXTENSION_HINT = /extension|ext-twitch|\/extensions\/|extension-panel|twitch-ext-/i;
// Solo iconos claramente de extensión. Sin Overlay/Component genéricos.
const EXTENSION_ICON_HINT = /Icon-(Extension|Extensions|Puzzle|Plugin|Addon|Apps)/i;

const KNOWN_PLAYER_ICONS = new RegExp(
  'Icon-(Settings|Gear|Volume|Fullscreen|Theater|Pause|Play|Mute|Unmute|Rewind|Forward|' +
    'Quality|Clip|Share|Subscribe|Follow|Bits|Prime|Notifications|Messages|Search|Menu|Close|' +
    'Chevron|Arrow|Drops|Points|Reward|Emote|Mod|Chat|Crown|Heart|Rerun|Pin|Mute-User|Bit|' +
    'Hype|Extension|Collapse|Expand|Info|Rec|Resume|Exit|Picture|PictureInPicture|Pip|RewindLive|' +
    'PlaybackSettings|Live|Cast|Airplay|Subtitles|CC|Audio|AudioOnly|AudioTrack|Accessibility|Studio)',
  'i',
);

const SAFE_BUTTON_LABEL =
  /pantalla|fullscreen|teatro|theater|volumen|volume|silenciar|mute|pausa|pause|reproducir|play|ajustes|settings|calidad|quality|clip|compartir|share|subt[ií]tulos|captions|audio|pip|directo|live|accesibilidad|accessibility/i;

const known = new Set();

/**
 * Nodos ocultados ahora mismo, con el valor que tenía cada propiedad antes de
 * que tocáramos nada.
 *
 * Refleja el ESTADO, no la historia. Con un `WeakSet` que solo crecía, apagar
 * y volver a encender la feature dejaba los overlays visibles para siempre:
 * el nodo seguía marcado, `kill()` no hacía nada y nunca se volvía a ocultar.
 */
const ocultos = new Map();

const PROPIEDADES = ['display', 'pointer-events'];

function kill(element) {
  if (!element || ocultos.has(element)) return false;

  const previo = {};
  for (const propiedad of PROPIEDADES) {
    previo[propiedad] = element.style?.getPropertyValue(propiedad) ?? '';
  }
  element.style.setProperty('display', 'none', 'important');
  element.style.setProperty('pointer-events', 'none', 'important');
  ocultos.set(element, previo);
  return true;
}

function restaurar(elemento, previo) {
  for (const propiedad of PROPIEDADES) {
    // Se restaura el valor que había, no se borra la propiedad: si Twitch
    // tenía `display: flex` en línea, borrarla rompería el elemento al apagar.
    if (previo[propiedad]) elemento.style.setProperty(propiedad, previo[propiedad]);
    else elemento.style.removeProperty(propiedad);
  }
}

function restore() {
  for (const [elemento, previo] of ocultos) {
    if (elemento?.isConnected) restaurar(elemento, previo);
  }
  // Se vacía el registro entero, no solo los conectados: si no, el ciclo
  // apagar/encender deja los overlays sin ocultar para siempre.
  ocultos.clear();
}

function extensionLike(element) {
  const hay = [
    element.getAttribute?.('src') || '',
    element.getAttribute?.('id') || '',
    element.getAttribute?.('title') || '',
    element.getAttribute?.('class') || '',
    element.getAttribute?.('data-test-selector') || '',
  ]
    .join(' ')
    .toLowerCase();
  return EXTENSION_HINT.test(hay);
}

const OVERLAY_SELECTOR = [
  '.extension-container',
  '.extension-view',
  '[class*="extension-overlay"]',
  '[class*="extensions-overlay"]',
  '[class*="video-extension"]',
  '[data-test-selector="extension-overlay"]',
  '[data-a-target="extension-overlay"]',
  '[data-test-selector="video-extension-overlay"]',
  '[data-a-target="video-extension-overlay"]',
].join(',');

function playerOverlaySweep() {
  // Purgar nodos que ya no están en el DOM para evitar fugas de memoria tras navegación
  for (const [elemento] of ocultos) {
    if (!elemento?.isConnected) ocultos.delete(elemento);
  }

  for (const player of selectAll('player')) {
    // 1) iframes de extensión dentro del player
    for (const frame of qsAll('iframe', player)) {
      if (extensionLike(frame)) kill(frame);
    }

    // 2) Overlays de extensión SOLO con clases específicas.
    //    Ya NO usamos div[class*="overlay"] porque matchea los overlays
    //    legítimos del player (controles de pausa, settings, etc.).
    for (const box of qsAll(OVERLAY_SELECTOR, player)) {
      if (!box.querySelector('iframe')) continue;
      kill(box);
    }
  }
}

function unknownButtonSweep() {
  const extra = String(storeGet('extensionExtras') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const player of selectAll('player')) {
    for (const button of qsAll('button', player)) {
      if (ocultos.has(button)) continue;
      const label = (button.getAttribute('aria-label') || button.getAttribute('title') || '').trim();
      if (SAFE_BUTTON_LABEL.test(label)) continue;
      const svg = button.querySelector('svg');
      const signature = (svg?.getAttribute('class') || '').match(/\bIcon-[A-Za-z0-9_-]+\b/);
      if (!signature) continue;
      if (KNOWN_PLAYER_ICONS.test(signature[0])) continue;

      if (extra.some((needle) => signature[0].toLowerCase().includes(needle.toLowerCase()))) {
        kill(button);
        continue;
      }

      if (EXTENSION_ICON_HINT.test(signature[0])) {
        kill(button);
        continue;
      }

      // Iconos desconocidos pero que no coinciden con extensiones conocidas: se conservan para no romper controles nuevos
      if (!known.has(signature[0])) {
        known.add(signature[0]);
        log('icono en el player no catalogado (conservado):', signature[0]);
      }
    }
  }
}

defineFeature({
  id: 'hideExtensions',
  label: 'Sin extensiones',
  section: 'clean',
  default: true,
  interval: 1500,
  settings: [
    { key: 'extensionHeuristic', label: 'Ocultar botones desconocidos del player', type: 'bool', default: false },
    { key: 'extensionExtras', label: 'Iconos extra a ocultar (separados por coma)', type: 'text', placeholder: 'Icon-Promo, Icon-Quest' },
  ],
  css: `
    %SCOPE% button.Navigation__open,
    %SCOPE% [class*="Navigation__open"],
    %SCOPE% button[data-a-target="extensions-button"],
    %SCOPE% button[data-test-selector="extensions-button"],
    %SCOPE% [data-a-target="extensions-button"],
    %SCOPE% [data-test-selector="extensions-button"],
    %SCOPE% [aria-label*="Extension" i],
    %SCOPE% [aria-label*="extensión" i],
    %SCOPE% [data-a-target="extensions-menu"],
    %SCOPE% [data-test-selector="extensions-menu"],
    %SCOPE% [data-test-selector="extensions-panel"],
    %SCOPE% [data-a-target="extensions-panel"],
    %SCOPE% [data-test-selector="extension-panel"],
    %SCOPE% [data-a-target="extension-panel"],
    %SCOPE% [data-a-target="video-extension-overlay"],
    %SCOPE% [data-test-selector="video-extension-overlay"],
    %SCOPE% [data-a-target="extension-overlay"],
    %SCOPE% [data-test-selector="extension-overlay"],
    %SCOPE% [data-a-target="extension-view"],
    %SCOPE% [data-test-selector="extension-view"],
    %SCOPE% .video-extension-overlay,
    %SCOPE% .extension-overlay,
    %SCOPE% .extensions-overlay,
    %SCOPE% .extension-view,
    %SCOPE% [class*="video-extension"],
    %SCOPE% [class*="extension-overlay"],
    %SCOPE% [class*="extensions-overlay"],
    %SCOPE% [class*="ExtensionOverlay"],
    %SCOPE% [class*="extension-view"],
    %SCOPE% [data-test-selector="extension-component"],
    %SCOPE% [data-a-target="extension-component"],
    %SCOPE% [class*="extension-component"],
    %SCOPE% [id^="twitch-ext-"],
    %SCOPE% [id*="extension-iframe"],
    %SCOPE% [id*="extension-overlay"],
    %SCOPE% iframe[src*="ext-twitch"],
    %SCOPE% iframe[src*="/extensions/"],
    %SCOPE% iframe[id*="extension"],
    %SCOPE% iframe[id^="twitch-ext-"],
    %SCOPE% iframe[title*="Extension" i],
    %SCOPE% iframe[data-test-selector*="extension"],
    %SCOPE% [data-test-selector="extension-banner"],
    %SCOPE% [data-a-target="extension-banner"],
    %SCOPE% .extension-banner,
    %SCOPE% [data-test-selector="extension-slot"],
    %SCOPE% [class*="extensions-dock"],
    %SCOPE% [class*="extension-dock"] { display: none !important; }
  `,
  tick() {
    playerOverlaySweep();
    if (storeGet('extensionHeuristic')) unknownButtonSweep();
  },
  onDisable: restore,
  onRoute() {
    for (const [elemento] of ocultos) {
      if (!elemento?.isConnected) ocultos.delete(elemento);
    }
  },
});
return {

};
})();

/* ---- src/features/hide-offline-channels.js ---- */
const __m34 = (function () {
const { qs: qs } = __m11;
const { defineFeature: defineFeature } = __m6;
const { selectAll: selectAll } = __m3;

/** Oculta cards de la sidebar cuyo canal está offline. */




const ATTR = 'data-twpp-offline';

function isOffline(card) {
  // Si tiene indicador de directo activo o contador de viewers, es ONLINE
  if (card.querySelector('.tw-channel-status-indicator, [class*="tw-channel-status-indicator"], [data-a-target="side-nav-live-status"]')) {
    return false;
  }
  if (card.querySelector('[data-a-target="side-nav-card-viewer-count"], [class*="viewer-count"]')) {
    return false;
  }

  // Comprobar indicadores explícitos de offline
  if (qs('[class*="offline"], [class*="Offline"], [data-test-selector*="offline"]', card)) return true;
  const text = card.textContent || '';
  if (/desconectado|offline/i.test(text)) return true;
  const label = card.getAttribute?.('aria-label') || card.querySelector('a')?.getAttribute?.('aria-label') || '';
  if (/desconectado|offline/i.test(label)) return true;
  return false;
}

// El atributo ES el estado: nada de WeakSet, así volver a habilitar, cambiar de
// canal o reconectar el canal se refleja sin recargar.
function sweep() {
  for (const card of selectAll('sideNav.card')) {
    const val = isOffline(card) ? '1' : '0';
    if (card.getAttribute(ATTR) !== val) {
      card.setAttribute(ATTR, val);
    }
  }
}

function clear() {
  for (const card of selectAll('sideNav.card')) card.removeAttribute(ATTR);
}

defineFeature({
  id: 'hideOfflineChannels',
  label: 'Ocultar offline en sidebar',
  section: 'sidebar',
  default: false,
  interval: 2000,
  css: `
    %SCOPE% [data-a-target="side-nav-card"][data-twpp-offline="1"],
    %SCOPE% .side-nav-card[data-twpp-offline="1"] { display: none !important; }
  `,
  tick: sweep,
  onEnable: sweep,
  onDisable: clear,
  onRoute: clear,
});
return {

};
})();

/* ---- src/core/session.js ---- */
const __m35 = (function () {
/** sessionStorage con JSON: por pestaña, sobrevive a una recarga y nunca lanza. */
function read(key) {
  try {
    const raw = globalThis.sessionStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    globalThis.sessionStorage?.setItem(key, JSON.stringify(value));
  } catch {
    /* sin sessionStorage se pierde la persistencia, no la funcionalidad */
  }
}

function remove(key) {
  try {
    globalThis.sessionStorage?.removeItem(key);
  } catch {
    /* ignore */
  }
}
return {
  read: read,
  write: write,
  remove: remove,
};
})();

/* ---- src/features/live-return.js ---- */
const __m36 = (function () {
const { postJson: postJson } = __m1;
const { log: log } = __m2;
const { anotarMotivo: anotarMotivo, defineFeature: defineFeature, limpiarMotivo: limpiarMotivo } = __m6;
const { read: leerSesion, remove: borrarSesion, write: guardarSesion } = __m35;
const { get: storeGet } = __m5;
const { channelFromHref: channelFromHref, isRaidUrl: isRaidUrl } = __m15;

/**
 * Volver al canal cuando el streamer vuelve a emitir.
 *
 * Se arma al salir de un canal que se quedo offline: si el salto es una raid,
 * se sabe sin consultar nada; si es una navegacion normal, se pregunta una vez
 * a Twitch. Mientras hay un objetivo se consulta cada minuto, y cuando el canal
 * aparece en directo se vuelve a el.
 *
 * La consulta es el GQL publico de Twitch: no usa la cuenta, no manda tokens y
 * solo pregunta si un login tiene stream. Va por `postJson` (`gm.js`) para
 * respetar el mismo timeout y fallback que el resto de la red del script.
 */







const ID = 'liveReturn';
const CLAVE_OBJETIVO = 'twpp:liveReturn.target';
const CLAVE_ULTIMO = 'twpp:liveReturn.last';
const CLAVE_RETORNO = 'twpp:liveReturn.retorno';

const GQL = 'https://gql.twitch.tv/gql';
const CONSULTA = 'query($login:String!){user(login:$login){stream{id}}}';
// Cliente web publico de Twitch. Solo se pregunta por un login; no se envia
// ningun dato de la cuenta ni se necesita OAuth.
const CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';

const INTERVALO = 60_000;
const VENTANA_ULTIMO = 10 * 60_000;
const VENTANA_RETORNO = 30_000;
const MAX_FALLOS = 5;
const TOPE_REINTENTO = 10 * 60_000;

let activo = false;
let objetivo = null;
let ultimo = null;
let proximo = 0;
let fallos = 0;
let comprobando = false;
let volviendo = null;
const comprobandoSalida = new Set();

function canalActual() {
  return channelFromHref(globalThis.location?.pathname || '/') || '';
}

function limiteMs() {
  const horas = Number(storeGet('liveReturnMax'));
  return (Number.isFinite(horas) && horas > 0 ? horas : 6) * 3600_000;
}

/**
 * Pregunta a Twitch si `canal` tiene stream. Devuelve un objeto porque hay tres
 * respuestas distintas: en directo, offline y "no se pudo preguntar".
 */
async function estaEnDirecto(canal) {
  if (!canal) return { ok: false };
  const respuesta = await postJson(
    GQL,
    { query: CONSULTA, variables: { login: canal } },
    { headers: { 'Client-ID': CLIENT_ID }, timeout: 8000 },
  );

  if (!respuesta || typeof respuesta !== 'object' || !respuesta.data) return { ok: false };
  const user = respuesta.data.user;
  if (user === null) return { ok: true, existe: false, live: false };
  if (!user || typeof user !== 'object') return { ok: false };
  return { ok: true, existe: true, live: Boolean(user.stream?.id) };
}

function guardarObjetivo() {
  guardarSesion(CLAVE_OBJETIVO, objetivo);
}

function armar(canal) {
  if (!canal || canal === canalActual()) return;
  if (objetivo?.canal === canal) {
    limpiarMotivo(ID);
    return;
  }

  const ahora = Date.now();
  objetivo = { canal, desde: ahora, limite: ahora + limiteMs() };
  guardarObjetivo();
  proximo = ahora + INTERVALO;
  fallos = 0;
  limpiarMotivo(ID);
  log('vuelta: se vigila', canal, 'hasta', new Date(objetivo.limite).toISOString());
}

function desarmar(motivo = '') {
  if (objetivo) log('vuelta: se deja de vigilar', objetivo.canal, motivo);
  objetivo = null;
  proximo = 0;
  fallos = 0;
  borrarSesion(CLAVE_OBJETIVO);
  if (motivo) anotarMotivo(ID, motivo);
  else limpiarMotivo(ID);
}

function alSalir() {
  const canal = volviendo || canalActual();
  if (!canal) return;
  guardarSesion(CLAVE_ULTIMO, { canal, at: Date.now() });
  volviendo = null;
}

/**
 * Al salir de A hacia cualquier otro sitio se pregunta una vez por A. Si ya
 * estaba offline, se arma; si seguia en directo, no se toca nada. La raid se
 * salta la consulta porque es la prueba de que A acaba de terminar.
 */
async function comprobarSalida(canal) {
  if (!canal || canal === canalActual() || comprobandoSalida.has(canal)) return;
  comprobandoSalida.add(canal);
  try {
    const estado = await estaEnDirecto(canal);
    if (!activo) return;
    if (estado.ok && estado.existe && !estado.live && canalActual() !== canal) armar(canal);
  } finally {
    comprobandoSalida.delete(canal);
  }
}

function enRuta(route) {
  if (!activo) return;

  const actual = route?.canal || '';
  const previo = ultimo;
  const ahora = Date.now();

  ultimo = { canal: actual, at: ahora, deSesion: false };
  if (actual) guardarSesion(CLAVE_ULTIMO, ultimo);

  if (objetivo && actual === objetivo.canal) desarmar();

  if (!previo?.canal || previo.canal === actual) return;
  if (previo.deSesion && ahora - previo.at > VENTANA_ULTIMO) return;

  if (isRaidUrl(globalThis.location?.search || '')) armar(previo.canal);
  else comprobarSalida(previo.canal);
}

function comprobar(now) {
  if (!activo || !objetivo || comprobando) return;
  if (now >= objetivo.limite) {
    desarmar('se agoto el tiempo de espera');
    return;
  }
  if (now < proximo) return;

  const canal = objetivo.canal;
  comprobando = true;
  estaEnDirecto(canal)
    .then((estado) => {
      comprobando = false;
      if (!activo || !objetivo || objetivo.canal !== canal) return;

      if (!estado.ok) {
        fallos += 1;
        if (fallos >= MAX_FALLOS) {
          desarmar('no se pudo comprobar si el canal volvia');
          return;
        }
        proximo = Date.now() + Math.min(INTERVALO * 2 ** fallos, TOPE_REINTENTO);
        return;
      }

      fallos = 0;
      if (!estado.existe) {
        desarmar('el canal ya no existe');
        return;
      }
      if (!estado.live) {
        proximo = Date.now() + INTERVALO;
        return;
      }
      if (Date.now() >= objetivo.limite) {
        desarmar('se agoto el tiempo de espera');
        return;
      }
      if (canalActual() === canal) {
        desarmar();
        return;
      }

      log('vuelta: el canal vuelve a emitir, se va a', canal);
      volviendo = canal;
      guardarSesion(CLAVE_RETORNO, { canal, at: Date.now() });
      desarmar();
      globalThis.location?.assign?.(`/${canal}`);
    })
    .catch(() => {
      comprobando = false;
      fallos += 1;
      if (fallos >= MAX_FALLOS) desarmar('no se pudo comprobar si el canal volvia');
      else proximo = Date.now() + Math.min(INTERVALO * 2 ** fallos, TOPE_REINTENTO);
    });
}

function arrancar() {
  if (activo) return;
  activo = true;
  comprobando = false;
  fallos = 0;
  volviendo = null;

  const ahora = Date.now();
  const guardado = leerSesion(CLAVE_OBJETIVO);
  if (guardado?.canal && Number.isFinite(guardado.limite) && ahora < guardado.limite) {
    objetivo = guardado;
    proximo = ahora + INTERVALO;
    log('vuelta: se recupera el objetivo de', guardado.canal);
  } else {
    objetivo = null;
    borrarSesion(CLAVE_OBJETIVO);
  }

  const cargando = globalThis.document?.readyState === 'loading';
  const retorno = leerSesion(CLAVE_RETORNO);
  const previo = leerSesion(CLAVE_ULTIMO);
  const actual = canalActual();

  if (retorno?.canal && retorno.canal === actual && ahora - retorno.at < VENTANA_RETORNO) {
    // Venimos de nuestro propio retorno: el canal anterior real es este, no el
    // que quedo guardado al salir. Sin esto se podria armar el canal de origen
    // y entrar en un ping-pong.
    borrarSesion(CLAVE_RETORNO);
    ultimo = { canal: actual, at: ahora, deSesion: false };
    guardarSesion(CLAVE_ULTIMO, ultimo);
  } else if (cargando && previo?.canal && Number.isFinite(previo.at) && ahora - previo.at < VENTANA_ULTIMO) {
    ultimo = { ...previo, deSesion: true };
  } else {
    if (retorno) borrarSesion(CLAVE_RETORNO);
    ultimo = { canal: actual, at: ahora, deSesion: false };
    if (actual) guardarSesion(CLAVE_ULTIMO, ultimo);
  }

  if (objetivo && objetivo.canal === actual) desarmar();

  globalThis.window?.addEventListener?.('pagehide', alSalir);
  limpiarMotivo(ID);
}

function parar() {
  if (!activo) return;
  activo = false;
  objetivo = null;
  ultimo = null;
  proximo = 0;
  fallos = 0;
  comprobando = false;
  volviendo = null;
  comprobandoSalida.clear();
  borrarSesion(CLAVE_OBJETIVO);
  borrarSesion(CLAVE_ULTIMO);
  borrarSesion(CLAVE_RETORNO);
  globalThis.window?.removeEventListener?.('pagehide', alSalir);
  limpiarMotivo(ID);
}

defineFeature({
  id: ID,
  label: 'Volver cuando el canal vuelva a emitir',
  section: 'auto',
  default: false,
  sideEffects: true,
  interval: 5000,
  tick: comprobar,
  onEnable: arrancar,
  onDisable: parar,
  onRoute: enRuta,
  settings: [
    {
      key: 'liveReturnMax',
      label: 'Dejar de esperar tras',
      type: 'select',
      options: [['2', '2 h'], ['6', '6 h'], ['24', '24 h']],
      default: '6',
    },
  ],
});
return {
  estaEnDirecto: estaEnDirecto,
};
})();

/* ---- src/features/raid-guard.js ---- */
const __m37 = (function () {
const { log: log } = __m2;
const { anotarMotivo: anotarMotivo, defineFeature: defineFeature, limpiarMotivo: limpiarMotivo } = __m6;
const { read: leerSesion, remove: borrarSesion, write: guardarSesion } = __m35;
const { channelFromHref: channelFromHref, isRaidUrl: isRaidUrl } = __m15;

/**
 * No dejarse llevar a la raid cuando el directo termina.
 *
 * Twitch puede saltar al canal de la raid de dos maneras: cambiando la ruta sin
 * recargar o recargando la pagina. La primera se deshace con `history.back()`
 * (o con `location.replace()` si la entrada anterior ya no existe) y la segunda
 * se reconoce al arrancar por el `referrer=raid` de la URL.
 *
 * Un clic o un Enter sobre un enlace de raid cuenta como intencion del usuario:
 * en ese caso el guardia no toca nada.
 */





const ID = 'raidGuard';
const CLAVE = 'twpp:raidGuard';
const CLAVE_MANUAL = `${CLAVE}.manual`;
const CLAVE_REBOTE = `${CLAVE}.rebote`;
const VENTANA_MANUAL = 3000;
const VENTANA_MANUAL_RECARGA = 30_000;
const VENTANA_SALIDA = 60_000;
const VENTANA_REBOTE = 10_000;
const VENTANA_ANTI_BUCLE = 5000;
const MAX_BLOQUEOS = 3;
const SELECTOR_RAID = '[data-a-target*="raid" i], [data-test-selector*="raid" i]';

let activo = false;
let anterior = null;
let manual = { at: 0, destino: '' };
let bloqueos = 0;
let ultimoDestino = '';
let ultimoBloqueo = 0;
let pendiente = null;

function urlActual() {
  const { pathname = '/', search = '', hash = '' } = globalThis.location || {};
  return `${pathname}${search}${hash}`;
}

function canalDe(url) {
  try {
    return channelFromHref(new URL(url, 'https://www.twitch.tv').pathname) || '';
  } catch {
    return '';
  }
}

function esManual(destino) {
  if (!manual.at || Date.now() - manual.at >= VENTANA_MANUAL) return false;
  return !manual.destino || manual.destino === destino;
}

function recordarManual(evento) {
  const target = evento?.target;
  if (!target || typeof target.closest !== 'function') return;

  const enRaid = target.closest(SELECTOR_RAID);
  const enlace = target.closest('a[href]');
  const href = enlace?.getAttribute?.('href') || '';
  const destino = canalDe(href);

  if (!destino && !enRaid) return;
  manual = { at: Date.now(), destino: destino || '' };
  guardarSesion(CLAVE_MANUAL, manual);
}

function alTeclear(evento) {
  if (evento?.key !== 'Enter') return;
  recordarManual(evento);
}

/**
 * Al irse la pagina se recuerda de donde salimos. No se guarda una URL con
 * `referrer=raid`: si la raid vuelve a recargar, no queremos rebotar en circulo.
 */
function alSalir() {
  if (isRaidUrl(urlActual())) return;
  guardarSesion(CLAVE, { url: urlActual(), at: Date.now() });
}

function reiniciarContador() {
  bloqueos = 0;
  ultimoDestino = '';
  ultimoBloqueo = 0;
}

function bloquear(previo, route, actual) {
  const ahora = Date.now();
  const destino = route.path || actual;
  if (destino === ultimoDestino && ahora - ultimoBloqueo < VENTANA_ANTI_BUCLE) {
    bloqueos += 1;
  } else {
    bloqueos = 1;
    ultimoDestino = destino;
  }
  ultimoBloqueo = ahora;

  if (bloqueos > MAX_BLOQUEOS) {
    anotarMotivo(ID, 'Twitch insiste en la raid; se deja pasar');
    log('raid: se deja pasar tras', MAX_BLOQUEOS, 'intentos');
    return;
  }

  limpiarMotivo(ID);
  log('raid: se evita el salto a', route.path, 'y se vuelve a', previo);

  // El primer salto con pushState se deshace sin recargar. Si Twitch vuelve a
  // empujar la misma raid, una recarga rompe el bucle de su router.
  const metodo = route.razon === 'pushState' && bloqueos === 1 ? 'atras' : 'recarga';
  if (pendiente !== null) clearTimeout(pendiente);
  pendiente = setTimeout(() => {
    pendiente = null;
    if (metodo === 'atras') globalThis.history?.back?.();
    else globalThis.location?.replace?.(previo);
  }, 0);
}

function enRuta(route) {
  if (!activo) return;

  const actual = urlActual();
  const previo = anterior;
  const esRaid = isRaidUrl(actual);

  if (!esRaid) {
    anterior = { url: actual, canal: route?.canal || '' };
    // El contador solo se reinicia cuando la racha de raids ya paso: si se
    // reiniciara en cada vuelta al canal, el anti-bucle no serviria de nada.
    if (ultimoBloqueo && Date.now() - ultimoBloqueo > VENTANA_ANTI_BUCLE * 2) reiniciarContador();
    limpiarMotivo(ID);
    return;
  }

  // Volver atras a mano o cargar la pagina no son saltos que haya que deshacer.
  if (route.razon !== 'pushState' && route.razon !== 'replaceState') {
    anterior = { url: actual, canal: route?.canal || '' };
    return;
  }

  // Sin un canal anterior del que fiarse no hay a donde volver.
  if (!previo || isRaidUrl(previo.url)) {
    anterior = { url: actual, canal: route?.canal || '' };
    return;
  }

  const destino = route.canal || canalDe(actual);
  if (!destino || destino === previo.canal) {
    anterior = { url: actual, canal: route?.canal || '' };
    return;
  }

  if (esManual(destino)) {
    anterior = { url: actual, canal: route?.canal || '' };
    limpiarMotivo(ID);
    log('raid: el usuario ha pedido el salto');
    return;
  }

  // No se actualiza `anterior`: si `history.back()` se retrasa, el siguiente
  // empujon de Twitch debe seguir viendo el canal del que venimos.
  bloquear(previo.url, route, actual);
}

/**
 * Si la pagina acaba de cargar en una raid, la salida anterior esta en
 * `sessionStorage` (por pestaña, no en la config global). Se vuelve una sola vez
 * para no entrar en un bucle si Twitch insiste.
 */
function comprobarRecarga() {
  if (!isRaidUrl(urlActual())) return;

  const guardado = leerSesion(CLAVE);
  const manualGuardado = leerSesion(CLAVE_MANUAL);
  const rebote = leerSesion(CLAVE_REBOTE);
  const ahora = Date.now();

  if (manualGuardado && ahora - manualGuardado.at < VENTANA_MANUAL_RECARGA) {
    if (!manualGuardado.destino || manualGuardado.destino === canalDe(urlActual())) {
      borrarSesion(CLAVE);
      borrarSesion(CLAVE_MANUAL);
      return;
    }
  }

  if (!guardado?.url || !Number.isFinite(guardado.at)) return;
  if (ahora - guardado.at > VENTANA_SALIDA) {
    borrarSesion(CLAVE);
    return;
  }
  if (rebote && ahora - rebote < VENTANA_REBOTE) return;
  if (canalDe(guardado.url) === canalDe(urlActual())) return;

  guardarSesion(CLAVE_REBOTE, { at: ahora, url: urlActual() });
  log('raid: recarga detectada, se vuelve a', guardado.url);
  globalThis.location?.replace?.(guardado.url);
}

function arrancar() {
  if (activo) return;
  activo = true;

  anterior = isRaidUrl(urlActual()) ? null : { url: urlActual(), canal: canalDe(urlActual()) };

  globalThis.document?.addEventListener?.('click', recordarManual, true);
  globalThis.document?.addEventListener?.('keydown', alTeclear, true);
  globalThis.window?.addEventListener?.('pagehide', alSalir);

  // Solo al cargar la pagina. Encenderla desde el panel no debe rebotar a una
  // salida vieja que no tiene nada que ver con lo que se esta viendo ahora.
  if (globalThis.document?.readyState === 'loading') comprobarRecarga();
}

function parar() {
  if (!activo) return;
  activo = false;

  globalThis.document?.removeEventListener?.('click', recordarManual, true);
  globalThis.document?.removeEventListener?.('keydown', alTeclear, true);
  globalThis.window?.removeEventListener?.('pagehide', alSalir);

  if (pendiente !== null) clearTimeout(pendiente);
  pendiente = null;
  anterior = null;
  manual = { at: 0, destino: '' };
  reiniciarContador();
  limpiarMotivo(ID);
  borrarSesion(CLAVE_MANUAL);
  borrarSesion(CLAVE_REBOTE);
}

defineFeature({
  id: ID,
  label: 'No saltar automáticamente a la raid',
  section: 'auto',
  default: false,
  sideEffects: true,
  onEnable: arrancar,
  onDisable: parar,
  onRoute: enRuta,
});
return {

};
})();

/* ---- src/features/sidebar-compact.js ---- */
const __m38 = (function () {
const { defineFeature: defineFeature } = __m6;
const { get: storeGet, onChange: onChange } = __m5;

let stop = null;

function applyWidth() {
  const raw = Number(storeGet('sidebarWidth'));
  const width = Number.isFinite(raw) ? Math.min(120, Math.max(50, raw)) : 72;
  document.documentElement.style.setProperty('--twpp-sidebar-width', `${width}px`);
}

defineFeature({
  id: 'sidebarCompact',
  label: 'Sidebar compacta',
  section: 'sidebar',
  default: false,
  settings: [{ key: 'sidebarWidth', label: 'Ancho (px)', type: 'number', default: 72, min: 50, max: 120 }],
  css: `
    /* Solo la expandida: Twitch ya deja la colapsada en 50 px y forzarla a
       72/120 la agrandaba. */
    %SCOPE% [data-a-target="side-nav-bar"],
    %SCOPE% .side-nav.side-nav--expanded,
    %SCOPE% [data-test-selector="side-nav"]:not(.side-nav--collapsed) {
      width: var(--twpp-sidebar-width, 72px) !important;
      min-width: var(--twpp-sidebar-width, 72px) !important;
      max-width: var(--twpp-sidebar-width, 72px) !important;
    }
    %SCOPE% [data-a-target="side-nav-card"] > *:not([data-a-target="side-nav-card-avatar"]):not(img):not(:first-child),
    %SCOPE% .side-nav-card > *:not([data-a-target="side-nav-card-avatar"]):not(img):not(:first-child) { display: none !important; }
    %SCOPE% [data-a-target="side-nav-card"] p,
    %SCOPE% .side-nav-card p { display: none !important; }
    %SCOPE% [data-a-target="side-nav-card"],
    %SCOPE% .side-nav-card {
      justify-content: center !important;
      padding: 6px !important;
    }
    %SCOPE% [data-a-target="side-nav-card"] [data-a-target="side-nav-card-viewer-count"],
    %SCOPE% .side-nav-card [class*="viewer-count"] { display: none !important; }
    %SCOPE% [data-a-target="side-nav-bar"] [data-a-target="side-nav-more"],
    %SCOPE% .side-nav__more,
    %SCOPE% [data-a-target="side-nav-bar"] h3,
    %SCOPE% [data-a-target="side-nav-bar"] h4 { display: none !important; }
    %SCOPE% [data-a-target="side-nav-bar"] a[data-a-target="side-nav-link"] > :not(svg):not(img):not(div:first-child) {
      display: none !important;
    }
  `,
  onEnable() {
    applyWidth();
    stop = onChange(applyWidth);
  },
  onDisable() {
    stop?.();
    stop = null;
    document.documentElement.style.removeProperty('--twpp-sidebar-width');
  },
});
return {

};
})();

/* ---- src/features/sidebar-thumbnails.js ---- */
const __m39 = (function () {
const { log: log } = __m2;
const { defineFeature: defineFeature, anotarMotivo: anotarMotivo, limpiarMotivo: limpiarMotivo } = __m6;
const { get: storeGet } = __m5;
const { channelFromCard: channelFromCard, thumbnailUrl: thumbnailUrl, visibleChannels: visibleChannels, sidebarTooltips: sidebarTooltips } = __m15;

/** Miniaturas de canal al pasar el ratón por una card de la sidebar. */





const cache = new Map();
const ID = 'sidebarThumbnailPreview';
let generation = 0;
let leaveTimer = null;
let preloadTimer = null;
let activeTarget = null;
let currentCard = null;

function ttl() {
  const seconds = Number(storeGet('thumbCacheTtl'));
  return (Number.isFinite(seconds) ? seconds : 60) * 1000;
}

function width() {
  const value = Number(storeGet('thumbWidth'));
  return Number.isFinite(value) && value >= 160 ? value : 320;
}

const MAX_CACHE_SIZE = 100;

function pruneCache(now) {
  const maxAge = ttl();
  for (const [key, stamp] of cache) {
    // `>=` y no `>`: con el tope exacto alcanzado no se borraba nada, la caché
    // crecía a 101 y solo purgaba en la siguiente llamada. El límite se
    // sobrepasaba siempre en uno.
    if (now - stamp > maxAge || cache.size >= MAX_CACHE_SIZE) {
      cache.delete(key);
    }
  }
}

function preload(channel) {
  if (!channel) return;
  const now = Date.now();
  const stamp = cache.get(channel);
  if (stamp && now - stamp < ttl()) return;
  if (cache.size >= MAX_CACHE_SIZE) pruneCache(now);
  cache.set(channel, now);
  const image = new Image();
  image.decoding = 'async';
  image.src = thumbnailUrl(channel, width());
}

function preloadVisible(limit = 8) {
  for (const channel of visibleChannels(limit)) preload(channel);
}

/* ------------------------------------------------------------------ *
 * Localización estricta del tooltip de la sidebar.
 *
 * Regla: SOLO aceptamos tooltips que:
 *   a) tengan la clase moderna de Twitch para sidebar, o
 *   b) estén posicionados a menos de 100px verticales Y a la derecha
 *      (o izquierda) de la card con un gap < 60px.
 * En cualquier otro caso, devolvemos null (no inyectamos nada).
 * ------------------------------------------------------------------ */

function findSidebarTooltip(card, dialog) {
  if (!card || !dialog) return null;

  const cardRect = card.getBoundingClientRect();
  const cardCY = cardRect.top + cardRect.height / 2;

  // a) Clase moderna de Twitch (fuente de verdad)
  const body = dialog.matches?.('.online-side-nav-channel-tooltip__body, [class*="online-side-nav-channel-tooltip"]')
    ? dialog
    : dialog.querySelector?.('.online-side-nav-channel-tooltip__body, [class*="online-side-nav-channel-tooltip"]');

  if (body) {
    // El "container" debe ser el wrapper inmediato del body, NO un ancestro grande.
    // Caminamos hacia arriba mientras el ancestro tenga un tamaño razonable
    // (tooltips de sidebar miden ~250-400px de ancho).
    let container = body.parentElement;
    let hops = 0;
    while (container && container !== dialog && hops < 4) {
      const r = container.getBoundingClientRect();
      if (r.width > 0 && r.width < 500 && r.height > 0 && r.height < 600) break;
      container = container.parentElement;
      hops += 1;
    }
    if (!container || container === document.body) container = body;
    return { container, insertionPoint: body };
  }

  // b) Fallback geométrico: tooltip anclado a la card
  const containers = document.querySelectorAll(
    '.tw-dialog-layer, [role="tooltip"], [data-popper-placement]'
  );
  for (const el of containers) {
    const p = el.querySelector('p');
    if (!p) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.width > 500 || r.height > 600) continue;   // descartar capas grandes
    const cy = r.top + r.height / 2;
    const verticalDist = Math.abs(cy - cardCY);
    const horizontalDist = Math.min(
      Math.abs(r.left - cardRect.right),
      Math.abs(cardRect.left - r.right)
    );
    if (verticalDist <= 100 && horizontalDist <= 60) {
      return { container: el, insertionPoint: p };
    }
  }

  return null;
}

function restoreTarget(target) {
  if (!target) return;
  const { container, insertionPoint } = target;
  if (container) {
    container.style.removeProperty('width');
    container.style.removeProperty('max-width');
    container.style.removeProperty('min-width');
  }
  if (insertionPoint && insertionPoint !== container) {
    insertionPoint.style.removeProperty('width');
    insertionPoint.style.removeProperty('max-width');
    insertionPoint.style.removeProperty('box-sizing');
  }
}

function cleanup() {
  if (activeTarget) {
    restoreTarget(activeTarget);
    activeTarget = null;
  }
  // Barrido global defensivo: cualquier miniatura huérfana también se elimina
  for (const node of document.querySelectorAll('img.twpp-sidebar-thumb')) {
    const parent = node.closest('.online-side-nav-channel-tooltip__body, [class*="online-side-nav-channel-tooltip"], .tw-balloon') || node.parentElement;
    node.remove();
    if (parent) {
      restoreTarget({ container: parent, insertionPoint: parent });
    }
  }
}

/* -------------------------------------------------------------- *
 * Comprobación de identidad del tooltip.
 * Requerimos DOS condiciones: el texto menciona el canal Y la
 * geometría es coherente. Si solo una se cumple, no inyectamos.
 * -------------------------------------------------------------- */

function tooltipMatchesChannel(card, target, channel) {
  if (!target || !target.insertionPoint) return false;

  const text = (target.insertionPoint.textContent || '').toLowerCase();
  const normChannel = channel.toLowerCase();

  // Match textual robusto: canal de 4+ letras → contains simple.
  // Canal corto → exigimos límite de palabra.
  let textMatch = false;
  if (normChannel.length >= 4) {
    textMatch = text.includes(normChannel);
  } else {
    const re = new RegExp(`(^|[^a-z0-9_])${normChannel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9_]|$)`, 'i');
    textMatch = re.test(text);
  }

  const titleMatch = Boolean(
    target.insertionPoint.querySelector(
      `[title*="${normChannel}" i], [title*="${channel}" i]`
    )
  );

  // Comprobación geométrica estricta
  const cardRect = card.getBoundingClientRect();
  const contRect = target.container.getBoundingClientRect();
  const cardCY = cardRect.top + cardRect.height / 2;
  const contCY = contRect.top + contRect.height / 2;
  const verticalOK = Math.abs(cardCY - contCY) <= 100;
  const horizontalOK = Math.min(
    Math.abs(contRect.left - cardRect.right),
    Math.abs(cardRect.left - contRect.right)
  ) <= 60;

  // Ambas deben cumplirse. Excepción: si hay match textual, relajamos
  // la geometría a solo vertical (pero seguimos exigiendo <= 100px).
  if (textMatch || titleMatch) return verticalOK;
  return verticalOK && horizontalOK;
}

function inject(card, channel) {
  const local = generation;

  // Antes secomprometia con el primer tooltip que apareciera y, si no encajaba,
  // no reintentaba nunca. Al volver a un canal, Twitch aun tenian vivo el
  // tooltip del anterior, asi que la inyeccion se perdia sin mas.
  const intentar = (intento = 0) => {
    if (local !== generation) return;

    let target = null;
    for (const body of sidebarTooltips()) {
      const found = findSidebarTooltip(card, body);
      if (found && found.insertionPoint && tooltipMatchesChannel(card, found, channel)) {
        target = found;
        break;
      }
    }

    // Twitch tarda unos cientos de ms en abrir el tooltip. Reintentamos un poco.
    if (!target && intento < 8) {
      setTimeout(() => intentar(intento + 1), 50);
      return;
    }
    if (!target) {
      anotarMotivo(ID, 'ningun tooltip vivo corresponde a este canal (Twitch retira el anterior con aria-hidden)');
      return;
    }

    limpiarMotivo(ID);

    // Limpieza global antes de inyectar
    cleanup();

    const targetWidth = width();

    if (target.container) {
      target.container.style.width = `${targetWidth}px`;
      target.container.style.maxWidth = `${targetWidth}px`;
      target.container.style.minWidth = `${targetWidth}px`;
    }
    if (target.insertionPoint && target.insertionPoint !== target.container) {
      target.insertionPoint.style.width = '100%';
      target.insertionPoint.style.maxWidth = '100%';
      target.insertionPoint.style.boxSizing = 'border-box';
    }
    activeTarget = target;

    const image = document.createElement('img');
    image.className = 'twpp-sidebar-thumb';
    image.decoding = 'async';
    image.alt = `Vista previa de ${channel}`;
    image.src = thumbnailUrl(channel, targetWidth);
    image.style.cssText = [
      'width:100%',
      'height:auto',
      'aspect-ratio:16/9',
      'object-fit:cover',
      'display:block',
      'border-radius:6px',
      'margin-top:8px',
      'background:#0e0e10',
      'box-shadow:0 2px 8px rgba(0,0,0,0.35)',
    ].join(';');

    image.addEventListener('error', () => {
      image.remove();
      restoreTarget(target);
      if (activeTarget === target) activeTarget = null;
    }, { once: true });

    target.insertionPoint.append(image);
  };

  intentar();
}

function onPointerOver(e) {
  const card = e.target.closest('[data-a-target="side-nav-card"], .side-nav-card, a[data-test-selector="followed-channel"]');
  if (!card) return;
  // Scoping adicional: la card DEBE estar dentro de la sidebar real
  if (!card.closest('[data-a-target="side-nav-bar"], nav[aria-label="Primary navigation"], [data-test-selector="side-nav"], .side-nav')) {
    anotarMotivo(ID, 'la card detectada no esta dentro de la sidebar');
    return;
  }
  if (card === currentCard) return;

  currentCard = card;
  clearTimeout(leaveTimer);
  generation += 1;
  // Al cambiar de card hay que quitar la miniatura anterior. Si se deja para el
  // temporizador de salida, pasar rapido de un canal a otro lo cancela y las
  // miniaturas se apilan.
  cleanup();

  const channel = channelFromCard(card);
  if (!channel) {
    // Ojo: no es un error de la card, es que no es un <a> con href de canal.
    // Era el fallo de #102, y desde fuera era indistinguible de "no pasa nada".
    anotarMotivo(ID, 'no se lee el canal de la card: la card es el <a> y no tiene href de canal');
    return;
  }

  preload(channel);
  inject(card, channel);
}

function onPointerOut(e) {
  if (!currentCard) return;
  const related = e.relatedTarget;
  if (related && currentCard.contains(related)) return;

  currentCard = null;
  generation += 1;
  clearTimeout(leaveTimer);
  const leaveGen = generation;
  leaveTimer = setTimeout(() => {
    if (leaveGen === generation) cleanup();
  }, 100);
}

function onWindowBlur() {
  currentCard = null;
  generation += 1;
  cleanup();
}

function teardown() {
  currentCard = null;
  // Invalida los reintentos de `inject()` que esten en vuelo. Sin esto, apagar
  // la feature mientras se espera el tooltip dejaba viva la cadena de 8
  // reintentos, que inyectaba la miniatura con la feature ya apagada.
  generation += 1;
  clearTimeout(leaveTimer);
  // El precargado diferido se cancela aquí: sin esto, apagar la feature antes
  // de los 2 s deja el temporador vivo y pide miniaturas al CDN con la feature
  // apagada. Los listeners ya se quitan en onDisable; esto es lo que faltaba.
  clearTimeout(preloadTimer);
  preloadTimer = null;
  cleanup();
  cache.clear();
}

defineFeature({
  id: ID,
  label: 'Miniatura en sidebar',
  section: 'sidebar',
  default: false,
  settings: [
    {
      key: 'thumbWidth',
      label: 'Tamaño de miniatura',
      type: 'select',
      options: [
        ['220', '220px (Compacta)'],
        ['260', '260px (Mediana)'],
        ['320', '320px (Estándar 16:9)'],
        ['380', '380px (Grande)'],
        ['440', '440px (Extra grande)'],
        ['720', '720px (Máxima)'],
      ],
      default: '320',
    },
    { key: 'thumbCacheTtl', label: 'Caché (segundos)', type: 'number', default: 60, min: 0, max: 3600 },
  ],
  onEnable() {
    document.addEventListener('mouseover', onPointerOver, { passive: true });
    document.addEventListener('mouseout', onPointerOut, { passive: true });
    window.addEventListener('blur', onWindowBlur);
    clearTimeout(preloadTimer);
    preloadTimer = setTimeout(() => {
      preloadTimer = null;
      preloadVisible(8);
    }, 2000);
    log('miniaturas de sidebar activas');
  },
  onDisable() {
    document.removeEventListener('mouseover', onPointerOver);
    document.removeEventListener('mouseout', onPointerOut);
    window.removeEventListener('blur', onWindowBlur);
    teardown();
  },
  onRoute() {
    generation += 1;
    teardown();
  },
});
return {

};
})();

/* ---- src/features/theater-clean.js ---- */
const __m40 = (function () {
const { defineFeature: defineFeature } = __m6;

defineFeature({
  id: 'theaterClean',
  label: 'Teatro limpio',
  section: 'visual',
  default: false,
  css: `
    %SCOPE% [data-a-target="top-nav-container"],
    %SCOPE% .top-nav {
      opacity: 0 !important;
      transition: opacity .25s ease !important;
    }
    %SCOPE% [data-a-target="top-nav-container"]:hover,
    %SCOPE% [data-a-target="top-nav-container"]:focus-within,
    %SCOPE% .top-nav:hover,
    %SCOPE% .top-nav:focus-within { opacity: 1 !important; }
    %SCOPE% .persistent-player,
    %SCOPE% [data-a-target="persistent-player"] {
      background-color: #000 !important;
      border-bottom: none !important;
      box-shadow: none !important;
    }
    %SCOPE% .video-player__container,
    %SCOPE% [data-a-target="video-player"] { border-radius: 0 !important; }
  `,
});
return {

};
})();

/* ---- src/features/viewer-analytics.js ---- */
const __m41 = (function () {
const { defineFeature: defineFeature } = __m6;
const { get: storeGet } = __m5;
const { chatContainer: chatContainer, chatLines: chatLines, usernameOf: usernameOf, viewerCount: viewerCount } = __m15;

/** Contador real de viewers + chatters activos por ventana deslizante. */




const chatters = new Map();
let counted = new WeakSet();
let badge = null;
let lastUpdate = 0;
let updateTimer = null;

const UPDATE_EVERY = 4000;

function windowMs() {
  const seconds = Number(storeGet('viewerWindow'));
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 60) * 1000;
}

function warnAt() {
  return Number(storeGet('viewerRatioWarn')) || 80;
}

function dangerAt() {
  const value = Number(storeGet('viewerRatioDanger'));
  return Number.isFinite(value) && value > 0 ? value : 200;
}

function sweep() {
  const container = chatContainer();
  if (!container) return;
  const now = Date.now();
  for (const line of chatLines(container)) {
    if (counted.has(line)) continue;
    counted.add(line);
    const user = usernameOf(line);
    if (user) chatters.set(user, now);
  }
  const cutoff = now - windowMs();
  for (const [user, ts] of chatters) {
    if (ts < cutoff) chatters.delete(user);
  }
}

function ensureBadge() {
  if (badge && badge.isConnected) return badge;
  const target = document.querySelector(
    'strong[data-a-target="animated-channel-viewers-count"], [data-test-selector="viewer-count"], .channel-info-bar__viewers',
  );
  if (!target || !target.parentElement) return null;

  const node = document.createElement('span');
  node.className = 'twpp-viewer-badge';
  node.innerHTML =
    '<span class="twpp-viewer-total" title="Viewers según Twitch">—</span>' +
    '<span class="twpp-viewer-chatters" title="Chatters activos">—</span>' +
    '<span class="twpp-viewer-ratio" title="Ratio viewers / chatters">—</span>';
  target.parentElement.insertBefore(node, target.nextSibling);
  badge = node;
  return badge;
}

function format(value) {
  return value === null ? '—' : value.toLocaleString('es-ES');
}

function update() {
  const node = ensureBadge();
  if (!node) return;
  const viewers = viewerCount();
  const active = chatters.size;

  node.querySelector('.twpp-viewer-total').textContent = format(viewers);
  node.querySelector('.twpp-viewer-chatters').textContent = format(active);

  const ratio = node.querySelector('.twpp-viewer-ratio');
  if (viewers && active) {
    const value = viewers / active;
    ratio.textContent = `1:${value.toFixed(1)}`;
    node.classList.toggle('warn', value > warnAt() && value <= dangerAt());
    node.classList.toggle('danger', value > dangerAt());
  } else {
    ratio.textContent = '—';
    node.classList.remove('warn', 'danger');
  }
}

function teardown() {
  // El setTimeout de onEnable no tenía handle guardado, así que teardown() no
  // podía cancelarlo: apagar antes de los 400 ms dejaba el temporador vivo, y
  // al dispararse update() volvía a insertar el badge con la feature apagada.
  // El handle se guarda y se limpia aquí.
  clearTimeout(updateTimer);
  updateTimer = null;
  badge?.remove();
  badge = null;
  chatters.clear();
  counted = new WeakSet();
}

defineFeature({
  id: 'viewerAnalytics',
  label: 'Contador real + chatters',
  section: 'chat',
  default: false,
  interval: 1500,
  settings: [
    { key: 'viewerWindow', label: 'Ventana de chatters (s)', type: 'number', default: 60, min: 5, max: 600 },
    { key: 'viewerRatioWarn', label: 'Ratio aviso', type: 'number', default: 80, min: 1, max: 10000 },
    { key: 'viewerRatioDanger', label: 'Ratio crítico', type: 'number', default: 200, min: 1, max: 10000 },
  ],
  css: `
    %SCOPE% .twpp-viewer-badge {
      display: inline-flex; align-items: center; gap: 6px;
      margin-left: 8px; padding: 2px 8px;
      background: rgba(145, 71, 255, .15);
      border: 1px solid rgba(145, 71, 255, .4);
      border-radius: 4px; font-size: 11px; font-weight: 600;
      color: var(--color-text-base, #efeff1);
      vertical-align: middle; line-height: 1.4; white-space: nowrap;
    }
    %SCOPE% .twpp-viewer-badge .twpp-viewer-total { color: var(--color-text-base, #efeff1); }
    %SCOPE% .twpp-viewer-badge .twpp-viewer-chatters { color: #00d4aa; }
    %SCOPE% .twpp-viewer-badge .twpp-viewer-ratio {
      color: var(--color-text-alt-2, #adadb8); font-weight: 400;
    }
    %SCOPE% .twpp-viewer-badge.warn .twpp-viewer-ratio { color: #ffb020; }
    %SCOPE% .twpp-viewer-badge.danger .twpp-viewer-ratio { color: #ff5c5c; }

    %SCOPE%.tw-root--theme-light .twpp-viewer-badge {
      background: rgba(145, 71, 255, .12);
      border-color: rgba(145, 71, 255, .35);
      color: var(--color-text-base, #0e0e10);
    }
    %SCOPE%.tw-root--theme-light .twpp-viewer-badge .twpp-viewer-total {
      color: var(--color-text-base, #0e0e10);
    }
    %SCOPE%.tw-root--theme-light .twpp-viewer-badge .twpp-viewer-chatters { color: #007a63; }
    %SCOPE%.tw-root--theme-light .twpp-viewer-badge .twpp-viewer-ratio {
      color: var(--color-text-alt-2, #53535f);
    }
    %SCOPE%.tw-root--theme-light .twpp-viewer-badge.warn .twpp-viewer-ratio { color: #8a6d00; }
    %SCOPE%.tw-root--theme-light .twpp-viewer-badge.danger .twpp-viewer-ratio { color: #c81e1e; }
  `,
  tick(now) {
    sweep();
    if (now - lastUpdate < UPDATE_EVERY) return;
    lastUpdate = now;
    update();
  },
  onEnable() {
    chatters.clear();
    lastUpdate = 0;
    clearTimeout(updateTimer);
    updateTimer = setTimeout(update, 400);
  },
  onDisable: teardown,
  onRoute() {
    teardown();
    lastUpdate = 0;
  },
});
return {

};
})();

/* ---- src/features/index.js ---- */
const __m42 = (function () {
/**
 * Índice de features.
 *
 * Cada módulo se registra solo con `defineFeature`, así que añadir una feature
 * nueva = un archivo nuevo + una línea aquí.
 */
return {

};
})();

/* ---- src/ui/descriptions.js ---- */
const __m43 = (function () {
/** Pista corta de qué hace cada feature. El panel la muestra bajo el label. */
const DESCRIPTIONS = {
  darkMode: 'Fondo negro puro para el tema oscuro de Twitch.',
  oledContrast: 'Sube el contraste de textos y bordes sobre OLED.',
  theaterClean: 'Oculta la barra superior hasta que acercas el ratón.',
  cleanMode: 'Quita bloques promocionales y ruido de la página.',
  hideSidebar: 'Libera el ancho de la sidebar para el directo.',
  hideViewerCount: 'Oculta el contador de espectadores.',
  hideUpNext: 'Esconde la cola de recomendaciones del reproductor.',
  hideStories: 'Quita la bandeja de Stories de la cabecera.',
  hideExtensions: 'Oculta los botones de extensiones del player.',
  hideChatExtras: 'Esconde Bits y normas del chat.',
  hideOfflineChannels: 'Quita de la sidebar los canales desconectados.',
  mentionHighlight: 'Marca las líneas del chat donde te mencionan.',
  chatKeywordHighlight: 'Resalta las líneas con tus palabras clave.',
  chatSearch: 'Filtra o atenúa mensajes desde una barra de búsqueda.',
  chatFocus: 'Deja solo menciones, palabras clave y tus mensajes.',
  viewerAnalytics: 'Añade viewers reales y chatters activos.',
  sidebarCompact: 'Reduce el ancho de la sidebar.',
  sidebarThumbnailPreview: 'Vista previa del canal al pasar por la sidebar.',
  autoClaim: 'Reclama el cofre de puntos de canal al aparecer.',
  autoReconnect: 'Reintenta reproducir si el directo se congela.',
  raidGuard: 'Evita el salto automático al canal de la raid.',
  liveReturn: 'Vuelve al canal cuando el streamer reanuda.',
};

function describe(id) {
  return DESCRIPTIONS[id] || '';
}
return {
  DESCRIPTIONS: DESCRIPTIONS,
  describe: describe,
};
})();

/* ---- src/ui/menu.js ---- */
const __m44 = (function () {
const { log: log } = __m2;
const { select: select } = __m3;
const { isTwitchPage: isTwitchPage } = __m15;
const { BRAND_NAME: BRAND_NAME, BRAND_SVG: BRAND_SVG } = __m14;

/**
 * Entrada "Streamline" en el menú de usuario de Twitch.
 *
 * Twitch pinta ese menú en un portal fuera del botón, así que no se puede
 * inyectar hasta que está abierto. Se engancha el clic del botón, se espera a
 * que aparezca la capa y se inserta un `menuitem` con los tokens nativos.
 * El FAB queda como respaldo: solo se oculta cuando esta entrada ya existe.
 */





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
function ensureUserMenuEntry() {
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

function attachUserMenu(options = {}) {
  callbacks = {
    onOpen: typeof options.onOpen === 'function' ? options.onOpen : null,
    onAvailability: typeof options.onAvailability === 'function' ? options.onAvailability : null,
  };
  ensureUserMenuEntry();
}

/** Solo para tests: desengancha el botón y olvida el estado. */
function detachUserMenu() {
  stopPolling();
  if (toggle) toggle.removeEventListener('click', onToggleClick, true);
  toggle = null;
  available = false;
  failed = false;
}
return {
  ensureUserMenuEntry: ensureUserMenuEntry,
  attachUserMenu: attachUserMenu,
  detachUserMenu: detachUserMenu,
};
})();

/* ---- src/ui/panel-css.js ---- */
const __m45 = (function () {
const PANEL_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .wrap {
    font-family: var(--font-base, "Inter", "Roobert", "Helvetica Neue", Helvetica, Arial, sans-serif);
    font-size: 13px;
    line-height: 1.4;
  }

  .toasts {
    position: fixed; right: 16px; bottom: 16px;
    display: flex; flex-direction: column; gap: 6px;
    pointer-events: none; z-index: 3; align-items: flex-end;
  }
  .toast {
    background: var(--color-background-button-primary-default, #9147ff);
    color: #fff; padding: 8px 12px; border-radius: var(--border-radius-medium, 4px);
    font-size: 12.5px; font-weight: 600; box-shadow: 0 4px 14px rgba(0, 0, 0, .45);
    opacity: 0; transform: translateY(6px);
    transition: opacity .2s ease, transform .2s ease;
  }
  .toast.in { opacity: 1; transform: translateY(0); }

  .fab {
    width: 40px; height: 40px; border: none; border-radius: 50%;
    background: #9147ff; color: #fff; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 3px 12px rgba(0, 0, 0, .45);
    opacity: .55; pointer-events: auto;
    transform: scale(1);
    transition: opacity .22s ease, transform .22s ease, background .18s ease;
  }
  .fab svg { width: 20px; height: 20px; display: block; }
  .fab.awake, .fab.reveal { opacity: .75; transform: scale(1.02); }
  .fab.flash { opacity: .9; transform: scale(1.06); }
  .fab.near { opacity: 1; transform: scale(1.08); background: #a970ff; }
  .fab:hover { opacity: 1; transform: scale(1.08); background: #a970ff; }
  .fab.active { background: #eb0400; opacity: .95; }
  .fab.dragging { cursor: grabbing !important; opacity: .9; transform: scale(1.05); }
  .fab:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .wrap.has-menu-entry .fab { display: none; }

  .panel {
    --bg: var(--color-background-base, #18181b);
    --surface: var(--color-background-alt, #26262c);
    --input: var(--color-background-input, #0e0e10);
    --border: var(--color-border-base, rgba(83, 83, 95, .48));
    --text: var(--color-text-base, #efeff1);
    --muted: var(--color-text-alt-2, #adadb8);
    --accent: var(--color-background-button-primary-default, #9147ff);
    --accent-hover: var(--color-background-button-primary-hover, #772ce8);
    --accent-soft: rgba(145, 71, 255, .16);
    --danger: #eb0400;
    --danger-text: #ff9a9a;
    --danger-border: rgba(235, 4, 0, .45);
    --danger-soft: rgba(235, 4, 0, .12);
    --warning: #e3b341;
    --remote: #00d4aa;
    --radius: var(--border-radius-medium, 4px);

    position: fixed;
    display: flex; flex-direction: column;
    width: 340px; height: min(640px, calc(100vh - 24px));
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: 0 8px 24px rgba(0, 0, 0, .5);
    color: var(--text);
    overflow: hidden;
    user-select: none;
    z-index: 2;
  }
  .panel[hidden] { display: none; }
  .panel:not([hidden]) { animation: twpp-panel-in .16s ease-out; }
  .panel.docked {
    border-top: 0; border-right: 0; border-bottom: 0;
    border-radius: 0; box-shadow: none;
  }
  .panel[data-theme="light"] {
    --bg: #ffffff;
    --surface: #f7f7f8;
    --input: #ffffff;
    --border: #d8d8de;
    --text: #0e0e10;
    --muted: #53535f;
    --accent: #9147ff;
    --accent-hover: #772ce8;
    --accent-soft: rgba(145, 71, 255, .12);
    --danger: #c81e1e;
    --danger-text: #a31212;
    --danger-border: rgba(200, 30, 30, .35);
    --danger-soft: rgba(200, 30, 30, .08);
    --warning: #8a6d00;
    --remote: #007a63;
    box-shadow: 0 8px 24px rgba(0, 0, 0, .18);
  }

  .head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    min-height: 44px; padding: 7px 8px 7px 12px;
    background: var(--bg); border-bottom: 1px solid var(--border);
  }
  .brand {
    display: flex; align-items: center; gap: 7px;
    font-size: 14px; font-weight: 700; letter-spacing: -.01em;
  }
  .brand-mark {
    width: 20px; height: 20px; border-radius: 4px;
    background: var(--accent); color: #fff;
    display: inline-flex; align-items: center; justify-content: center;
    flex: 0 0 auto;
  }
  .brand-mark svg { width: 14px; height: 14px; display: block; }
  .head-right { display: flex; align-items: center; gap: 6px; }
  .ver { font-size: 11px; color: var(--muted); user-select: text; }
  .close {
    width: 30px; height: 30px; padding: 0; border: 0; border-radius: var(--radius);
    background: transparent; color: var(--muted); cursor: pointer;
    display: flex; align-items: center; justify-content: center;
  }
  .close:hover { background: var(--surface); color: var(--text); }
  .close:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .toolbar {
    display: flex; gap: 8px; padding: 8px 12px;
    background: var(--bg); border-bottom: 1px solid var(--border);
  }
  .search, .preset {
    height: 30px; padding: 0 8px;
    background: var(--input); color: var(--text);
    border: 1px solid var(--border); border-radius: var(--radius);
    font: inherit; font-size: 12.5px; outline: none;
  }
  .search { flex: 1; min-width: 0; }
  .search::placeholder { color: var(--muted); }
  .preset { max-width: 132px; }
  .search:focus, .preset:focus { border-color: var(--accent); }
  .search:focus-visible, .preset:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .update {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 8px 12px; background: var(--accent-soft);
    border-bottom: 1px solid var(--border);
    color: var(--text); font-size: 12px; line-height: 1.35;
  }
  .update[hidden] { display: none; }
  .update-text b { font-weight: 600; }
  .update-actions { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
  .update-install {
    height: 26px; padding: 0 9px;
    border: 1px solid var(--accent); border-radius: var(--radius);
    background: var(--accent); color: #fff;
    font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .update-install:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
  .update-close {
    width: 24px; height: 24px; padding: 0;
    border: 0; border-radius: var(--radius);
    background: transparent; color: var(--muted);
    font: inherit; font-size: 16px; line-height: 1; cursor: pointer;
  }
  .update-close:hover { background: var(--surface); color: var(--text); }
  .update-install:focus-visible, .update-close:focus-visible {
    outline: 2px solid var(--accent); outline-offset: 1px;
  }

  .body {
    flex: 1; overflow-y: auto; padding: 2px 8px 12px;
    scrollbar-width: thin; scrollbar-color: var(--border) transparent;
  }
  .body::-webkit-scrollbar { width: 6px; }
  .body::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }

  .empty {
    padding: 28px 12px; text-align: center;
    color: var(--muted); font-size: 12.5px;
  }
  .empty[hidden] { display: none; }

  .section { border-bottom: 1px solid var(--border); }
  .section:last-child { border-bottom: 0; }
  .section-title {
    width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 10px 6px; margin: 0; border: 0; border-radius: var(--radius);
    background: none; color: var(--text);
    font: inherit; font-size: 12px; font-weight: 600; text-align: left; cursor: pointer;
  }
  .section-title:hover { background: var(--surface); }
  .section-title:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .section-title::after {
    content: ""; width: 6px; height: 6px; margin-right: 4px;
    border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;
    transform: rotate(45deg); opacity: .65;
    transition: transform .15s ease;
  }
  .section.collapsed .section-title::after { transform: rotate(-45deg); }
  .section.collapsed .section-body { display: none; }

  .row {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 9px 6px; color: var(--text);
  }
  .row.label { cursor: pointer; }
  .row-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .row-title { font-size: 13px; font-weight: 600; line-height: 1.35; }
  .row-desc { font-size: 12px; line-height: 1.35; color: var(--muted); }
  .row-note { font-size: 11.5px; line-height: 1.35; color: var(--warning); user-select: text; }
  .row-note[hidden] { display: none; }

  .row input[type="checkbox"] {
    appearance: none; width: 35px; height: 20px; border-radius: 10px;
    background: var(--border); position: relative; cursor: pointer; flex: 0 0 auto; margin: 0;
    transition: background .18s ease;
  }
  .row input[type="checkbox"]::after {
    content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
    border-radius: 50%; background: #fff; transition: transform .18s ease;
  }
  .row input[type="checkbox"]:checked { background: var(--accent); }
  .row input[type="checkbox"]:checked::after { transform: translateX(15px); }
  .row input[type="checkbox"]:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  .settings {
    display: flex; flex-direction: column; gap: 6px;
    padding: 0 6px 10px 14px; margin-left: 4px;
    border-left: 2px solid var(--border);
  }
  .settings[hidden] { display: none; }
  .setting { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .setting > span { color: var(--muted); font-size: 11.5px; line-height: 1.35; }
  .setting input[type="text"], .setting input[type="number"], .setting select {
    flex: 1; min-width: 0; max-width: 170px; height: 28px; padding: 0 6px;
    background: var(--input); color: var(--text);
    border: 1px solid var(--border); border-radius: var(--radius);
    font: inherit; font-size: 12px; outline: none;
  }
  .setting input:focus, .setting select:focus { border-color: var(--accent); }
  .setting input:focus-visible, .setting select:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .setting .check { margin: 0; }

  .kb-input {
    width: 96px; height: 26px; padding: 0 6px;
    background: var(--input); color: var(--text);
    border: 1px solid var(--border); border-radius: var(--radius);
    font-size: 11px; font-family: ui-monospace, Menlo, monospace; outline: none; text-align: center;
  }
  .kb-input:focus { border-color: var(--accent); }
  .kb-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .badge-remote {
    font-size: 9px; color: var(--remote); border: 1px solid var(--remote);
    border-radius: 3px; padding: 0 3px; margin-left: 4px; vertical-align: 1px;
  }

  .catalog-note {
    padding: 2px 6px 8px; font-size: 11.5px; line-height: 1.4;
    color: var(--warning); user-select: text;
  }
  .catalog-note[hidden] { display: none; }

  .advanced-actions {
    display: flex; flex-direction: column; gap: 6px;
    margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border);
  }
  .advanced-title {
    font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
    color: var(--muted); margin-bottom: 2px;
  }

  .actions { padding: 8px 12px; background: var(--bg); border-top: 1px solid var(--border); }
  .action-btn {
    width: 100%; height: 32px; padding: 0 10px;
    border: 1px solid var(--border); border-radius: var(--radius);
    background: var(--color-background-button-secondary-default, rgba(83, 83, 95, .38));
    color: var(--text); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer;
    transition: background .15s ease, border-color .15s ease;
  }
  .action-btn:hover { background: var(--color-background-button-secondary-hover, rgba(83, 83, 95, .48)); }
  .action-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .action-btn:disabled { opacity: .5; cursor: default; }
  .action-btn.primary {
    background: var(--accent); border-color: var(--accent); color: #fff;
  }
  .action-btn.primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
  .action-btn.primary.on { background: var(--danger); border-color: var(--danger); color: #fff; }
  .action-btn.danger { color: var(--danger-text); border-color: var(--danger-border); }
  .action-btn.danger:hover { background: var(--danger-soft); border-color: var(--danger); }

  .note {
    padding: 0 12px 8px; font-size: 11.5px; line-height: 1.45;
    color: var(--muted); background: var(--surface); user-select: text;
  }
  .note[hidden] { display: none; }

  .foot {
    padding: 7px 12px; background: var(--bg); border-top: 1px solid var(--border);
    font-size: 11px; line-height: 1.45; color: var(--muted); text-align: center; user-select: text;
  }
  .foot #active { color: var(--text); font-weight: 600; }

  @keyframes twpp-panel-in {
    from { opacity: 0; transform: translateX(12px); }
    to { opacity: 1; transform: translateX(0); }
  }

  @media (prefers-reduced-motion: reduce) {
    .fab, .toast, .section-title::after, .panel { transition: none; animation: none; }
  }
`;
return {
  PANEL_CSS: PANEL_CSS,
};
})();

/* ---- src/ui/presets.js ---- */
const __m46 = (function () {
/** Presets: un clic y la config queda como quieres. */
const PRESETS = {
  minimal: ['darkMode', 'cleanMode', 'autoClaim'],
  balanced: [
    'darkMode',
    'cleanMode',
    'hideExtensions',
    'hideUpNext',
    'hideStories',
    'hideChatExtras',
    'autoClaim',
    'sidebarThumbnailPreview',
  ],
  aggressive: [
    'darkMode',
    'oledContrast',
    'cleanMode',
    'theaterClean',
    'hideExtensions',
    'hideSidebar',
    'hideViewerCount',
    'hideUpNext',
    'hideStories',
    'hideChatExtras',
    'autoClaim',
    'mentionHighlight',
    'viewerAnalytics',
    'sidebarThumbnailPreview',
    'sidebarCompact',
    'hideOfflineChannels',
    'chatSearch',
    'chatKeywordHighlight',
  ],
};

const PRESET_LABELS = {
  minimal: 'Minimal',
  balanced: 'Equilibrado',
  aggressive: 'Agresivo',
  custom: 'Personalizado',
};

function idsOf(name) {
  return PRESETS[name] || [];
}
return {
  PRESETS: PRESETS,
  PRESET_LABELS: PRESET_LABELS,
  idsOf: idsOf,
};
})();

/* ---- src/ui/panel.js ---- */
const __m47 = (function () {
const { on: onBus } = __m0;
const { setDebug: setDebug, trackedErrors: trackedErrors } = __m2;
const { all: allFeatures, apply: apply, applyAll: applyAll, disableAll: disableAll, SECTIONS: SECTIONS, statuses: statuses } = __m6;
const { report: report } = __m16;
const { brokenSelectors: brokenSelectors, select: select, selectorReport: selectorReport } = __m3;
const { declare: declare, exportJSON: exportJSON, get: get, importJSON: importJSON, reset: resetStore, set: set, setMany: setMany } = __m5;
const { list: keybindList, setCombo: setCombo } = __m12;
const { setHost: setToastHost, show: toast } = __m19;
const { refresh: refreshCatalog, status: catalogStatus } = __m9;
const { check: checkUpdate, install: installUpdate, shouldCheck: shouldCheck } = __m20;
const { every: every } = __m18;
const { ChatPause: ChatPause } = __m21;
const { estaEnDirecto: estaEnDirecto } = __m36;
const { VERSION: VERSION } = __m8;
const { currentUsername: currentUsername, isDarkTheme: isDarkTheme } = __m15;
const { BRAND_NAME: BRAND_NAME, BRAND_SVG: BRAND_SVG } = __m14;
const { describe: describe } = __m43;
const { attachUserMenu: attachUserMenu, ensureUserMenuEntry: ensureUserMenuEntry } = __m44;
const { PANEL_CSS: PANEL_CSS } = __m45;
const { PRESETS: PRESETS, PRESET_LABELS: PRESET_LABELS, idsOf: idsOf } = __m46;

/**
 * Panel de control acoplado a Twitch.
 *
 * Se monta en shadow DOM para no chocar con el CSS de la página, pero se
 * posiciona sobre la columna del chat (no encima del vídeo) y usa los tokens
 * nativos de Twitch. La entrada principal es el menú de usuario; el FAB queda
 * como respaldo cuando esa entrada no se puede montar.
 */





















const FAB_SIZE = 40;
const DEFAULT_SECTION = 'quick';
const QUICK_FEATURES = [
  'darkMode',
  'cleanMode',
  'hideExtensions',
  'autoClaim',
  'chatSearch',
  'sidebarThumbnailPreview',
];

declare('fabRight', 'number', 14);
declare('fabBottom', 'number', 88);
declare('hasSeenFab', 'bool', false);

let host = null;
let shadow = null;
let panel = null;
let fab = null;
let noteBox = null;
let idleTimer = null;
let prevFocus = null;
let built = false;
let cachedFabX = 0;
let cachedFabY = 0;
let fabState = 'idle';
let refs = null;
let seccionAbierta = DEFAULT_SECTION;
let positionTimer = null;
let chatObserver = null;
let menuPolling = false;
let menuEntryAvailable = false;
let themeObserver = null;
let pendingUpdate = null;

const NODE = {
  panel: 'panel',
  fab: 'fab',
  toasts: 'toasts',
  search: 'search',
  preset: 'preset',
  body: 'body',
  empty: 'empty',
  update: 'update',
  updateVersion: 'update-version',
  updateInstall: 'update-install',
  updateClose: 'update-close',
  note: 'note',
  pause: 'pause',
  close: 'close',
  active: 'active',
};

function node(name) {
  return shadow.getElementById(NODE[name]);
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"'`]/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[char],
  );
}

function settingHtml(feature) {
  if (!feature.settings?.length) return '';
  const rows = feature.settings
    .map((setting) => {
      const value = get(setting.key);
      if (setting.type === 'bool') {
        return `<label class="row setting" data-setting-row="${setting.key}">
          <span>${escapeHtml(setting.label)}</span>
          <input type="checkbox" class="check" data-setting="${setting.key}"${value ? ' checked' : ''}>
        </label>`;
      }
      if (setting.type === 'select') {
        const options = setting.options
          .map(([id, label]) => `<option value="${escapeHtml(id)}"${String(id) === String(value) ? ' selected' : ''}>${escapeHtml(label)}</option>`)
          .join('');
        return `<label class="setting">
          <span>${escapeHtml(setting.label)}</span>
          <select data-setting="${setting.key}">${options}</select>
        </label>`;
      }
      const attrs = [
        `data-setting="${setting.key}"`,
        `type="${setting.type === 'number' ? 'number' : 'text'}"`,
        setting.placeholder ? `placeholder="${escapeHtml(setting.placeholder)}"` : '',
        Number.isFinite(setting.min) ? `min="${setting.min}"` : '',
        Number.isFinite(setting.max) ? `max="${setting.max}"` : '',
        Number.isFinite(setting.step) ? `step="${setting.step}"` : '',
        `value="${escapeHtml(value ?? '')}"`,
      ]
        .filter(Boolean)
        .join(' ');
      return `<label class="setting">
        <span>${escapeHtml(setting.label)}</span>
        <input ${attrs}>
      </label>`;
    })
    .join('');
  return `<div class="settings" data-settings="${feature.id}"${get(feature.id) ? '' : ' hidden'}>${rows}</div>`;
}

function featureRow(feature) {
  const tag = feature.remote ? '<span class="badge-remote">repo</span>' : '';
  const desc = describe(feature.id);
  const search = [feature.label, desc, ...(feature.settings || []).map((setting) => setting.label)]
    .join(' ')
    .toLowerCase();
  return `<div class="feature" data-feature="${feature.id}" data-search="${escapeHtml(search)}">
    <label class="row label">
      <span class="row-text">
        <span class="row-title">${escapeHtml(feature.label)}${tag}</span>
        ${desc ? `<span class="row-desc">${escapeHtml(desc)}</span>` : ''}
        <span class="row-note" data-status="${feature.id}" hidden></span>
      </span>
      <input type="checkbox" data-key="${feature.id}">
    </label>
    ${settingHtml(feature)}
  </div>`;
}

function keybindRow(entry) {
  return `<label class="row" data-search="${escapeHtml(entry.label.toLowerCase())}">
    <span>${escapeHtml(entry.label)}</span>
    <input type="text" class="kb-input" data-kb="${entry.id}" spellcheck="false">
  </label>`;
}

function quickFeatures() {
  const byId = new Map(allFeatures().map((feature) => [feature.id, feature]));
  return QUICK_FEATURES.map((id) => byId.get(id)).filter(Boolean);
}

function advancedHtml() {
  const keys = keybindList();
  return `
    <label class="row" data-search="catálogo remoto repo">
      <span>Catálogo remoto del repo</span>
      <input type="checkbox" data-key="catalog">
    </label>
    <div class="catalog-note" data-catalog-note hidden></div>
    <label class="row" data-search="comprobar actualizaciones">
      <span>Comprobar actualizaciones</span>
      <input type="checkbox" data-key="autoUpdate">
    </label>
    <label class="row" data-search="depurar depuración debug">
      <span>Modo depuración</span>
      <input type="checkbox" data-key="debug">
    </label>
    ${keys.map(keybindRow).join('')}
    <div class="advanced-actions">
      <div class="advanced-title">Mantenimiento</div>
      <button class="action-btn" data-action="update" type="button">Buscar actualización</button>
      <button class="action-btn" data-action="catalog" type="button">Recargar catálogo</button>
      <button class="action-btn" data-action="export" type="button">Exportar</button>
      <button class="action-btn" data-action="import" type="button">Importar</button>
      <button class="action-btn" data-action="connectivity" type="button">Comprobar conexión</button>
      <button class="action-btn" data-action="diagnostics" type="button">Diagnóstico</button>
      <button class="action-btn" data-action="disableAll" type="button">Desactivar todas</button>
      <button class="action-btn danger" data-action="reset" type="button">Reset</button>
    </div>`;
}

function sectionBody(section) {
  if (section.id === 'advanced') return advancedHtml();
  if (section.id === 'quick') return quickFeatures().map(featureRow).join('');
  return allFeatures()
    .filter((feature) => feature.section === section.id && !QUICK_FEATURES.includes(feature.id))
    .map(featureRow)
    .join('');
}

function sectionsHtml() {
  const order = [
    { id: 'quick', title: 'Ajustes rápidos' },
    ...SECTIONS.filter((section) => section.id !== 'advanced'),
    ...SECTIONS.filter((section) => section.id === 'advanced'),
  ];
  return `<p class="empty" id="empty" hidden>No hay ajustes que coincidan.</p>${order
    .map((section) => {
      const body = sectionBody(section);
      if (!body) return '';
      const open = section.id === seccionAbierta;
      return `<div class="section${open ? '' : ' collapsed'}" data-section="${section.id}">
        <button class="section-title" type="button" aria-expanded="${open}">${escapeHtml(section.title)}</button>
        <div class="section-body">${body}</div>
      </div>`;
    })
    .join('')}`;
}

/**
 * Recorta la posicion del FAB al area visible. Sin esto, una posicion guardada
 * en una ventana grande dejaba el boton fuera de pantalla al reducirla, y ya no
 * se podia arrastrar porque no habia donde agarrarlo.
 */
function clampPlacement(right, bottom, winW = 1200, winH = 800) {
  const ancho = Number.isFinite(winW) && winW > 0 ? winW : 1200;
  const alto = Number.isFinite(winH) && winH > 0 ? winH : 800;
  const maxRight = Math.max(0, ancho - FAB_SIZE);
  const maxBottom = Math.max(0, alto - FAB_SIZE);
  const r = Math.min(maxRight, Math.max(0, Number.isFinite(right) ? right : 14));
  const b = Math.min(maxBottom, Math.max(0, Number.isFinite(bottom) ? bottom : 88));
  return { right: r, bottom: b, x: ancho - r - FAB_SIZE / 2, y: alto - b - FAB_SIZE / 2 };
}

function applyPlacement(right, bottom) {
  if (!host) return;
  const winW = (typeof window !== 'undefined' ? window.innerWidth : 1200) || 1200;
  const winH = (typeof window !== 'undefined' ? window.innerHeight : 800) || 800;
  const pos = clampPlacement(right, bottom, winW, winH);

  const isTop = pos.bottom > winH / 2;
  const isLeft = pos.right > winW / 2;

  // El centro del boton, en coordenadas de ventana. Da igual si se ancla por
  // la izquierda o por la derecha: el host mide 26px y queda a `right` del
  // borde derecho, asi que su centro es siempre `winW - right - 13`. Con la
  // formula anterior (right + 13) el punto de referencia se reflejaba al otro
  // lado, y con el boton en la mitad izquierda o superior el brillo al acercar
  // el raton no se activaba nunca.
  cachedFabX = pos.x;
  cachedFabY = pos.y;

  const wrap = shadow?.querySelector('.wrap');
  if (wrap) {
    wrap.classList.toggle('open-down', isTop);
    wrap.classList.toggle('open-up', !isTop);
    wrap.classList.toggle('align-left', isLeft);
    wrap.classList.toggle('align-right', !isLeft);
  }

  if (isTop) {
    const topPx = Math.max(0, winH - pos.bottom - FAB_SIZE);
    host.style.top = `${topPx}px`;
    host.style.bottom = 'auto';
  } else {
    host.style.bottom = `${pos.bottom}px`;
    host.style.top = 'auto';
  }

  if (isLeft) {
    const leftPx = Math.max(0, winW - pos.right - FAB_SIZE);
    host.style.left = `${leftPx}px`;
    host.style.right = 'auto';
  } else {
    host.style.right = `${pos.right}px`;
    host.style.left = 'auto';
  }
}

/** Rectángulo del chat donde se acopla el panel. */
function chatRect() {
  const root =
    select('chat.root', document, { track: false }) ||
    select('chat.container', document, { track: false });
  if (!root || typeof root.getBoundingClientRect !== 'function') return null;
  try {
    const rect = root.getBoundingClientRect();
    if (!rect || rect.width < 280 || rect.height < 200) return null;
    return rect;
  } catch {
    return null;
  }
}

/**
 * Coloca el panel sobre la columna del chat. Si no hay chat (portada, página
 * de ajustes, móvil sin chat montado) cae a un panel flotante a la derecha.
 */
function positionPanel() {
  if (!panel || panel.hidden) return;
  const winW = (typeof window !== 'undefined' ? window.innerWidth : 1200) || 1200;
  const winH = (typeof window !== 'undefined' ? window.innerHeight : 800) || 800;
  const rect = chatRect();
  const docked = !!rect;

  panel.classList.toggle('docked', docked);

  if (rect) {
    const top = Math.max(0, Math.round(rect.top));
    const right = Math.max(0, Math.round(winW - rect.right));
    const width = Math.min(Math.round(rect.width), Math.max(280, winW - 8));
    const height = Math.min(Math.round(rect.height), Math.max(240, winH - top - 8));
    panel.style.top = `${top}px`;
    panel.style.right = `${right}px`;
    panel.style.bottom = 'auto';
    panel.style.left = 'auto';
    panel.style.width = `${width}px`;
    panel.style.height = `${Math.max(240, height)}px`;
    return;
  }

  const width = Math.min(360, Math.max(280, winW - 24));
  const height = Math.min(640, Math.max(320, winH - 48));
  panel.style.top = `${Math.max(8, Math.round((winH - height) / 2))}px`;
  panel.style.right = '12px';
  panel.style.bottom = 'auto';
  panel.style.left = 'auto';
  panel.style.width = `${width}px`;
  panel.style.height = `${height}px`;
}

function schedulePosition() {
  if (positionTimer) return;
  const run = () => {
    positionTimer = null;
    positionPanel();
  };
  if (typeof requestAnimationFrame === 'function') positionTimer = requestAnimationFrame(run);
  else positionTimer = setTimeout(run, 16);
}

function observeChat() {
  if (typeof ResizeObserver !== 'function' || chatObserver) return;
  const root =
    select('chat.root', document, { track: false }) ||
    select('chat.container', document, { track: false });
  if (!root) return;
  chatObserver = new ResizeObserver(schedulePosition);
  chatObserver.observe(root);
}

function unobserveChat() {
  chatObserver?.disconnect();
  chatObserver = null;
}

function refreshChatObserver() {
  unobserveChat();
  observeChat();
}

function build() {
  if (built) return;
  host = document.createElement('div');
  host.id = 'twpp-host';
  host.style.cssText = 'position:fixed;z-index:2147483000;';
  shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>${PANEL_CSS}</style>
    <div class="wrap">
      <div class="toasts" id="toasts" aria-live="polite"></div>
      <section class="panel" id="panel" role="dialog" aria-modal="true" aria-labelledby="panel-title" hidden>
        <header class="head">
          <span class="brand" id="panel-title"><span class="brand-mark" aria-hidden="true">${BRAND_SVG}</span>${BRAND_NAME}</span>
          <span class="head-right">
            <span class="ver">v${VERSION}</span>
            <button class="close" id="close" type="button" aria-label="Cerrar panel" title="Cerrar (Esc)">
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
                <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              </svg>
            </button>
          </span>
        </header>
        <div class="toolbar">
          <input class="search" id="search" type="search" placeholder="Buscar ajustes" spellcheck="false" autocomplete="off" aria-label="Buscar ajustes">
          <select class="preset" id="preset" aria-label="Preset">
            ${Object.entries(PRESET_LABELS)
              .map(([id, label]) => `<option value="${id}">${label}</option>`)
              .join('')}
          </select>
        </div>
        <div class="update" id="update" hidden>
          <span class="update-text">Nueva versión <b id="update-version"></b> disponible</span>
          <span class="update-actions">
            <button class="update-install" id="update-install" type="button">Instalar</button>
            <button class="update-close" id="update-close" type="button" aria-label="Descartar aviso de actualización">×</button>
          </span>
        </div>
        <div class="body" id="body">${sectionsHtml()}</div>
        <div class="note" id="note" role="status" hidden></div>
        <div class="actions">
          <button class="action-btn primary" id="pause" data-action="pause" type="button">Pausar chat</button>
        </div>
        <footer class="foot"><span id="active"></span> · Alt+Shift+T · Esc cierra</footer>
      </section>
      <button class="fab" id="fab" type="button" title="${BRAND_NAME}" aria-label="Abrir panel de ${BRAND_NAME}" aria-expanded="false" aria-controls="panel">${BRAND_SVG}</button>
    </div>`;

  (document.body || document.documentElement).appendChild(host);
  panel = node('panel');
  fab = node('fab');
  noteBox = node('note');
  setToastHost(node('toasts'));

  applyPlacement(get('fabRight'), get('fabBottom'));
  applyTheme();
  cacheRefs();
  bind();
  built = true;
  sync();
  flashFab();
  scheduleIdle();

  observeTheme();
  renderUpdateNotice();
  attachUserMenu({
    onOpen: () => togglePanel(true),
    onAvailability: setMenuEntryAvailable,
  });
  // Twitch puede reemplazar el botón de usuario sin cambiar de ruta. Un
  // chequeo periódico barato reengancha el listener y, si el menú está
  // abierto, vuelve a insertar la entrada.
  if (!menuPolling) {
    menuPolling = true;
    every(3000, ensureUserMenuEntry);
  }
}

/** Referencias estables para que `sync()` no recorra el shadow DOM en cada ruta. */
function cacheRefs() {
  if (!shadow) return;
  const features = new Map();
  for (const feature of allFeatures()) {
    features.set(feature.id, {
      input: shadow.querySelector(`input[data-key="${feature.id}"]`),
      settings: shadow.querySelector(`[data-settings="${feature.id}"]`),
      status: shadow.querySelector(`[data-status="${feature.id}"]`),
    });
  }
  refs = {
    features,
    extras: ['catalog', 'autoUpdate', 'debug'].map((key) => ({
      key,
      input: shadow.querySelector(`input[data-key="${key}"]`),
    })),
    settings: [...shadow.querySelectorAll('input[data-setting], select[data-setting]')],
    keybinds: [...shadow.querySelectorAll('.kb-input')],
    preset: node('preset'),
    pause: node('pause'),
    active: node('active'),
  };
}

/** El panel sigue el tema de Twitch: no es una isla negra en una página clara. */
function applyTheme() {
  if (panel) panel.dataset.theme = isDarkTheme() ? 'dark' : 'light';
}

/** El tema de Twitch puede cambiar sin navegar; el panel debe seguirlo. */
function observeTheme() {
  if (themeObserver || typeof MutationObserver !== 'function') return;
  const root = document.documentElement;
  if (!root) return;
  themeObserver = new MutationObserver(() => {
    if (panel && !panel.hidden) applyTheme();
  });
  themeObserver.observe(root, { attributes: true, attributeFilter: ['class'] });
}

/** Filtra por label y por nombres de ajustes; abre la sección si hay match. */
function applySearch() {
  if (!shadow) return;
  const query = (node('search')?.value || '').toLowerCase().trim();
  let conResultados = 0;
  for (const section of shadow.querySelectorAll('.section')) {
    let visible = 0;
    for (const row of section.querySelectorAll('[data-search]')) {
      const match = !query || (row.dataset.search || '').includes(query);
      row.style.display = match ? '' : 'none';
      if (match) visible += 1;
    }
    const mostrar = !query || visible > 0;
    if (mostrar && visible > 0) conResultados += 1;
    section.style.display = mostrar ? '' : 'none';
    const title = section.querySelector('.section-title');
    if (query) {
      const abrir = mostrar && visible > 0;
      section.classList.toggle('collapsed', !abrir);
      title?.setAttribute('aria-expanded', String(abrir));
    } else {
      const abrir = section.dataset.section === seccionAbierta;
      section.classList.toggle('collapsed', !abrir);
      title?.setAttribute('aria-expanded', String(abrir));
    }
  }
  const empty = node('empty');
  if (empty) empty.hidden = !query || conResultados > 0;
}

function setNote(html) {
  if (!noteBox) return;
  noteBox.innerHTML = html || '';
  noteBox.hidden = !html;
}

function readSetting(input) {
  const feature = allFeatures().find((f) => (f.settings || []).some((s) => s.key === input.dataset.setting));
  const setting = feature?.settings.find((s) => s.key === input.dataset.setting);
  if (!setting) return;

  let value;
  if (setting.type === 'bool') value = input.checked;
  else if (setting.type === 'number') {
    value = Number(input.value);
    if (!Number.isFinite(value)) return;
    if (Number.isFinite(setting.min)) value = Math.max(setting.min, value);
    if (Number.isFinite(setting.max)) value = Math.min(setting.max, value);
    input.value = String(value);
  } else value = input.value;

  set(setting.key, value);
}

/** Mantiene el foco dentro del panel mientras está abierto. */
function trapFocus(event) {
  if (event.key !== 'Tab' || !panel || panel.hidden) return;
  const focusables = [...panel.querySelectorAll('button, input, select, textarea, a[href]')].filter(
    (el) =>
      !el.disabled &&
      !el.hidden &&
      el.getAttribute('aria-hidden') !== 'true' &&
      typeof el.getClientRects === 'function' &&
      el.getClientRects().length > 0,
  );
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = shadow.activeElement || document.activeElement;
  if (!panel.contains(active)) {
    event.preventDefault();
    first.focus();
    return;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

function bind() {
  // --- FAB draggable: distingue click (toggle panel) de drag (mover) ---
  let dragFlag = false;

  fab.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0) return;
    dragFlag = false;
    const startX = ev.clientX;
    const startY = ev.clientY;
    const origRight = get('fabRight');
    const origBottom = get('fabBottom');

    const onMove = (e) => {
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragFlag && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      dragFlag = true;
      fab.classList.add('dragging');
      const winW = (typeof window !== 'undefined' ? window.innerWidth : 1200) || 1200;
      const winH = (typeof window !== 'undefined' ? window.innerHeight : 800) || 800;
      const maxR = winW - 32;
      const maxB = winH - 32;
      const newRight = Math.max(0, Math.min(maxR, origRight - dx));
      const newBottom = Math.max(0, Math.min(maxB, origBottom - dy));
      applyPlacement(newRight, newBottom);
    };

    const onUp = (e) => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      fab.classList.remove('dragging');
      if (dragFlag) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const winW = (typeof window !== 'undefined' ? window.innerWidth : 1200) || 1200;
        const winH = (typeof window !== 'undefined' ? window.innerHeight : 800) || 800;
        const maxR = winW - 32;
        const maxB = winH - 32;
        const finalRight = Math.round(Math.max(0, Math.min(maxR, origRight - dx)));
        const finalBottom = Math.round(Math.max(0, Math.min(maxB, origBottom - dy)));
        set('fabRight', finalRight);
        set('fabBottom', finalBottom);
        applyPlacement(finalRight, finalBottom);
      }
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener(
      'resize',
      () => {
        applyPlacement(get('fabRight'), get('fabBottom'));
        schedulePosition();
      },
      { passive: true },
    );
  }

  let lastMoveTime = 0;
  let pendingMove = null;
  let pendingTimer = null;

  /** El cálculo en sí, sin ninguna limitación de frecuencia. */
  const evaluarWake = (event) => {
    if (!fab) return;

    const dx = Math.abs(event.clientX - cachedFabX);
    const dy = Math.abs(event.clientY - cachedFabY);

    // Salida rápida: si el ratón está lejos (> 140px en cualquier eje),
    // no se calculan raíces cuadradas ni se tocan clases ni timers.
    if (dx > 140 || dy > 140) {
      if (fabState !== 'idle') {
        fabState = 'idle';
        fab.classList.remove('awake', 'near');
      }
      return;
    }

    const dist = Math.hypot(dx, dy);

    if (dist < 30) {
      if (fabState !== 'near') {
        fabState = 'near';
        fab.classList.add('awake', 'near');
      }
      scheduleIdle();
    } else if (dist < 140) {
      if (fabState !== 'awake') {
        fabState = 'awake';
        fab.classList.add('awake');
        fab.classList.remove('near');
      }
      scheduleIdle();
    } else if (fabState !== 'idle') {
      fabState = 'idle';
      fab.classList.remove('awake', 'near');
    }
  };

  const wakeFab = (event) => {
    if (!fab) return;
    const now = Date.now();
    const espera = 50 - (now - lastMoveTime);

    if (espera > 0) {
      // NO se descarta el evento. Se guarda el último y se evalúa al abrirse
      // la ventana, porque la posición que importa es donde se para el ratón:
      // descartarla era justo lo que dejaba el botón apagado para siempre tras
      // el primer ciclo de entrar y salir.
      pendingMove = event;
      if (!pendingTimer) {
        pendingTimer = setTimeout(() => {
          pendingTimer = null;
          const ultimo = pendingMove;
          pendingMove = null;
          if (!ultimo) return;
          lastMoveTime = Date.now();
          evaluarWake(ultimo);
        }, espera);
      }
      return;
    }

    lastMoveTime = now;
    evaluarWake(event);
  };
  document.addEventListener('mousemove', wakeFab, { passive: true });

  const onEscape = (event) => {
    if (event.key === 'Escape' && panel && !panel.hidden) {
      togglePanel(false);
    }
  };
  shadow.addEventListener('keydown', onEscape);
  shadow.addEventListener('keydown', trapFocus);
  document.addEventListener('keydown', onEscape);

  fab.addEventListener('click', () => {
    if (dragFlag) { dragFlag = false; return; }
    togglePanel();
  });

  node('close').addEventListener('click', () => togglePanel(false));
  node('updateInstall').addEventListener('click', () => {
    installUpdate();
    dismissUpdate();
  });
  node('updateClose').addEventListener('click', dismissUpdate);

  shadow.addEventListener('change', (event) => {
    const toggle = event.target.closest('input[type="checkbox"][data-key]');
    if (toggle) {
      const { key } = toggle.dataset;
      set(key, toggle.checked);
      if (!PRESETS[key]) set('preset', 'custom');
      if (key === 'debug') setDebug(toggle.checked);
      apply(key);
      sync();
      return;
    }
    const setting = event.target.closest('[data-setting]');
    if (setting) {
      readSetting(setting);
      sync();
    }
  });

  shadow.addEventListener(
    'blur',
    (event) => {
      const input = event.target.closest('.kb-input');
      if (!input) return;
      if (setCombo(input.dataset.kb, input.value.trim())) {
        sync();
        toast('Atajo guardado');
      } else {
        sync();
      }
    },
    true,
  );

  shadow.addEventListener('click', (event) => {
    const title = event.target.closest('.section-title');
    if (title) {
      const section = title.closest('.section');
      const abrir = section?.classList.contains('collapsed');
      for (const otra of shadow.querySelectorAll('.section')) {
        const open = abrir && otra === section;
        otra.classList.toggle('collapsed', !open);
        otra.querySelector('.section-title')?.setAttribute('aria-expanded', String(open));
      }
      seccionAbierta = abrir ? section.dataset.section : null;
      return;
    }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    const handlers = {
      pause: () => {
        ChatPause.toggle();
        sync();
      },
      update: () => runUpdateCheck(),
      install: () => installUpdate(),
      catalog: () => runCatalogRefresh(),
      export: () => runExport(),
      import: () => runImport(),
      diagnostics: () => runDiagnostics(),
      connectivity: () => runConnectivityCheck(),
      disableAll: () => runDisableAll(),
      reset: () => runReset(),
    };
    handlers[action.dataset.action]?.();
  });

  node('search').addEventListener('input', applySearch);

  node('preset').addEventListener('change', (event) => applyPreset(event.target.value));

  onBus('route', () => {
    sync();
    if (panel && !panel.hidden) {
      refreshChatObserver();
      schedulePosition();
    }
  });
  onBus('chatPause:change', () => sync());
  onBus('catalog:updated', () => {
    // El catálogo pudo añadir features: se redibuja sin perder scroll ni filtro.
    const body = node('body');
    const scroll = body.scrollTop;
    body.innerHTML = sectionsHtml();
    body.scrollTop = scroll;
    cacheRefs();
    renderCatalogNote();
    applySearch();
    sync();
  });
  onBus('feature:disabled', ({ id }) => {
    toast(`"${id}" se desactivó por errores`);
    sync();
  });
}

function applyPreset(name) {
  if (name === 'custom') return;
  const active = idsOf(name);
  const updates = {};
  for (const feature of allFeatures()) updates[feature.id] = active.includes(feature.id);
  updates.preset = name;
  setMany(updates);
  applyAll();
  sync();
  toast(`Preset: ${PRESET_LABELS[name]}`);
}

function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (panel && !panel.hidden) return;
    fabState = 'idle';
    fab?.classList.remove('awake', 'near');
  }, 4000);
}

function flashFab() {
  if (!fab) return;
  if (get('hasSeenFab')) return;
  set('hasSeenFab', true);
  fab.classList.add('flash');
  setTimeout(() => fab.classList.remove('flash'), 2500);
}

function isOpen() {
  return !!panel && !panel.hidden;
}

function togglePanel(force) {
  if (!panel) build();
  const open = typeof force === 'boolean' ? force : panel.hidden;
  panel.hidden = !open;
  fab.setAttribute('aria-expanded', String(open));
  fab.setAttribute('aria-label', open ? `Cerrar panel de ${BRAND_NAME}` : `Abrir panel de ${BRAND_NAME}`);
  if (open) {
    prevFocus = document.activeElement;
    applyTheme();
    sync();
    positionPanel();
    observeChat();
    fab.classList.add('awake');
    clearTimeout(idleTimer);
    setTimeout(() => {
      const search = node('search');
      if (search && typeof search.focus === 'function') search.focus();
    }, 0);
  } else {
    unobserveChat();
    scheduleIdle();
    // Al abrir desde el menú, el foco estaba en la entrada, que Twitch retira
    // al cerrar la capa. En ese caso se devuelve al botón de usuario; si el
    // acceso era el FAB, se devuelve al FAB.
    const destino =
      prevFocus && prevFocus.isConnected
        ? prevFocus
        : menuEntryAvailable
          ? select('userMenu', document, { track: false })
          : fab;
    if (destino && typeof destino.focus === 'function') {
      try {
        destino.focus();
      } catch {
        /* ignore */
      }
    }
    prevFocus = null;
  }
  return open;
}

/** El FAB deja de ser necesario cuando la entrada del menú ya está montada. */
function setMenuEntryAvailable(available) {
  menuEntryAvailable = !!available;
  if (!shadow) return;
  const wrap = shadow.querySelector('.wrap');
  if (!wrap) return;
  wrap.classList.toggle('has-menu-entry', !!available);
  if (fab) {
    fab.tabIndex = available ? -1 : 0;
    if (available) fab.setAttribute('aria-hidden', 'true');
    else fab.removeAttribute('aria-hidden');
  }
}

function sync() {
  if (!shadow) return;
  if (!refs) cacheRefs();

  const list = statuses();
  const byId = new Map(list.map((item) => [item.id, item]));

  for (const feature of allFeatures()) {
    const cached = refs?.features.get(feature.id);
    if (!cached) continue;
    const enabled = !!get(feature.id);
    if (cached.input) cached.input.checked = enabled;
    if (cached.settings) cached.settings.hidden = !enabled;
    if (cached.status) {
      const info = byId.get(feature.id);
      const note = enabled && info ? info.motivo || (info.blocked ? 'inactiva ahora' : '') : '';
      cached.status.textContent = note;
      cached.status.hidden = !note;
    }
  }

  for (const { key, input } of refs?.extras || []) {
    if (input) input.checked = !!get(key);
  }

  for (const input of refs?.settings || []) {
    const key = input.dataset.setting;
    if (input.type === 'checkbox') input.checked = !!get(key);
    else input.value = String(get(key) ?? '');
  }

  const keybinds = get('keybinds') || {};
  for (const input of refs?.keybinds || []) {
    input.value = keybinds[input.dataset.kb] || '';
  }

  const preset = get('preset');
  if (refs?.preset) refs.preset.value = PRESETS[preset] ? preset : 'custom';

  if (refs?.pause) {
    refs.pause.textContent = ChatPause.isActive() ? 'Reanudar chat' : 'Pausar chat';
    refs.pause.classList.toggle('on', ChatPause.isActive());
  }
  if (fab) {
    fab.classList.toggle('active', ChatPause.isActive());
    fab.title = ChatPause.isActive() ? `${BRAND_NAME} — chat pausado` : `${BRAND_NAME} (Alt+Shift+T)`;
  }
  if (refs?.active) {
    const active = list.filter((feature) => feature.active).length;
    refs.active.textContent = `${active}/${list.length} activas`;
  }
  if (panel && !panel.hidden) applyTheme();
}

async function runUpdateCheck() {
  const button = shadow.querySelector('[data-action="update"]');
  button.disabled = true;
  const result = await checkUpdate({ force: true });
  button.disabled = false;

  if (result.error) return setNote(`No se pudo comprobar: ${escapeHtml(result.error)}`);
  if (!result.update) return setNote(`Estás en la última versión (${VERSION}).`);

  setNote(
    `Hay versión <b>${escapeHtml(result.latest)}</b>.${
      result.notes ? `<br><span>${escapeHtml(result.notes).replace(/\n/g, '<br>')}</span>` : ''
    }<br><button class="action-btn" data-action="install" style="margin-top:6px">Instalar ${escapeHtml(result.latest)}</button>`,
  );
  toast(`Actualización disponible: ${result.latest}`);
}

async function runCatalogRefresh() {
  const button = shadow.querySelector('[data-action="catalog"]');
  button.disabled = true;
  const result = await refreshCatalog({ force: true });
  button.disabled = false;
  renderCatalogNote();
  sync();
  toast(result?.error ? 'Catálogo no disponible' : 'Catálogo actualizado');
}

function renderCatalogNote() {
  const el = shadow?.querySelector('[data-catalog-note]');
  if (!el) return;
  const mostrar = !!get('catalog') && !!catalogStatus().error;
  el.textContent = mostrar ? 'No se pudo leer el catálogo remoto; se usan los selectores locales.' : '';
  el.hidden = !mostrar;
}

function renderUpdateNotice() {
  if (!shadow) return;
  const banner = node('update');
  if (!banner) return;
  banner.hidden = !pendingUpdate;
  if (pendingUpdate) {
    const version = node('updateVersion');
    if (version) version.textContent = pendingUpdate.latest;
  }
}

/** Muestra la versión nueva sin esperar a que el usuario abra Avanzado. */
function showUpdate(result) {
  if (!result?.latest) return;
  pendingUpdate = { latest: String(result.latest), notes: String(result.notes || '') };
  renderUpdateNotice();
  toast(`Nueva versión ${pendingUpdate.latest} disponible`);
}

function dismissUpdate() {
  pendingUpdate = null;
  renderUpdateNotice();
}

function runExport() {
  const json = exportJSON();
  if (navigator.clipboard?.writeText) {
    navigator.clipboard
      .writeText(json)
      .then(() => toast('Configuración copiada'))
      .catch(() => window.prompt('Copia tu configuración:', json));
    return;
  }
  window.prompt('Copia tu configuración:', json);
}

function runImport() {
  const raw = window.prompt('Pega tu configuración JSON:');
  if (!raw) return;
  try {
    importJSON(raw);
    setDebug(!!get('debug'));
    applyAll();
    sync();
    toast('Configuración importada');
  } catch {
    toast('JSON inválido');
  }
}

async function runConnectivityCheck() {
  const button = shadow.querySelector('[data-action="connectivity"]');
  if (button) button.disabled = true;

  let twitch = false;
  try {
    await fetch('/favicon.ico', { cache: 'no-store' });
    twitch = true;
  } catch {
    twitch = false;
  }

  const gql = (await estaEnDirecto('twitch')).ok;
  const online = navigator.onLine !== false;
  const brave = Boolean(navigator.brave);
  const login = currentUsername() || '';
  // El informe ya no se copia solo: era una sorpresa desagradable para quien
  // únicamente quería saber si la conexión funcionaba. Para copiarlo está el
  // botón Diagnóstico, que sí lo dice.
  setNote(
    `Conexión: ${online ? 'online' : 'offline'} · Twitch: ${twitch ? 'ok' : 'falla'} · GQL: ${gql ? 'ok' : 'falla'} · Brave: ${brave ? 'sí' : 'no'} · sesión: ${login ? escapeHtml(login) : 'no detectada'}`,
  );
  toast(gql && twitch ? 'Conexión correcta' : 'Hay fallos de conexión');
  if (button) button.disabled = false;
}

function runDiagnostics() {
  const errors = trackedErrors();
  const dead = brokenSelectors();
  const texto = report();
  console.table(statuses());
  console.table(selectorReport());
  if (errors.length) console.table(errors);
  console.log(`[${BRAND_NAME}] informe:\n` + texto);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(texto).then(() => toast('Informe copiado')).catch(() => {});
  }

  const parts = [`${statuses().length} features`, `${errors.length} errores`];
  if (dead.length) parts.push(`${dead.length} selectores rotos`);
  toast(`Diagnóstico: ${parts.join(' · ')}`);
  if (dead.length) setNote(`Selectores sin resolver: <b>${dead.map((row) => row.key).join(', ')}</b><br>Copia el informe de la consola y abre una issue.`);
}

function runDisableAll() {
  disableAll();
  sync();
  toast('Todas las features desactivadas');
}

function runReset() {
  if (!window.confirm(`¿Resetear toda la configuración de ${BRAND_NAME}?`)) return;
  resetStore();
  setDebug(!!get('debug'));
  applyAll();
  sync();
  toast('Configuración reseteada');
}

const UI = {
  build,
  sync,
  togglePanel,
  isOpen,
  renderCatalogNote,
  showUpdate,
  setMenuEntryAvailable,
  checkOnStartup: shouldCheck,
};
return {
  clampPlacement: clampPlacement,
  isOpen: isOpen,
  togglePanel: togglePanel,
  setMenuEntryAvailable: setMenuEntryAvailable,
  sync: sync,
  showUpdate: showUpdate,
  UI: UI,
};
})();

/* ---- src/app.js ---- */
const __m48 = (function () {
const { on: onBus } = __m0;
const { refresh: refreshCatalog, status: catalogStatus, warm: warmCatalog } = __m9;
const { onIdle: onIdle, ready: ready } = __m11;
const { capabilities: capabilities } = __m1;
const { bindGlobal: bindGlobal, register: registerKeybind } = __m12;
const { setDebug: setDebug, track: track, trackedErrors: trackedErrors, warn: warn } = __m2;
const { probe: probe } = __m13;
const { registrarArranque: registrarArranque, reset: resetPerf, snapshot: perfSnapshot } = __m10;
const { report: report } = __m16;
const { applyAll: applyAll, disableAll: disableAll, onRouteAll: onRouteAll, statuses: statuses, motivos: motivosDeInactividad } = __m6;
const { start: startRouter, navegacion: navegacion } = __m17;
const { brokenSelectors: brokenSelectors, selectorReport: selectorReport } = __m3;
const { every: every, kick: kickScheduler, scheduleRoute: scheduleRoute, start: startScheduler } = __m18;
const { declare: declare, get: storeGet, set: storeSet, subscriptions: subscriptions } = __m5;
const { rebuild: rebuildStyles } = __m7;
const { show: toast } = __m19;
const { check: checkUpdate, shouldCheck: shouldCheck } = __m20;
const { VERSION: VERSION } = __m8;
const { isTwitchPage: isTwitchPage, resetUserCache: resetUserCache } = __m15;
const { ChatPause: ChatPause } = __m21;
const { BRAND_NAME: BRAND_NAME } = __m14;
const { UI: UI } = __m47;

/**
 * Arranque y API de diagnóstico.
 *
 * Orden: catálogo cacheado (sin red) → estilos → features → atajos → router →
 * scheduler → UI → tareas de red (catálogo + comprobación de actualización).
 */
























declare('keybinds', 'object', {}, (v) =>
  v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => typeof x === 'string'),
);
declare('preset', 'string', 'balanced');
declare('catalog', 'bool', true);
declare('autoUpdate', 'bool', true);
declare('debug', 'bool', false);

function registerKeybinds() {
  registerKeybind('panel', 'Abrir panel', 'Alt+Shift+T', { allowWhileTyping: true });
  registerKeybind('chatPause', 'Pausar chat', 'Alt+Shift+P');
  registerKeybind('chatFocus', 'Modo concentración', 'Alt+Shift+F');
  registerKeybind('pauseAll', 'Desactivar todo', 'Alt+Shift+X');
}

function runAction(id) {
  if (id === 'panel') {
    UI.togglePanel();
    return;
  }
  if (id === 'chatPause') {
    ChatPause.toggle();
    UI.sync();
    return;
  }
  if (id === 'chatFocus') {
    setFeature('chatFocus', !storeGet('chatFocus'));
    UI.sync();
    return;
  }
  if (id === 'pauseAll') {
    disableAll();
    UI.sync();
  }
}

async function networkTasks() {
  // Fuera de twitch.tv (p.ej. la sonda de probe.html) no hay nada que buscar y
  // un catálogo remoto contaminaría la medición.
  if (!isTwitchPage()) return;
  try {
    await refreshCatalog();
  } catch {
    /* el catálogo es opcional: nunca debe romper el arranque */
  }
  UI.renderCatalogNote();
  if (!shouldCheck()) return;
  try {
    const result = await checkUpdate();
    if (result?.update) UI.showUpdate(result);
  } catch {
    /* sin red: se ignora */
  }
}

const BOOT_BUDGET_MS = 150;

const bootReport = {
  startedAt: 0,
  readyAt: 0,
  completedAt: 0,
  durationMs: 0,
  waitMs: 0,
  stylesMs: 0,
  uiMs: 0,
  scriptMs: 0,
  budgetMs: BOOT_BUDGET_MS,
  slow: false,
  stages: {
    styles: { ok: false, error: null },
    ui: { ok: false, error: null },
  },
};

function start() {
  // El @match ya limita el script a Twitch, pero un @match antiguo o una
  // inyección manual no deben ejecutarlo en cualquier subdominio de la CDN.
  // Se deja pasar about:/file: para que probe.html pueda seguir midiendo.
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && !isTwitchPage(location.hostname)) {
    return;
  }

  bootReport.startedAt = Date.now();
  if (typeof performance !== 'undefined' && performance.mark) {
    try {
      performance.mark('twpp-boot-start');
    } catch {
      /* ignore */
    }
  }

  // Con @run-at document-start el documento puede no tener todavía <html>.
  // Esperar a la raíz evita abortar en bootStyles y en las clases de features.
  whenDocumentRoot(startAfterRoot);
}

function whenDocumentRoot(callback) {
  if (document.documentElement) {
    callback();
    return;
  }
  if (typeof MutationObserver !== 'function') {
    document.addEventListener('DOMContentLoaded', callback, { once: true });
    return;
  }
  const observer = new MutationObserver(() => {
    if (!document.documentElement) return;
    observer.disconnect();
    callback();
  });
  observer.observe(document, { childList: true, subtree: true });
}

function startAfterRoot() {
  // Capa 1: todo lo que no necesita <body>. Se ejecuta en document-start para
  // que el CSS esté en la página antes de que Twitch pinte el tema claro.
  const stylesStart = Date.now();
  try {
    bootStyles();
    bootReport.stages.styles.ok = true;
  } catch (error) {
    bootReport.stylesMs = Date.now() - stylesStart;
    bootReport.stages.styles.error = String(error?.message || error);
    reportBootFailure('estilos', error);
    return;
  }
  bootReport.stylesMs = Date.now() - stylesStart;

  // Capa 2: UI y scheduler, cuando ya existe el DOM.
  ready(() => {
    const uiStart = Date.now();
    bootReport.readyAt = uiStart;
    try {
      startScheduler();
      // Twitch rehace el botón de pausa y puede pausar el chat por su cuenta.
      // `ensure()` reconcilia ese estado; sin esto solo se enteraba al cambiar
      // de ruta, así que el panel podía decir "Pausar" con el chat ya pausado.
      every(600, () => ChatPause.ensure());
      UI.build();
      UI.renderCatalogNote();
      bootReport.stages.ui.ok = true;
      bootReport.completedAt = Date.now();
      bootReport.waitMs = bootReport.readyAt - bootReport.startedAt;
      bootReport.uiMs = bootReport.completedAt - uiStart;
      bootReport.durationMs = bootReport.completedAt - bootReport.startedAt;
      // El presupuesto mide trabajo del script, no la espera a que Twitch
      // termine de parsear el documento. Antes incluía DOMContentLoaded y
      // marcaba "lento" un arranque que solo estaba esperando a la página.
      bootReport.scriptMs = bootReport.stylesMs + bootReport.uiMs;
      bootReport.slow = bootReport.scriptMs > bootReport.budgetMs;
      registrarArranque(bootReport.scriptMs);

      if (typeof performance !== 'undefined' && performance.mark) {
        try {
          performance.mark('twpp-boot-end');
          performance.measure?.('twpp-boot', 'twpp-boot-start', 'twpp-boot-end');
        } catch {
          /* ignore */
        }
      }

      if (bootReport.slow) {
        warn(
          `arranque lento: ${bootReport.scriptMs}ms de script ` +
            `(espera de DOM: ${bootReport.waitMs}ms, presupuesto: ${bootReport.budgetMs}ms)`,
        );
      }

      onIdle(networkTasks);
    } catch (error) {
      bootReport.stages.ui.error = String(error?.message || error);
      reportBootFailure('interfaz', error);
    }
  });
}

function bootStyles() {
  setDebug(!!storeGet('debug'));
  warmCatalog();
  rebuildStyles();
  applyAll();
  registerKeybinds();
  bindGlobal(runAction);
  startRouter();

  onBus('route', (route) => {
    resetUserCache();
    onRouteAll(route);
    ChatPause.ensure();
    scheduleRoute();
    kickScheduler();
  });

  announce();
}

function announce() {
  const list = statuses();
  const active = list.filter((feature) => feature.active).length;
  console.info(
    `%c[${BRAND_NAME}]%c v${VERSION} · ${active}/${list.length} features activas · catálogo rev. ${catalogStatus().revision || 'local'}`,
    'color:#9147ff;font-weight:bold',
    'color:inherit',
  );
}

/** Un fallo al arrancar no puede dejar al usuario sin panel ni explicación. */
function reportBootFailure(stage, error) {
  track(`boot:${stage}`, error);
  const message = `${BRAND_NAME} no pudo arrancar (${stage})`;
  window.dispatchEvent(new CustomEvent('twpp:boot-error', { detail: { stage, error: String(error?.message || error) } }));
  // Toast.show encola si el panel todavía no existe: se verá en cuanto se monte.
  toast(message);
  console.error(`%c[${BRAND_NAME}]%c ${message}:`, 'color:#ff5c5c;font-weight:bold', 'color:inherit', error);
}

function setFeature(id, value) {
  storeSet(id, !!value);
  applyAll();
}

const diagnostics = {
  version: VERSION,
  features: statuses,
  errors: trackedErrors,
  catalog: catalogStatus,
  selectors: selectorReport,
  broken: brokenSelectors,
  probe,
  report,
  apis: capabilities,
  perf: perfSnapshot,
  perfReset: resetPerf,
  subscriptions,
  motivos: motivosDeInactividad,
  navegacion,
  boot: () => ({ ...bootReport, stages: { ...bootReport.stages } }),
};
return {
  bootReport: bootReport,
  start: start,
  setFeature: setFeature,
  diagnostics: diagnostics,
};
})();

/* ---- src/core/bridge.js ---- */
const __m49 = (function () {
const { log: log } = __m2;

/**
 * Puente de diagnostico hacia el mundo de la pagina.
 *
 * Con `@grant` Tampermonkey ejecuta el script en un mundo aislado, asi que
 * `globalThis.TwitchPP` no se ve desde la consola. La unica alternativa era
 * pegar el bundle con `eval`, que levanta una segunda copia sin acceso a `GM_*`:
 * arranca con los valores por defecto en vez de los ajustes reales y devuelve
 * `7/18 features` cuando la instalacion real decia `13/18`. Datos falsos.
 *
 * La pagina pide y el script responde. Lo que cruza el limite es siempre una
 * **cadena**: en los wrappers de seguridad entre mundos, un objeto puede llegar
 * vacio, una cadena nunca.
 *
 * Si el navegador lo bloquea, el puente simplemente no existe. Nada mas cambia.
 */


const NS_PETICION = 'twpp:diag:peticion';
const NS_RESPUESTA = 'twpp:diag:respuesta';
const TIMEOUT = 1500;

/** Se inyecta como texto en el mundo de la pagina. Sin acentos a proposito. */
const PUENTE_PAGINA = `(() => {
  if (window.TwitchPP) return;
  let secuencia = 0;
  const pedir = (op) => new Promise((resolve, reject) => {
    const id = ++secuencia;
    const alResponder = (ev) => {
      if (!ev.detail || ev.detail.id !== id) return;
      clearTimeout(temporizador);
      window.removeEventListener(${JSON.stringify(NS_RESPUESTA)}, alResponder);
      try { resolve(JSON.parse(ev.detail.json)); }
      catch (e) { reject(new Error('respuesta ilegible: ' + e)); }
    };
    const temporizador = setTimeout(() => {
      window.removeEventListener(${JSON.stringify(NS_RESPUESTA)}, alResponder);
      reject(new Error('el script no ha respondido'));
    }, ${TIMEOUT});
    window.addEventListener(${JSON.stringify(NS_RESPUESTA)}, alResponder);
    window.dispatchEvent(new CustomEvent(${JSON.stringify(NS_PETICION)}, { detail: { id, op } }));
  });
  window.TwitchPP = {
    via: 'puente',
    diagnostics: () => pedir('diagnostics'),
    navegacion: () => pedir('navegacion'),
    motivoDe: (id) => pedir('motivo:' + id),
  };
})();`;

function instalar() {
  if (typeof document === 'undefined') return false;
  const script = document.createElement('script');
  script.textContent = PUENTE_PAGINA;
  (document.head || document.documentElement).append(script);
  script.remove();
  return true;
}

/** Escucha en el mundo aislado y contesta con una cadena JSON. */
function responder(evento) {
  // Un listener recibe el evento, no su `detail`. Leyendo `evento.op` esto
  // devuelve `undefined` siempre y el puente no contesta nunca.
  const detalle = evento && evento.detail;
  if (!detalle || typeof detalle !== 'object' || !detalle.op) return;
  const [op, arg] = String(detalle.op).split(':');

  let json;
  try {
    const datos =
      op === 'diagnostics'
        ? globalThis.TwitchPP?.diagnostics?.report?.() ?? { error: 'diagnostics no disponible' }
        : op === 'navegacion'
          ? globalThis.TwitchPP?.diagnostics?.navegacion?.() ?? { error: 'navegacion no disponible' }
          : op === 'motivo'
            ? (() => {
                const id = String(arg || '');
                const fila = (globalThis.TwitchPP?.diagnostics?.motivos?.() || []).find(
                  (fila) => fila.id === id,
                );
                return { id, motivo: fila?.motivo || '' };
              })()
            : { error: 'operacion desconocida: ' + op };
    json = JSON.stringify(datos);
  } catch (error) {
    json = JSON.stringify({ error: String(error?.message || error) });
  }

  window.dispatchEvent(new CustomEvent(NS_RESPUESTA, { detail: { id: detalle.id, json } }));
}

function start() {
  if (typeof window === 'undefined' || !window.addEventListener) return;

  // `start` puede llamarse mas de una vez si la aplicacion se reinicia, y los
  // listeners se acumulan. Se quita el anterior antes de poner el nuevo.
  window.removeEventListener(NS_PETICION, responder);
  window.addEventListener(NS_PETICION, responder);

  try {
    instalar();
    log('puente de diagnostico activo');
  } catch (error) {
    // El puente es una comodidad. Si la CSP de la pagina lo bloquea, sigue todo
    // funcionando igual: solo se pierde la lectura desde la consola.
    log('puente de diagnostico no disponible:', error?.message || error);
  }
}
return {
  start: start,
};
})();

/* ---- src/index.js ---- */
const __m50 = (function () {
const { diagnostics: diagnostics, setFeature: setFeature, start: start } = __m48;
const { start: startBridge } = __m49;
const { VERSION: VERSION } = __m8;

/**
 * Punto de entrada del userscript.
 */




start();

globalThis.TwitchPP = {
  version: VERSION,
  diagnostics,
  enable: (id) => setFeature(id, true),
  disable: (id) => setFeature(id, false),
};

// Tras fijar el global, para que el puente pueda leerlo al responder.
startBridge();
return {

};
})();

__m50;

})();
