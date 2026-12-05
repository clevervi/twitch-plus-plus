/**
 * Arranque y API de diagnóstico.
 *
 * Orden: catálogo cacheado (sin red) → estilos → features → atajos → router →
 * scheduler → UI → tareas de red (catálogo + comprobación de actualización).
 */
import { on as onBus } from './core/bus.js';
import { refresh as refreshCatalog, status as catalogStatus, warm as warmCatalog } from './core/catalog.js';
import { onIdle, ready } from './core/dom.js';
import { capabilities } from './core/gm.js';
import { bindGlobal, register as registerKeybind } from './core/keybinds.js';
import { setDebug, track, trackedErrors, warn } from './core/log.js';
import { probe } from './core/probe.js';
import { registrarArranque, reset as resetPerf, snapshot as perfSnapshot } from './core/perf.js';
import { report } from './core/report.js';
import { applyAll, disableAll, onRouteAll, statuses, motivos as motivosDeInactividad } from './core/registry.js';
import { start as startRouter, navegacion } from './core/router.js';
import { brokenSelectors, selectorReport } from './core/selectors.js';
import { every, kick as kickScheduler, scheduleRoute, start as startScheduler } from './core/scheduler.js';
import { declare, get as storeGet, set as storeSet, subscriptions } from './core/store.js';
import { rebuild as rebuildStyles } from './core/styles.js';
import { show as toast } from './core/toast.js';
import { check as checkUpdate, shouldCheck } from './core/updater.js';
import { VERSION } from './core/version.js';
import { isTwitchPage, resetUserCache } from './core/twitch.js';
import { ChatPause } from './features/chat-pause.js';
import './features/index.js';
import { BRAND_NAME } from './core/brand.js';
import { UI } from './ui/panel.js';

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

export const bootReport = {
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

export function start() {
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

export function setFeature(id, value) {
  storeSet(id, !!value);
  applyAll();
}

export const diagnostics = {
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
