'use strict';
// cds-v3 · «Marcas» (cds/marcas.js): calculo de año anterior, dias de stock, peso en ventas/stock y atajos. Sin navegador.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const fuente = fs.readFileSync(path.join(RAIZ, 'cds', 'marcas.js'), 'utf8');
const css = fs.readFileSync(path.join(RAIZ, 'cds', 'marcas.css'), 'utf8');
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');

function cargar(conBandera = true) {
  const ctx = { document: { documentElement: { classList: { contains: c => conBandera && c === 'cds-v3' } }, createElement: () => ({}) }, Intl };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fuente, ctx); return ctx.CDS_MARCAS;
}
const m = (marca, ventas, stock, extra) => Object.assign({ marca, esSinMarca: false, ventas, stock, variantes: 1 }, extra);
const anterior = (lista, total) => ({ por_marca: lista.map(([marca, v]) => ({ marca, ventas_total: v })), totales: { Ventas_total: total } });

test('sin la bandera no existe; index.html lo usa solo si existe y no lo carga fuera del bloque', () => {
  assert.equal(cargar(false), undefined);
  assert.match(html, /if \(window\.CDS_MARCAS\) \{/);
  assert.doesNotMatch(html.replace(/<script>\s*\(function \(\) \{\s*var CDS_V3_POR_DEFECTO[\s\S]*?<\/script>/, ''), /cds\/marcas/);
});

test('año anterior: variacion, marca nueva, «Sin marca» por nombre vacio y sin dato si la lista anterior vino truncada', () => {
  const M = cargar();
  const datos = [m('VANS', 110, 50), m('NUEVA', 12, 5), m('Sin marca', 8, 0, { esSinMarca: true }), m('quiksilver', 50, 10)];
  const r = M.calcular({ datos, totales: { Ventas_total: 180, Stock_total: 65 }, anterior: anterior([['VANS', 100], ['', 10], ['QUIKSILVER', 80]], 190), anteriorEstado: 'ok', dias: 90 });
  const f = n => r.filas.find(x => x.marca === n);
  assert.equal(f('VANS').variacion.toFixed(2), '0.10'); assert.ok(f('VANS').crece);
  assert.equal(f('NUEVA').antEstado, 'nueva'); assert.ok(f('NUEVA').crece);
  assert.equal(f('Sin marca').ventasAnt, 10); // nombre vacio en la API
  assert.ok(f('quiksilver').cae); // coincide sin importar mayusculas
  assert.equal(r.resumen.variacion.toFixed(4), ((180 - 190) / 190).toFixed(4));
  const largo = Array.from({ length: 100 }, (_, i) => ['M' + i, 5]);
  const t = M.calcular({ datos: [m('OTRA', 30, 5)], totales: { Ventas_total: 30, Stock_total: 5 }, anterior: anterior(largo, 500), anteriorEstado: 'ok', dias: 30 });
  assert.equal(t.filas[0].antEstado, 'sindato'); assert.equal(t.filas[0].crece, false);
});

test('año anterior cargando o con error: sin variacion ni atajos de crecimiento', () => {
  const M = cargar();
  ['cargando', 'error'].forEach(e => {
    const r = M.calcular({ datos: [m('VANS', 110, 50)], totales: { Ventas_total: 110, Stock_total: 50 }, anterior: null, anteriorEstado: e, dias: 90 });
    assert.equal(r.filas[0].antEstado, e); assert.equal(r.filas[0].variacion, null); assert.equal(r.filas[0].crece, false); assert.equal(r.resumen.variacion, null);
  });
});

test('dias de stock, sobrestock, por quedarse cortas y peso en stock contra ventas', () => {
  const M = cargar();
  const datos = [m('LENTA', 30, 200), m('RAPIDA', 90, 10), m('QUIETA', 0, 40), m('SINSTOCK', 5, 0)];
  const r = M.calcular({ datos, totales: { Ventas_total: 125, Stock_total: 250 }, anterior: null, anteriorEstado: 'error', dias: 90 });
  const f = n => r.filas.find(x => x.marca === n);
  assert.equal(Math.round(f('LENTA').diasStock), 600); assert.ok(f('LENTA').sobrestock);
  assert.equal(Math.round(f('RAPIDA').diasStock), 10); assert.ok(f('RAPIDA').cortas);
  assert.equal(f('QUIETA').diasStock, null); assert.ok(f('QUIETA').sinVentasConStock); assert.ok(f('QUIETA').sobrestock);
  assert.equal(f('SINSTOCK').diasStock, 0); assert.equal(f('SINSTOCK').sobrestock, false);
  assert.equal(f('LENTA').pesoStock, 0.8); assert.ok(f('LENTA').desbalance); assert.equal(f('RAPIDA').desbalance, false);
  assert.equal(r.resumen.diasStock, 250 / (125 / 90)); assert.equal(r.resumen.marcasConVentas, 3);
});

test('CSS: sin colores literales fuera de :root, sin transition all y foco visible', () => {
  const c = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(c.replace(/:root\{[\s\S]*?\}/, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  assert.doesNotMatch(c, /transition:\s*all/);
  assert.match(c, /\.cds-mc-atajo:focus-visible[^{]*\{outline:2px solid var\(--cds-focus\)/);
});
