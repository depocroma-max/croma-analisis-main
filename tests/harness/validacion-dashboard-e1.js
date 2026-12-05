'use strict';
// Validacion y capturas del Dashboard (etapa 1) contra el harness local con DATOS DE PRUEBA.
//   node tests/harness/servidor.js --puerto=8861                         (version nueva)
//   node tests/harness/servidor.js --puerto=8862 --front=<version anterior>
//   node tests/harness/validacion-dashboard-e1.js --salida=<carpeta>
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(__dirname, '..', '..', '..', 'nequ-studio', 'node_modules', 'playwright-core'));
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const NUEVO = 'http://127.0.0.1:' + arg('puerto', '8861'), ANTES = 'http://127.0.0.1:' + arg('puerto-antes', '8862');
const OUT = arg('salida', path.join(__dirname, '..', '..', 'docs', 'cds-v3', 'dashboard-e1'));
const res = []; const ok = (nombre, cond, detalle) => { res.push({ nombre, ok: !!cond, detalle }); console.log((cond ? 'OK   ' : 'FALLA ') + nombre + (detalle === undefined ? '' : '  [' + JSON.stringify(detalle) + ']')); };

async function abrir(browser, base, w, h, { bandera = true, sucursales } = {}) {
  const movil = w <= 760;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: movil, hasTouch: movil, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' });
  await ctx.addInitScript(([b, s]) => { localStorage.setItem('cds-v3', b ? '1' : '0'); if (s) localStorage.setItem('rt_sucursales', JSON.stringify(s)); }, [bandera, sucursales || null]);
  const page = await ctx.newPage(); page.errores = []; page.pedidos = [];
  page.on('pageerror', e => page.errores.push(e.message));
  page.on('request', r => { if (r.url().includes('/analisis/')) page.pedidos.push(r.url()); });
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app', { state: 'visible' });
  await page.addStyleTag({ content: '#harnessAviso,#splashScreen{display:none!important}' });
  await listo(page);
  return page;
}
async function listo(page) { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(900); }
const estado = page => page.evaluate(() => ({
  indicadores: [...document.querySelectorAll('.cds-dash-ind-v')].map(e => e.textContent),
  acciones: Object.fromEntries([...document.querySelectorAll('.cds-dash-accion')].map(b => [b.dataset.accion, b.querySelector('b').textContent])),
  api: { ventas: RT_RESUMEN.totales.Ventas_total, stock: RT_RESUMEN.totales.Stock_total, sucVentas: RT_CENTROS.reduce((a, c) => a + RT_RESUMEN.por_sucursal[c].ventas, 0), sucStock: RT_CENTROS.reduce((a, c) => a + RT_RESUMEN.por_sucursal[c].stock, 0) },
  desde: RT_DESDE, periodo: document.querySelector('.cds-dash-periodo').textContent,
}));
const num = t => Number(String(t).replace(/\./g, ''));
const filaAfter = async (page, nombre) => { await page.screenshot({ path: path.join(OUT, nombre + '.png') }); };

