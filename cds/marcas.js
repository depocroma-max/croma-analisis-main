'use strict';
// CROMA DESIGN SYSTEM 2.0 · «Marcas» con cds-v3 (se carga desde el bloque de index.html; sin la bandera no existe y la vista es la de siempre).
// Reemplaza las tarjetas, el grafico de barras, la dona y los «insights» por: una franja de indicadores, atajos (Crecen, Caen, Sobrestock,
// Por quedarse cortas) y UNA tabla con tres datos nuevos, todos calculados en el navegador con lo que la app ya pide (sin consultas nuevas):
//   1. Ventas contra el mismo periodo del año anterior (por_marca de RT_RESUMEN_ANTERIOR; el stock del año pasado no existe, solo ventas).
//   2. Dias de stock: stock actual / venta diaria del periodo.
//   3. Peso en ventas y peso en stock: % de las ventas totales y % del stock total que representa la marca.
// La API devuelve como maximo 100 marcas por periodo: si una marca no aparece en una lista truncada, su dato es «sin dato», no 0.
(function () {
  if (!document.documentElement.classList.contains('cds-v3')) return;
  var nf = new Intl.NumberFormat('es-AR');
  var U = { // umbrales de los atajos (visibles en la nota de cada atajo)
    variacion: 0.10, ventasMinVariacion: 10,   // crecen/caen: ±10 % con al menos 10 unidades en alguno de los dos periodos
    sobrestockDias: 180, sobrestockStockMin: 20, // sobrestock: 180 dias o mas (o sin ventas) con al menos 20 unidades
    cortasDias: 30, cortasVentasMin: 10,         // por quedarse cortas: menos de 30 dias con al menos 10 ventas
    pesoDesbalance: 2,                           // peso en stock al menos el doble que en ventas (se marca)
  };
  var VISIBLES = 25;
  var estado = { orden: { campo: 'ventas', dir: -1 }, atajo: 'todas', busqueda: '', mostrar: VISIBLES };

  function el(tag, cls, texto) { var e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  function pctTxt(v, dec) { return (v * 100).toFixed(dec == null ? 1 : dec).replace('.', ',') + ' %'; }
  function signo(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + pctTxt(Math.abs(v), 0); }
  function clave(nombre) { return String(nombre || '').trim().toUpperCase(); }

  // ---------- calculo puro (probado en tests/cds-marcas.test.js) ----------
  // ctx: { datos: rtMarcasDatos(), totales, anterior: {por_marca, totales} | null, anteriorEstado: 'ok'|'cargando'|'error', dias }
  function calcular(ctx) {
    var dias = Math.max(1, ctx.dias || 1);
    var totalStock = (ctx.totales && ctx.totales.Stock_total) || 0, totalVentas = (ctx.totales && ctx.totales.Ventas_total) || 0;
    var ant = null, antTruncado = false;
    if (ctx.anteriorEstado === 'ok' && ctx.anterior && ctx.anterior.por_marca) {
      ant = new Map(); antTruncado = ctx.anterior.por_marca.length >= 100;
      ctx.anterior.por_marca.forEach(function (m) { ant.set(clave(m.marca), m.ventas_total || 0); });
    }
    var filas = ctx.datos.map(function (m) {
      var f = { marca: m.marca, esSinMarca: m.esSinMarca, ventas: m.ventas, stock: m.stock, variantes: m.variantes, ref: m };
      f.pesoVentas = totalVentas > 0 ? m.ventas / totalVentas : null;
      f.pesoStock = totalStock > 0 ? m.stock / totalStock : null;
      f.desbalance = f.pesoStock != null && f.pesoStock >= 0.01 && (f.pesoVentas == null || f.pesoStock >= U.pesoDesbalance * f.pesoVentas);
      // dias de stock: null = sin ventas en el periodo (no se puede estimar); 0 = sin stock
      var diaria = m.ventas / dias;
      f.diasStock = m.stock <= 0 ? 0 : (diaria > 0 ? m.stock / diaria : null);
      f.sinVentasConStock = m.stock > 0 && m.ventas <= 0;
      // contra el año anterior
      if (!ant) { f.antEstado = ctx.anteriorEstado === 'ok' ? 'sindato' : ctx.anteriorEstado; f.ventasAnt = null; f.variacion = null; }
      else {
        var k = m.esSinMarca ? '' : clave(m.marca);
        if (ant.has(k)) f.ventasAnt = ant.get(k); else f.ventasAnt = antTruncado ? null : 0;
        if (f.ventasAnt == null) { f.antEstado = 'sindato'; f.variacion = null; }
        else if (f.ventasAnt <= 0) { f.antEstado = m.ventas > 0 ? 'nueva' : 'ok'; f.variacion = null; }
        else { f.antEstado = 'ok'; f.variacion = (m.ventas - f.ventasAnt) / f.ventasAnt; }
      }
      var baseVar = Math.max(m.ventas, f.ventasAnt || 0) >= U.ventasMinVariacion;
      f.crece = baseVar && ((f.variacion != null && f.variacion >= U.variacion) || f.antEstado === 'nueva');
      f.cae = baseVar && f.variacion != null && f.variacion <= -U.variacion;
      f.sobrestock = m.stock >= U.sobrestockStockMin && (f.diasStock == null || f.diasStock >= U.sobrestockDias);
      f.cortas = m.ventas >= U.cortasVentasMin && f.diasStock != null && f.diasStock < U.cortasDias;
      return f;
    });
    var ventasAnt = ctx.anteriorEstado === 'ok' && ctx.anterior && ctx.anterior.totales ? ctx.anterior.totales.Ventas_total : null;
    return {
      filas: filas,
      resumen: {
        ventas: totalVentas, stock: totalStock,
        variacion: ventasAnt > 0 ? (totalVentas - ventasAnt) / ventasAnt : null,
        marcasConVentas: filas.filter(function (f) { return f.ventas > 0; }).length,
        diasStock: totalVentas > 0 ? totalStock / (totalVentas / dias) : null,
      },
    };
  }

  var ATAJOS = [
    ['todas', 'Todas', null, function () { return true; }],
    ['crecen', 'Crecen', '+10 % o más contra el año anterior', function (f) { return f.crece; }],
    ['caen', 'Caen', '−10 % o más contra el año anterior', function (f) { return f.cae; }],
    ['sobrestock', 'Sobrestock', '180 días de stock o más, o sin ventas', function (f) { return f.sobrestock; }],
    ['cortas', 'Por quedarse cortas', 'menos de 30 días de stock', function (f) { return f.cortas; }],
  ];
  var COLS = [ // [campo, rotulo, numerica, titulo]
    ['marca', 'Marca', false],
    ['ventas', 'Ventas', true],
    ['variacion', 'vs. año anterior', true, 'Ventas contra el mismo período del año anterior'],
    ['stock', 'Stock', true],
    ['diasStock', 'Días de stock', true, 'Stock actual dividido la venta diaria del período'],
    ['pesoVentas', '% ventas', true, 'Parte de las ventas totales del período'],
    ['pesoStock', '% stock', true, 'Parte del stock total actual'],
  ];

  function ordenar(filas) {
    var c = estado.orden.campo, d = estado.orden.dir;
    return filas.slice().sort(function (a, b) {
      var x = a[c], y = b[c];
      if (c === 'diasStock') { x = a.sinVentasConStock ? Infinity : x; y = b.sinVentasConStock ? Infinity : y; }
      if (c === 'variacion') { x = a.antEstado === 'nueva' ? Infinity : x; y = b.antEstado === 'nueva' ? Infinity : y; }
      if (x == null && y == null) return a.marca.localeCompare(b.marca, 'es');
      if (x == null) return 1; if (y == null) return -1;
      var r = typeof x === 'string' ? d * x.localeCompare(y, 'es') : d * (x - y);
      return r || a.marca.localeCompare(b.marca, 'es');
    });
  }

  function textoVariacion(f) {
    if (f.antEstado === 'cargando') return ['…', 'cds-mc-muted', 'Cargando el año anterior'];
    if (f.antEstado === 'error') return ['—', 'cds-mc-muted', 'No se pudo cargar el año anterior'];
    if (f.antEstado === 'sindato') return ['—', 'cds-mc-muted', 'Sin dato del año anterior (la lista llega hasta 100 marcas)'];
    if (f.antEstado === 'nueva') return ['Nueva', 'cds-mc-sube', 'Sin ventas en el mismo período del año anterior'];
    if (f.variacion == null) return ['—', 'cds-mc-muted', 'Sin ventas en ninguno de los dos períodos'];
    return [signo(f.variacion), f.variacion >= U.variacion ? 'cds-mc-sube' : (f.variacion <= -U.variacion ? 'cds-mc-baja' : ''), nf.format(f.ventasAnt) + ' unidades el año anterior'];
  }
  function textoDias(f) {
    if (f.sinVentasConStock) return ['Sin ventas', 'cds-mc-alerta'];
    if (f.diasStock == null) return ['—', 'cds-mc-muted'];
    var txt = f.diasStock >= 999 ? '999+' : nf.format(Math.round(f.diasStock));
    return [txt, f.sobrestock ? 'cds-mc-alerta' : (f.cortas ? 'cds-mc-baja' : '')];
  }

  function franja(r, anteriorEstado) {
    var fr = el('div', 'cds-pr-franja cds-mc-franja'); fr.setAttribute('role', 'group'); fr.setAttribute('aria-label', 'Resumen de marcas');
    function ind(t, v, p, cls) { var d = el('div', 'cds-pr-ind'); d.appendChild(el('span', 'cds-pr-ind-t', t)); d.appendChild(el('span', 'cds-pr-ind-v', v)); var pp = el('span', 'cds-pr-ind-p ' + (cls || ''), p); d.appendChild(pp); fr.appendChild(d); }
    var pVar = anteriorEstado === 'cargando' ? 'comparando con el año anterior…' : (r.variacion == null ? 'sin comparación con el año anterior' : signo(r.variacion) + ' contra el año anterior');
    ind('Ventas del período', nf.format(r.ventas), pVar, r.variacion == null ? '' : (r.variacion >= 0 ? 'cds-mc-sube' : 'cds-mc-baja'));
    ind('Stock actual', nf.format(r.stock), 'unidades, con depósito');
    ind('Marcas con ventas', nf.format(r.marcasConVentas), 'en el período');
    ind('Días de stock', r.diasStock == null ? '—' : nf.format(Math.round(r.diasStock)), 'al ritmo de venta del período');
    return fr;
  }

  function render(host, ctx) {
    var calc = calcular(ctx), raiz = el('div', 'cds-mc');
    raiz.appendChild(franja(calc.resumen, ctx.anteriorEstado));
    if (ctx.truncado) raiz.appendChild(el('p', 'cds-mc-nota', 'Se muestran las 100 marcas con más ventas del período (tope de la API).'));

    // atajos
    var barra = el('div', 'cds-mc-atajos'); barra.setAttribute('role', 'group'); barra.setAttribute('aria-label', 'Mostrar marcas');
    ATAJOS.forEach(function (a) {
      var n = calc.filas.filter(a[3]).length;
      var b = el('button', 'cds-mc-atajo'); b.type = 'button';
      b.setAttribute('aria-pressed', estado.atajo === a[0] ? 'true' : 'false');
      if (a[2]) b.title = a[2];
      b.appendChild(el('span', null, a[1])); b.appendChild(el('span', 'cds-mc-atajo-n', nf.format(n)));
      var sinAnt = (a[0] === 'crecen' || a[0] === 'caen') && ctx.anteriorEstado !== 'ok';
      if (sinAnt) { b.disabled = true; b.title = ctx.anteriorEstado === 'cargando' ? 'Cargando el año anterior' : 'Sin datos del año anterior'; }
      b.addEventListener('click', function () { estado.atajo = a[0]; estado.mostrar = VISIBLES; pintarLista(); pintarAtajos(); });
      barra.appendChild(b);
    });
    function pintarAtajos() { [].forEach.call(barra.children, function (b, i) { b.setAttribute('aria-pressed', ATAJOS[i][0] === estado.atajo ? 'true' : 'false'); }); }
    raiz.appendChild(barra);
    var notaAtajo = el('p', 'cds-mc-nota'); raiz.appendChild(notaAtajo);

    // buscador y contador
    var tool = el('div', 'cds-mc-tool');
    var lbl = el('label', 'cds-tc-oculto', 'Buscar marca'); lbl.setAttribute('for', 'cdsMcBuscar'); tool.appendChild(lbl);
    var inp = el('input', 'cds-mc-buscar'); inp.type = 'search'; inp.id = 'cdsMcBuscar'; inp.placeholder = 'Buscar marca…'; inp.value = estado.busqueda;
    inp.addEventListener('input', function () { estado.busqueda = inp.value; estado.mostrar = VISIBLES; pintarLista(); });
    tool.appendChild(inp);
    var cuenta = el('span', 'cds-mc-cuenta'); cuenta.setAttribute('role', 'status'); tool.appendChild(cuenta);
    raiz.appendChild(tool);

    var zona = el('div', 'cds-mc-zona'); raiz.appendChild(zona);
    var maxBarra = 0; calc.filas.forEach(function (f) { maxBarra = Math.max(maxBarra, f.ventas, f.stock); });

    function pintarLista() {
      var at = ATAJOS.filter(function (a) { return a[0] === estado.atajo; })[0] || ATAJOS[0];
      notaAtajo.textContent = at[2] ? at[1] + ': ' + at[2] + '.' : '';
      notaAtajo.hidden = !at[2];
      var q = estado.busqueda.trim().toLowerCase();
      var vis = ordenar(calc.filas.filter(at[3]).filter(function (f) { return !q || f.marca.toLowerCase().indexOf(q) >= 0; }));
      cuenta.textContent = vis.length === 1 ? '1 marca' : nf.format(vis.length) + ' marcas';
      zona.textContent = '';
      if (!vis.length) { zona.appendChild(el('p', 'cds-mc-vacio', q ? 'Sin marcas que coincidan con «' + estado.busqueda + '».' : 'Ninguna marca cumple este criterio en el período.')); return; }
      var wrap = el('div', 'cds-mc-wrap'), t = el('table', 'cds-mc-tabla');
      var th = el('thead'), trh = el('tr');
      COLS.forEach(function (c, i) {
        var h = el('th', c[2] ? 'cds-mc-num' : null), activo = estado.orden.campo === c[0];
        h.setAttribute('aria-sort', activo ? (estado.orden.dir < 0 ? 'descending' : 'ascending') : 'none');
        var b = el('button', 'cds-mc-orden', c[1]); b.type = 'button'; if (c[3]) b.title = c[3];
        if (activo) b.appendChild(el('span', 'cds-mc-flecha', estado.orden.dir < 0 ? ' ▼' : ' ▲'));
        b.addEventListener('click', function () {
          if (estado.orden.campo === c[0]) estado.orden.dir *= -1; else estado.orden = { campo: c[0], dir: c[0] === 'marca' ? 1 : -1 };
          pintarLista(); var nb = zona.querySelectorAll('.cds-mc-orden')[i]; if (nb) nb.focus();
        });
        h.appendChild(b); trh.appendChild(h);
        if (c[0] === 'stock') { var hb = el('th', 'cds-pr-barra'); hb.setAttribute('aria-hidden', 'true'); hb.appendChild(el('span', 'cds-pr-ley cds-pr-ley-v', 'Ventas')); hb.appendChild(el('span', 'cds-pr-ley cds-pr-ley-s', 'Stock')); trh.appendChild(hb); }
      });
      th.appendChild(trh); t.appendChild(th);
      var tb = el('tbody');
      vis.slice(0, estado.mostrar).forEach(function (f) {
        var activa = ctx.seleccionada === f.marca;
        var tr = el('tr', 'cds-mc-fila' + (activa ? ' cds-mc-activa' : ''));
        tr.tabIndex = 0; tr.setAttribute('role', 'button'); tr.setAttribute('aria-expanded', activa ? 'true' : 'false');
        tr.setAttribute('aria-label', (activa ? 'Cerrar' : 'Ver') + ' detalle de ' + f.marca);
        tr.appendChild(el('td', 'cds-mc-marca', f.marca));
        tr.appendChild(el('td', 'cds-mc-num', nf.format(f.ventas)));
        var vt = textoVariacion(f), tdv = el('td', 'cds-mc-num ' + vt[1], vt[0]); tdv.title = vt[2]; tr.appendChild(tdv);
        tr.appendChild(el('td', 'cds-mc-num', nf.format(f.stock)));
        var tdB = el('td', 'cds-pr-barra'); tdB.setAttribute('aria-hidden', 'true');
        var bv = el('span', 'cds-tc-b cds-tc-b-v'); bv.style.setProperty('--w', (maxBarra > 0 ? f.ventas / maxBarra * 100 : 0).toFixed(1) + '%');
        var bs = el('span', 'cds-tc-b cds-tc-b-s'); bs.style.setProperty('--w', (maxBarra > 0 ? Math.max(0, f.stock) / maxBarra * 100 : 0).toFixed(1) + '%');
        tdB.appendChild(bv); tdB.appendChild(bs); tr.appendChild(tdB);
        var dt = textoDias(f); tr.appendChild(el('td', 'cds-mc-num ' + dt[1], dt[0]));
        tr.appendChild(el('td', 'cds-mc-num', f.pesoVentas == null ? '—' : pctTxt(f.pesoVentas)));
        var tdp = el('td', 'cds-mc-num' + (f.desbalance ? ' cds-mc-alerta' : ''), f.pesoStock == null ? '—' : pctTxt(f.pesoStock));
        if (f.desbalance) { tdp.title = 'Pesa en stock al menos el doble que en ventas'; tdp.appendChild(el('span', 'cds-tc-oculto', ' (pesa en stock al menos el doble que en ventas)')); }
        tr.appendChild(tdp);
        var abrir = function () { ctx.onSeleccionar(f.marca); };
        tr.addEventListener('click', abrir);
        tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
        tb.appendChild(tr);
        if (activa && ctx.detalle) { var trd = el('tr', 'cds-mc-detalle'), td = el('td'); td.setAttribute('colspan', String(COLS.length + 1)); ctx.detalle(td, f.ref); trd.appendChild(td); tb.appendChild(trd); }
      });
      t.appendChild(tb); wrap.appendChild(t); zona.appendChild(wrap);
      if (vis.length > estado.mostrar) {
        var mas = el('button', 'cds-tc-mas', 'Ver las ' + nf.format(vis.length) + ' marcas'); mas.type = 'button';
        mas.addEventListener('click', function () { estado.mostrar = Infinity; pintarLista(); });
        zona.appendChild(mas);
      }
    }
    pintarLista();
    host.appendChild(raiz);
  }

  window.CDS_MARCAS = { render: render, calcular: calcular, UMBRALES: U, _estado: estado };
})();
