'use strict';
// CROMA DESIGN SYSTEM 2.0 · «Productos» compacto. Solo con la bandera cds-v3 (se carga desde el bloque de index.html).
// index.html sigue calculando todo (mismos KPIs, grupos, orden, busqueda y paginacion); este modulo solo cambia la presentacion:
// indicadores en una franja baja en vez de cuatro tarjetas, y una celda con barra doble ventas/stock por producto (misma escala
// para todos los productos del filtro, asi una pagina se compara con otra). Sin la bandera, window.CDS_PRODUCTOS no existe.
(function () {
  if (!document.documentElement.classList.contains('cds-v3')) return;
  var nf = new Intl.NumberFormat('es-AR');
  function el(tag, cls, texto) { var e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  function pct(v, max) { return max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0; }

  // v: { productos, variantes, ventas, stock }
  function kpis(host, v) {
    var franja = el('div', 'cds-pr-franja'); franja.setAttribute('role', 'group'); franja.setAttribute('aria-label', 'Resumen del filtro');
    [['Productos', v.productos, 'base encontrados'], ['Variantes', v.variantes, 'talle y color'], ['Ventas del período', v.ventas, 'unidades'], ['Stock actual', v.stock, 'unidades, con depósito y fallados']]
      .forEach(function (k) {
        var d = el('div', 'cds-pr-ind');
        d.appendChild(el('span', 'cds-pr-ind-t', k[0]));
        d.appendChild(el('span', 'cds-pr-ind-v', nf.format(k[1])));
        d.appendChild(el('span', 'cds-pr-ind-p', k[2]));
        franja.appendChild(d);
      });
    host.appendChild(franja);
  }

  function maximo(grupos) { var m = 0; grupos.forEach(function (g) { m = Math.max(m, g.ventas || 0, g.stock || 0); }); return m; }

  // Celda de la tabla: la barra es decorativa (los numeros estan en las columnas Ventas y Stock)
  function celdaBarra(g, max) {
    var td = el('td', 'cds-pr-barra'); td.setAttribute('aria-hidden', 'true');
    var bv = el('span', 'cds-tc-b cds-tc-b-v'); bv.style.setProperty('--w', pct(g.ventas || 0, max).toFixed(1) + '%');
    var bs = el('span', 'cds-tc-b cds-tc-b-s'); bs.style.setProperty('--w', pct(g.stock || 0, max).toFixed(1) + '%');
    td.appendChild(bv); td.appendChild(bs);
    return td;
  }
  function thBarra() {
    var th = el('th', 'cds-pr-barra'); th.setAttribute('aria-hidden', 'true');
    th.appendChild(el('span', 'cds-pr-ley cds-pr-ley-v', 'Ventas')); th.appendChild(el('span', 'cds-pr-ley cds-pr-ley-s', 'Stock'));
    return th;
  }
  // con ventas y sin stock: se marca el numero de stock (el motivo, en texto para lectores)
  function marcarQuiebre(tdStock, g) {
    if ((g.stock || 0) <= 0 && (g.ventas || 0) > 0) { tdStock.classList.add('cds-pr-quiebre'); tdStock.appendChild(el('span', 'cds-tc-oculto', ' (sin stock y con ventas)')); }
  }

  window.CDS_PRODUCTOS = { kpis: kpis, maximo: maximo, celdaBarra: celdaBarra, thBarra: thBarra, marcarQuiebre: marcarQuiebre };
})();
