'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { comparar } = require('../talles.js');

const ordena = lista => lista.slice().sort(comparar);

test('zapatillas: 010/011/012 (US 10-12) van despues de 095, con medios talles en su lugar', () => {
  const esperado = ['080', '090', '095', '010', '105', '011', '012', '135', '014'];
  assert.deepEqual(ordena(['010', '011', '012', '080', '090', '095', '105', '014', '135']), esperado);
});
test('ropa: letras de menor a mayor y talle unico al final', () => {
  assert.deepEqual(ordena(['XL', 'TU', 'S', '2XL', 'M', 'XS', 'L', 'XXXL']), ['XS', 'S', 'M', 'L', 'XL', '2XL', 'XXXL', 'TU']);
});
test('numericos, rangos, gorras New Era y Crocs C/J', () => {
  assert.deepEqual(ordena(['32', '28', '30']), ['28', '30', '32']);
  assert.deepEqual(ordena(['3/6', '2/3']), ['2/3', '3/6']);
  assert.deepEqual(ordena(['712', '714', '738', '718']), ['718', '714', '738', '712']);
  assert.deepEqual(ordena(['J1', 'C10', 'C4']), ['C4', 'C10', 'J1']);
});
