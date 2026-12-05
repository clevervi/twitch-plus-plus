/**
 * Registro central de selectores.
 *
 * Cada clave tiene una lista de candidatos: se prueban en orden hasta que uno
 * funciona. El catálogo remoto del repo puede anteponer candidatos nuevos
 * (los fixes de la comunidad entran sin publicar una release del script) y el
 * fallback local sigue funcionando si el repo no responde o algo se rompe.
 */
import { log, warn } from './log.js';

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

export function candidates(key) {
  return list(key);
}

export function select(key, root = document, { track = true } = {}) {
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

export function selectAll(key, root = document) {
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

export function isValidSelector(selector) {
  if (typeof selector !== 'string') return false;
  const s = selector.trim();
  if (!s || s.length > MAX_LENGTH) return false;
  if (FORBIDDEN.test(s)) return false;
  if (isTooBroad(s)) return false;
  return true;
}

/** Aplica selectores remotos. Devuelve cuántos se aceptaron y cuáles se rechazaron. */
export function applyRemote(map) {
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

export function clearRemote() {
  for (const entry of state.values()) entry.remote = [];
}

export function snapshot() {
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
export function selectorReport(root = document) {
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
export function brokenSelectors(root = document) {
  return selectorReport(root).filter((row) => !row.ok && row.required);
}

/** Claves cuyo candidato ganador es remoto, para ver qué ha cambiado de golpe. */
export function promovidosRemotamente() {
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

export function resetHealth() {
  salud.clear();
}
