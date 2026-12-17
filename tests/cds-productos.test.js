'use strict';
// cds-v3 · «Productos» compacto (cds/productos.js): solo presentacion, sin navegador (DOM falso minimo).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const fuente = fs.readFileSync(path.join(RAIZ, 'cds', 'productos.js'), 'utf8');
const css = fs.readFileSync(path.join(RAIZ, 'cds', 'productos.css'), 'utf8');
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');

function nodo(tag) {
  const n = { tag, children: [], attrs: {}, className: '', _txt: '', estilos: {}, clases: new Set(),
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    get textContent() { return this._txt + this.children.map(c => c.textContent).join(''); }, set textContent(v) { this._txt = String(v); this.children = []; },
  };
  n.style = { setProperty: (k, v) => { n.estilos[k] = v; } };
  n.classList = { add: c => n.clases.add(c) };
  return n;
}
function cargar(conBandera = true) {
  const ctx = { document: { documentElement: { classList: { contains: c => conBandera && c === 'cds-v3' } }, createElement: nodo }, Intl };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fuente, ctx); return ctx.CDS_PRODUCTOS;
}

test('sin la bandera el modulo no existe y la tabla clasica conserva sus 9 columnas', () => {
  assert.equal(cargar(false), undefined);
  assert.match(html, /const cdsP = window\.CDS_PRODUCTOS \|\| null;/);
  assert.match(html, /colspan: cdsP \? '10' : '9'/);
  assert.doesNotMatch(html.replace(/<script>\s*\(function \(\) \{\s*var CDS_V3_POR_DEFECTO[\s\S]*?<\/script>/, ''), /cds\/productos/);
});

test('franja de indicadores con los mismos cuatro valores, formato es-AR', () => {
  const P = cargar(), host = nodo('div');
  P.kpis(host, { productos: 12, variantes: 1168, ventas: 434, stock: 0 });
  const ind = host.children[0].children;
  assert.equal(ind.length, 4);
  assert.deepEqual(ind.map(d => d.children[1].textContent), ['12', '1.168', '434', '0']);
  assert.equal(host.children[0].getAttribute('role'), 'group');
});

test('barra: escala comun del filtro, decorativa, y quiebre marcado con texto para lectores', () => {
  const P = cargar(), grupos = [{ ventas: 10, stock: 40 }, { ventas: 5, stock: 0 }, { ventas: 0, stock: 3 }];
  const max = P.maximo(grupos); assert.equal(max, 40);
  const td = P.celdaBarra(grupos[0], max);
  assert.equal(td.getAttribute('aria-hidden'), 'true');
  assert.equal(td.children[0].estilos['--w'], '25.0%'); assert.equal(td.children[1].estilos['--w'], '100.0%');
  const s1 = nodo('td'); P.marcarQuiebre(s1, grupos[1]); assert.ok(s1.clases.has('cds-pr-quiebre')); assert.match(s1.textContent, /sin stock y con ventas/);
  const s2 = nodo('td'); P.marcarQuiebre(s2, grupos[2]); assert.equal(s2.clases.size, 0);
});

test('CSS: sin colores literales, sin transition all, franja de 4 que pasa a 2 en movil', () => {
  const c = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(c, /#[0-9a-fA-F]{3,8}\b|rgba?\(/); assert.doesNotMatch(c, /transition:\s*all/);
  assert.match(c, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/); assert.match(c, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
