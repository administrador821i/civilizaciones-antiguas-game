const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errores.push(m.text()); });
  const base = 'http://localhost:8765/pruebas/luna/index.html';
  const out = '/home/user/game/pruebas/luna/capturas/';
  const tomas = [[0, 'bajada_00_inicio'], [12, 'bajada_12_medio'], [19, 'bajada_19_bajo'], [23.2, 'bajada_23_casi'], [24.5, 'paseo_00_llegada']];
  for (const [t, nombre] of tomas) {
    await page.goto(base + '?t=' + t);
    await page.waitForFunction(() => window.__luna && window.__luna.listo);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: out + nombre + '.png' });
    console.log('ok', nombre);
  }
  // paseo: andar hacia delante 3 s y mirar alrededor
  await page.goto(base + '?t=25');
  await page.waitForFunction(() => window.__luna);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + 'paseo_01_andando.png' });
  console.log('errores', JSON.stringify(errores.slice(0, 5)));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
