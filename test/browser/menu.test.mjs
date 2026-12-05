/**
 * La entrada del menú de usuario es la vía principal; el FAB es el respaldo.
 * La fixture no trae el desplegable de Twitch, así que se simula el portal y
 * se comprueba que la entrada se inyecta, abre el panel y retira el FAB.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { arrancar } from './harness.mjs';

let page;
let cerrar;

before(async () => {
  ({ page, cerrar } = await arrancar());
});

after(async () => {
  await cerrar();
});

describe('entrada en el menú de usuario', () => {
  it('sin desplegable, el FAB sigue siendo el acceso', async () => {
    const estado = await page.evaluate(() => {
      const fab = window.__twpp.shadow.querySelector('.fab');
      const style = getComputedStyle(fab);
      return { display: style.display, opacity: Number(style.opacity), pointer: style.pointerEvents };
    });
    assert.notEqual(estado.display, 'none');
    assert.ok(estado.opacity > 0);
    assert.equal(estado.pointer, 'auto');
  });

  it('si el botón declara un menú que no aparece, el FAB vuelve', async () => {
    await page.evaluate(() => {
      const toggle = document.querySelector('[data-a-target="user-menu-button"]');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.click();
      toggle.setAttribute('aria-expanded', 'true');
    });
    await page.waitForTimeout(1800);
    const fab = await page.evaluate(() =>
      getComputedStyle(window.__twpp.shadow.querySelector('.fab')).display,
    );
    assert.notEqual(fab, 'none', 'sin entrada montada el FAB no puede desaparecer');
  });

  it('inyecta Streamline en el menú, abre el panel y retira el FAB', async () => {
    await page.evaluate(() => {
      const toggle = document.querySelector('[data-a-target="user-menu-button"]');
      toggle.setAttribute('aria-haspopup', 'menu');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.click();

      const menu = document.createElement('div');
      menu.id = 'fake-user-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('data-test-selector', 'user-menu-dropdown__main-menu');
      menu.setAttribute('data-a-target', 'dropdown-main');
      menu.style.cssText =
        'position:fixed;top:40px;right:8px;width:240px;height:220px;background:#18181b;z-index:9999';
      // Twitch anida las filas varias capas por debajo del menú. Insertar
      // delante de un botón interno lanzaba NotFoundError; la entrada debe
      // quedar como hija directa de la capa del menú.
      menu.innerHTML = `
        <div class="scrollable-area">
          <div class="list">
            <div class="row"><a role="menuitem" href="/settings">Ajustes</a></div>
            <div class="row"><a role="menuitem" href="/subscriptions">Suscripciones</a></div>
          </div>
        </div>`;
      document.body.appendChild(menu);

      // Un submenú abierto junto al de usuario no debe recibir la entrada.
      const submenu = document.createElement('div');
      submenu.id = 'fake-submenu';
      submenu.setAttribute('role', 'menu');
      submenu.style.cssText =
        'position:fixed;top:80px;right:8px;width:180px;height:100px;background:#18181b;z-index:9999';
      submenu.innerHTML = '<button type="button">Idioma</button>';
      document.body.appendChild(submenu);
    });

    await page.waitForTimeout(350);

    const inyectada = await page.evaluate(() => {
      const item = document.querySelector('[data-twpp-menu-entry]');
      const { shadow } = window.__twpp;
      return {
        existe: Boolean(item),
        texto: item?.textContent?.trim() || '',
        marca: Boolean(item?.querySelector('.twpp-menu-mark svg')),
        hijaDirecta: item?.parentElement === document.getElementById('fake-user-menu'),
        fab: getComputedStyle(shadow.querySelector('.fab')).display,
        panelOculto: shadow.querySelector('.panel').hidden,
      };
    });
    assert.equal(inyectada.existe, true, 'la entrada aparece al abrir el menú');
    assert.match(inyectada.texto, /Streamline/);
    assert.equal(inyectada.marca, true, 'la entrada lleva el doble chevrón');
    assert.equal(inyectada.hijaDirecta, true, 'la entrada se inserta en la capa del menú, no dentro de una fila');
    assert.equal(inyectada.fab, 'none', 'con la entrada montada el FAB sobra');
    assert.equal(inyectada.panelOculto, true);

    const abierto = await page.evaluate(() => {
      const item = document.querySelector('[data-twpp-menu-entry]');
      item.focus();
      item.click();
      return window.__twpp.shadow.querySelector('.panel').hidden;
    });
    assert.equal(abierto, false, 'la entrada abre el panel');

    // Twitch retira la capa al cerrar el panel: el foco no puede quedarse en
    // una entrada desconectada, debe volver al botón de usuario.
    await page.waitForTimeout(30);
    await page.evaluate(() => document.getElementById('fake-user-menu').remove());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(30);
    const cerrado = await page.evaluate(() => ({
      oculto: window.__twpp.shadow.querySelector('.panel').hidden,
      focoEnUsuario: document.activeElement === document.querySelector('[data-a-target="user-menu-button"]'),
    }));
    assert.equal(cerrado.oculto, true, 'Escape cierra el panel');
    assert.equal(cerrado.focoEnUsuario, true, 'el foco vuelve al botón de usuario');
  });
});
