/** Informe de una línea por dato, pensado para pegar en un issue. */
import { BRAND_NAME } from './brand.js';
import { status as catalogStatus } from './catalog.js';
import { capabilities, storageProbe } from './gm.js';
import { trackedErrors } from './log.js';
import { snapshot as perfSnapshot } from './perf.js';
import { statuses } from './registry.js';
import { brokenSelectors, promovidosRemotamente } from './selectors.js';
import { currentUsername, isDarkTheme } from './twitch.js';
import { VERSION } from './version.js';

export function report() {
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
