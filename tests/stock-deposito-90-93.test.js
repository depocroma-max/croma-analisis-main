'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const fuente = html.match(/function rtStockDeposito90\(f\) \{[\s\S]*?\r?\n\}/)[0];
const dep90 = new Function(fuente + '; return rtStockDeposito90;')();

test('Stock Depo es solo el 90: el combinado 90 + 93 menos Fallas', () => {
  assert.equal(dep90({ Stock_ctro_0000: 1, Stock_fallados: 1 }), 0, '09775 037 02: 1 en Fallas, 0 en deposito');
  assert.equal(dep90({ Stock_ctro_0000: 10, Stock_fallados: 2 }), 8);
  assert.equal(dep90({ Stock_ctro_0000: 4 }), 4);
  assert.equal(dep90({ Stock_ctro_0000: 0, Stock_fallados: 2 }), 0);
  assert.equal(dep90({}), 0);
});
test('ninguna columna muestra Stock_ctro_0000 sin restar Fallas', () => {
  assert.doesNotMatch(html, /nf\.format\(f\.Stock_ctro_0000|a \+ \(f\.Stock_ctro_0000/);
  assert.match(html, /stock_deposito: rtStockDeposito90/);
});
