'use strict';
// Respuesta SIMULADA de la consulta SQL de GET /analisis/resumen (el router real de croma-api arma el JSON). Datos de prueba derivados
// del universo sintetico: ventas proporcionales a los dias pedidos y un "año anterior" distinto, para que cambiar el periodo se note.
const FACTOR_ANTERIOR = { '0001': 1.054, '0005': 0.96, '0009': 1, '0010': 0.926, '0012': 0.894, '0014': 0.854 };

function consultarResumen(texto, inputs, productos, centros, excluidas) {
  const dia = v => new Date(v).getTime();
  const dias = Math.round((dia(inputs.hasta) - dia(inputs.desde)) / 86400000) + 1;
  const anterior = new Date(inputs.hasta).getUTCFullYear() < new Date().getUTCFullYear();
  const escala = dias / 91;
  const s = {};
  let ventas = 0, stockSuc = 0, deposito = 0, fallados = 0;
  centros.forEach(c => {
    const fuera = excluidas.includes(c);
    const v = fuera ? 0 : Math.round(productos.reduce((a, p) => a + (p.por_sucursal[c] ? p.por_sucursal[c].ventas : 0), 0) * escala * (anterior ? FACTOR_ANTERIOR[c] : 1));
    const k = fuera ? 0 : productos.reduce((a, p) => a + (p.por_sucursal[c] ? p.por_sucursal[c].stock : 0), 0);
    s['ventas_' + c] = v; s['stock_' + c] = k; ventas += v; stockSuc += k;
  });
  productos.forEach(p => { deposito += p.Stock_deposito || 0; fallados += p.Stock_fallados || 0; });
  const global = { productos_base: productos.length, variantes: productos.length * 4, variantes_con_stock: productos.length * 3, variantes_sin_ventas: productos.length,
    ventas_total: ventas, stock_total: stockSuc + deposito + fallados, stock_ctro_0000: deposito + fallados, stock_dep93: fallados };
  return [[{ stock_insumos: 120 }], [global], [s], [], [], [], []];
}
module.exports = { consultarResumen };
