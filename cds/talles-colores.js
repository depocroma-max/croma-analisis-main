'use strict';
// CROMA DESIGN SYSTEM 2.0 · «Talles y colores» compacto. Solo con la bandera cds-v3 (se carga desde el bloque de index.html).
// index.html sigue armando los datos (mismas sumas de Ventas_total y Stock_total por talle y por color, mismo orden); este modulo solo
// cambia la presentacion: los dos bloques lado a lado, filas compactas, una barra doble (ventas y stock en la misma escala del bloque),
// totales al pie y las listas largas plegadas. Sin la bandera, window.CDS_TALLES_COLORES no existe y la vista es la de siempre.
(function () {
  if (!document.documentElement.classList.contains('cds-v3')) return;
  var VISIBLES = 12; // filas que se muestran antes de «Ver todos»
  var abiertos = { talle: false, color: false }; // se conserva al redibujar la vista (p. ej. al terminar de cargar)
  var nf = new Intl.NumberFormat('es-AR');

  function el(tag, cls, texto) { var e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  function pct(v, max) { return max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0; }

  function bloque(id, titulo, cabecera, filas) {
    var sec = el('section', 'cds-tc-bloque'); sec.setAttribute('aria-labelledby', 'cds-tc-t-' + id);
    var head = el('div', 'cds-tc-head');
    var h = el('h4', 'cds-tc-titulo', titulo); h.id = 'cds-tc-t-' + id; head.appendChild(h);
    head.appendChild(el('span', 'cds-tc-cuenta', filas.length === 1 ? '1 ' + cabecera.toLowerCase() : filas.length + ' ' + (id === 'talle' ? 'talles' : 'colores')));
    sec.appendChild(head);

    var max = 0, totV = 0, totS = 0;
    filas.forEach(function (f) { max = Math.max(max, f.ventas, f.stock); totV += f.ventas; totS += f.stock; });

    var tabla = el('table', 'cds-tc-tabla');
    var cap = el('caption', 'cds-tc-oculto', titulo + ': ventas y stock del período'); tabla.appendChild(cap);
    var thead = el('thead'), trh = el('tr');
    trh.appendChild(el('th', 'cds-tc-nombre', cabecera));
    var thB = el('th', 'cds-tc-barra'); thB.appendChild(el('span', 'cds-tc-oculto', 'Comparación')); thB.setAttribute('aria-hidden', 'true'); trh.appendChild(thB);
    trh.appendChild(el('th', 'cds-tc-num', 'Ventas'));
    trh.appendChild(el('th', 'cds-tc-num', 'Stock'));
    thead.appendChild(trh); tabla.appendChild(thead);

    var tbody = el('tbody'), largo = filas.length > VISIBLES + 2; // con 1 o 2 filas de mas no vale la pena plegar
    var idBody = 'cds-tc-b-' + id; tbody.id = idBody;
    filas.forEach(function (f, i) {
      var tr = el('tr');
      if (largo && !abiertos[id] && i >= VISIBLES) tr.hidden = true;
      if (f.stock <= 0 && f.ventas > 0) tr.className = 'cds-tc-quiebre';
      else if (f.ventas <= 0 && f.stock > 0) tr.className = 'cds-tc-quieto';
      tr.appendChild(el('td', 'cds-tc-nombre', f.nombre));
      var tdB = el('td', 'cds-tc-barra'); tdB.setAttribute('aria-hidden', 'true');
      var bv = el('span', 'cds-tc-b cds-tc-b-v'); bv.style.setProperty('--w', pct(f.ventas, max).toFixed(1) + '%');
      var bs = el('span', 'cds-tc-b cds-tc-b-s'); bs.style.setProperty('--w', pct(f.stock, max).toFixed(1) + '%');
      tdB.appendChild(bv); tdB.appendChild(bs); tr.appendChild(tdB);
      tr.appendChild(el('td', 'cds-tc-num', nf.format(f.ventas)));
      var tdS = el('td', 'cds-tc-num', nf.format(f.stock));
      if (tr.className === 'cds-tc-quiebre') tdS.appendChild(el('span', 'cds-tc-oculto', ' (sin stock y con ventas)'));
      tr.appendChild(tdS);
      tbody.appendChild(tr);
    });
    tabla.appendChild(tbody);

    var tfoot = el('tfoot'), trf = el('tr');
    trf.appendChild(el('td', 'cds-tc-nombre', 'Total'));
    trf.appendChild(el('td', 'cds-tc-barra'));
    trf.appendChild(el('td', 'cds-tc-num', nf.format(totV)));
    trf.appendChild(el('td', 'cds-tc-num', nf.format(totS)));
    tfoot.appendChild(trf); tabla.appendChild(tfoot);

    var wrap = el('div', 'cds-tc-wrap'); wrap.appendChild(tabla); sec.appendChild(wrap);

    if (largo) {
      var btn = el('button', 'cds-tc-mas'); btn.type = 'button';
      btn.setAttribute('aria-controls', idBody);
      var pintar = function () {
        btn.setAttribute('aria-expanded', abiertos[id] ? 'true' : 'false');
        btn.textContent = abiertos[id] ? 'Mostrar menos' : 'Ver los ' + filas.length + ' ' + (id === 'talle' ? 'talles' : 'colores');
      };
      btn.addEventListener('click', function () {
        abiertos[id] = !abiertos[id];
        var trs = tbody.children;
        for (var i = VISIBLES; i < trs.length; i++) trs[i].hidden = !abiertos[id];
        pintar();
      });
      pintar(); sec.appendChild(btn);
    }
    return sec;
  }

  function render(host, datos) {
    var raiz = el('div', 'cds-tc');
    var ley = el('p', 'cds-tc-leyenda');
    ley.appendChild(el('span', 'cds-tc-ley cds-tc-ley-v', 'Ventas'));
    ley.appendChild(el('span', 'cds-tc-ley cds-tc-ley-s', 'Stock'));
    ley.appendChild(el('span', 'cds-tc-ley-nota', 'Barras en la misma escala dentro de cada bloque. En rojo, con ventas y sin stock.'));
    raiz.appendChild(ley);
    var grilla = el('div', 'cds-tc-grilla');
    grilla.appendChild(bloque('talle', 'Por talle', 'Talle', datos.talles));
    grilla.appendChild(bloque('color', 'Por color', 'Color', datos.colores));
    raiz.appendChild(grilla);
    host.appendChild(raiz);
  }

  window.CDS_TALLES_COLORES = { render: render, VISIBLES: VISIBLES };
})();
