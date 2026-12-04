/** Utilidades específicas de Twitch: nombres de canal, miniaturas, tooltips, contadores. */
import { qs, qsAll, isVisible } from './dom.js';
import { select, selectAll } from './selectors.js';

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
export function isTwitchPage(hostname = globalThis.location?.hostname || '') {
  return ALLOWED_HOSTS.has(String(hostname).toLowerCase());
}

export function channelFromHref(href) {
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
export function isRaidUrl(href) {
  if (!href) return false;
  try {
    return new URL(href, 'https://www.twitch.tv').searchParams.get('referrer') === 'raid';
  } catch {
    return false;
  }
}

export function channelFromCard(card) {
  const link =
    (card?.matches?.('a[href]') && card) ||
    (card &&
      (qs('a[href^="/"]', card) ||
        qs('[data-a-target="side-nav-link"], [data-a-target="side-nav-card-link"]', card)));
  return channelFromHref(link ? link.getAttribute('href') : null);
}

export function sidebarTooltips() {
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

export function visibleChannels(limit = 8) {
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

export function thumbnailUrl(channel, width = 320) {
  const user = String(channel || '').trim().toLowerCase();
  const w = Math.max(160, Math.min(1280, Math.round(Number(width) || 320)));
  const h = Math.round((w * 9) / 16);
  return `${CDN}/live_user_${user}-${w}x${h}.jpg`;
}

/**
 * ¿Twitch está en tema oscuro? Primero la clase que Twitch usa y, si no está,
 * se deduce del color de fondo real (sirve para cuando cambian el marcado).
 */
export function isDarkTheme() {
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

export function hoverDialog() {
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
export function currentUser() {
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
export function currentUsername() {
  return currentUser()?.login || null;
}

/** Se llama al cambiar de cuenta o de ruta para no arrastrar el nombre anterior. */
export function resetUserCache() {
  cachedUser = null;
  cachedUserAt = 0;
}

export function usernameOf(message) {
  const node = qs('.chat-line__username, [data-a-target="chat-message-username"]', message);
  const text = node ? (node.textContent || '').trim() : '';
  return text ? text.toLowerCase() : null;
}

export function chatLines(root = document) {
  return selectAll('chat.line', root);
}

export function chatContainer() {
  return select('chat.container');
}

export function messageText(message) {
  const body = qs('.chat-line__message, [data-a-target="chat-line-message-body"]', message);
  return (body ? body.textContent : message.textContent) || '';
}

/**
 * Contador de viewers parseado a número.
 * Soporta: "1.2K", "12.3K", "1.2M", "1,2 mil", "1.234", etc.
 */
export function viewerCount() {
  const node = select('viewerCount');
  if (!node) return null;
  const text = (node.textContent || '').trim();
  return parseViewerText(text);
}

/**
 * Parsea texto de viewers con multiplicadores (K, M, mil).
 * Maneja separadores decimales y de miles correctamente.
 */
export function parseViewerText(txt) {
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
