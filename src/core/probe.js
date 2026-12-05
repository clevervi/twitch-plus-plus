/**
 * Sonda de diagnóstico: fuerza todas las features contra el DOM que hay ahora
 * mismo y devuelve qué funcionó y qué se rompió. Se usa desde probe.html (con un
 * volcado del HTML de Twitch) y desde `TwitchPP.diagnostics.probe()`.
 * Restaura la configuración del usuario al terminar.
 */
import { trackedErrors } from './log.js';
import { all, apply, applyAll, failureCount, isActive, tickAll } from './registry.js';
import { selectorReport } from './selectors.js';
import { get as storeGet, set as storeSet } from './store.js';

export function probe({ ticks = 2, root = document, dryRun = true } = {}) {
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
    const requiredSelectors = selectors.filter((row) => !row.optional);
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
