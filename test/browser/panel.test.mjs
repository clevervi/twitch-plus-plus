/**
 * El panel, medido por lo que hace: FAB usable, cierre, secciones, buscador,
 * tema y estados. Son las cosas que no se pueden comprobar con el DOM de
 * mentira porque dependen de estilos computados o de eventos reales.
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

const abrir = () =>
  page.evaluate(() => {
    const { shadow } = window.__twpp;
    if (shadow.querySelector('.panel').hidden) shadow.querySelector('.fab').click();
  });

describe('el panel tiene una entrada clara y se puede cerrar', () => {
  it('el FAB es grande y el cierre devuelve el foco', async () => {
    const datos = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const fab = shadow.querySelector('.fab');
      const rect = fab.getBoundingClientRect();
      fab.click();
      const panel = shadow.querySelector('.panel');
      return {
        width: rect.width,
        height: rect.height,
        open: !panel.hidden,
        expanded: fab.getAttribute('aria-expanded'),
        hasClose: Boolean(shadow.getElementById('close')),
        brand: shadow.querySelector('.brand')?.textContent.trim(),
        brandMark: Boolean(shadow.querySelector('.brand-mark svg')),
        fabMark: Boolean(fab.querySelector('svg')),
      };
    });

    assert.ok(datos.width >= 38 && datos.height >= 38, `FAB ${datos.width}x${datos.height}`);
    assert.equal(datos.open, true);
    assert.equal(datos.expanded, 'true');
    assert.equal(datos.hasClose, true);
    assert.equal(datos.brand, 'Streamline');
    assert.equal(datos.brandMark, true, 'la cabecera lleva el doble chevrón');
    assert.equal(datos.fabMark, true, 'el FAB lleva el doble chevrón');

    const cerrado = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      shadow.getElementById('close').click();
      return {
        hidden: shadow.querySelector('.panel').hidden,
        expanded: shadow.querySelector('.fab').getAttribute('aria-expanded'),
      };
    });
    assert.equal(cerrado.hidden, true);
    assert.equal(cerrado.expanded, 'false');
  });
});

describe('acoplado a la columna del chat', () => {
  it('se abre sobre el chat sin tapar el vídeo ni mover la página', async () => {
    await abrir();
    // La animación de entrada desplaza 12px durante 160ms: se mide al final.
    await page.waitForTimeout(220);
    const geo = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const panel = shadow.querySelector('.panel');
      const chat = document.querySelector('[data-a-target="chat-room-component-layout"]').getBoundingClientRect();
      const video = document.querySelector('[data-a-target="video-player"]').getBoundingClientRect();
      const rect = panel.getBoundingClientRect();
      return {
        docked: panel.classList.contains('docked'),
        chat: { right: chat.right, width: chat.width, top: chat.top },
        videoRight: video.right,
        panel: { left: rect.left, right: rect.right, width: rect.width, top: rect.top },
      };
    });
    assert.equal(geo.docked, true, 'el panel se acopla al chat cuando existe');
    assert.ok(Math.abs(geo.panel.right - geo.chat.right) <= 2, `borde derecho ${geo.panel.right} vs chat ${geo.chat.right}`);
    assert.ok(Math.abs(geo.panel.width - geo.chat.width) <= 2, `ancho ${geo.panel.width} vs chat ${geo.chat.width}`);
    assert.ok(geo.panel.left >= geo.videoRight - 1, `el panel (${geo.panel.left}) no debe invadir el vídeo (${geo.videoRight})`);
    assert.ok(geo.panel.top >= geo.chat.top - 1, 'el panel empieza donde empieza el chat');
  });
});

describe('acción principal separada del mantenimiento', () => {
  it('solo Pausar chat queda en la barra inferior', async () => {
    const datos = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const advanced = shadow.querySelector('.section[data-section="advanced"]');
      return {
        resetEnAvanzado: Boolean(advanced?.querySelector('[data-action="reset"]')),
        updateEnAcciones: Boolean(shadow.querySelector('.actions [data-action="update"]')),
        pauseEnAcciones: Boolean(shadow.querySelector('.actions [data-action="pause"]')),
        accionesAvanzadas: [...advanced.querySelectorAll('.advanced-actions [data-action]')].map((b) => b.dataset.action),
        notaGlobal: shadow.getElementById('note').hidden,
        notaCatalogo: Boolean(advanced?.querySelector('[data-catalog-note]')),
      };
    });

    assert.equal(datos.resetEnAvanzado, true);
    assert.equal(datos.updateEnAcciones, false);
    assert.equal(datos.pauseEnAcciones, true);
    assert.deepEqual(datos.accionesAvanzadas, ['update', 'catalog', 'export', 'import', 'connectivity', 'diagnostics', 'disableAll', 'reset']);
    assert.equal(datos.notaGlobal, true, 'el fallo del catálogo no invade los ajustes rápidos');
    assert.equal(datos.notaCatalogo, true, 'el estado del catálogo vive en Avanzado');
  });
});

describe('secciones accesibles', () => {
  it('abre en Ajustes rápidos y cada feature trae su pista', async () => {
    await abrir();
    const estado = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      return {
        abiertas: [...shadow.querySelectorAll('.section:not(.collapsed)')].map((s) => s.dataset.section),
        quick: [...shadow.querySelectorAll('.section[data-section="quick"] .feature')].map((f) => f.dataset.feature),
        avanzado: shadow.querySelector('.section[data-section="advanced"]').classList.contains('collapsed'),
        desc: shadow.querySelector('.feature[data-feature="darkMode"] .row-desc')?.textContent || '',
      };
    });
    assert.deepEqual(estado.abiertas, ['quick']);
    assert.deepEqual(estado.quick, ['darkMode', 'cleanMode', 'hideExtensions', 'autoClaim', 'chatSearch', 'sidebarThumbnailPreview']);
    assert.equal(estado.avanzado, true, 'Avanzado empieza plegado');
    assert.match(estado.desc, /negro|fondo/i);
  });

  it('son botones y abren una sola sección', async () => {
    await abrir();
    const antes = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const title = shadow.querySelector('.section[data-section="chat"] .section-title');
      return {
        tag: title.tagName,
        expanded: title.getAttribute('aria-expanded'),
        quick: shadow.querySelector('.section[data-section="quick"]').classList.contains('collapsed'),
      };
    });
    assert.equal(antes.tag, 'BUTTON');
    assert.equal(antes.expanded, 'false');
    assert.equal(antes.quick, false);

    const despues = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const title = shadow.querySelector('.section[data-section="chat"] .section-title');
      title.click();
      return {
        expanded: title.getAttribute('aria-expanded'),
        quick: shadow.querySelector('.section[data-section="quick"]').classList.contains('collapsed'),
        abiertas: [...shadow.querySelectorAll('.section:not(.collapsed)')].map((s) => s.dataset.section),
      };
    });
    assert.equal(despues.expanded, 'true');
    assert.equal(despues.quick, true);
    assert.deepEqual(despues.abiertas, ['chat']);

    const cerrado = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      shadow.querySelector('.section[data-section="chat"] .section-title').click();
      return [...shadow.querySelectorAll('.section:not(.collapsed)')].length;
    });
    assert.equal(cerrado, 0);

    await page.evaluate(() =>
      window.__twpp.shadow.querySelector('.section[data-section="quick"] .section-title').click(),
    );
  });
});

describe('buscador del panel', () => {
  it('encuentra ajustes y oculta la feature entera, no solo el título', async () => {
    await abrir();
    const buscar = (texto) =>
      page.evaluate((valor) => {
        const input = window.__twpp.shadow.getElementById('search');
        input.value = valor;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, texto);

    await buscar('espera');
    const porAjuste = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      return {
        feature: shadow.querySelector('.feature[data-feature="autoReconnect"]').style.display,
        otra: shadow.querySelector('.feature[data-feature="darkMode"]').style.display,
        abiertas: [...shadow.querySelectorAll('.section:not(.collapsed)')].map((s) => s.dataset.section),
      };
    });
    assert.notEqual(porAjuste.feature, 'none', 'el ajuste "Espera inicial" debe encontrar su feature');
    assert.equal(porAjuste.otra, 'none');
    assert.ok(porAjuste.abiertas.includes('auto'), 'la sección con el ajuste se abre sola');
    assert.equal(porAjuste.abiertas.includes('visual'), false);

    await buscar('ancho');
    const porAncho = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      return {
        feature: shadow.querySelector('.feature[data-feature="sidebarCompact"]').style.display,
        abiertas: [...shadow.querySelectorAll('.section:not(.collapsed)')].map((s) => s.dataset.section),
      };
    });
    assert.notEqual(porAncho.feature, 'none', 'el ajuste "Ancho (px)" debe encontrar la feature');
    assert.ok(porAncho.abiertas.includes('sidebar'));

    await buscar('zzzz');
    const sinResultados = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      return {
        chat: shadow.querySelector('.section[data-section="chat"]').style.display,
        vacio: shadow.getElementById('empty').hidden,
      };
    });
    assert.equal(sinResultados.chat, 'none');
    assert.equal(sinResultados.vacio, false, 'sin coincidencias se explica, no queda un hueco');

    await buscar('');
    const restaurado = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      return {
        abiertas: [...shadow.querySelectorAll('.section:not(.collapsed)')].map((s) => s.dataset.section),
        vacio: shadow.getElementById('empty').hidden,
      };
    });
    assert.deepEqual(restaurado.abiertas, ['quick'], 'al limpiar vuelve la sección que estaba abierta');
    assert.equal(restaurado.vacio, true);
  });
});

describe('tema y estado', () => {
  it('sigue el tema de Twitch y explica una feature bloqueada', async () => {
    await abrir();
    await page.evaluate(() => {
      document.documentElement.classList.add('tw-root--theme-light');
      history.pushState({}, '', '/panel-claro');
    });
    await page.waitForTimeout(80);

    const claro = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      const panel = shadow.querySelector('.panel');
      const status = shadow.querySelector('[data-status="darkMode"]');
      return {
        theme: panel.dataset.theme,
        bg: getComputedStyle(panel).backgroundColor,
        note: status.textContent,
        hidden: status.hidden,
      };
    });
    assert.equal(claro.theme, 'light');
    assert.equal(claro.bg, 'rgb(255, 255, 255)');
    assert.match(claro.note, /inactiva/);
    assert.equal(claro.hidden, false);

    await page.evaluate(() => {
      document.documentElement.classList.remove('tw-root--theme-light');
      history.pushState({}, '', '/panel-oscuro');
    });
    await page.waitForTimeout(80);

    const oscuro = await page.evaluate(() => {
      const { shadow } = window.__twpp;
      return {
        theme: shadow.querySelector('.panel').dataset.theme,
        hidden: shadow.querySelector('[data-status="darkMode"]').hidden,
      };
    });
    assert.equal(oscuro.theme, 'dark');
    assert.equal(oscuro.hidden, true);
  });

  it('sigue el tema aunque Twitch no cambie de ruta', async () => {
    await abrir();
    await page.evaluate(() => document.documentElement.classList.add('tw-root--theme-light'));
    await page.waitForTimeout(50);
    const claro = await page.evaluate(() => window.__twpp.shadow.querySelector('.panel').dataset.theme);
    assert.equal(claro, 'light');

    await page.evaluate(() => {
      document.documentElement.classList.remove('tw-root--theme-light');
      document.documentElement.classList.add('tw-root--theme-dark');
    });
    await page.waitForTimeout(50);
    const oscuro = await page.evaluate(() => window.__twpp.shadow.querySelector('.panel').dataset.theme);
    assert.equal(oscuro, 'dark');

    await page.evaluate(() => document.documentElement.classList.remove('tw-root--theme-dark'));
  });
});
