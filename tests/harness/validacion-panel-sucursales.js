'use strict';
// Panel «Sucursales» en celular (cds-v3): Aplicar siempre visible, lista con desplazamiento propio y seleccion aplicada.
// Datos de prueba del harness:  node tests/harness/servidor.js --puerto=8861
//   node tests/harness/validacion-panel-sucursales.js --salida=<carpeta> [--etiqueta=antes]   (con etiqueta "antes" solo captura)
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(__dirname, '..', '..', '..', 'nequ-studio', 'node_modules', 'playwright-core'));
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const BASE = 'http://127.0.0.1:' + arg('puerto', '8861'), ETIQ = arg('etiqueta', 'despues');
const OUT = arg('salida', path.join(__dirname, '..', '..', 'docs', 'cds-v3', 'panel-sucursales'));
const res = []; const ok = (nombre, cond, detalle) => { res.push({ nombre, ok: !!cond, detalle }); console.log((cond ? 'OK   ' : 'FALLA ') + nombre + (detalle === undefined ? '' : '  [' + JSON.stringify(detalle) + ']')); };

async function listo(page) { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(900); }
async function abrir(browser, w, h) {
  const movil = w <= 760;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: movil, hasTouch: movil, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => localStorage.setItem('cds-v3', '1'));
  const page = await ctx.newPage(); page.errores = []; page.pedidos = [];
  page.on('pageerror', e => page.errores.push(e.message));
  page.on('request', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/analisis/')) page.pedidos.push(u); });
  await page.goto(BASE + '/'); await page.waitForSelector('#app', { state: 'visible' });
  await page.addStyleTag({ content: '#harnessAviso,#splashScreen{display:none!important}' });
  await listo(page);
  return page;
}
const irA = async (page, v) => { await page.evaluate(v => { window.scrollTo(0, 0); document.querySelector('#rtTabs .tab[data-view="' + v + '"]').click(); }, v); await listo(page); };
async function abrirPanel(page) {
  if (!await page.locator('#rtBtnSucursales').isVisible()) await page.locator('#cdsDashPeriodo').click();
  await page.locator('#rtBtnSucursales').click(); await page.waitForTimeout(300);
}
// Sin desplazar nada: Aplicar entero dentro de la pantalla, por encima de la barra inferior y sin nada encima.
const sonda = page => page.evaluate(() => {
  const p = document.getElementById('rtSucursalesPanel'), l = p.querySelector('.rt-suc-lista'), a = p.querySelector('.rt-suc-aplicar').getBoundingClientRect(), r = p.getBoundingClientRect();
  const barra = document.getElementById('cdsTabbar'), tope = barra && getComputedStyle(barra).display !== 'none' ? barra.getBoundingClientRect().top : innerHeight;
  const enPunto = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('.rt-suc-aplicar'); };
  return { aplicar: [Math.round(a.top), Math.round(a.bottom), Math.round(a.height)], panel: [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(r.right)], tope: Math.round(tope), ancho: innerWidth,
    alcanzable: enPunto(a.left + 4, a.top + 4) && enPunto(a.right - 4, a.bottom - 4), lista: { alto: l.clientHeight, contenido: l.scrollHeight, scroll: getComputedStyle(l).overflowY } };
});
const dentro = s => s.alcanzable && s.aplicar[0] >= 0 && s.aplicar[1] <= s.tope && s.panel[0] >= 0 && s.panel[1] <= s.tope && s.panel[2] >= 0 && s.panel[3] <= s.ancho;
const elegir = async (page, centros) => {
  const todos = ['0001', '0005', '0009', '0010', '0012', '0014'];
  const cajas = page.locator('#rtSucursalesPanel .rt-suc-opcion input');
  for (let i = 0; i < todos.length; i++) { const c = cajas.nth(i); if (await c.isChecked() !== centros.includes(todos[i])) await c.click(); }
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CANAL || 'msedge', headless: true });
  for (const h of [664, 844]) {
    for (const vista of ['dashboard', 'productos']) {
      const page = await abrir(browser, 390, h);
      if (vista !== 'dashboard') await irA(page, vista);
      await abrirPanel(page);
      await page.screenshot({ path: path.join(OUT, `${ETIQ}-390x${h}-${vista}.png`) });
      const s = await sonda(page);
      if (ETIQ === 'antes') { console.log(h, vista, JSON.stringify(s)); await page.context().close(); continue; }
      const n = `390x${h} ${vista}`;
      ok(n + ': Aplicar visible y accesible al abrir, sin desplazar', dentro(s), s);
      ok(n + ': Aplicar con tamaño tactil (>= 44 px)', s.aplicar[2] >= 44, s.aplicar[2]);
      // La lista se desplaza dentro del panel y Aplicar no se mueve; la ultima sucursal queda alcanzable.
      const y0 = await page.evaluate(() => scrollY);
      await page.locator('#rtSucursalesPanel .rt-suc-opcion').last().evaluate(e => e.scrollIntoView({ block: 'nearest' }));
      const s2 = await sonda(page);
      ok(n + ': con la lista al final, Aplicar sigue en su lugar', dentro(s2) && s2.aplicar[0] === s.aplicar[0] && await page.evaluate(() => scrollY) === y0, s2.aplicar);
      ok(n + ': la lista se desplaza dentro del panel si no entra', s.lista.contenido <= s.lista.alto + 1 || s.lista.scroll === 'auto', s.lista);

      // Aplicar dos sucursales con toques reales.
      const antes = vista === 'dashboard' ? await page.locator('.cds-dash-ind-v').allInnerTexts() : null;
      await elegir(page, ['0001', '0014']);
      page.pedidos.length = 0;
      await page.locator('#rtSucursalesPanel .rt-suc-aplicar').click(); await listo(page); await listo(page);
      ok(n + ': el panel se cierra y la seleccion queda en 2', await page.locator('#rtSucursalesPanel').isHidden() && /2\/6/.test(await page.locator('#rtBtnSucursales').innerText()));
      if (vista !== 'dashboard') await irA(page, 'dashboard');
      const d = await page.evaluate(() => ({ ind: [...document.querySelectorAll('.cds-dash-ind-v')].map(e => e.textContent), filas: [...document.querySelectorAll('.cds-dash-tabla tbody th')].map(e => e.textContent),
        ventas: RT_RESUMEN.totales.Ventas_total, suma: RT_CENTROS.reduce((a, c) => a + RT_RESUMEN.por_sucursal[c].ventas, 0), eco: RT_RESUMEN.sucursales, linea: document.querySelector('.cds-dash-estado').textContent }));
      ok(n + ': indicadores y tabla actualizados a 2 sucursales', d.filas.join('|') === '01 Paseo|14 Roca' && Number(d.ind[0].replace(/\./g, '')) === d.ventas && d.suma === d.ventas && d.eco.join() === '0001,0014' && /^2 sucursales/.test(d.linea) && (!antes || antes[0] !== d.ind[0]), { antes, despues: d.ind, filas: d.filas });
      const opp = page.pedidos.filter(u => u.pathname === '/analisis/oportunidades');
      ok(n + ': las consultas de prioridad llevan la seleccion', opp.length >= 5 && opp.every(u => u.searchParams.get('sucursales') === '0001,0014'), opp.length);
      for (const id of ['todas', 'reposicion', 'rotaciones', 'revisar_datos', 'estancados']) {
        await irA(page, 'dashboard');
        const mostrado = await page.evaluate(id => id === 'todas' ? document.querySelectorAll('.cds-dash-ind-v')[2].textContent : document.querySelector('.cds-dash-accion[data-accion="' + id + '"] b').textContent, id);
        await page.locator(`.cds-dash [data-accion="${id}"]`).click(); await listo(page);
        const o = await page.evaluate(() => ({ vista: RT_VIEW, total: RT_OPORTUNIDADES && RT_OPORTUNIDADES.paginacion.total, eco: RT_OPORTUNIDADES && RT_OPORTUNIDADES.sucursales, centros: RT_CENTROS.join() }));
        ok(`${n}: acceso ${id} conserva las 2 sucursales`, o.vista === 'oportunidades' && o.centros === '0001,0014' && o.eco.join() === '0001,0014' && o.total === Number(mostrado.replace(/\./g, '')), { mostrado, ...o });
      }
      ok(n + ': sin errores de JavaScript', page.errores.length === 0, page.errores);
      await page.context().close();
    }
  }
  if (ETIQ !== 'antes') {
    // Pantalla muy baja (apaisado) y escritorio sin cambios.
    const baja = await abrir(browser, 667, 375); await abrirPanel(baja);
    const s = await sonda(baja); ok('667x375 apaisado: Aplicar visible y accesible', dentro(s), s);
    await baja.screenshot({ path: path.join(OUT, 'despues-667x375-dashboard.png') }); await baja.context().close();
    const pc = await abrir(browser, 1440, 900); await pc.locator('#rtBtnSucursales').click();
    const pos = await pc.evaluate(() => getComputedStyle(document.getElementById('rtSucursalesPanel')).position);
    ok('1440: el panel de escritorio no cambia (desplegable bajo el boton)', pos === 'absolute', pos);
    await pc.keyboard.press('Escape'); ok('el panel cerrado no se ve', await pc.locator('#rtSucursalesPanel').isHidden()); await pc.context().close();
    fs.writeFileSync(path.join(OUT, 'validacion-panel.json'), JSON.stringify(res, null, 1));
    console.log(`\n${res.filter(r => r.ok).length}/${res.length} comprobaciones OK`);
  }
  await browser.close();
  process.exit(res.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
