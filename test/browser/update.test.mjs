/**
 * El aviso de actualización tiene que aparecer al arrancar, no solo cuando el
 * usuario pulsa "Buscar actualización" en Avanzado. El harness sirve un
 * latest.json falso para no depender de la versión publicada.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { arrancar } from './harness.mjs';

let page;
let cerrar;

before(async () => {
  ({ page, cerrar } = await arrancar({
    latest: { version: '9.9.9', notes: 'Notas de prueba' },
  }));
});

after(async () => {
  await cerrar();
});

describe('aviso de actualización', () => {
  it('muestra la versión nueva al arrancar y se puede descartar', async () => {
    await page.waitForFunction(
      () => {
        const host = [...document.querySelectorAll('body > div')].find((el) =>
          el.shadowRoot?.querySelector('#update-version'),
        );
        return host?.shadowRoot.querySelector('#update-version')?.textContent === '9.9.9';
      },
      null,
      { timeout: 6000 },
    );

    await page.evaluate(() => {
      const { shadow } = window.__twpp;
      if (shadow.querySelector('.panel').hidden) shadow.querySelector('.fab').click();
    });

    const aviso = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const banner = shadow.getElementById('update');
      return {
        oculto: banner.hidden,
        display: getComputedStyle(banner).display,
        version: shadow.getElementById('update-version').textContent,
        boton: shadow.getElementById('update-install').textContent.trim(),
      };
    });

    assert.equal(aviso.oculto, false);
    assert.equal(aviso.display, 'flex');
    assert.equal(aviso.version, '9.9.9');
    assert.match(aviso.boton, /Instalar/);

    await page.evaluate(() => window.__twpp.shadow.getElementById('update-close').click());
    const cerrado = await page.evaluate(() => window.__twpp.shadow.getElementById('update').hidden);
    assert.equal(cerrado, true, 'el aviso se puede descartar');
  });
});
