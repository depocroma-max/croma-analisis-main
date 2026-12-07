'use strict';
// ORDEN DE TALLES de menor a mayor, con la misma escala que la web (croma-shop: apps/storefront/app/_design/product/talle.ts).
// Solo ORDENA: el codigo de talle se muestra, filtra y envia tal cual viene de Sysneo.
// Escala unica: numericos y calzado (en EUR) < letras < gorras New Era < talle unico < desconocidos.
(function (raiz) {
  // Calzado adulto en codigo Croma de 3 digitos: '085' = US 8.5, '105' = US 10.5, y '010'…'015' = US 10…15 (por eso no sirve ordenar por numero).
  var US_EUR = { 4: 36, 4.5: 36.5, 5: 37, 5.5: 37.5, 6: 38, 6.5: 38.5, 7: 39, 7.5: 40, 8: 40.5, 8.5: 41, 9: 42, 9.5: 42.5, 10: 43, 10.5: 44, 11: 44.5, 11.5: 45, 12: 45.5, 12.5: 46, 13: 47, 13.5: 47.5, 14: 48, 14.5: 48.5, 15: 49 };
  var LETRAS = { XXS: 510, XSS: 510, '2XS': 510, XS: 520, S: 530, SM: 535, 'S/M': 535, M: 540, ML: 545, 'M/L': 545, L: 550, LXL: 555, 'L/XL': 555, XL: 560, XXL: 570, '2XL': 570, XXXL: 580, '3XL': 580, XXXXL: 590, '4XL': 590, '5XL': 595 };
  var UNICO = ['99', 'TU', 'TUN', 'U', 'UN', 'UNI', 'UNICO', 'UNICA', 'TALLE UNICO', '1SZ'];
  var NEW_ERA = { 678: 6.875, 718: 7.125, 714: 7.25, 738: 7.375, 712: 7.5, 758: 7.625, 734: 7.75, 778: 7.875 };
  var CROCS = { C2: 18.1, C3: 18.6, C4: 19.5, C5: 20.5, C6: 22.5, C7: 23.5, C8: 24.5, C9: 25.5, C10: 27.5, C11: 28.5, C12: 29.5, C13: 30.5, J1: 32.5, J2: 33.5, J3: 34.5, J4: 36.5, J5: 37.5, J6: 38.5 };

  function orden(talle) {
    var t = String(talle == null ? '' : talle).trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    if (UNICO.indexOf(t) >= 0) return 999;
    if (LETRAS.hasOwnProperty(t)) return LETRAS[t];
    if (CROCS.hasOwnProperty(t)) return CROCS[t];
    if (NEW_ERA.hasOwnProperty(t)) return 600 + (NEW_ERA[t] - 6) * 10;
    if (/^\d{3}$/.test(t)) {
      var n = Number(t), us = n >= 10 && n <= 15 ? n : n / 10;
      return US_EUR.hasOwnProperty(us) ? US_EUR[us] : n;
    }
    if (/^\d{1,2}(\.\d+)?$/.test(t)) return Number(t);
    var rango = /^(\d{1,2})\/(\d{1,3})$/.exec(t); // '2/3' no es una division
    if (rango) return Number(rango[1]) + Number(rango[2]) / 1000;
    return 9999;
  }

  function comparar(a, b) {
    var x = String(a == null ? '' : a), y = String(b == null ? '' : b);
    return orden(x) - orden(y) || x.localeCompare(y, 'es') || (x < y ? -1 : x > y ? 1 : 0);
  }

  var api = { orden: orden, comparar: comparar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.CromaTalles = api;
})(typeof window !== 'undefined' ? window : this);
