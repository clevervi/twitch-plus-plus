/**
 * Las features de chat deben usar los tokens de Twitch, no colores fijos.
 * En el fixture no hay variables de tema, así que los fallbacks claros/oscuros
 * son los que se comprueban.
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

describe('features de chat y tema', () => {
  it('el buscador y el badge usan colores claros cuando Twitch está en claro', async () => {
    await page.evaluate(() => {
      window.TwitchPP.disable('darkMode');
      window.TwitchPP.enable('chatSearch');
      window.TwitchPP.enable('viewerAnalytics');
    });
    await page.waitForTimeout(1600);

    const oscuro = await page.evaluate(() => {
      const bar = document.querySelector('.twpp-search');
      const input = document.querySelector('.twpp-search-input');
      const total = document.querySelector('.twpp-viewer-badge .twpp-viewer-total');
      return {
        bar: getComputedStyle(bar).backgroundColor,
        input: getComputedStyle(input).color,
        total: getComputedStyle(total).color,
      };
    });

    await page.evaluate(() => document.documentElement.classList.add('tw-root--theme-light'));
    await page.waitForTimeout(100);

    const claro = await page.evaluate(() => {
      const bar = document.querySelector('.twpp-search');
      const input = document.querySelector('.twpp-search-input');
      const total = document.querySelector('.twpp-viewer-badge .twpp-viewer-total');
      const chatters = document.querySelector('.twpp-viewer-badge .twpp-viewer-chatters');
      return {
        bar: getComputedStyle(bar).backgroundColor,
        input: getComputedStyle(input).color,
        total: getComputedStyle(total).color,
        chatters: getComputedStyle(chatters).color,
      };
    });

    assert.equal(oscuro.bar, 'rgb(24, 24, 27)');
    assert.equal(oscuro.input, 'rgb(239, 239, 241)');
    assert.equal(oscuro.total, 'rgb(239, 239, 241)');
    assert.equal(claro.bar, 'rgb(247, 247, 248)');
    assert.equal(claro.input, 'rgb(14, 14, 16)');
    assert.equal(claro.total, 'rgb(14, 14, 16)');
    assert.equal(claro.chatters, 'rgb(0, 122, 99)');

    await page.evaluate(() => {
      document.documentElement.classList.remove('tw-root--theme-light');
      window.TwitchPP.disable('chatSearch');
      window.TwitchPP.disable('viewerAnalytics');
    });
  });
});
