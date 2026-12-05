/** Reclamo automático de Channel Points. */
import { isVisible, qs } from '../core/dom.js';
import { log } from '../core/log.js';
import { defineFeature } from '../core/registry.js';
import { select, selectAll } from '../core/selectors.js';
import { show as toast } from '../core/toast.js';
import { get as storeGet } from '../core/store.js';

const CLAIM_HINT = /bonificaci[oó]n|b[oóô]nus|bonus|бонус|claim|reclamar|resgatar|abholen|réclamer/i;
const FORBIDDEN_HINT = /saldo|balance|potenciador|reward|recompensa|suscripci[oó]n|subscription/i;
const FORBIDDEN_CONTEXT = '[data-a-target="top-nav-container"], [data-a-target="user-menu-toggle"], [data-a-target="user-menu-button"], nav[aria-label*="Primary" i]';
const CLAIM_CONTEXT = '[data-a-target="community-points-summary"], [data-test-selector="community-points-summary"], .community-points-summary';

let lastClick = 0;

function cooldown() {
  const seconds = Number(storeGet('claimCooldown'));
  return (Number.isFinite(seconds) ? seconds : 2.5) * 1000;
}

export function isClaimButton(btn) {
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
