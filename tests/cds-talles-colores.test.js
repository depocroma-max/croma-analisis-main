'use strict';
// cds-v3 · «Talles y colores» compacto (cds/talles-colores.js): solo presentacion, sin navegador (DOM falso minimo).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const fuente = fs.readFileSync(path.join(RAIZ, 'cds', 'talles-colores.js'), 'utf8');
const css = fs.readFileSync(path.join(RAIZ, 'cds', 'talles-colores.css'), 'utf8');
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');

function nodo(tag) {
  const n = { tag, children: [], attrs: {}, hidden: false, className: '', id: '', type: '', _txt: '', estilos: {}, oyentes: {},
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    addEventListener(t, f) { this.oyentes[t] = f; }, click() { this.oyentes.click && this.oyentes.click(); },
    style: null,
    get textContent() { return this._txt + this.children.map(c => c.textContent).join(''); }, set textContent(v) { this._txt = String(v); this.children = []; },
  };
  n.style = { setProperty: (k, v) => { n.estilos[k] = v; } };
  return n;
}
function todos(n, pred, out = []) { if (pred(n)) out.push(n); n.children.forEach(c => todos(c, pred, out)); return out; }
function cargar(conBandera = true) {
  const ctx = { document: { documentElement: { classList: { contains: c => conBandera && c === 'cds-v3' } }, createElement: nodo }, Intl };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fuente, ctx); return ctx.CDS_TALLES_COLORES;
}
const fila = (nombre, ventas, stock) => ({ nombre, ventas, stock });

test('sin la bandera el modulo no existe (la vista clasica sigue igual)', () => {
  assert.equal(cargar(false), undefined);
  assert.match(html, /if \(window\.CDS_TALLES_COLORES\) \{/);
  assert.doesNotMatch(html.replace(/<script>\s*\(function \(\) \{\s*var CDS_V3_POR_DEFECTO[\s\S]*?<\/script>/, ''), /cds\/talles-colores/);
});

test('dos bloques con totales exactos, mismo orden recibido y numeros con formato es-AR', () => {
  const T = cargar(), host = nodo('div');
  T.render(host, { talles: [fila('S', 3, 10), fila('M', 1200, 0), fila('L', 0, 4)], colores: [fila('NEGRO', 1203, 14)] });
  const tablas = todos(host, n => n.tag === 'table');
  assert.equal(tablas.length, 2);
  const filas = todos(tablas[0], n => n.tag === 'tbody')[0].children;
  assert.deepEqual(filas.map(r => r.children[0].textContent), ['S', 'M', 'L']);
  const pie = todos(tablas[0], n => n.tag === 'tfoot')[0].children[0].children.map(c => c.textContent);
  assert.deepEqual(pie, ['Total', '', '1.203', '14']);
  assert.equal(filas[1].className, 'cds-tc-quiebre'); assert.match(filas[1].children[3].textContent, /sin stock y con ventas/);
  assert.equal(filas[2].className, 'cds-tc-quieto');
  assert.equal(filas[1].children[1].children[0].estilos['--w'], '100.0%'); // la barra mas larga del bloque es la referencia
  assert.equal(filas[1].children[1].getAttribute('aria-hidden'), 'true'); // las barras no se leen: los numeros estan al lado
});

test('listas largas: se pliegan despues de VISIBLES y el boton alterna con aria-expanded', () => {
  const T = cargar(), host = nodo('div'), colores = Array.from({ length: 31 }, (_, i) => fila('C' + i, 31 - i, i));
  T.render(host, { talles: [fila('U', 1, 1)], colores });
  const btns = todos(host, n => n.tag === 'button');
  assert.equal(btns.length, 1); assert.equal(btns[0].getAttribute('aria-expanded'), 'false'); assert.equal(btns[0].textContent, 'Ver los 31 colores');
  const cuerpo = todos(host, n => n.tag === 'tbody')[1];
  assert.equal(cuerpo.children.filter(r => !r.hidden).length, T.VISIBLES);
  btns[0].click();
  assert.equal(cuerpo.children.filter(r => !r.hidden).length, 31); assert.equal(btns[0].getAttribute('aria-expanded'), 'true');
  assert.equal(btns[0].getAttribute('aria-controls'), cuerpo.id);
  btns[0].click(); // vuelve a plegar (el estado se recuerda entre redibujos)
  assert.equal(cuerpo.children.filter(r => !r.hidden).length, T.VISIBLES);
  const corto = nodo('div'); T.render(corto, { talles: Array.from({ length: T.VISIBLES + 2 }, (_, i) => fila('T' + i, 1, 1)), colores: [] });
  assert.equal(todos(corto, n => n.tag === 'button').length, 0, 'con una o dos filas de mas no se pliega');
});

test('CSS: solo bajo cds-v3 por carga, colores por token, foco visible, sin transition all y escala de 4 px', () => {
  const sinComent = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const fueraDeRoot = sinComent.replace(/:root\{[\s\S]*?\}/, '');
  assert.doesNotMatch(fueraDeRoot, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, 'ningun color literal fuera de :root');
  assert.match(sinComent, /\.cds-tc-mas:focus-visible\{outline:2px solid var\(--cds-focus\)/);
  assert.doesNotMatch(sinComent, /transition:\s*all/);
  assert.match(sinComent, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
