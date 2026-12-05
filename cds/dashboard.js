/* CROMA DESIGN SYSTEM 2.0 · Dashboard (rediseño, etapa 1). Se carga SOLO con la bandera cds-v3 encendida.
   No calcula nada de negocio: ventas y stock salen de /analisis/resumen (los mismos campos que el Dashboard clasico) y las cifras de
   prioridad son `paginacion.total` de /analisis/oportunidades con los mismos filtros que despues abre cada acceso.
   El total de alta prioridad es UNA consulta (prioridad=alta, productos unicos): nunca la suma de las acciones.
   Texto de la API: siempre textContent. */
(function () {
  'use strict';
  if (!document.documentElement.classList.contains('cds-v3')) return;

  // Cada accion = filtro EXISTENTE de Oportunidades (grupo + prioridad): lo que se cuenta aca es lo que se lista alla.
  var ACCIONES = [
    { id: 'reposicion', texto: 'Reponer stock', grupo: 'reposicion', prioridad: 'alta' },
    { id: 'rotaciones', texto: 'Revisar rotaciones', grupo: 'rotaciones', prioridad: 'alta' },
    { id: 'revisar_datos', texto: 'Revisar devoluciones', grupo: 'revisar_datos', prioridad: 'alta' },
    // Stock parado y posible descuento son prioridad BAJA en el motor: se ofrece el acceso, pero fuera del total de alta prioridad.
    { id: 'estancados', texto: 'Revisar mercadería estancada', grupo: 'estancados', prioridad: null },
  ];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  var datos = null;      // { resumen: objeto RT_RESUMEN al que corresponde, total, porAccion:{id:n}, error }
  var horaResumen = '';  // hora en que llego el resumen vigente
  var resumenVisto = null;
  var fechasAbiertas = false, detalleAbierto = false;

  function el(tag, cls, texto) { var e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  function boton(cls, texto, onClick) { var b = el('button', cls, texto); b.type = 'button'; if (onClick) b.addEventListener('click', onClick); return b; }
  function numero(v) { return typeof v === 'number' && isFinite(v) ? nf.format(v) : '—'; }

  function fechaCorta(iso, conAnio) {
    var p = String(iso || '').split('-'); if (p.length !== 3) return '—';
    return Number(p[2]) + ' ' + MESES[Number(p[1]) - 1] + (conAnio ? ' ' + p[0] : '');
  }
  function textoPeriodo(desde, hasta) {
    var mismoAnio = String(desde).slice(0, 4) === String(hasta).slice(0, 4);
    return fechaCorta(desde, !mismoAnio) + ' – ' + fechaCorta(hasta, true);
  }

  // Parametros de una consulta de conteo (periodo y sucursales vigentes, sin filtros de catalogo).
  function parametros(accion) {
    var p = rtSucursalesParams(new URLSearchParams({ desde: RT_DESDE, hasta: RT_HASTA, limit: '1' }));
    if (accion) {
      p.set('estado', ogEstadosDelGrupo(accion.grupo).join(','));
      if (accion.prioridad) p.set('prioridad', accion.prioridad);
    } else p.set('prioridad', 'alta');
    return p;
  }
  function pedirTotal(params) {
    return fetch(STOCK_API_URL + '/analisis/oportunidades?' + params.toString()).then(function (resp) {
      return resp.json().then(function (d) {
        if (!resp.ok || !d.ok) throw new Error(d.error || ('HTTP ' + resp.status));
        return d.paginacion.total;
      });
    });
  }

  // Se vuelve a pedir cada vez que cambia el resumen (periodo, sucursales o «Actualizar» lo reemplazan).
  function cargarPrioridades() {
    if (datos && datos.resumen === RT_RESUMEN) return;
    // Este archivo puede ejecutarse antes que los scripts de Oportunidades (grupos y filtros): se espera a que termine la carga.
    if (document.readyState === 'loading') {
      datos = { resumen: null, total: null, porAccion: {}, error: false };
      document.addEventListener('DOMContentLoaded', function () { datos = null; if (RT_VIEW === 'dashboard') rtRenderVistaActual(); }, { once: true });
      return;
    }
    var mio = datos = { resumen: RT_RESUMEN, total: null, porAccion: {}, error: false };
    var pintar = function () { if (datos === mio && RT_VIEW === 'dashboard') rtRenderVistaActual(); };
    var fallar = function () { mio.error = true; pintar(); };
    // Primero el total (deja calculado el periodo en el servidor) y despues las acciones en paralelo.
    pedirTotal(parametros(null)).then(function (total) {
      mio.total = total; pintar();
      return Promise.all(ACCIONES.map(function (a) { return pedirTotal(parametros(a)).then(function (n) { mio.porAccion[a.id] = n; }); })).then(pintar);
    }).catch(fallar);
  }
  function reintentar() { datos = null; rtRenderVistaActual(); }

  // Abre Oportunidades con los filtros propios de la vista. Se limpian los filtros de catalogo para que la lista coincida con el conteo.
  function abrirOportunidades(grupo, prioridad) {
    RT_FILTRO = null; RT_FILTRO_BORRADOR_KEY = undefined; RT_PRODUCTOS_FILTRO_ORIGEN = null; RT_COMPLETO = null;
    RT_FILTRO_BORRADOR = { marca: new Set(), rubro: new Set(), subrubro: new Set(), talle: new Set(), color: new Set() };
    RT_FILTRO_BUSQUEDA = { marca: '', rubro: '', subrubro: '', talle: '', color: '' };
    if (window.CDS_FILTROS) window.CDS_FILTROS.alAplicar(); // descarta texto escrito y sin aplicar
    if (RT_OPORTUNIDADES_ABORT) { RT_OPORTUNIDADES_ABORT.abort(); RT_OPORTUNIDADES_ABORT = null; }
    RT_OPORTUNIDADES = null; RT_OPORTUNIDADES_LOADING = false; RT_OPORTUNIDADES_ERROR = null;
    RT_OPORTUNIDADES_GRUPO = grupo; RT_OPORTUNIDADES_ESTADO = null; RT_OPORTUNIDADES_PRIORIDAD = prioridad; RT_OPORTUNIDADES_CONFIANZA = null;
    RT_OPORTUNIDADES_ROTACION = { origen: '', destino: '', ventasDestinoMin: '', stockOrigenMin: '', coberturaOrigenMin: '' };
    ovReiniciarLista(); OV_SUBVISTA = 'oportunidades';
    window.scrollTo(0, 0);
    var tab = document.querySelector('#rtTabs .tab[data-view="oportunidades"]');
    if (tab) tab.click(); else rtCambiarVista('oportunidades');
  }

  // Avisos que cambian como leer las cifras. La exclusion por defecto de la sucursal cerrada no genera aviso.
  function avisosSucursales() {
    var avisos = [];
    if (RT_SUCURSALES_SIN_SOPORTE) avisos.push('El servidor todavía no aplica la selección de sucursales: los números incluyen todas.');
    var fuera = RT_CENTROS_TODOS.filter(function (c) { return RT_CENTROS.indexOf(c) < 0 && RT_SUCURSALES_EXCLUIDAS_POR_DEFECTO.indexOf(c) < 0; });
    if (fuera.length) avisos.push('Sin considerar: ' + fuera.map(function (c) { return RT_CENTRO_NOMBRE[c] || c; }).join(', ') + '.');
    var cerradas = RT_CENTROS.filter(function (c) { return RT_SUCURSALES_EXCLUIDAS_POR_DEFECTO.indexOf(c) >= 0; });
    if (cerradas.length) avisos.push('Incluye ' + rtSucursalesNombres(cerradas) + ' (cerrada) en ventas y stock; Oportunidades no la considera.');
    return avisos;
  }

  function marcarBarra() {
    var barra = document.getElementById('rtBar'); if (barra) barra.classList.toggle('cds-dash-abierta', fechasAbiertas);
  }

  function lineaPeriodo(host) {
    var linea = el('div', 'cds-dash-linea');
    var b = boton('cds-dash-periodo', textoPeriodo(RT_DESDE, RT_HASTA), function () {
      fechasAbiertas = !fechasAbiertas; marcarBarra();
      b.setAttribute('aria-expanded', fechasAbiertas ? 'true' : 'false');
      if (fechasAbiertas) { var d = document.getElementById('rtDesde'); if (d) d.focus(); }
    });
    b.id = 'cdsDashPeriodo'; b.setAttribute('aria-expanded', fechasAbiertas ? 'true' : 'false'); b.setAttribute('aria-controls', 'rtBar');
    b.setAttribute('aria-label', 'Período ' + textoPeriodo(RT_DESDE, RT_HASTA) + '. Cambiar fechas');
    linea.appendChild(b);
    var n = RT_CENTROS.length;
    linea.appendChild(el('span', 'cds-dash-estado', n + (n === 1 ? ' sucursal' : ' sucursales') + (RT_RESUMEN_LOADING ? ' · Actualizando…' : horaResumen ? ' · Actualizado ' + horaResumen : '')));
    host.appendChild(linea);
    avisosSucursales().forEach(function (t) {
      var a = el('p', 'cds-dash-aviso', t); a.setAttribute('role', 'status'); host.appendChild(a);
    });
  }

  function indicador(titulo, valor, pie, clasePie) {
    var d = el('div', 'cds-dash-ind');
    d.appendChild(el('span', 'cds-dash-ind-t', titulo));
    d.appendChild(el('b', 'cds-dash-ind-v', valor));
    d.appendChild(el('span', 'cds-dash-ind-p' + (clasePie ? ' ' + clasePie : ''), pie));
    return d;
  }
  function franja(t) {
    var f = el('section', 'cds-dash-franja'); f.setAttribute('aria-label', 'Indicadores del período');
    var delta = rtDelta(t.Ventas_total, RT_RESUMEN_ANTERIOR && RT_RESUMEN_ANTERIOR.totales.Ventas_total);
    var textoDelta = RT_RESUMEN_ANTERIOR_LOADING ? 'Comparando…' : !delta ? 'Sin comparación interanual'
      : (delta.direction === 'down' ? '−' : delta.direction === 'up' ? '+' : '') + pct(Math.abs(delta.pct)) + ' interanual';
    f.appendChild(indicador('Ventas del período', numero(t.Ventas_total), textoDelta, delta ? 'cds-' + delta.direction : ''));
    f.appendChild(indicador('Stock actual', numero(t.Stock_total), 'unidades, con depósito y fallados'));
    var alta = indicador('Prioridad alta', datos && datos.total !== null ? numero(datos.total) : (datos && datos.error ? '—' : '…'),
      datos && datos.error && datos.total === null ? 'no se pudo calcular' : 'productos únicos');
    alta.classList.add('cds-dash-ind-alta'); f.appendChild(alta);
    return f;
  }

  function filaAccion(a) {
    var n = datos.porAccion[a.id];
    var fila = boton('cds-dash-accion' + (a.prioridad ? '' : ' cds-dash-accion-baja'), null, function () { abrirOportunidades(a.grupo, a.prioridad); });
    fila.setAttribute('data-accion', a.id);
    var txt = el('span', 'cds-dash-accion-t', a.texto);
    if (!a.prioridad) txt.appendChild(el('small', null, 'Prioridad baja · no suma al total'));
    fila.appendChild(txt);
    fila.appendChild(el('b', null, n === undefined ? (datos.error ? '—' : '…') : numero(n)));
    return fila;
  }
  function acciones() {
    var s = el('section', 'cds-dash-panel cds-dash-acciones'); s.setAttribute('aria-labelledby', 'cdsDashAcc');
    var h = el('div', 'cds-dash-panel-h');
    var t = el('h2', null, 'Acciones prioritarias'); t.id = 'cdsDashAcc'; h.appendChild(t);
    var ver = boton('cds-dash-link', 'Ver oportunidades →', function () { abrirOportunidades('todas', 'alta'); });
    ver.setAttribute('data-accion', 'todas'); h.appendChild(ver);
    s.appendChild(h);
    ACCIONES.forEach(function (a) { s.appendChild(filaAccion(a)); });
    var suma = 0, completas = true;
    ACCIONES.forEach(function (a) { if (!a.prioridad) return; var n = datos.porAccion[a.id]; if (n === undefined) completas = false; else suma += n; });
    if (completas && datos.total !== null && suma > datos.total) s.appendChild(el('p', 'cds-dash-nota', 'Hay productos en más de una acción: el total de prioridad alta los cuenta una sola vez.'));
    if (datos.error) {
      var p = el('p', 'cds-dash-nota', 'No se pudieron calcular las prioridades. '); p.appendChild(boton('cds-dash-link', 'Reintentar', reintentar)); s.appendChild(p);
    }
    return s;
  }

  function sucursales() {
    var s = el('section', 'cds-dash-panel cds-dash-sucursales'); s.setAttribute('aria-labelledby', 'cdsDashSuc');
    var h = el('div', 'cds-dash-panel-h');
    var t = el('h2', null, 'Ventas y stock por sucursal'); t.id = 'cdsDashSuc'; h.appendChild(t); s.appendChild(h);
    var tabla = el('table', 'cds-dash-tabla'), thead = el('thead'), tr = el('tr');
    ['Sucursal', 'Ventas', 'Stock', 'Variación'].forEach(function (c) { var th = el('th', null, c); th.scope = 'col'; if (c === 'Variación') th.title = 'Ventas contra el mismo período del año anterior'; tr.appendChild(th); });
    thead.appendChild(tr); tabla.appendChild(thead);
    var tbody = el('tbody'), anterior = RT_RESUMEN_ANTERIOR ? RT_RESUMEN_ANTERIOR.por_sucursal : null;
    RT_CENTROS.forEach(function (c) {
      var d = RT_RESUMEN.por_sucursal[c] || { ventas: 0, stock: 0 }, fila = el('tr');
      var th = el('th', null, RT_CENTRO_NOMBRE[c] || c); th.scope = 'row'; fila.appendChild(th);
      fila.appendChild(el('td', null, numero(d.ventas))); fila.appendChild(el('td', null, numero(d.stock)));
      var delta = rtDelta(d.ventas, anterior && anterior[c] && anterior[c].ventas);
      fila.appendChild(el('td', delta ? 'cds-' + delta.direction : '', !delta ? '—' : (delta.direction === 'down' ? '−' : delta.direction === 'up' ? '+' : '') + pct(Math.abs(delta.pct))));
      tbody.appendChild(fila);
    });
    tabla.appendChild(tbody); s.appendChild(tabla);
    return s;
  }

  function inventario(t) {
    var d = el('details', 'cds-dash-inventario'); d.open = detalleAbierto;
    d.addEventListener('toggle', function () { detalleAbierto = d.open; });
    d.appendChild(el('summary', null, 'Detalle de inventario'));
    var dl = el('dl');
    [['Depósito central (90)', t.Stock_deposito_90], ['Fallados (93)', t.Stock_deposito_93], ['Productos base', t.productos_base],
      ['Variantes con actividad', t.variantes], ['Variantes con stock', t.variantes_con_stock], ['Variantes sin ventas', t.variantes_sin_ventas]].forEach(function (x) {
      var caja = el('div'); caja.appendChild(el('dt', null, x[0])); caja.appendChild(el('dd', null, numero(x[1]))); dl.appendChild(caja);
    });
    d.appendChild(dl);
    return d;
  }

  function render(host) {
    var raiz = el('div', 'cds-dash'); raiz.setAttribute('data-cds', '');
    host.appendChild(raiz);
    marcarBarra();
    if (RT_RESUMEN && RT_RESUMEN !== resumenVisto) { resumenVisto = RT_RESUMEN; horaResumen = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }); }
    if (RT_DESDE) lineaPeriodo(raiz);
    var estado = el('div'); // rtEstado vacia su contenedor: va en uno propio
    if (RT_RESUMEN_LOADING) { raiz.appendChild(estado); return rtEstado(estado, 'loading', 'Cargando resumen del período...'); }
    if (RT_RESUMEN_ERROR) { raiz.appendChild(estado); return rtEstado(estado, 'error', 'No se pudo cargar el resumen. ' + RT_RESUMEN_ERROR, rtCargarResumen); }
    if (!RT_RESUMEN) { raiz.appendChild(estado); return rtEstado(estado, 'vacio', 'Sin datos.'); }
    cargarPrioridades();
    var t = RT_RESUMEN.totales;
    raiz.appendChild(franja(t));
    var grilla = el('div', 'cds-dash-grilla'); // el orden del DOM es el de celular: acciones y despues sucursales
    grilla.appendChild(acciones()); grilla.appendChild(sucursales());
    raiz.appendChild(grilla);
    raiz.appendChild(inventario(t));
  }

  window.CDS_DASHBOARD = { render: render, ACCIONES: ACCIONES };
  try { if (typeof RT_VIEW !== 'undefined' && RT_VIEW === 'dashboard' && typeof RT_DESDE !== 'undefined' && RT_DESDE && typeof rtRenderVistaActual === 'function') rtRenderVistaActual(); } catch (e) { /* la vista todavia no arranco: se dibuja sola */ }
})();