// Codigos que lista cada filtro (consulta directa al servidor de prueba), para comprobar la union sin duplicados.
const codigos = (page, qs) => page.evaluate(async qs => {
  const base = 'desde=' + RT_DESDE + '&hasta=' + RT_HASTA + '&sucursales=' + RT_CENTROS.join(',') + '&limit=500&' + qs;
  const d = await (await fetch('/analisis/oportunidades?' + base)).json();
  return d.data.map(f => f.Codigo_producto);
}, qs);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CANAL || 'msedge', headless: true });
  for (const [nom, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    const antes = await abrir(browser, ANTES, w, h);
    await antes.screenshot({ path: path.join(OUT, `antes-${nom}.png`) });
    const altoAntes = await antes.evaluate(() => document.documentElement.scrollHeight);
    await antes.setViewportSize({ width: w, height: altoAntes }); await antes.waitForTimeout(400);
    await antes.screenshot({ path: path.join(OUT, `antes-${nom}-completa.png`) }); await antes.context().close();

    const page = await abrir(browser, NUEVO, w, h);
    await filaAfter(page, `despues-${nom}`);
    const e = await estado(page);
    ok(nom + ': tres indicadores', e.indicadores.length === 3, e.indicadores);
    ok(nom + ': ventas y stock iguales a /analisis/resumen', num(e.indicadores[0]) === e.api.ventas && num(e.indicadores[1]) === e.api.stock, e.api);
    ok(nom + ': la tabla suma las ventas del indicador', e.api.sucVentas === e.api.ventas, [e.api.sucVentas, e.api.ventas]);
    const filas = await page.locator('.cds-dash-tabla tbody th').allInnerTexts(); ok(nom + ': cinco sucursales activas, con su nombre oficial', filas.join('|') === '01 Paseo|05 Wave|10 Perito Moreno|12 Centenario|14 Roca', filas);
    const geo = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(), t = document.querySelector('.cds-dash-tabla'), panel = t.parentElement;
      return { alto: innerHeight, suc: r('.cds-dash-sucursales').bottom, acc: r('.cds-dash-acciones').bottom, accTop: r('.cds-dash-acciones').top, sucTop: r('.cds-dash-sucursales').top, franja: r('.cds-dash-franja').bottom,
        sucX: r('.cds-dash-sucursales').left, accX: r('.cds-dash-acciones').left, desborde: document.documentElement.scrollWidth - innerWidth, tabla: t.scrollWidth - panel.clientWidth, barra: getComputedStyle(document.getElementById('rtBar')).display };
    });
    ok(nom + ': sin desplazamiento horizontal', geo.desborde <= 0 && geo.tabla <= 0, geo);
    ok(nom + ': barra de fechas plegada', geo.barra === 'none');
    if (w >= 900) {
      ok(nom + ': sucursales y acciones lado a lado', geo.sucX < geo.accX && Math.abs(geo.sucTop - geo.accTop) < 2, geo);
      ok(nom + ': todo entra en la primera pantalla', geo.suc <= geo.alto && geo.acc <= geo.alto, [geo.suc, geo.acc, geo.alto]);
    } else ok(nom + ': orden indicadores, acciones, sucursales', geo.franja <= geo.accTop && geo.acc <= geo.sucTop, geo);

    // Duplicados: el total es la union de las acciones de prioridad alta.
    const total = num(e.indicadores[2]);
    const listas = [await codigos(page, 'estado=reponer_desde_deposito,reposicion_urgente,reposicion_proxima,reposicion_a_evaluar&prioridad=alta'), await codigos(page, 'estado=posible_rotacion&prioridad=alta'), await codigos(page, 'estado=revisar_devoluciones&prioridad=alta')];
    const union = new Set(listas.flat()), suma = listas.reduce((a, l) => a + l.length, 0);
    ok(nom + ': total de alta prioridad = productos unicos de las acciones', total === union.size, { total, union: union.size, suma });
    ok(nom + ': cada accion muestra su propia cantidad', num(e.acciones.reposicion) === listas[0].length && num(e.acciones.rotaciones) === listas[1].length && num(e.acciones.revisar_datos) === listas[2].length, e.acciones);
    ok(nom + ': con repetidos se avisa que el total no los duplica', (suma > total) === (await page.locator('.cds-dash-nota').count() > 0), { suma, total });
    ok(nom + ': el Dashboard no consulta Insumos', !page.pedidos.some(u => u.includes('/analisis/insumos')));

    // Accesos: la lista de Oportunidades trae la misma cantidad que se mostro.
    const accesos = { todas: total, reposicion: num(e.acciones.reposicion), rotaciones: num(e.acciones.rotaciones), revisar_datos: num(e.acciones.revisar_datos), estancados: num(e.acciones.estancados) };
    for (const [id, esperado] of Object.entries(accesos)) {
      await page.evaluate(() => { document.querySelector('#rtTabs .tab[data-view="dashboard"]').click(); }); await listo(page);
      await page.locator(`.cds-dash [data-accion="${id}"]`).click(); await listo(page);
      const o = await page.evaluate(() => ({ vista: RT_VIEW, grupo: RT_OPORTUNIDADES_GRUPO, prioridad: RT_OPORTUNIDADES_PRIORIDAD, filtro: RT_FILTRO, total: RT_OPORTUNIDADES && RT_OPORTUNIDADES.paginacion.total }));
      ok(`${nom}: acceso ${id} abre Oportunidades con ${esperado}`, o.vista === 'oportunidades' && o.total === esperado && o.grupo === (id === 'todas' ? 'todas' : id) && o.prioridad === (id === 'estancados' ? null : 'alta') && !o.filtro, o);
    }

    // Cambio de periodo desde el selector.
    await page.evaluate(() => { document.querySelector('#rtTabs .tab[data-view="dashboard"]').click(); }); await listo(page);
    await page.locator('#cdsDashPeriodo').click();
    ok(nom + ': el selector de fechas se abre', await page.locator('#rtDesde').isVisible());
    await page.screenshot({ path: path.join(OUT, `despues-${nom}-selector.png`) });
    const nuevaDesde = await page.evaluate(() => new Date(Date.parse(RT_HASTA + 'T00:00:00Z') - 29 * 86400000).toISOString().slice(0, 10));
    await page.locator('#rtDesde').fill(nuevaDesde); await page.locator('#rtDesde').dispatchEvent('change'); await listo(page); await listo(page);
    const e2 = await estado(page);
    ok(nom + ': cambiar el periodo actualiza fechas, ventas y totales', e2.desde === nuevaDesde && e2.periodo !== e.periodo && num(e2.indicadores[0]) === e2.api.ventas && e2.api.ventas < e.api.ventas, { antes: e.indicadores, despues: e2.indicadores });
    const alta2 = await codigos(page, 'prioridad=alta');
    ok(nom + ': prioridad alta recalculada para el periodo', num(e2.indicadores[2]) === alta2.length, [e2.indicadores[2], alta2.length]);

    await page.locator('.cds-dash-inventario summary').click();
    const inv = await page.locator('.cds-dash-inventario').innerText();
    ok(nom + ': inventario con deposito, fallados y variantes, sin insumos', /Depósito/.test(inv) && /Fallados/.test(inv) && /Variantes/.test(inv) && !/insumo/i.test(await page.locator('.cds-dash').innerText()));
    await page.screenshot({ path: path.join(OUT, `despues-${nom}-inventario.png`), fullPage: true });
    ok(nom + ': sin errores de JavaScript', page.errores.length === 0, page.errores);
    await page.context().close();
  }

  // Casos borde.
  const chica = await abrir(browser, NUEVO, 1366, 768);
  const fin = await chica.evaluate(() => Math.max(document.querySelector('.cds-dash-sucursales').getBoundingClientRect().bottom, document.querySelector('.cds-dash-acciones').getBoundingClientRect().bottom));
  ok('1366x768: sucursales y acciones en la primera pantalla', fin <= 768, fin); await chica.context().close();

  const parcial = await abrir(browser, NUEVO, 1440, 900, { sucursales: ['0001', '0005'] });
  const aviso = await parcial.locator('.cds-dash-aviso').allInnerTexts();
  ok('seleccion parcial: aviso visible y dos filas', aviso.some(t => /Sin considerar/.test(t)) && await parcial.locator('.cds-dash-tabla tbody tr').count() === 2, aviso);
  await parcial.screenshot({ path: path.join(OUT, 'despues-1440-aviso-sucursales.png') }); await parcial.context().close();

  const falla = await abrir(browser, NUEVO, 390, 844);
  await falla.route('**/analisis/oportunidades**', r => r.abort()); await falla.evaluate(() => rtCargarResumen()); await listo(falla);
  const t = await falla.locator('.cds-dash').innerText();
  ok('si fallan las prioridades: no inventa un cero y ofrece reintentar', /no se pudo calcular/.test(t) && /Reintentar/.test(t) && (await falla.locator('.cds-dash-ind-v').nth(2).innerText()) === '—');
  await falla.unroute('**/analisis/oportunidades**'); await falla.getByRole('button', { name: 'Reintentar' }).click(); await listo(falla);
  ok('reintentar recupera las prioridades', /^\d/.test(await falla.locator('.cds-dash-ind-v').nth(2).innerText())); await falla.context().close();

  const clasico = await abrir(browser, NUEVO, 1440, 900, { bandera: false });
  ok('sin la bandera: Dashboard clasico intacto', await clasico.locator('.rt-dash-kpis').count() === 1 && await clasico.locator('.cds-dash').count() === 0); await clasico.context().close();

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'validacion.json'), JSON.stringify(res, null, 1));
  console.log(`\n${res.filter(r => r.ok).length}/${res.length} comprobaciones OK`);
  process.exit(res.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
