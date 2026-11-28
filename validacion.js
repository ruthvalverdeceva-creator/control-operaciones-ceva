/* ==========================================================================
   MÓDULO VALIDACIÓN OUTBOUND
   - VAL.aux   : pantalla del auxiliar (celular): fases, conteo por paleta, finalizar
   - VAL.staff : pantalla de asistentes / administradora: fases, carga de Excel, cruce y descarga
   Usa el cliente global `supabaseClient` (definido en app.js) y las funciones de la base de datos.
   ========================================================================== */
const VAL = (function () {
  "use strict";
  const sb = () => supabaseClient;
  const q = s => document.querySelector(s);
  const E = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TZ = "America/Lima";
  const COLORES = ["#0b87c9", "#e30a17", "#d98a00", "#7b3fe4", "#00a862", "#0f2150", "#c2185b", "#00838f"];
  const CONOS = { AZUL: "#1e63d6", AMARILLO: "#f2c200", ROJO: "#e30a17", VERDE: "#16a34a", NARANJA: "#f97316", NEGRO: "#222", BLANCO: "#fff", MORADO: "#7b3fe4", CELESTE: "#38bdf8", ROSADO: "#f472b6", GRIS: "#9ca3af" };

  function toast(m) {
    let t = q("#toast-vx"); if (!t) { t = document.createElement("div"); t.id = "toast-vx"; document.body.appendChild(t); }
    t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 3200);
  }
  const p2 = x => ("0" + x).slice(-2);
  function partes(ts) {
    const d = new Date(ts); if (isNaN(d)) return null;
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d), o = {};
    f.forEach(x => o[x.type] = x.value); return o;
  }
  const fmtTs = ts => { const o = ts && partes(ts); return o ? o.day + "/" + o.month + "/" + o.year + " " + o.hour + ":" + o.minute + ":" + o.second : ""; };
  const diaDe = ts => { const o = ts && partes(ts); return o ? o.year + "-" + o.month + "-" + o.day : ""; };
  const hoyStr = () => diaDe(new Date());
  const ayerStr = () => diaDe(new Date(Date.now() - 864e5));
  const conoHTML = c => c ? '<span class="cn"><i style="background:' + (CONOS[String(c).toUpperCase()] || "#ddd") + '"></i>' + E(c) + "</span>" : "";
  /* Guarda una paleta. Si la base aún no tiene el SQL nuevo (ubicación), guarda igual sin esos datos. */
  async function rpcGuardarPaleta(args) {
    let r = await sb().rpc("val_guardar_paleta", args);
    if (r.error && /Could not find the function/i.test(r.error.message || "") && "p_ubic_sis" in args) {
      if (args.p_ubic_sis || args.p_ubic_fis) return { error: { message: "Falta actualizar la base de datos: corre el SQL nuevo (supabase_schema.sql) en Supabase para guardar la ubicación." } };
      const a = Object.assign({}, args); delete a.p_ubic_sis; delete a.p_ubic_fis; r = await sb().rpc("val_guardar_paleta", a);
    }
    return r;
  }
  async function leerTodo(mk) {
    let out = [], from = 0;
    for (;;) { const { data, error } = await mk(from, from + 999); if (error) throw error; out = out.concat(data || []); if (!data || data.length < 1000) break; from += 1000; }
    return out;
  }

  /* ---------- lista de fases (la usan el auxiliar y el staff) ---------- */
  const claseEstado = e => e === "CERRADO" ? "CERRADO" : e === "EN PROCESO" ? "PROCESO" : "PENDIENTE";
  function filtrarFases(fases, S) {
    const est = { N: "PENDIENTE", P: "EN PROCESO", C: "CERRADO" }[S.fil];
    return fases.filter(f => {
      if (f.estado !== est) return false;
      if (!S.dia) return true;
      const d = f.estado === "PENDIENTE" ? f.alta : f.estado === "EN PROCESO" ? diaDe(f.inicio) : diaDe(f.fin);
      return d === S.dia;
    });
  }
  function barraFiltros(fases, S) {
    const n = e => fases.filter(f => f.estado === e).length;
    return '<div class="tabs"><button data-fil="N" class="' + (S.fil === "N" ? "on" : "") + '">Pendientes (' + n("PENDIENTE") + ')</button>' +
      '<button data-fil="P" class="' + (S.fil === "P" ? "on" : "") + '">En proceso (' + n("EN PROCESO") + ')</button>' +
      '<button data-fil="C" class="' + (S.fil === "C" ? "on" : "") + '">Cerradas (' + n("CERRADO") + ')</button></div>' +
      '<div class="dia"><span>📅 Día:</span><input type="date" data-dia-in value="' + E(S.dia) + '">' +
      '<button data-dia="' + hoyStr() + '" class="' + (S.dia === hoyStr() ? "on" : "") + '">HOY</button>' +
      '<button data-dia="' + ayerStr() + '" class="' + (S.dia === ayerStr() ? "on" : "") + '">AYER</button>' +
      '<button data-dia="" class="' + (S.dia === "" ? "on" : "") + '">TODAS</button></div>';
  }
  function accionesHTML(f, admin) {
    const it = [];
    if (admin && f.paletas > 0) it.push('<button data-borrarreg="' + E(f.fase) + '">🧹 Borrar registros contados</button>');
    if (admin && f.pk !== "SIN PICKING") it.push('<button data-borrarpk="' + E(f.fase) + '">🧹 Borrar picking</button>');
    if (admin) it.push('<button class="pelig" data-eliminar="' + E(f.fase) + '">🗑 Eliminar fase</button>');
    const reab = f.estado === "CERRADO" ? '<button class="reab" data-reabrir="' + E(f.fase) + '">↩ Reabrir fase</button> ' : "";
    return reab + (it.length ? '<details class="acc" onclick="event.stopPropagation()"><summary>⚙ Acciones</summary><div class="acc-menu">' + it.join("") + "</div></details>" : "");
  }
  function pkHTML(f) {
    if (f.pk === "CONFIRMADA") return '<div class="pk ok">✅ PICKING CONFIRMADO (se cruza por HU y paletas)</div>';
    if (f.pk === "EN CURSO") return '<div class="pk ab">⏳ PICKING EN CURSO · ' + f.tareas_abiertas + " tareas abiertas</div>";
    return '<div class="pk no">📄 SIN PICKING (se cruza solo por códigos)</div>';
  }
  /** opt.staff: muestra botones de cruce/reabrir. opt.yo: usuario actual (para marcar lo que empezó) */
  function listaHTML(todas, S, opt) {
    const orden = Array.from(new Set(todas.map(f => f.fo || "SIN VIAJE"))), vis = filtrarFases(todas, S), porFo = {};
    vis.forEach(f => (porFo[f.fo || "SIN VIAJE"] = porFo[f.fo || "SIN VIAJE"] || []).push(f));
    let h = "";
    Object.keys(porFo).forEach(fo => {
      const delFo = todas.filter(f => (f.fo || "SIN VIAJE") === fo), k = delFo.filter(f => f.pk === "CONFIRMADA").length, color = COLORES[orden.indexOf(fo) % COLORES.length];
      h += '<div class="fog" style="border-left-color:' + color + '"><div class="foh" style="background:' + color + '"><b>FO: ' + E(fo) + "</b>" +
        (opt.staff ? (delFo.some(f => f.lineas_stock > 0 || f.lineas_picking > 0) ? '<button class="mn" data-cruce="' + E(fo) + '">📥 Cruce</button>' : '<button class="mn" data-sinstock="1" style="background:#fff3dc;color:#7a5200">⚠ Sube el STOCK ENTREGA</button>') : "") +
        "<span>" + delFo.length + " fase" + (delFo.length === 1 ? "" : "s") + " · " + k + "/" + delFo.length + " con picking confirmado</span></div>";
      porFo[fo].forEach(f => {
        const mia = f.validador_ref && opt.yo && f.validador_ref === "u:" + opt.yo;
        h += '<div class="card' + (f.estado === "CERRADO" ? " cerr" : "") + '" data-fase="' + E(f.fase) + '" data-est="' + E(f.estado) + '">' +
          '<div class="t"><span>FASE: ' + E(f.fase) + '</span><span class="st ' + claseEstado(f.estado) + '">' + E(f.estado) + "</span></div>" +
          (f.cliente ? '<div class="sm" style="font-weight:700;color:#333">' + E(f.cliente) + "</div>" : "") + '<div class="g">SIST: ' + E(f.canal_sistema || "-") + " | " + E(f.canal_fisico || "-") + " " + conoHTML(f.cono) + "</div>" +
          (f.validador ? '<div class="v">VALIDADOR: <span>' + E(f.validador) + (mia ? " (tú)" : "") + "</span></div>" : "") +
          (f.inicio ? '<div class="sm">Inicio: ' + E(fmtTs(f.inicio)) + "</div>" : "") +
          (f.fin ? '<div class="sm">Fin: ' + E(fmtTs(f.fin)) + "</div>" : "") +
          (f.paletas ? '<div class="sm" style="font-weight:700;color:#111">📦 ' + f.paletas + " paletas · " + f.bultos + " bultos registrados</div>" : "") +
          (opt.staff ? (f.lineas_stock > 0 ? '<div class="pk ok">📦 STOCK ENTREGA CARGADO · ' + f.lineas_stock + " líneas</div>" : f.lineas_picking > 0 ? '<div class="pk ab">📦 Sin stock entrega · se validará con el PICKING (' + f.lineas_picking + " líneas)</div>" : '<div class="pk ab">📦 SIN STOCK ENTREGA NI PICKING · falta subirlo en «Cargar datos»</div>') : "") +
          pkHTML(f) +
          (opt.staff ? accionesHTML(f, opt.admin) : "") +
          "</div>";
      });
      h += "</div>";
    });
    if (!h) h = '<p style="text-align:center;color:#777;margin:30px 0">No hay fases en esta pestaña' + (S.dia ? " para ese día" : "") + ".</p>";
    return h;
  }
  function enlazarFiltros(root, S, repintar) {
    root.querySelectorAll("[data-fil]").forEach(b => b.onclick = () => { S.fil = b.dataset.fil; repintar(); });
    root.querySelectorAll("[data-dia]").forEach(b => b.onclick = () => { S.dia = b.dataset.dia; repintar(); });
    const di = root.querySelector("[data-dia-in]"); if (di) di.onchange = () => { S.dia = di.value; repintar(); };
  }

  /* ======================================================================
     AUXILIAR
     ====================================================================== */
  const AX = { S: { fil: "N", dia: "" }, fases: [], V: null, yo: null };
  const aroot = () => q("#vista-aux");
  const marco = inner => '<div class="vx"><div class="vx-wrap">' + inner + "</div></div>";
  const logoHTML = '<div class="logo">ceva<b>▲</b><small>LOGISTICS</small></div>';

  function auxIniciar(yo) { AX.yo = yo; AX.V = null; auxModulos("inv0"); }

  /* Menú de módulos del auxiliar: Inventario → Validación Outbound */
  function auxModulos(nivel) {
    const r = aroot(), nom = '<h1>Hola, <b>' + E(AX.yo.nombre) + "</b></h1>";
    if (nivel === "inv0") {
      r.innerHTML = marco(logoHTML + nom + '<p class="hint" style="text-align:center">Elige un módulo</p><div class="card" id="m-inv" style="text-align:center"><div style="font-size:34px">📦</div><div class="v">Inventario</div></div><button class="btn k" id="x-salir">Salir</button>');
      q("#m-inv").onclick = () => auxModulos("inv1"); q("#x-salir").onclick = () => cerrarSesion();
    } else {
      r.innerHTML = marco(logoHTML + '<h1>Inventario</h1><div class="card" id="m-val" style="text-align:center"><div style="font-size:34px">✅</div><div class="v">Validación Outbound</div><div class="sm">Conteo ciego por fase</div></div><button class="btn w" id="m-atras">← Volver a módulos</button>');
      q("#m-val").onclick = () => auxLista(true); q("#m-atras").onclick = () => auxModulos("inv0");
    }
  }

  async function auxLista(fuerza) {
    const r = aroot();
    if (!AX.fases.length || fuerza) r.innerHTML = marco(logoHTML + '<h1>FASES <small>· ' + E(AX.yo.nombre) + "</small></h1><p style='text-align:center;color:#777'>Cargando…</p>");
    const { data, error } = await sb().rpc("val_fases_lista");
    if (error) { r.innerHTML = marco(logoHTML + '<div class="msg bad">No se pudo cargar: ' + E(error.message) + '</div><button class="btn" id="x-rec">Reintentar</button>'); q("#x-rec").onclick = () => auxLista(true); return; }
    AX.fases = data || [];
    auxPintarLista();
  }
  function auxPintarLista() {
    const r = aroot();
    r.innerHTML = marco(logoHTML + '<h1>FASES <small>· ' + E(AX.yo.nombre) + "</small></h1>" +
      '<div class="fila2"><button class="btn" id="x-act">Actualizar</button><button class="btn w" id="x-mod">Módulos</button><button class="btn k" id="x-salir">Salir</button></div>' +
      barraFiltros(AX.fases, AX.S) + '<div id="x-lista">' + listaHTML(AX.fases, AX.S, { yo: AX.yo.usuario }) + "</div>");
    enlazarFiltros(r, AX.S, auxPintarLista);
    q("#x-act").onclick = () => { toast("Actualizando…"); auxLista(true); };
    q("#x-salir").onclick = () => cerrarSesion();
    q("#x-mod").onclick = () => auxModulos("inv1");
    r.querySelectorAll(".card[data-fase]").forEach(c => c.onclick = () => {
      auxOpciones(c.dataset.fase, c.dataset.est);
    });
  }

  function auxOpciones(fase, est) {
    const f = AX.fases.find(x => x.fase === fase) || {}, mia = f.validador_ref && AX.yo && f.validador_ref === "u:" + AX.yo.usuario;
    const otro = est === "EN PROCESO" && !mia;
    const m = document.createElement("div"); m.className = "modal-vx on";
    m.innerHTML = '<div><h3 style="margin:0 0 4px;text-align:center">FASE ' + E(fase) + '</h3><p class="hint" style="text-align:center">' + E(f.canal_sistema || "") + " | " + E(f.canal_fisico || "") + "</p>" +
      (est === "CERRADO" ? '<p style="text-align:center">Esta fase ya está <b>cerrada</b>.</p><button class="btn b" data-o="ver">📋 Ver registros y reporte</button>'
        : otro ? '<p style="text-align:center">La está validando <b>' + E(f.validador || "otra persona") + '</b>.</p><button class="btn b" data-o="ver">📋 Ver registros</button>'
        : '<p style="text-align:center">¿Qué deseas hacer?</p><button class="btn" data-o="val">▶ ' + (est === "PENDIENTE" ? "Iniciar validación" : "Continuar validación") + '</button><button class="btn b" data-o="ver">📋 Ver registros</button>') +
      '<button class="btn w" data-o="x">Cancelar</button></div>';
    aroot().querySelector(".vx").appendChild(m);
    m.onclick = ev => { if (ev.target === m) m.remove(); };
    m.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { const o = b.dataset.o; m.remove(); if (o === "val") auxAbrirFase(fase); else if (o === "ver") auxAbrirFase(fase, true); });
  }
  async function auxAbrirFase(fase, soloVer) {
    const f = AX.fases.find(x => x.fase === fase);
    if (soloVer) {
      AX.V = { fase, info: f || { fase }, sig: 1, paletas: [], items: [], editando: null, hu: "", sn: false, mara: null, soloVer: true };
      await auxCargarPaletas(); return auxRegistros("FASE");
    }
    const { data, error } = await sb().rpc("val_iniciar_fase", { p_fase: fase });
    if (error) { toast(error.message); return auxLista(true); }
    AX.V = { fase, info: f || { fase }, sig: data || 1, paletas: [], items: [], editando: null, hu: "", sn: false, mara: null };
    await auxCargarPaletas();
    auxPintarValidar();
  }
  async function auxCargarPaletas() {
    const V = AX.V; let { data, error } = await sb().from("val_registros").select("paleta,hu,codigo,descripcion,cantidad,ubic_sis,ubic_fis").eq("fase", V.fase).order("paleta").order("id");
    if (error) ({ data } = await sb().from("val_registros").select("paleta,hu,codigo,descripcion,cantidad").eq("fase", V.fase).order("paleta").order("id"));
    const m = {}; (data || []).forEach(x => { (m[x.paleta] = m[x.paleta] || { paleta: x.paleta, hu: x.hu, us: x.ubic_sis || "", uf: x.ubic_fis || "", items: [] }).items.push({ codigo: x.codigo, desc: x.descripcion || "", cant: x.cantidad }); });
    V.paletas = Object.values(m).sort((a, b) => a.paleta - b.paleta);
    V.sig = V.paletas.length ? Math.max.apply(null, V.paletas.map(p => p.paleta)) + 1 : 1;
  }
  /* Dónde encontró la paleta: sugerencias de los canales de las fases de hoy; al elegir uno se completa el otro */
  function ubicHTML(V) {
    const us = Array.from(new Set(AX.fases.map(f => f.canal_sistema).filter(Boolean))), uf = Array.from(new Set(AX.fases.map(f => f.canal_fisico).filter(Boolean)));
    const ult = V.ultU && (V.ultU.us || V.ultU.uf) ? '<button class="btn ult" id="x-ult">↺ Misma de la anterior: ' + E((V.ultU.us || "—") + " | " + (V.ultU.uf || "—")) + "</button>" : "";
    return '<div class="ubbox">' + ult + '<div class="row2 ub"><div><label>Ubicación sistema</label><input id="x-us" list="dl-us" placeholder="Ej. CNL-OUT-45" autocomplete="off" autocapitalize="characters" value="' + E(V.us || "") + '"></div><div><label>Ubicación física</label><input id="x-uf" list="dl-uf" placeholder="Ej. P5 MEDIO" autocomplete="off" autocapitalize="characters" value="' + E(V.uf || "") + '"></div></div>' +
      '<datalist id="dl-us">' + us.map(x => '<option value="' + E(x) + '">').join("") + '</datalist><datalist id="dl-uf">' + uf.map(x => '<option value="' + E(x) + '">').join("") + "</datalist></div>";
  }
  function auxPintarValidar() {
    const V = AX.V, i = V.info, r = aroot(), pal = V.editando || V.sig;
    r.innerHTML = marco('<div class="clasico">' +
      '<div class="top"><span class="tag">' + E(i.canal_sistema || "") + " | " + E(i.canal_fisico || "") + " " + conoHTML(i.cono) + '</span><button class="btn r" id="x-fin">Finalizar auditoría</button></div>' +
      '<div class="fofase">FO: ' + E(i.fo || "-") + " · FASE: " + E(V.fase) + "</div>" +
      '<div class="barra"><span class="pn">Paleta ' + pal + '</span><button class="btn w" id="x-borrar">Borrar</button><button class="btn o" id="x-menu">Ver registros</button></div>' +
      '<div class="paso"><label>1° HU DE LA PALETA (escanee la etiqueta)</label>' +
      '<div class="hurow"><input id="x-hu" placeholder="ESCANEE EL HU" autocomplete="off" autocapitalize="characters" value="' + E(V.sn ? "SN" : V.hu) + '"' + (V.sn ? " readonly" : "") + '><button class="btn o" id="x-sn">SN</button></div>' +
      '<button class="btn ubic' + (V.otra ? " on" : "") + '" id="x-otra">' + (V.otra ? "✓ ENCONTRADA EN OTRA UBICACIÓN (quitar)" : "⇄ LA ENCONTRÉ EN OTRA UBICACIÓN") + "</button>" +
      (V.otra ? ubicHTML(V) : '<div class="hint">Sin etiqueta o ilegible: pulse SN.</div>') + '</div>' +
      '<div class="paso"><div class="row2"><div><label>SKU / EAN</label><input id="x-sku" placeholder="Escanee SKU o EAN" autocomplete="off" autocapitalize="characters" value="' + E(V.mara ? V.mara.codigo : "") + '"></div>' +
      '<div><label>UMA</label><input id="x-uma" readonly value="' + E(V.mara ? V.mara.uma || "" : "") + '"></div></div>' +
      '<label>DESCRIPCIÓN</label><input id="x-desc" readonly value="' + E(V.mara ? V.mara.descripcion : "") + '">' +
      '<div class="msg" id="x-msg"></div>' +
      '<label>CANTIDAD (bultos)</label><div class="row3"><input id="x-cant" class="big" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Cant."><button class="btn" id="x-add">Agregar código</button></div></div>' +
      '<table><tr><th>Código</th><th>Desc.</th><th>Cant</th><th>Acción</th></tr>' +
      (V.items.length ? V.items.map((it, k) => "<tr><td>" + E(it.codigo) + '</td><td class="d">' + E(it.desc) + "</td><td><b>" + it.cant + '</b></td><td><button class="ic" data-del="' + k + '">🗑️</button></td></tr>').join("") :
        '<tr><td colspan="4" style="color:#888">Aún no agregas productos a esta paleta.</td></tr>') + "</table>" +
      '<button class="btn" id="x-fpal">Finalizar paleta</button>' +
      '<div class="back"><a id="x-volver">🏠 Volver al menú</a></div>' +
      '<div class="modal-vx" id="x-modal"><div id="x-modal-in"></div></div></div>');
    const hu = q("#x-hu"), sku = q("#x-sku"), cant = q("#x-cant");
    // Escáner: al terminar de leer el HU salta solo al SKU/EAN; al terminar el SKU/EAN busca y salta a la cantidad.
    let tHu = null, tSku = null;
    hu.oninput = () => { V.hu = hu.value.toUpperCase().replace(/\s/g, ""); clearTimeout(tHu); if (V.hu.length >= 10) tHu = setTimeout(() => { if (q("#x-hu") === hu && V.hu) sku.focus(); }, 350); };
    hu.onkeydown = e => { if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); clearTimeout(tHu); sku.focus(); } };
    hu.onchange = () => { if (V.hu) sku.focus(); };
    q("#x-otra").onclick = () => { V.otra = !V.otra; if (!V.otra) { V.us = ""; V.uf = ""; } auxPintarValidar(); if (V.otra && q("#x-uf")) q("#x-uf").focus(); };
    if (q("#x-us")) {
      const par = (de, a, campo, otro) => { const f = AX.fases.find(x => String(x[campo] || "").toUpperCase() === de.toUpperCase()); return f && f[otro] ? String(f[otro]).toUpperCase() : ""; };
      q("#x-us").oninput = e => { V.us = e.target.value.toUpperCase(); const m = par(V.us, 0, "canal_sistema", "canal_fisico"); if (m && !q("#x-uf").value.trim()) { V.uf = m; q("#x-uf").value = m; } };
      q("#x-uf").oninput = e => { V.uf = e.target.value.toUpperCase(); const m = par(V.uf, 0, "canal_fisico", "canal_sistema"); if (m && !q("#x-us").value.trim()) { V.us = m; q("#x-us").value = m; } };
      if (q("#x-ult")) q("#x-ult").onclick = () => { V.us = V.ultU.us || ""; V.uf = V.ultU.uf || ""; q("#x-us").value = V.us; q("#x-uf").value = V.uf; };
    }
    cant.oninput = () => { const d = cant.value.replace(/\D/g, ""); if (d !== cant.value) cant.value = d; };
    q("#x-sn").onclick = () => { V.sn = !V.sn; if (V.sn) { V.hu = ""; } auxPintarValidar(); if (V.sn) sku.focus(); };
    sku.oninput = () => { clearTimeout(tSku); if (sku.value.trim().length >= 7) tSku = setTimeout(() => { if (q("#x-sku") === sku) auxBuscar(); }, 350); };
    sku.onkeydown = e => { if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); clearTimeout(tSku); auxBuscar(); } };
    sku.onchange = () => { clearTimeout(tSku); if (!V.mara || V.mara.codigo !== sku.value.trim()) auxBuscar(); };
    cant.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); auxAgregar(); } };
    q("#x-add").onclick = auxAgregar;
    r.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { V.items.splice(Number(b.dataset.del), 1); auxPintarValidar(); });
    q("#x-fpal").onclick = auxFinalizarPaleta;
    q("#x-borrar").onclick = auxBorrar;
    q("#x-menu").onclick = auxMenu;
    q("#x-fin").onclick = auxFinalizarFase;
    q("#x-volver").onclick = () => { if (V.items.length && !confirm("Tienes productos sin guardar en esta paleta. ¿Salir de todos modos?")) return; AX.V = null; auxLista(true); };
    (V.sn || V.hu ? sku : hu).focus();
  }
  function auxMsg(t, cls) { const m = q("#x-msg"); if (!m) return; m.className = "msg " + (cls || ""); m.textContent = t || ""; }
  async function auxBuscar() {
    const V = AX.V; if (!V || !q("#x-sku")) return;
    const c = (q("#x-sku").value || "").trim().toUpperCase().replace(/^S/, "").replace(/[^A-Z0-9]/g, "");
    if (!c) { V.mara = null; q("#x-uma").value = ""; q("#x-desc").value = ""; return; }
    if (V.mara && V.mara.codigo === c && q("#x-desc").value) { q("#x-cant").focus(); return; }
    const { data, error } = await sb().rpc("val_buscar_producto", { p_txt: c });
    if (!q("#x-sku")) return; // la pantalla cambió mientras buscaba
    if (error) return auxMsg("No se pudo buscar el código: " + error.message, "bad");
    if (!data || !data.length) { V.mara = null; q("#x-uma").value = ""; q("#x-desc").value = ""; return auxMsg("Código no encontrado en el catálogo (MARA). Revisa el SKU/EAN o avisa a la administradora.", "bad"); }
    V.mara = data[0]; q("#x-sku").value = V.mara.codigo; q("#x-uma").value = V.mara.uma || ""; q("#x-desc").value = V.mara.descripcion; auxMsg("");
    q("#x-cant").focus();
  }
  async function auxAgregar() {
    const V = AX.V; if (!V.mara) await auxBuscar(); if (!V.mara) return;
    const n = Number(q("#x-cant").value);
    if (!q("#x-cant").value || !Number.isInteger(n) || n < 1) return auxMsg("Escribe una cantidad entera mayor a 0.", "bad");
    V.items.push({ codigo: V.mara.codigo, desc: V.mara.descripcion, cant: n }); V.mara = null;
    auxPintarValidar(); q("#x-sku").focus();
  }
  async function auxFinalizarPaleta() {
    const V = AX.V, huv = V.sn ? "SN" : (V.hu || "").trim();
    if (!huv) return auxMsg("Escanee el HU de la paleta o pulse SN si no tiene etiqueta.", "bad");
    if (!V.items.length) return auxMsg("Agrega al menos un producto a la paleta.", "bad");
    if (V.otra && !(V.us || "").trim() && !(V.uf || "").trim()) return auxMsg("Escribe en qué ubicación (sistema o física) encontraste la paleta.", "bad");
    const n = V.editando || V.sig, b = q("#x-fpal"); b.disabled = true;
    const { error } = await rpcGuardarPaleta({ p_fase: V.fase, p_paleta: n, p_hu: huv, p_items: V.items.map(i => ({ codigo: i.codigo, desc: i.desc, cant: i.cant })), p_motivo: V.editando ? "Corrección del validador" : null, p_ubic_sis: V.otra ? (V.us || "").trim() : null, p_ubic_fis: V.otra ? (V.uf || "").trim() : null });
    b.disabled = false;
    if (error) return auxMsg(error.message, "bad");
    toast("Paleta " + n + " guardada ✔");
    if (V.otra && (V.us || V.uf)) V.ultU = { us: V.us, uf: V.uf };
    V.items = []; V.hu = ""; V.sn = false; V.mara = null; V.editando = null; V.ed = null; V.otra = false; V.us = ""; V.uf = "";
    await auxCargarPaletas(); auxPintarValidar();
  }
  async function auxBorrar() {
    const V = AX.V;
    if (V.editando) {
      if (!confirm("¿Borrar la paleta " + V.editando + " completa?")) return;
      const { error } = await sb().rpc("val_borrar_paleta", { p_fase: V.fase, p_paleta: V.editando });
      if (error) return auxMsg(error.message, "bad");
      toast("Paleta " + V.editando + " borrada"); V.editando = null; V.items = []; V.hu = ""; V.sn = false;
      await auxCargarPaletas(); return auxPintarValidar();
    }
    if (V.items.length || V.hu || V.sn) { if (!confirm("¿Borrar lo que llevas en esta paleta?")) return; }
    V.items = []; V.hu = ""; V.sn = false; V.mara = null; auxPintarValidar();
  }
  /* ---- Pantalla REGISTROS: estado por código (solo palabras), total del viaje y edición de paletas ---- */
  function auxMenu() { AX.V.tabReg = AX.V.tabReg || "FASE"; auxRegistros(AX.V.tabReg); }
  const ESTADO_COLOR = { CUADRADO: "#00a862", FALTANTE: "#e30a17", SOBRANTE: "#d98a00", PENDIENTE: "#666", "NO PERTENECE": "#7b3fe4", "EN OTRA FASE": "#0b6fc2", "DE OTRA FASE": "#0b6fc2", AJUSTE: "#0a8f8f" };
  async function auxRegistros(tab) {
    const V = AX.V, i = V.info, r = aroot(); V.tabReg = tab;
    const pk = i.pk === "EN CURSO" ? '<div class="pk ab">⏳ Picking en curso: ' + i.tareas_abiertas + " tareas abiertas (* = se compara con lo previsto)</div>" : i.pk === "CONFIRMADA" ? '<div class="pk ok">✅ Picking confirmado</div>' : '<div class="pk no">📄 Sin picking: se compara solo por códigos</div>';
    r.innerHTML = marco('<h1 style="font-weight:700;margin:6px 0">REGISTROS</h1><div class="fofase" style="text-align:center;color:#111">FO: ' + E(i.fo || "-") + " · FASE: " + E(V.fase) + '</div><div style="text-align:center;color:#666;font-size:14px">SIST: ' + E(i.canal_sistema || "-") + " | " + E(i.canal_fisico || "-") + "</div>" +
      '<div class="tabs"><button data-rt="FASE" class="' + (tab === "FASE" ? "on" : "") + '">Esta fase</button><button data-rt="FO" class="' + (tab === "FO" ? "on" : "") + '">Total FO</button><button data-rt="PAL" class="' + (tab === "PAL" ? "on" : "") + '">Paletas</button>' + (i.estado === "CERRADO" ? '<button data-rt="REP" class="' + (tab === "REP" ? "on" : "") + '">Reporte</button>' : "") + "</div>" +
      pk + '<div id="rg-cuerpo"><p style="text-align:center;color:#777">Cargando…</p></div>' +
      '<div class="fixbar">' + (V.soloVer || i.estado === "CERRADO" ? "" : '<a id="rg-seguir" class="seg">↩ Seguir validando</a>') + '<a id="rg-volver">🏠 Volver al menú</a></div><div style="height:50px"></div>');
    r.querySelectorAll("[data-rt]").forEach(b => b.onclick = () => auxRegistros(b.dataset.rt));
    const sg = q("#rg-seguir"); if (sg) sg.onclick = () => { V.tabReg = "FASE"; V.ed = null; auxPintarValidar(); };
    q("#rg-volver").onclick = () => { if (V.items && V.items.length && !confirm("Tienes productos sin guardar en la paleta que estabas armando. ¿Salir de todos modos?")) return; AX.V = null; auxLista(true); };
    if (tab === "PAL") return auxPaletasEditor();
    if (tab === "REP") return auxReporte();
    const { data, error } = await sb().rpc("val_estado_codigos", { p_fase: V.fase, p_vista: tab });
    if (V.tabReg !== tab) return;
    const cu = q("#rg-cuerpo"); if (!cu) return;
    if (error) { cu.innerHTML = '<div class="msg bad">' + E(error.message) + "</div>"; return; }
    const filas = (data || []).slice().sort((a, b) => ((b.reg > 0) - (a.reg > 0))), ok = filas.filter(x => x.status === "CUADRADO").length, solo = V.soloDif === true;   // lo ya registrado va primero
    await auxCargarPaletas(); if (V.tabReg !== tab || !q("#rg-cuerpo")) return;
    const dePal = {}; V.paletas.forEach(p => p.items.forEach(it => { (dePal[it.codigo] = dePal[it.codigo] || []).push({ paleta: p.paleta, hu: p.hu, cant: it.cant }); }));
    V.abierto = V.abierto || {};
    const pintar = () => {
      cu.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><span class="chip ok">' + ok + "/" + filas.length + ' códigos cuadrados</span><span class="chip mal">' + (filas.length - ok) + ' con diferencia</span></div>' +
        '<label style="display:flex;gap:8px;align-items:center;font-weight:400;margin:6px 0"><input type="checkbox" id="rg-solo" style="width:auto;margin:0"' + (V.soloDif ? " checked" : "") + "> Mostrar solo diferencias</label>" +
        "<table><tr><th>Código</th><th>Bultos</th><th>Status</th></tr>" +
        (filas.filter(x => !V.soloDif || x.status !== "CUADRADO").map(x => { const ps = dePal[x.codigo] || [], ab = !!V.abierto[x.codigo]; return "<tr class='fcod" + (ps.length ? " tap" : "") + "' data-c='" + E(x.codigo) + "'><td><b>" + E(x.codigo) + '</b><div class="d">' + E(x.descripcion || "") + "</div>" + (ps.length ? '<div class="pals">' + (ab ? "▾ " : "▸ ") + "en " + ps.length + " paleta" + (ps.length > 1 ? "s" : "") + ": " + ps.map(p => "P" + p.paleta).join(", ") + "</div>" : "") + "</td><td><b>" + x.reg + "</b>" + (x.comparado ? ' <span style="color:#d98a00;font-weight:800">*</span>' : "") + '</td><td style="font-weight:800;color:' + (ESTADO_COLOR[x.status] || "#333") + '">' + E(x.status) + "</td></tr>" + (ab && ps.length ? "<tr class='det'><td colspan='3'>" + ps.map(p => "<div class='pl'><b>Paleta " + p.paleta + "</b> · HU " + E(p.hu) + " · <b>" + p.cant + "</b> bultos</div>").join("") + "</td></tr>" : ""); }).join("") || '<tr><td colspan="3" style="color:#888">Sin códigos para mostrar.</td></tr>') + "</table>";
      q("#rg-solo").onchange = e => { V.soloDif = e.target.checked; pintar(); };
      cu.querySelectorAll("tr.tap").forEach(tr => tr.onclick = () => { const c = tr.dataset.c; V.abierto[c] = !V.abierto[c]; pintar(); });
    };
    pintar();
  }
  async function auxReporte() {
    const V = AX.V, cu = q("#rg-cuerpo");
    const { data, error } = await sb().rpc("val_vista_stock", { p_fase: V.fase, p_vista: "FASE" });
    if (V.tabReg !== "REP" || !cu) return;
    if (error) { cu.innerHTML = '<div class="msg bad">' + E(error.message) + "</div>"; return; }
    cu.innerHTML = '<p class="hint">Reporte de la fase cerrada: lo solicitado vs. lo que validaste, con los comentarios de la asistente.</p>' + tablaStockHTML(data || [], false);
  }
  function tablaStockHTML(filas, ancho) {
    return '<div style="overflow-x:auto"><table class="tbl-stock"><tr><th>Código</th><th>UN</th><th>Solic.</th><th>Conteo</th><th>Dif.</th><th>Status</th><th>Comentario</th></tr>' +
      (filas.map(x => "<tr><td><b>" + E(x.codigo) + '</b><div class="d">' + E(x.descripcion || "") + "</div></td><td>" + E(x.un || "") + "</td><td>" + x.solicitado + "</td><td><b>" + x.contado + "</b></td><td style='font-weight:800;color:" + (x.diferencia < 0 ? "#e30a17" : x.diferencia > 0 ? "#d98a00" : "#00a862") + "'>" + (x.diferencia > 0 ? "+" : "") + x.diferencia + '</td><td style="font-weight:800;color:' + (ESTADO_COLOR[x.status] || "#333") + '">' + E(x.status) + '</td><td class="d" style="min-width:140px">' + E(x.comentario || "") + "</td></tr>").join("") || '<tr><td colspan="7" style="color:#888">Sin filas.</td></tr>') + "</table></div>";
  }
  function auxPaletasEditor() {
    const V = AX.V;
    editorPaletas(q("#rg-cuerpo"), { fase: V.fase, paletas: V.paletas, st: V, editable: !(V.soloVer || V.info.estado === "CERRADO"), recargar: async () => { await auxCargarPaletas(); auxRegistros("PAL"); } });
  }
  /* Editor de paletas (lo usan el validador antes de cerrar y el personal en cualquier momento) */
  function editorPaletas(cu, ctx) {
    const V = ctx.st;
    if (!V.ed) V.ed = ctx.paletas.map(p => ({ paleta: p.paleta, hu: p.hu, otra: !!(p.us || p.uf), us: p.us || "", uf: p.uf || "", items: p.items.map(x => ({ codigo: x.codigo, desc: x.desc, cant: x.cant })), nc: "", nq: "", msg: "" }));
    const tot = p => p.items.reduce((t, x) => t + (Number(x.cant) || 0), 0);
    if (!ctx.editable) {
      cu.innerHTML = (ctx.paletas.length ? ctx.paletas.map(p => '<div class="palc"><div class="ph"><b>PALETA ' + p.paleta + "</b><b>" + tot(p) + ' bultos</b></div><div style="font-weight:800;margin-bottom:4px">HU ' + E(p.hu) + "</div>" +
        p.items.map(x => '<div class="it" style="grid-template-columns:1fr auto"><div><b>' + E(x.codigo) + "</b><small>" + E(x.desc) + "</small></div><b style='font-size:18px'>" + x.cant + "</b></div>").join("") + "</div>").join("") : '<p style="text-align:center;color:#777">Todavía no hay paletas guardadas.</p>');
      return;
    }
    const pintar = () => {
      cu.innerHTML = (V.ed.length ? V.ed.map((p, pi) => '<div class="palc"><div class="ph"><b>PALETA ' + p.paleta + "</b><b>" + tot(p) + ' bultos</b></div>' +
        '<div class="hurow2"><label>HU</label><input data-hu="' + pi + '" value="' + E(p.hu) + '" autocapitalize="characters"></div>' +
        '<label class="chk" style="font-size:13px;margin:4px 0"><input type="checkbox" data-ot="' + pi + '"' + (p.otra ? " checked" : "") + '> ⇄ Encontrada en otra ubicación</label>' +
        (p.otra ? '<div class="addrow"><input data-us="' + pi + '" placeholder="Ubicación sistema" value="' + E(p.us) + '" autocapitalize="characters"><input data-uf="' + pi + '" placeholder="Ubicación física" value="' + E(p.uf) + '" autocapitalize="characters"></div>' : "") +
        p.items.map((x, k) => '<div class="it"><div><b>' + E(x.codigo) + '</b><small>' + E(x.desc) + '</small></div><input type="text" inputmode="numeric" pattern="[0-9]*" data-q="' + pi + "|" + k + '" value="' + x.cant + '"><button class="ic" data-x="' + pi + "|" + k + '">🗑️</button></div>').join("") +
        '<div class="addrow"><input data-nc="' + pi + '" placeholder="+ Código o EAN" value="' + E(p.nc) + '" autocapitalize="characters"><input data-nq="' + pi + '" type="text" inputmode="numeric" pattern="[0-9]*" placeholder="Cant." value="' + E(p.nq) + '"><button class="btn w" data-add="' + pi + '">Agregar</button></div>' +
        (p.msg ? '<div class="msg bad">' + E(p.msg) + "</div>" : "") + '<button class="btn" data-save="' + pi + '">Guardar paleta ' + p.paleta + "</button></div>").join("") : '<p style="text-align:center;color:#777">Todavía no hay paletas guardadas.</p>');
      cu.querySelectorAll("[data-hu]").forEach(e => e.oninput = () => { V.ed[+e.dataset.hu].hu = e.value.toUpperCase().replace(/\s/g, ""); });
      cu.querySelectorAll("[data-ot]").forEach(e => e.onchange = () => { const p = V.ed[+e.dataset.ot]; p.otra = e.checked; if (!p.otra) { p.us = ""; p.uf = ""; } pintar(); });
      cu.querySelectorAll("[data-us]").forEach(e => e.oninput = () => { V.ed[+e.dataset.us].us = e.value.toUpperCase(); });
      cu.querySelectorAll("[data-uf]").forEach(e => e.oninput = () => { V.ed[+e.dataset.uf].uf = e.value.toUpperCase(); });
      cu.querySelectorAll("[data-q]").forEach(e => e.onchange = () => { const [a, b] = e.dataset.q.split("|"); V.ed[+a].items[+b].cant = e.value; pintar(); });
      cu.querySelectorAll("[data-nc]").forEach(e => e.oninput = () => { V.ed[+e.dataset.nc].nc = e.value; });
      cu.querySelectorAll("[data-nq]").forEach(e => e.oninput = () => { V.ed[+e.dataset.nq].nq = e.value; });
      cu.querySelectorAll("[data-x]").forEach(e => e.onclick = () => { const [a, b] = e.dataset.x.split("|"); V.ed[+a].items.splice(+b, 1); pintar(); });
      cu.querySelectorAll("[data-add]").forEach(e => e.onclick = async () => {
        const p = V.ed[+e.dataset.add], c = (p.nc || "").trim().toUpperCase().replace(/^S/, "").replace(/[^A-Z0-9]/g, ""), n = Number(p.nq); p.msg = "";
        if (!c) { p.msg = "Escribe el código o EAN."; return pintar(); }
        if (!p.nq || !Number.isInteger(n) || n < 1) { p.msg = "Escribe una cantidad entera mayor a 0."; return pintar(); }
        const { data, error } = await sb().rpc("val_buscar_producto", { p_txt: c });
        if (error || !data || !data.length) { p.msg = "Código no encontrado en el catálogo (MARA)."; return pintar(); }
        const ya = p.items.find(x => x.codigo === data[0].codigo); if (ya) ya.cant = (Number(ya.cant) || 0) + n; else p.items.push({ codigo: data[0].codigo, desc: data[0].descripcion, cant: n });
        p.nc = ""; p.nq = ""; pintar();
      });
      cu.querySelectorAll("[data-save]").forEach(e => e.onclick = async () => {
        const p = V.ed[+e.dataset.save]; p.msg = "";
        const malos = p.items.some(x => !Number.isInteger(Number(x.cant)) || Number(x.cant) < 1);
        if (!p.hu) { p.msg = "La paleta necesita un HU (o escribe SN)."; return pintar(); }
        if (!p.items.length) {
          if (!confirm("La paleta " + p.paleta + " quedó sin productos. ¿Borrarla completa?")) return;
          const { error } = await sb().rpc("val_borrar_paleta", { p_fase: ctx.fase, p_paleta: p.paleta });
          if (error) { p.msg = error.message; return pintar(); }
          toast("Paleta " + p.paleta + " borrada"); V.ed = null; return ctx.recargar();
        }
        if (malos) { p.msg = "Todas las cantidades deben ser enteros mayores a 0."; return pintar(); }
        if (p.otra && !(p.us || "").trim() && !(p.uf || "").trim()) { p.msg = "Escribe la ubicación (sistema o física) donde se encontró."; return pintar(); }
        e.disabled = true;
        const { error } = await rpcGuardarPaleta({ p_fase: ctx.fase, p_paleta: p.paleta, p_hu: p.hu, p_items: p.items.map(x => ({ codigo: x.codigo, desc: x.desc, cant: Number(x.cant) })), p_motivo: ctx.motivo || "Corrección del validador", p_ubic_sis: p.otra ? (p.us || "").trim() : null, p_ubic_fis: p.otra ? (p.uf || "").trim() : null });
        if (error) { p.msg = error.message; return pintar(); }
        toast("Paleta " + p.paleta + " guardada ✔"); V.ed = null; ctx.recargar();
      });
    };
    pintar();
  }
  async function auxFinalizarFase() {
    const V = AX.V;
    if (V.items.length) return auxMsg("Tienes productos sin guardar: pulsa «Finalizar paleta» primero.", "bad");
    if (!V.paletas.length) return auxMsg("No has registrado ninguna paleta.", "bad");
    if (!confirm("¿Finalizar la auditoría de la fase " + V.fase + "?\n\nPaletas registradas: " + V.paletas.length + ".\nYa no podrás agregar ni corregir paletas.")) return;
    const coment = prompt("Comentario de la fase (opcional)", "Sin novedad");
    if (coment === null) return;
    try { if (coment.trim()) await sb().rpc("val_fase_comentario", { p_fase: V.fase, p_texto: coment }); } catch (e) { /* el comentario no frena el cierre */ }
    const { error } = await sb().rpc("val_finalizar_fase", { p_fase: V.fase });
    if (error) return auxMsg(error.message, "bad");
    toast("Fase finalizada ✔"); AX.V = null; auxLista(true);
  }

  /* ======================================================================
     STAFF (asistentes y administradora)
     ====================================================================== */
  const ST = { tab: "fases", S: { fil: "N", dia: "" }, fases: [], esAdmin: false, yo: "", fos: [], ultimo: null };
  const CARGAS = [
    { id: "DRIVE", t: "Viajes y fases (carga manual)", d: "Normalmente NO hace falta: el Drive de Despacho se conecta solo (ver pestaña Fases). Úsalo solo si necesitas cargar a mano la hoja DRIVE o L400.", hojas: ["DRIVE", "DINAMICA DRIVE"] },
    { id: "MARA", t: "Catálogo MARA (mensual)", d: "Se queda guardado y la app trabaja con él hasta que subas el del mes siguiente, que reemplaza al anterior.", hojas: ["MARA"] },
    { id: "STOCK", t: "STOCK ENTREGAS", d: "Export de SAP con las entregas (lo solicitado). Reemplaza lo anterior.", hojas: ["STOCK ENTREGAS", "STOCK"] },
    { id: "MONITOR", t: "MONITOR (entrega → viaje)", d: "Columnas Entrega y Orden de flete (FO). Sirve para ubicar cada entrega en su viaje.", hojas: ["MONITOR"] },
    { id: "PICKING", t: "PICKING", d: "Export de tareas de almacén. Reemplaza solo las fases que vengan en el archivo.", hojas: ["PICKING"] },
    { id: "USUARIOS", t: "Colaboradores (picadores)", d: "Usuario SAP (E_xxx) y nombre, para saber quién se equivocó.", hojas: ["USUARIOS", "USUARIOS EWM", "COLABORADOR"] }
  ];

  async function staffRender(main, yo, esAdmin) {
    ST.esAdmin = esAdmin; ST.yo = yo;
    main.innerHTML = '<div class="vs"><div class="tarjeta encabezado"><div class="migas"><a href="#inicio">Inicio</a> / <a href="#inventario">Inventario</a> / Validación Outbound</div>' +
      "<h2>Validación ciega de canales Outbound</h2><p>Sigue las validaciones, carga tus Excel y descarga el cruce de cada viaje.</p></div>" +
      '<div class="tabs-vs"><button data-t="fases" class="' + (ST.tab === "fases" ? "on" : "") + '">📋 Fases</button>' +
      (esAdmin ? '<button data-t="cargar" class="' + (ST.tab === "cargar" ? "on" : "") + '">⬆️ Cargar datos</button>' : "") +
      '<button data-t="cruce" class="' + (ST.tab === "cruce" ? "on" : "") + '">📥 Cruce y descarga</button></div><div id="vs-cuerpo"></div></div>';
    main.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { ST.tab = b.dataset.t; staffRender(main, yo, esAdmin); });
    const c = q("#vs-cuerpo");
    if (ST.tab === "cargar" && esAdmin) return staffCargar(c);
    if (ST.tab === "cruce") return staffCruce(c);
    return staffFases(c);
  }

  /* ---- Fases ---- */
  async function staffFases(c) {
    c.innerHTML = '<p class="rel">Cargando…</p>';
    const { data, error } = await sb().rpc("val_fases_lista");
    if (error) { c.innerHTML = '<div class="avisos">No se pudo cargar: ' + E(error.message) + "</div>"; return; }
    ST.fases = data || [];
    let banner = "";
    try {
      const { data: cf } = await sb().from("val_config").select("clave,valor").in("clave", ["drive_ultima_sync", "drive_resumen"]), m = {}; (cf || []).forEach(x => m[x.clave] = x.valor);
      if (m.drive_ultima_sync) {
        const min = Math.round((Date.now() - new Date(m.drive_ultima_sync).getTime()) / 60000), viejo = min > 30;
        banner = '<div class="avisos" style="' + (viejo ? "" : "background:#e8f6ee;border-color:#b9e3c9;color:#0a6b3f") + '">' + (viejo ? "⚠ " : "🔄 ") + "Drive de Despacho: última sincronización hace " + (min < 1 ? "menos de 1 minuto" : min < 90 ? min + " min" : Math.round(min / 60) + " h") + (m.drive_resumen ? " · " + E(m.drive_resumen) : "") + (viejo ? ". Revisa que el activador del Apps Script siga activo." : "") + "</div>";
      } else banner = '<div class="avisos">El Drive de Despacho aún no está conectado. Sigue los pasos de «sincronizar_drive.gs», o sube la hoja DRIVE en «Cargar datos».</div>';
    } catch (e) { /* sin banner */ }
    const pintar = () => {
      c.innerHTML = banner + '<div class="vx" style="max-width:640px">' + barraFiltros(ST.fases, ST.S) + listaHTML(ST.fases, ST.S, { staff: true, yo: ST.yo, admin: ST.esAdmin }) + "</div>";
      enlazarFiltros(c, ST.S, pintar);
      c.querySelectorAll(".card[data-fase]").forEach(card => card.onclick = ev => { if (ev.target.closest("details,button,a,input")) return; staffFaseDetalle(c, card.dataset.fase); });
      c.querySelectorAll("[data-cruce]").forEach(b => b.onclick = ev => { ev.stopPropagation(); ST.tab = "cruce"; ST.fo = b.dataset.cruce; staffRender(q("#principal"), ST.yo, ST.esAdmin); });
      c.querySelectorAll("[data-sinstock]").forEach(b => b.onclick = ev => { ev.stopPropagation(); alert("Este viaje todavía no tiene STOCK ENTREGA ni PICKING cargado, así que no se puede cruzar. " + (ST.esAdmin ? "Ve a «Cargar datos» y sube el STOCK ENTREGA." : "Pídele a la administradora que lo suba.")); if (!ST.esAdmin) return; ST.tab = "cargar"; staffRender(q("#principal"), ST.yo, ST.esAdmin); });
      const accion = (sel, texto, rpc, ok) => c.querySelectorAll(sel).forEach(b => b.onclick = async ev => {
        ev.stopPropagation();
        const fa = b.dataset[sel.replace(/^\[data-|\]$/g, "")];
        if (!confirm(texto(fa))) return;
        const { error: e3 } = await sb().rpc(rpc, { p_fase: fa });
        if (e3) return alert(e3.message); toast(ok); staffFases(c);
      });
      accion("[data-eliminar]", fa => "¿Estás segura de eliminar la fase " + fa + "?\n\nSe borrarán también su stock, su picking, lo contado por los auxiliares y sus comentarios. No se puede deshacer.", "val_fase_eliminar", "Fase eliminada");
      accion("[data-borrarreg]", fa => "¿Borrar TODO lo contado en la fase " + fa + "?\n\nSe borrarán las paletas registradas por el validador y la fase vuelve a PENDIENTE. No se puede deshacer.", "val_fase_borrar_registros", "Registros borrados");
      accion("[data-borrarpk]", fa => "¿Borrar el picking cargado de la fase " + fa + "?\n\nLa fase se cruzará solo por códigos hasta que vuelvas a subir el picking.", "val_fase_borrar_picking", "Picking borrado");
      c.querySelectorAll("[data-reabrir]").forEach(b => b.onclick = async ev => {
        ev.stopPropagation();
        if (!confirm("¿Reabrir la fase " + b.dataset.reabrir + "? Volverá a estar EN PROCESO.")) return;
        const { error: e2 } = await sb().rpc("val_reabrir_fase", { p_fase: b.dataset.reabrir });
        if (e2) return alert(e2.message); toast("Fase reabierta"); staffFases(c);
      });
    };
    if (!ST.fases.length) { c.innerHTML = '<div class="caja"><h4>Aún no hay fases</h4><p>Entra a «Cargar datos» y sube tu hoja DRIVE para crear los viajes y fases.</p></div>'; return; }
    pintar();
  }

  /* ---- Cargar datos ---- */
  function leerArchivo(file, hojas) {
    return file.arrayBuffer().then(buf => {
      const wb = XLSX.read(buf, { type: "array", cellDates: false });
      const nombres = wb.SheetNames, norm = x => String(x).trim().toUpperCase();
      let hoja = null; for (const h of hojas) { const f = nombres.find(n => norm(n) === h); if (f) { hoja = f; break; } }
      if (!hoja) hoja = nombres[0];
      return { hoja, aoa: XLSX.utils.sheet_to_json(wb.Sheets[hoja], { header: 1, raw: true, defval: "" }) };
    });
  }
  async function porLotes(filas, n, fn, progreso) {
    for (let i = 0; i < filas.length; i += n) { await fn(filas.slice(i, i + n)); if (progreso) progreso(Math.min(i + n, filas.length), filas.length); }
  }
  const ok = (r, t) => { r.className = "res ok"; r.textContent = t; };
  const mal = (r, t) => { r.className = "res bad"; r.textContent = t; };

  function staffCargar(c) {
    c.innerHTML = '<p class="rel">Sube tus archivos de Excel (.xlsx, .xls o .csv). Si el libro trae varias hojas, el sistema usa la que se llama igual que el tipo de dato. Orden recomendado: DRIVE → MARA → MONITOR → STOCK → PICKING → Colaboradores.</p><div class="cajas">' +
      CARGAS.map(x => '<div class="caja"><h4>' + E(x.t) + "</h4><p>" + E(x.d) + '</p><input type="file" accept=".xlsx,.xls,.csv" data-f="' + x.id + '">' +
        (x.id === "PICKING" ? '<label style="font-size:12px"><input type="checkbox" id="chk-reemp"> También reemplazar fases ya confirmadas</label><br>' : "") +
        '<button class="btn-v" data-go="' + x.id + '" disabled>Cargar</button><div class="res" id="res-' + x.id + '"></div></div>').join("") + "</div>";
    estadoCargas(c);
    const archivos = {};
    c.querySelectorAll("[data-f]").forEach(inp => inp.onchange = async () => {
      const id = inp.dataset.f, def = CARGAS.find(x => x.id === id), res = q("#res-" + id), btn = c.querySelector('[data-go="' + id + '"]'); btn.disabled = true; archivos[id] = null;
      if (!inp.files[0]) return;
      try {
        const { hoja, aoa } = await leerArchivo(inp.files[0], def.hojas);
        const P = { DRIVE: CARGAS_PARSE.parseDrive, MARA: CARGAS_PARSE.parseMara, STOCK: CARGAS_PARSE.parseStock, MONITOR: CARGAS_PARSE.parseMonitor, PICKING: CARGAS_PARSE.parsePicking, USUARIOS: CARGAS_PARSE.parseUsuarios }[id];
        const filas = P(aoa); archivos[id] = filas; btn.disabled = false;
        ok(res, "Hoja «" + hoja + "»: " + filas.length + " filas listas para cargar." + (id === "PICKING" ? "\nFases en el archivo: " + new Set(filas.map(f => f.fase)).size : ""));
      } catch (e) { mal(res, e.message || String(e)); }
    });
    c.querySelectorAll("[data-go]").forEach(b => b.onclick = async () => {
      const id = b.dataset.go, res = q("#res-" + id); if (!archivos[id]) return;
      b.disabled = true; res.className = "res"; res.textContent = "Cargando…";
      try { const msg = await CARGADORES[id](archivos[id], t => { res.textContent = t; }); ok(res, msg); }
      catch (e) { mal(res, "No se pudo cargar: " + (e.message || e)); } finally { b.disabled = false; }
    });
  }
  const CARGAS_PARSE = window.CARGAS;
  // "Actualmente en la app: N registros" en cada tarjeta de carga
  async function estadoCargas(c) {
    const tablas = { DRIVE: "val_fases", MARA: "val_mara", STOCK: "val_esperado", MONITOR: "val_monitor", PICKING: "val_picking", USUARIOS: "val_picadores" }, ETQ = { DRIVE: "fases", MARA: "productos", STOCK: "líneas", MONITOR: "entregas", PICKING: "tareas", USUARIOS: "usuarios" };
    let fMara = "";
    try { const { data } = await sb().from("val_config").select("valor").eq("clave", "mara_ultima_carga").limit(1); if (data && data[0]) fMara = fmtTs(data[0].valor).slice(0, 10); } catch (e) {}
    const { data: CNT } = await sb().rpc("val_conteos");
    for (const id of Object.keys(tablas)) {
      try {
        let count = CNT ? CNT[tablas[id]] : undefined;
        if (count === undefined) { const r0 = await sb().from(tablas[id]).select("*", { count: "exact", head: true }); if (r0.error) throw r0.error; count = r0.count; }
        const b = c.querySelector('[data-go="' + id + '"]'); if (!b) continue;
        const d = document.createElement("div"); d.className = "rel"; d.style.cssText = "margin:4px 0 0;font-size:12px;font-weight:700";
        d.textContent = "En la app ahora: " + count + " " + ETQ[id] + (id === "MARA" && fMara ? " · cargado el " + fMara : ""); b.parentNode.insertBefore(d, b.nextSibling);
      } catch (e) { /* sin dato */ }
    }
  }
  const CARGADORES = {
    async MARA(filas, prog) {
      await porLotes(filas, 500, async lote => { const { error } = await sb().from("val_mara").upsert(lote, { onConflict: "codigo" }); if (error) throw error; }, (a, b) => prog("MARA: " + a + " de " + b + "…"));
      // el catálogo nuevo reemplaza al anterior: se quitan los códigos que ya no vienen
      const nuevos = new Set(filas.map(f => f.codigo)), viejos = await leerTodo((a, b) => sb().from("val_mara").select("codigo").order("codigo").range(a, b)), sobran = viejos.map(v => v.codigo).filter(c => !nuevos.has(c));
      await porLotes(sobran, 150, async lote => { const { error } = await sb().from("val_mara").delete().in("codigo", lote); if (error) throw error; });
      await sb().from("val_config").upsert({ clave: "mara_ultima_carga", valor: new Date().toISOString(), actualizado: new Date().toISOString() }, { onConflict: "clave" });
      return "MARA: " + filas.length + " productos vigentes" + (sobran.length ? " (se quitaron " + sobran.length + " códigos del catálogo anterior)" : "") + ". La app trabajará con este catálogo hasta que subas el próximo.";
    },
    async DRIVE(filas) {
      const ex = await leerTodo((a, b) => sb().from("val_fases").select("fase,estado,fo,canal_sistema,canal_fisico,cono").order("fase").range(a, b)), M = {}; ex.forEach(f => M[f.fase] = f);
      const nuevas = [], upd = [];
      filas.forEach(f => { const o = M[f.fase];
        if (!o) nuevas.push({ fase: f.fase, fo: f.fo || null, canal_sistema: f.canal_sistema || null, canal_fisico: f.canal_fisico || null, cono: f.cono || null, origen: "drive" });
        else { const c = {}; ["fo", "canal_sistema", "canal_fisico", "cono"].forEach(k => { if (f[k] && f[k] !== (o[k] || "")) c[k] = f[k]; }); if (Object.keys(c).length && (o.estado !== "CERRADO" || ["fo", "canal_sistema", "canal_fisico", "cono"].some(k => !o[k] && c[k]))) upd.push([f.fase, o.estado === "CERRADO" ? Object.fromEntries(Object.entries(c).filter(([k]) => !o[k])) : c]); } });
      await porLotes(nuevas, 300, async lote => { const { error } = await sb().from("val_fases").insert(lote); if (error) throw error; });
      for (const [fase, c] of upd) { if (!Object.keys(c).length) continue; const { error } = await sb().from("val_fases").update(c).eq("fase", fase); if (error) throw error; }
      return "DRIVE: " + nuevas.length + " fases nuevas, " + upd.length + " actualizadas, " + (filas.length - nuevas.length - upd.length) + " sin cambios.";
    },
    async MONITOR(filas, prog) {
      await porLotes(filas, 500, async lote => { const { error } = await sb().from("val_monitor").upsert(lote, { onConflict: "entrega" }); if (error) throw error; }, (a, b) => prog("MONITOR: " + a + " de " + b + "…"));
      const porFo = {}; filas.forEach(f => (porFo[f.fo] = porFo[f.fo] || []).push(f.entrega));
      for (const fo of Object.keys(porFo)) { const { error } = await sb().from("val_esperado").update({ fo }).in("entrega", porFo[fo]); if (error) throw error; }
      return "MONITOR: " + filas.length + " entregas asignadas a " + Object.keys(porFo).length + " viajes.";
    },
    async STOCK(filas, prog) {
      const mon = await leerTodo((a, b) => sb().from("val_monitor").select("entrega,fo").order("entrega").range(a, b)), MM = {}; mon.forEach(m => MM[m.entrega] = m.fo);
      const rows = filas.map(f => ({ fo: f.fo && !isNaN(Number(f.fo)) ? f.fo : (MM[f.entrega] || null), fase: f.fase && !isNaN(Number(f.fase)) ? f.fase : null, entrega: f.entrega, documento_compra: f.documento_compra,
        material: f.material, descripcion: f.descripcion, un: f.un, cantidad: f.cantidad, peso: f.peso }));
      const sinFo = rows.filter(r => !r.fo).length;
      const { error: e0 } = await sb().from("val_esperado").delete().gte("id", 0); if (e0) throw e0;
      await porLotes(rows, 500, async lote => { const { error } = await sb().from("val_esperado").insert(lote); if (error) throw error; }, (a, b) => prog("STOCK: " + a + " de " + b + "…"));
      // viajes con entregas pero sin ninguna fase conocida -> fase provisional SF<viaje>
      const ex = await leerTodo((a, b) => sb().from("val_fases").select("fase,fo").order("fase").range(a, b)), conFase = new Set(ex.map(f => f.fo).filter(Boolean)), nuevas = [];
      rows.forEach(r => { if (r.fase && !ex.some(f => f.fase === r.fase) && !nuevas.some(n => n.fase === r.fase) && r.fo) nuevas.push({ fase: r.fase, fo: r.fo, origen: "stock" }); });
      new Set(rows.filter(r => r.fo && !r.fase).map(r => r.fo)).forEach(fo => { if (!conFase.has(fo) && !nuevas.some(n => n.fo === fo)) nuevas.push({ fase: "SF" + fo, fo, origen: "stock" }); });
      if (nuevas.length) { const { error } = await sb().from("val_fases").insert(nuevas); if (error) throw error; }
      return "STOCK ENTREGAS: " + rows.length + " líneas de " + new Set(rows.map(r => r.entrega)).size + " entregas." + (sinFo ? "\n⚠ " + sinFo + " líneas no tienen viaje: carga también la hoja MONITOR y vuelve a cargar el stock." : "") + (nuevas.length ? "\nSe crearon " + nuevas.length + " fases nuevas." : "");
    },
    async PICKING(filas, prog) {
      const reemp = !!(q("#chk-reemp") && q("#chk-reemp").checked), fasesArch = Array.from(new Set(filas.map(f => f.fase)));
      const viejo = await leerTodo((a, b) => sb().from("val_picking").select("id,fase,status,fo").order("id").range(a, b)), conf = {}, foV = {};
      viejo.forEach(r => { if (!(r.fase in conf)) conf[r.fase] = true; const s = String(r.status || "").toUpperCase(); if (s !== "C" && s !== "A") conf[r.fase] = false; if (r.fo) foV[r.fase] = r.fo; });
      const omitidas = fasesArch.filter(fa => conf[fa] === true && !reemp), tomar = new Set(fasesArch.filter(fa => !omitidas.includes(fa)));
      const ff = await leerTodo((a, b) => sb().from("val_fases").select("fase,fo").order("fase").range(a, b)), foF = {}; ff.forEach(f => { if (f.fo) foF[f.fase] = f.fo; });
      const nuevas = filas.filter(f => tomar.has(f.fase)).map(f => Object.assign({}, f, { fo: f.fo || foF[f.fase] || foV[f.fase] || null }));
      const sinFo = Array.from(new Set(nuevas.filter(f => !f.fo).map(f => f.fase)));
      const lista = Array.from(tomar);
      for (let i = 0; i < lista.length; i += 40) { const { error } = await sb().from("val_picking").delete().in("fase", lista.slice(i, i + 40)); if (error) throw error; }
      await porLotes(nuevas, 500, async lote => { const { error } = await sb().from("val_picking").insert(lote); if (error) throw error; }, (a, b) => prog("PICKING: " + a + " de " + b + "…"));
      const crear = lista.filter(fa => !(fa in foF) && !ff.some(f => f.fase === fa)).map(fa => ({ fase: fa, fo: (nuevas.find(n => n.fase === fa) || {}).fo || null, origen: "picking" }));
      if (crear.length) { const { error } = await sb().from("val_fases").insert(crear); if (error) throw error; }
      return "PICKING: " + nuevas.length + " tareas cargadas en " + lista.length + " fases." + (omitidas.length ? "\nNo se tocaron por estar CONFIRMADAS (marca la casilla para reemplazarlas): " + omitidas.join(", ") : "") + (sinFo.length ? "\n⚠ Sin viaje (FO): " + sinFo.join(", ") + ". Carga el DRIVE y vuelve a cargar el picking." : "");
    },
    async USUARIOS(filas, prog) {
      await porLotes(filas, 500, async lote => { const { error } = await sb().from("val_picadores").upsert(lote, { onConflict: "usuario" }); if (error) throw error; }, (a, b) => prog("Colaboradores: " + a + " de " + b + "…"));
      return "Colaboradores: " + filas.length + " usuarios SAP cargados.";
    }
  };

  /* ---- Cruce y descarga ---- */
  async function staffCruce(c) {
    c.innerHTML = '<p class="rel">Cargando viajes…</p>';
    let fases; try { fases = await leerTodo((a, b) => sb().from("val_fases").select("fase,fo,estado").order("fase").range(a, b)); } catch (e) { c.innerHTML = '<div class="avisos">' + E(e.message) + "</div>"; return; }
    const fos = Array.from(new Set(fases.map(f => f.fo).filter(Boolean))).sort().reverse(); ST.fos = fos;
    c.innerHTML = '<div class="caja" style="max-width:640px"><h4>Cruce por viaje (FO)</h4><p>Lo solicitado vs. lo contado por los auxiliares, acumulado por código. El Excel trae 3 hojas: <b>CRUCE</b> (por código), <b>ERRORES DE PICKING</b> (con el nombre del picador) y <b>PROBLEMAS DE HU</b>.</p>' +
      '<select id="cr-fo"><option value="">Elige el viaje…</option>' + fos.map(f => '<option value="' + E(f) + '"' + (ST.fo === f ? " selected" : "") + ">" + E(f) + "</option>").join("") + '</select> ' +
      '<button class="btn-v" id="cr-go">Calcular</button><div id="cr-out"></div></div>';
    q("#cr-go").onclick = () => staffCalcular();
    q("#cr-fo").onchange = () => { ST.fo = q("#cr-fo").value; };
    if (ST.fo && fos.includes(ST.fo)) staffCalcular();
  }
  let UB = true;   // false si la base aún no tiene las columnas de ubicación (hasta correr el SQL nuevo)
  const selReg = () => "id,fase,paleta,hu,codigo,descripcion,cantidad,creado" + (UB ? ",ubic_sis,ubic_fis" : "");
  async function regsFase(fase) {
    const go = () => leerTodo((a, b) => sb().from("val_registros").select("paleta,hu,codigo,descripcion,cantidad,creado" + (UB ? ",ubic_sis,ubic_fis" : "")).eq("fase", fase).order("paleta").order("id").range(a, b));
    try { return await go(); } catch (e) { if (UB && /ubic_/.test(String((e && e.message) || e))) { UB = false; return go(); } throw e; }
  }
  async function datosFO(fo) { try { return await datosFO0(fo); } catch (e) { if (UB && /ubic_/.test(String((e && e.message) || e))) { UB = false; return datosFO0(fo); } throw e; } }
  async function datosFO0(fo) {
    const por = (t, cols, col, ord) => leerTodo((a, b) => sb().from(t).select(cols).eq(col, fo).order(ord || "id").range(a, b));
    const [fases, stock0, regs0, com] = await Promise.all([
      por("val_fases", "fase,fo,canal_sistema,canal_fisico,cono,estado,inicio,fin,validador,cliente,transportista,placa,asistente_despacho,rampa,destino,llegada_ut", "fo", "fase"), por("val_esperado", "id,fase,material,descripcion,un,cantidad", "fo"),
      por("val_registros", selReg(), "fo"), por("val_comentarios", "fase,codigo,comentario,usuario,actualizado", "fo", "fase")]);
    const fasesIds = fases.map(f => f.fase);
    let pick = await por("val_picking", "id,fase,status,hu,producto,descripcion,ctd_prev,ctd_real,confirmado_por,fecha_conf,hora_conf", "fo");
    let stock = stock0, regs = regs0;
    // También lo que esté cargado a nombre de las fases del viaje, aunque su FO venga vacío o distinto
    const porFases = async (t, cols, base) => { const vistos = new Set(base.map(x => x.id)), extra = [];
      for (let i = 0; i < fasesIds.length; i += 40) (await leerTodo((a, b) => sb().from(t).select(cols).in("fase", fasesIds.slice(i, i + 40)).order("id").range(a, b))).forEach(x => { if (!vistos.has(x.id)) { vistos.add(x.id); extra.push(x); } });
      return base.concat(extra); };
    if (fasesIds.length) {
      pick = await porFases("val_picking", "id,fase,status,hu,producto,descripcion,ctd_prev,ctd_real,confirmado_por,fecha_conf,hora_conf", pick);
      stock = await porFases("val_esperado", "id,fase,material,descripcion,un,cantidad", stock);
      regs = await porFases("val_registros", selReg(), regs);
    }
    const pic = await leerTodo((a, b) => sb().from("val_picadores").select("usuario,nombre,supervisor,grupo").order("usuario").range(a, b)), U = {};
    pic.forEach(p => { U[String(p.usuario).toUpperCase()] = [{ nombre: p.nombre, sup: p.supervisor, grupo: p.grupo || "" }]; });
    const codigos = Array.from(new Set(stock.map(s => s.material).concat(regs.map(r => r.codigo), pick.map(p => p.producto)))), mara = {};
    for (let i = 0; i < codigos.length; i += 150) { const { data } = await sb().from("val_mara").select("codigo,uma").in("codigo", codigos.slice(i, i + 150)); (data || []).forEach(m => mara[m.codigo] = m); }
    const stockUn = {}; stock.forEach(s => { if (s.un) stockUn[s.material] = s.un; });
    return { fo, stock, pick, regs, fases, com, U, mara, stockUn };
  }
  async function staffCalcular() {
    const fo = q("#cr-fo").value, out = q("#cr-out"); if (!fo) return;
    ST.fo = fo; ST.soloFase = null; ST.soloFaseId = null; ST.refrescar = null; if (ST.fp) ST.fp.fase = ""; out.innerHTML = '<p class="rel">Calculando…</p>';
    try {
      const dat = await datosFO(fo);
      if (!dat.stock.length && !dat.pick.length) { out.innerHTML = '<div class="avisos">⚠ Este viaje no tiene STOCK ENTREGA ni PICKING cargado, así que no se puede cruzar. ' + (ST.esAdmin ? "Súbelo en «Cargar datos»." : "Pídele a la administradora que lo suba.") + "</div>"; return; }
      const res = window.CRUCE.cruceFO(dat); ST.ultimo = res; const r = res.resumen;
      out.innerHTML = '<div class="kpis"><div class="kpi"><b>' + r.codigos + '</b><span>códigos del viaje</span></div><div class="kpi g"><b>' + r.cuadrados + '</b><span>cuadrados</span></div>' +
        '<div class="kpi r"><b>' + r.faltantes + '</b><span>faltantes</span></div><div class="kpi o"><b>' + r.sobrantes + '</b><span>sobrantes</span></div>' +
        '<div class="kpi"><b>' + r.noPertenece + '</b><span>no pertenecen</span></div><div class="kpi"><b>' + r.pendientes + '</b><span>sin registrar</span></div>' +
        '<div class="kpi r"><b>' + r.erroresPicking + '</b><span>errores de picking</span></div><div class="kpi o"><b>' + r.problemasHU + '</b><span>paletas con problema de HU</span></div></div>' +
        res.avisos.map(a => '<div class="avisos">⚠ ' + E(a) + "</div>").join("") +
        '<button class="btn-v" id="cr-xls">📥 Descargar Excel del viaje</button>' +
        '<div class="tabs-vs" style="margin-top:18px"><button data-vt="stock" class="' + (ST.vista !== "pick" ? "on" : "") + '">📦 Según STOCK ENTREGAS</button><button data-vt="pick" class="' + (ST.vista === "pick" ? "on" : "") + '">🧾 Según PICKING (detalle)</button></div><div id="cr-vista"></div>';
      q("#cr-xls").onclick = () => descargarExcel(res);
      ST.dat = dat;
      out.querySelectorAll("[data-vt]").forEach(b => b.onclick = () => { ST.vista = b.dataset.vt; out.querySelectorAll("[data-vt]").forEach(x => x.classList.toggle("on", x === b)); staffVista(res, dat); });
      staffVista(res, dat);
    } catch (e) { out.innerHTML = '<div class="avisos">No se pudo calcular: ' + E(e.message || e) + "</div>"; }
  }


  /* ---- Detalle de una fase para la administradora / asistente (como la pantalla del auxiliar) ---- */
  async function staffFaseDetalle(c, fase) {
    const f = (ST.fases || []).find(x => x.fase === fase) || { fase };
    c.innerHTML = '<div class="vx" style="max-width:none"><div class="top"><span class="tag">' + E(f.canal_sistema || "") + " | " + E(f.canal_fisico || "") + '</span><span><button class="btn w sm" id="fd-refresh" style="margin-right:6px">🔄 Actualizar</button><button class="btn w sm" id="fd-volver">← Volver a fases</button></span></div>' +
      '<div class="fofase">FO: ' + E(f.fo || "-") + " · FASE: " + E(fase) + " · " + E(f.estado || "") + (f.validador ? " · Validador: " + E(f.validador) : "") + "</div>" +
      '<div class="tabs" style="max-width:760px"><button data-fd="reg">📋 Registros</button><button data-fd="pal">✏️ Paletas</button><button data-fd="pick">🧾 Picking</button></div>' +
      (f.estado === "CERRADO" ? '<p class="rel"><button class="reab" data-reabrir="' + E(fase) + '">↩ Reabrir fase</button></p>' : "") + '<div id="cr-vista" style="margin-top:8px"></div></div>';
    q("#fd-volver").onclick = () => { ST.soloFase = null; ST.soloFaseId = null; ST.refrescar = null; staffFases(c); };
    const rb = c.querySelector("[data-reabrir]"); if (rb) rb.onclick = async () => { if (!confirm("¿Reabrir la fase " + fase + "?\n\nVolverá a EN PROCESO y el validador podrá seguir contando.")) return; const { error } = await sb().rpc("val_reabrir_fase", { p_fase: fase }); if (error) return alert(error.message); toast("Fase reabierta"); staffFases(c); };
    let cache = null; ST.refrescar = () => { cache = null; abrir("stock"); };
    const cargar = async () => { if (cache) return cache; if (!f.fo) throw new Error("Esta fase todavía no tiene viaje (FO) asignado, por eso no hay cruce. Carga el MONITOR o espera la sincronización del Drive."); const dat = await datosFO(f.fo); if (!dat.stock.length && !dat.pick.length) throw new Error("Este viaje no tiene STOCK ENTREGA ni PICKING cargado."); cache = { dat, res: window.CRUCE.cruceFO(dat) }; return cache; };
    const abrir = async t => {
      c.querySelectorAll("[data-fd]").forEach(b => b.classList.toggle("on", b.dataset.fd === t));
      const cu = q("#cr-vista"); cu.innerHTML = '<p class="rel">Cargando…</p>';
      try {
        if (t === "reg") {
          const regs = await regsFase(fase);
          const P = {}; regs.forEach(r => { (P[r.paleta] = P[r.paleta] || { paleta: r.paleta, hu: r.hu, items: [], t: r.creado }).items.push(r); });
          const pal = Object.values(P).sort((a, b) => a.paleta - b.paleta), tot = regs.reduce((t0, r) => t0 + r.cantidad, 0);
          const kp = '<div class="kpis"><div class="kpi"><b>' + pal.length + '</b><span>paletas registradas</span></div><div class="kpi"><b>' + tot + '</b><span>bultos contados</span></div><div class="kpi"><b>' + new Set(regs.map(r => r.codigo)).size + '</b><span>códigos distintos</span></div><div class="kpi' + (regs.some(r => r.ubic_sis || r.ubic_fis) ? ' r' : '') + '"><b>' + new Set(regs.filter(r => r.ubic_sis || r.ubic_fis).map(r => r.paleta)).size + '</b><span>paletas en otra ubicación</span></div></div>';
          let ca; try { ca = await cargar(); } catch (e) { cu.innerHTML = kp + '<div class="avisos">' + E(e.message || e) + "</div>"; return; }
          const { dat, res } = ca; ST.fp = ST.fp || {}; ST.fp.fase = window.CRUCE.clean(fase);
          cu.innerHTML = '<div class="kpis"><div class="kpi"><b>' + pal.length + '</b><span>paletas registradas</span></div><div class="kpi"><b>' + tot + '</b><span>bultos contados</span></div><div class="kpi"><b>' + new Set(regs.map(r => r.codigo)).size + '</b><span>códigos distintos</span></div><div class="kpi' + (regs.some(r => r.ubic_sis || r.ubic_fis) ? ' r' : '') + '"><b>' + new Set(regs.filter(r => r.ubic_sis || r.ubic_fis).map(r => r.paleta)).size + '</b><span>paletas en otra ubicación</span></div></div>' +
            '<h4 style="margin:18px 0 6px">Cruce de la fase: stock entregas · picking · registrado</h4><div id="fd-cons"></div>';
          pickConsolidado(res, dat, q("#fd-cons"), ST.fp, { editar: true, fijo: true, recargar: () => { cache = null; abrir("reg"); } });
        } else if (t === "pal") {
          const regs = await regsFase(fase);
          const P = {}; regs.forEach(r => { (P[r.paleta] = P[r.paleta] || { paleta: r.paleta, hu: r.hu, us: r.ubic_sis || "", uf: r.ubic_fis || "", items: [] }).items.push(r); });
          const pal = Object.values(P).sort((a, b) => a.paleta - b.paleta), tot = regs.reduce((t0, r) => t0 + r.cantidad, 0);
          cu.innerHTML = '<div class="kpis"><div class="kpi"><b>' + pal.length + '</b><span>paletas registradas</span></div><div class="kpi"><b>' + tot + '</b><span>bultos contados</span></div><div class="kpi"><b>' + new Set(regs.map(r => r.codigo)).size + '</b><span>códigos distintos</span></div><div class="kpi' + (regs.some(r => r.ubic_sis || r.ubic_fis) ? ' r' : '') + '"><b>' + new Set(regs.filter(r => r.ubic_sis || r.ubic_fis).map(r => r.paleta)).size + '</b><span>paletas en otra ubicación</span></div></div>' +
            (pal.length ? '<p class="rel">Puedes <b>corregir cualquier paleta</b> (HU, cantidades, agregar o quitar códigos) aunque la validación ya esté cerrada. Cada cambio queda registrado.</p><div id="fd-pal" class="vx cajas"></div>' : '<div class="avisos">El validador todavía no ha registrado paletas en esta fase.</div>');
          if (pal.length) editorPaletas(q("#fd-pal"), { fase, paletas: pal.map(p => ({ paleta: p.paleta, hu: p.hu, us: p.us, uf: p.uf, items: p.items.map(x => ({ codigo: x.codigo, desc: x.descripcion || "", cant: x.cantidad })) })), st: {}, editable: true, motivo: "Corrección de la asistente/administradora", recargar: () => abrir("pal") });
        } else if (t === "stock") { const { dat, res } = await cargar(); ST.vista = "stock"; ST.soloFaseId = fase; ST.soloFase = new Set(dat.stock.filter(x => !x.fase || window.CRUCE.clean(x.fase) === window.CRUCE.clean(fase)).map(x => window.CRUCE.clean(x.material))); staffVistaStock(res, dat); }
        else { const { dat, res } = await cargar(); ST.vista = "pick"; ST.fp = ST.fp || {}; ST.fp.fase = window.CRUCE.clean(fase); staffVistaPicking(res, dat); }
      } catch (e) { cu.innerHTML = '<div class="avisos">' + E(e.message || e) + "</div>"; }
    };
    let actual = "reg";
    c.querySelectorAll("[data-fd]").forEach(b => b.onclick = () => { actual = b.dataset.fd; abrir(actual); });
    q("#fd-refresh").onclick = () => { cache = null; toast("Actualizando…"); abrir(actual); };
    abrir("reg");
  }

  /* ---- Vistas del cruce en pantalla: formato STOCK ENTREGAS (con comentarios) y detalle de PICKING ---- */
  const fechaDT = (f, h) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || "").trim()); if (!m) return null; const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(h || "").trim()); return new Date(+m[3], +m[2] - 1, +m[1], t ? +t[1] : 0, t ? +t[2] : 0, t ? +(t[3] || 0) : 0); };

  /* Encabezado de las descargas: datos de despacho, preparación (picking) y validación por fase */
  const fmtDT = d => d ? String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + ":" + String(d.getSeconds()).padStart(2, "0") : "";
  function encabezadoFases(dat, soloFase) {
    const fs = dat.fases.filter(f => !soloFase || window.CRUCE.clean(f.fase) === window.CRUCE.clean(soloFase));
    const cab = ["FASE", "CLIENTE", "DESTINO", "TRANSPORTE", "PLACA", "LLEGADA TRANSPORTE", "CANAL SISTEMA", "CANAL FÍSICO", "CONO", "ASISTENTE DESPACHO", "VALIDADOR", "INICIO PREPARACIÓN", "FIN PREPARACIÓN", "INICIO VALIDACIÓN", "FIN VALIDACIÓN"];
    const filas = fs.map(f => {
      const ts = dat.pick.filter(r => window.CRUCE.clean(r.fase) === window.CRUCE.clean(f.fase) && String(r.status || "").toUpperCase() === "C").map(r => fechaDT(r.fecha_conf, r.hora_conf)).filter(Boolean).sort((a, b) => a - b);
      return [String(f.fase), f.cliente || "", f.destino || "", f.transportista || "", f.placa || "", f.llegada_ut || "", f.canal_sistema || "", f.canal_fisico || "", f.cono || "", f.asistente_despacho || "", f.validador || "", fmtDT(ts[0]), fmtDT(ts[ts.length - 1]), f.inicio ? fmtDT(new Date(f.inicio)) : "", f.fin ? fmtDT(new Date(f.fin)) : ""];
    });
    return { cab, filas };
  }
  const CONO_RGB = { AMARILLO: "FFD84D", VERDE: "3DBE6B", AZUL: "2F6FDE", ROJO: "E30A17", NARANJA: "FF8A00", MORADO: "8E5BE8", CELESTE: "6EC6F0", FUCSIA: "E83E8C", ROSADO: "F7A8C8", ROSA: "F7A8C8", NEGRO: "222222", BLANCO: "FFFFFF", GRIS: "9AA3B2", MARRON: "8B5E3C", PLOMO: "9AA3B2", CAFE: "8B5E3C" };
  async function xlsConEncabezado(nombre, hoja, titulo, dat, soloFase, cabTabla, filas, anchos) {
    const e = encabezadoFases(dat, soloFase);
    if (!window.ExcelJS) { const ar = [[titulo], [], e.cab].concat(e.filas, [[]], [cabTabla], filas), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ar), hoja); XLSX.writeFile(wb, nombre); return toast("Excel descargado ✔"); }
    const NAVY = "FF0F2150", BLUE = "FF004AAD", RED = "FFE30A17", PALE = "FFEAF1FB", ZEBRA = "FFF6F8FC", ncol = Math.max(e.cab.length, cabTabla.length);
    const fino = { style: "thin", color: { argb: "FFC3CBD9" } }, borde = { top: fino, left: fino, bottom: fino, right: fino };
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(hoja.slice(0, 31), { views: [{ showGridLines: false }] });
    const fill = argb => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
    // 1) Título CEVA
    ws.mergeCells(1, 1, 1, ncol); const t = ws.getCell(1, 1); t.value = "CEVA LOGISTICS · LATAM 400 · " + titulo; t.font = { name: "Arial", bold: true, size: 16, color: { argb: "FFFFFFFF" } }; t.fill = fill(NAVY); t.alignment = { vertical: "middle", horizontal: "left", indent: 1 }; ws.getRow(1).height = 32;
    ws.mergeCells(2, 1, 2, ncol); ws.getCell(2, 1).fill = fill(RED); ws.getRow(2).height = 5;
    ws.mergeCells(3, 1, 3, ncol); const g = ws.getCell(3, 1); g.value = "Generado el " + fmtDT(new Date()) + " · Control de Operaciones · Validación Outbound"; g.font = { name: "Arial", size: 9, italic: true, color: { argb: "FF6B7585" } }; ws.getRow(3).height = 16;
    // 2) Datos de la fase (despacho, preparación y validación)
    let r = 4; const hr = ws.getRow(r); e.cab.forEach((c, i) => { const x = hr.getCell(i + 1); x.value = c; x.font = { name: "Arial", bold: true, size: 10, color: { argb: "FFFFFFFF" } }; x.fill = fill(BLUE); x.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; x.border = borde; }); hr.height = 30;
    e.filas.forEach(fr => { r++; const row = ws.getRow(r); fr.forEach((v, i) => { const x = row.getCell(i + 1); x.value = v; x.font = { name: "Arial", size: 10, bold: i === 0 || i === 10 }; x.fill = fill(PALE); x.border = borde; x.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      if (e.cab[i] === "CONO" && v) { const rgb = CONO_RGB[String(v).toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim()]; if (rgb) { x.fill = fill("FF" + rgb); const claro = ["FFD84D", "FFFFFF", "F7A8C8", "6EC6F0", "9AA3B2"].includes(rgb); x.font = { name: "Arial", size: 10, bold: true, color: { argb: claro ? "FF222222" : "FFFFFFFF" } }; } } }); row.height = 22; });
    r += 2;
    // 3) Tabla de datos
    const th = ws.getRow(r); cabTabla.forEach((c, i) => { const x = th.getCell(i + 1); x.value = c; x.font = { name: "Arial", bold: true, size: 10, color: { argb: "FFFFFFFF" } }; x.fill = fill(NAVY); x.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; x.border = { top: fino, left: fino, right: fino, bottom: { style: "medium", color: { argb: RED } } }; }); th.height = 28;
    const hdrRow = r;
    filas.forEach((fr, k) => { r++; const row = ws.getRow(r); fr.forEach((v, i) => { const x = row.getCell(i + 1); x.value = v; x.font = { name: "Arial", size: 10 }; x.border = borde; if (k % 2) x.fill = fill(ZEBRA); x.alignment = { vertical: "middle", wrapText: typeof v === "string" && v.length > 40 };
      const cb = String(cabTabla[i] || "").toUpperCase();
      if (cb === "DIFERENCIA" && typeof v === "number") x.font = { name: "Arial", size: 10, bold: true, color: { argb: v < 0 ? "FFE30A17" : v > 0 ? "FFD98A00" : "FF00A862" } };
      if (cb === "STATUS" || cb === "ESTADO") { const col = { CUADRADO: "FF00A862", FALTANTE: "FFE30A17", SOBRANTE: "FFD98A00", PENDIENTE: "FF666666", "NO PERTENECE": "FF7B3FE4", AJUSTE: "FF0A8F8F", CONFIRMADA: "FF00A862", ABIERTA: "FFD98A00" }[String(v).toUpperCase()]; if (col) x.font = { name: "Arial", size: 10, bold: true, color: { argb: col } }; }
      if (cb.indexOf("HU EN CONTEO") === 0) x.font = { name: "Arial", size: 10, bold: true, color: { argb: v === "Sí" ? "FF00A862" : v === "No" ? "FFE30A17" : "FF999999" } }; }); });
    ws.autoFilter = { from: { row: hdrRow, column: 1 }, to: { row: hdrRow, column: cabTabla.length } };
    ws.views = [{ state: "frozen", ySplit: hdrRow, showGridLines: false }];
    for (let i = 0; i < ncol; i++) ws.getColumn(i + 1).width = Math.min(48, Math.max(anchos[i] || 10, i < e.cab.length ? 16 : 10));
    ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    const buf = await wb.xlsx.writeBuffer(), blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast("Excel descargado ✔");
  }
  function staffVista(res, dat) { if (ST.vista === "pick") staffVistaPicking(res, dat); else staffVistaStock(res, dat); }
  function xlsSimple(nombre, hoja, aoa, anchos) { const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = anchos.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, hoja); XLSX.writeFile(wb, nombre); toast("Excel descargado ✔"); }

  function staffVistaStock(res, dat) {
    const cu = q("#cr-vista"), mia = (typeof usuarioActual !== "undefined" && usuarioActual && usuarioActual.nombre) || ST.yo;
    const faseDe = {}; dat.stock.forEach(x => { const c = window.CRUCE.clean(x.material); if (x.fase && !faseDe[c]) faseDe[c] = window.CRUCE.clean(x.fase); });
    const fb = (dat.fases[0] || {}).fase || "";
    const COM = {}; dat.com.forEach(c => { (COM[window.CRUCE.clean(c.codigo)] = COM[window.CRUCE.clean(c.codigo)] || []).push(c); });
    let solo = ST.soloDif === true;
    const pintar = () => {
      const filas = res.filas.filter(f => (!solo || f.status !== "CUADRADO") && (!ST.soloFase || !ST.soloFase.size || ST.soloFase.has(window.CRUCE.clean(f.codigo))));
      cu.innerHTML = (ST.soloFase && ST.soloFase.size ? '<div class="rel">Mostrando los códigos de esta fase; el conteo es el acumulado del viaje (' + E(res.fo) + ').</div>' : "") + '<p class="rel">Es el formato de <b>STOCK ENTREGAS</b>: lo solicitado vs. lo que validaron los auxiliares. Escribe un comentario en la fila (por ejemplo un ajuste por capacidad o peso del transporte): <b>se guarda en línea</b> y el auxiliar lo verá en su reporte cuando cierre la validación.</p>' +
        '<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="vs-solo"' + (solo ? " checked" : "") + '> Mostrar solo diferencias</label> <button class="btn-v g" id="vs-xls">📥 Descargar esta vista</button>' +
        '<div style="overflow-x:auto"><table class="tbl-vs"><tr><th>Código</th><th>Descripción</th><th>UN</th><th>Solicitado</th><th>Conteo</th><th>Dif.</th><th>Status</th><th>Comentario de la asistente</th></tr>' +
        filas.map((f, i) => { const c = window.CRUCE.clean(f.codigo), fa = faseDe[c] || fb, ex = (COM[c] || []).find(x => window.CRUCE.clean(x.fase) === fa) || (COM[c] || [])[0];
          const falta = f.status === "FALTANTE" || f.status === "PENDIENTE" || f.status === "AJUSTE";
          return "<tr><td><b>" + E(f.codigo) + "</b></td><td>" + E(f.desc || "") + "</td><td>" + E(f.un || "") + "</td><td>" + f.esp + "</td><td><b>" + f.reg + "</b></td><td style='font-weight:800;color:" + (f.dif < 0 ? "#e30a17" : f.dif > 0 ? "#d98a00" : "#00a862") + "'>" + (f.dif > 0 ? "+" : "") + f.dif + "</td><td style='font-weight:800;color:" + (ESTADO_COLOR[f.status] || "#333") + "'>" + E(f.status) + "</td>" +
            '<td class="com"><div class="comrow' + (falta ? "" : " sin-n") + '">' + (falta ? '<input type="number" min="1" placeholder="No cargado" data-n="' + i + '" title="Cajas que NO se cargaron en el camión">' : "") +
            '<input type="text" data-t="' + i + '" value="' + E(ex ? ex.comentario : "") + '" placeholder="Comentario (ej. ajuste por capacidad del transporte)"><button class="btn-v" data-g="' + i + '" title="Guardar comentario">💾</button></div>' +
            (ex && ex.usuario ? '<div class="quien">Por ' + E(ex.usuario) + (ex.actualizado ? " · " + fmtTs(ex.actualizado) : "") + "</div>" : "") + "</td></tr>"; }).join("") + "</table></div>";
      q("#vs-solo").onchange = e => { ST.soloDif = e.target.checked; solo = ST.soloDif; pintar(); };
      q("#vs-xls").onclick = () => xlsConEncabezado("STOCK_ENTREGAS_FO_" + res.fo + ".xlsx", "STOCK ENTREGAS", "STOCK ENTREGAS · FO " + res.fo, dat, ST.soloFaseId || null, ["VIAJE", "CODIGO", "DESCRIPCION", "UN", "SOLICITADO", "CONTEO", "DIFERENCIA", "STATUS", "COMENTARIO"], filas.map(f => { const c = window.CRUCE.clean(f.codigo), l = (COM[c] || []).map(x => x.comentario).join(" | "); return [String(res.fo), String(f.codigo), f.desc, f.un, f.esp, f.reg, f.dif, f.status, l]; }), [14, 14, 44, 6, 11, 9, 11, 14, 60]);
      cu.querySelectorAll("[data-g]").forEach(b => b.onclick = async () => {
        const i = +b.dataset.g, f = filas[i], c = window.CRUCE.clean(f.codigo), fa = faseDe[c] || fb;
        if (!fa) return alert("No encuentro la fase de este código.");
        const n = Number((cu.querySelector('[data-n="' + i + '"]') || {}).value || 0), t = cu.querySelector('[data-t="' + i + '"]').value.trim();
        const texto = (n > 0 && !/No se cargó \d+ cajas/.test(t) ? "No se cargó " + n + " cajas. " : "") + t;
        b.disabled = true;
        let er;
        if (!texto) er = (await sb().from("val_comentarios").delete().eq("fase", fa).eq("codigo", c)).error;
        else er = (await sb().from("val_comentarios").upsert({ fase: fa, codigo: c, fo: res.fo, descripcion: f.desc || null, comentario: texto, usuario: mia || null, actualizado: new Date().toISOString() }, { onConflict: "fase,codigo" })).error;
        if (er) { b.disabled = false; return alert(er.message); }
        toast("Comentario guardado ✔"); if (ST.refrescar) ST.refrescar(); else staffCalcular();
      });
    };
    pintar();
  }

  /* Picking: tres vistas — cruce consolidado (stock · picking · registrado), HU y paletas del validador, y detalle de tareas */
  function staffVistaPicking(res, dat) {
    const cu = q("#cr-vista"), F = ST.fp = ST.fp || {}; if (!F.modo || F.modo === "cons") F.modo = "hu";
    cu.innerHTML = '<div class="tabs" style="max-width:1100px"><button data-vm="hu">HU y paletas</button><button data-vm="cant">Errores de cantidad</button><button data-vm="canal">Paletas en otro canal</button><button data-vm="tar">Tareas de picking</button></div><div id="vp-cuerpo"></div>';
    cu.querySelectorAll("[data-vm]").forEach(b => { b.classList.toggle("on", b.dataset.vm === F.modo); b.onclick = () => { F.modo = b.dataset.vm; staffVistaPicking(res, dat); }; });
    if (F.modo === "canal") return pickCanal(res, dat, q("#vp-cuerpo"), F);
    if (F.modo === "cant") return pickCantidad(res, dat, q("#vp-cuerpo"), F);
    if (F.modo === "hu") return pickHU(res, dat, q("#vp-cuerpo"), F);
    return staffVistaPickingTareas(res, dat);
  }
  function selFase(dat, F) { return '<select id="vp-fase"><option value="">Todas las fases</option>' + dat.fases.map(f => '<option' + (F.fase === window.CRUCE.clean(f.fase) ? " selected" : "") + ">" + E(f.fase) + "</option>").join("") + "</select>"; }
  /* Una sola tabla: lo programado (stock entregas), lo preparado (picking) y lo que registró el validador, contrastado con el picking */
  function pickConsolidado(res, dat, cu, F, opt) {
    opt = opt || {};
    const C = window.CRUCE, unDe = {}; res.filas.forEach(f => { unDe[C.clean(f.codigo)] = f.un; }); const COMS = {}; dat.com.forEach(c => { COMS[C.clean(c.fase) + "|" + C.clean(c.codigo)] = c; }); const mia = (typeof usuarioActual !== "undefined" && usuarioActual && usuarioActual.nombre) || ST.yo;
    const refrescar = () => { if (opt.recargar) opt.recargar(); else pickConsolidado(res, dat, cu, F, opt); };
    const fases = F.fase ? [F.fase] : (res.fases || []).filter(x => dat.fases.some(f => C.clean(f.fase) === C.clean(x)));
    const stk = {};   // stock programado por fase|código
    const fSolo = fases.length === 1 ? fases[0] : (dat.fases.length === 1 ? C.clean(dat.fases[0].fase) : "");
    const porFase = {}; dat.stock.forEach(r => { const fa = C.clean(r.fase) || fSolo || ("SF" + res.fo); (porFase[fa] = porFase[fa] || []).push(r); });
    Object.keys(porFase).forEach(fa => { const f = C.facSap(porFase[fa].map(r => Number(r.cantidad) || 0)); porFase[fa].forEach(r => { const k = fa + "|" + C.clean(r.material); stk[k] = (stk[k] || 0) + Math.round((Number(r.cantidad) || 0) / f); }); });
    let filas = [];
    fases.forEach(fa => {
      const A = C.acumulado(fa, res.E, dat.regs, dat.com), conPk = !!(res.E.PK && res.E.PK[fa]);
      (A.vf || []).forEach(x => { const pk = conPk && res.E.F[fa] && res.E.F[fa][x.codigo] ? res.E.F[fa][x.codigo].esp : (conPk ? 0 : null), st0 = stk[fa + "|" + x.codigo];
        filas.push({ fase: fa, codigo: x.codigo, desc: x.desc, stock: st0 == null ? (Object.keys(porFase).length ? 0 : null) : st0, pick: pk, ref: x.esp, reg: x.reg, dif: x.reg - x.esp, status: x.status, com: x.com, ab: x.ab, conPk }); });
    });
    const solo = F.soloDif === true, t = (F.q || "").toUpperCase().trim();
    const vis = filas.filter(r => (!solo || r.status !== "CUADRADO") && (!t || (r.codigo + " " + r.desc).toUpperCase().includes(t)));
    const hayStock = dat.stock.length > 0, hayPk = dat.pick.length > 0;
    const comEditor = (r, i) => { const ex = COMS[C.clean(r.fase) + "|" + C.clean(r.codigo)], falta = r.status === "FALTANTE" || r.status === "PENDIENTE" || r.status === "AJUSTE";
      return '<div class="comrow' + (falta ? "" : " sin-n") + '">' + (falta ? '<input type="number" min="1" placeholder="No cargado" data-n="' + i + '" title="Cajas que NO se cargaron en el camión">' : "") + '<input type="text" data-t="' + i + '" value="' + E(ex ? ex.comentario : "") + '" placeholder="Comentario (ej. ajuste por capacidad del transporte)"><button class="btn-v" data-g="' + i + '" title="Guardar comentario">💾</button></div>' + (ex && ex.usuario ? '<div class="quien">Por ' + E(ex.usuario) + (ex.actualizado ? " · " + fmtTs(ex.actualizado) : "") + "</div>" : ""); };
    const ref = hayPk ? "PICKING (lo que realmente se preparó)" : "STOCK ENTREGAS (no hay picking cargado)";
    cu.innerHTML = '<p class="rel">Referencia del cruce: <b>' + ref + "</b>. El stock entregas se muestra solo como lo programado; si el picking preparó menos (por espacio, balanza, etc.) se compara contra el picking.</p>" +
      '<div class="filtros-vs">' + (opt.fijo ? "" : selFase(dat, F)) + ' <input type="text" id="vp-q" placeholder="🔎 Código o descripción" value="' + E(F.q || "") + '" style="min-width:260px"> <label style="display:inline-flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" id="vp-dif"' + (solo ? " checked" : "") + '> Solo diferencias</label> <button class="btn-v g" id="vp-act">🔄 Actualizar</button> <button class="btn-v g" id="vp-xls">📥 Descargar</button> <span class="rel">' + vis.length + " de " + filas.length + " códigos</span></div>" +
      '<div style="overflow-x:auto"><table class="tbl-vs tbl-ancha"><tr>' + (opt.fijo ? "" : "<th>Fase</th>") + '<th>Código</th><th>Descripción</th><th>UN</th><th>Stock entrega<br><small>(programado)</small></th><th>Picking<br><small>(preparado)</small></th><th>Registrado<br><small>(validador)</small></th><th>Dif. vs ' + (hayPk ? "picking" : "stock") + "</th><th>Status</th><th>Comentario</th></tr>" +
      (vis.map((r, i) => "<tr>" + (opt.fijo ? "" : "<td>" + E(r.fase) + "</td>") + "<td><b>" + E(r.codigo) + "</b></td><td>" + E(r.desc) + "</td><td>" + E(unDe[r.codigo] || "") + "</td><td>" + (r.stock == null ? "—" : r.stock) + "</td><td style='font-weight:800'>" + (r.pick == null ? "—" : r.pick + (r.ab ? " *" : "")) + "</td><td><b>" + r.reg + "</b></td><td style='font-weight:800;color:" + (r.dif < 0 ? "#e30a17" : r.dif > 0 ? "#d98a00" : "#00a862") + "'>" + (r.dif > 0 ? "+" : "") + r.dif + "</td><td style='font-weight:800;color:" + (ESTADO_COLOR[r.status] || "#333") + "'>" + E(r.status) + "</td><td class='com'>" + (r.stock != null && r.pick != null && r.stock !== r.pick ? "<div class='d'>Programado " + r.stock + ", se preparó " + r.pick + "</div>" : "") + (opt.editar ? comEditor(r, i) : E(r.com || "")) + "</td></tr>").join("") || '<tr><td colspan="10" style="color:#888">Sin códigos para mostrar.</td></tr>') + "</table></div>" +
      (hayPk ? '<p class="rel">* = picking aún sin confirmar (cantidad prevista).</p>' : "") + (hayStock || hayPk ? "" : '<div class="avisos">No hay stock entregas ni picking cargado.</div>');
    if (q("#vp-fase")) q("#vp-fase").onchange = e => { F.fase = e.target.value ? C.clean(e.target.value) : ""; pickConsolidado(res, dat, cu, F, opt); };
    q("#vp-q").oninput = e => { F.q = e.target.value; const pos = e.target.selectionStart; pickConsolidado(res, dat, cu, F, opt); const n = q("#vp-q"); n.focus(); n.setSelectionRange(pos, pos); };
    q("#vp-dif").onchange = e => { F.soloDif = e.target.checked; pickConsolidado(res, dat, cu, F, opt); };
    q("#vp-act").onclick = () => { toast("Actualizando…"); refrescar(); };
    cu.querySelectorAll("[data-g]").forEach(b => b.onclick = async () => {
      const i = +b.dataset.g, r = vis[i], c = C.clean(r.codigo), fa = r.fase, n = Number((cu.querySelector('[data-n="' + i + '"]') || {}).value || 0), t = cu.querySelector('[data-t="' + i + '"]').value.trim();
      const texto = (n > 0 && !/No se cargó \d+ cajas/.test(t) ? "No se cargó " + n + " cajas. " : "") + t; b.disabled = true; let er;
      if (!texto) er = (await sb().from("val_comentarios").delete().eq("fase", fa).eq("codigo", c)).error;
      else er = (await sb().from("val_comentarios").upsert({ fase: fa, codigo: c, fo: res.fo, descripcion: r.desc || null, comentario: texto, usuario: mia || null, actualizado: new Date().toISOString() }, { onConflict: "fase,codigo" })).error;
      if (er) { b.disabled = false; return alert(er.message); }
      toast("Comentario guardado ✔"); refrescar();
    });
    q("#vp-xls").onclick = () => xlsConEncabezado("CRUCE_CONSOLIDADO_FO_" + res.fo + ".xlsx", "CRUCE", "CRUCE CONSOLIDADO · FO " + res.fo, dat, F.fase || null, ["FASE", "CODIGO", "DESCRIPCION", "STOCK ENTREGA (PROGRAMADO)", "PICKING (PREPARADO)", "REGISTRADO (VALIDADOR)", "DIFERENCIA VS REFERENCIA", "STATUS", "COMENTARIO"], vis.map(r => [r.fase, r.codigo, r.desc, r.stock == null ? "" : r.stock, r.pick == null ? "" : r.pick, r.reg, r.dif, r.status, r.com || ""]), [12, 12, 44, 14, 14, 14, 14, 14, 50]);
  }


  /* ---- Errores de cantidad: lo que el picker programó / confirmó vs. lo que realmente salió (contó el validador) ---- */
  function pickCantidad(res, dat, cu, F) {
    const C = window.CRUCE, cr = res.cruceHU;
    if (!cr || cr.sinPicking) { cu.innerHTML = '<div class="avisos">Este viaje no tiene PICKING cargado, no se puede atribuir la diferencia a un HU ni a un picador.</div>'; return; }
    const prog = {};   // programado y confirmado por fase|hu|código
    dat.pick.filter(r => String(r.status || "").toUpperCase() !== "A").forEach(r => { const k = C.clean(r.fase) + "|" + C.huKey(r.hu) + "|" + C.clean(r.producto); const o = prog[k] = prog[k] || { prev: 0, real: 0, conf: true }; o.prev += Number(r.ctd_prev) || 0; o.real += Number(r.ctd_real) || 0; if (String(r.status || "").toUpperCase() !== "C") o.conf = false; });
    const fa = res.E && res.E.esc ? res.E.esc : [];
    const L = (res.eri || []).filter(e => !F.fase || C.clean(e.fase) === F.fase).filter(e => e.hu && e.hu !== "—" && e.hu !== "NO ENCONTRADO").map(e => {
      const h = cr.hus.find(x => x.hu === e.hu && x.fase === C.clean(e.fase)) || {}, d = (h.dif || []).find(x => x.codigo === C.clean(e.codigo)) || {}, p = prog[C.clean(e.fase) + "|" + C.huKey(e.hu) + "|" + C.clean(e.codigo)] || {};
      const f = fa.indexOf(C.clean(e.fase)) >= 0 ? 1000 : 1, prev = p.prev != null ? Math.round(p.prev / f) : null, conf = d.esp != null ? d.esp : null, cont = (d.esp != null ? d.reg : null);
      const q0 = Math.abs(e.dif), falta = e.status === "FALTANTE";
      const que = falta ? (conf != null ? "Confirmó " + conf + " pero solo salieron " + (cont != null ? cont : conf - q0) + ": confirmó " + q0 + " de más (o no la extrajo)" : "Confirmó de más / no extrajo todo") : "Extrajo " + q0 + " más de lo que confirmó";
      return { fase: e.fase, hu: e.hu, codigo: e.codigo, desc: e.desc, picador: e.resp || e.usuarioPicking || "—", fecha: e.fecha, prev, conf, cont, dif: e.dif, status: e.status, que, menos: prev != null && conf != null && conf < prev, abierta: p.conf === false };
    });
    const falt = L.filter(x => x.dif < 0), sob = L.filter(x => x.dif > 0), per = {};
    L.forEach(x => { const o = per[x.picador] = per[x.picador] || { n: x.picador, falt: 0, sob: 0, tareas: 0 }; o.tareas++; if (x.dif < 0) o.falt += -x.dif; else o.sob += x.dif; });
    cu.innerHTML = '<p class="rel">Compara lo que el picker <b>confirmó</b> en cada HU contra lo que el validador <b>contó</b>. Si confirmó 4 y solo salieron 3, es un <b>faltante</b> (confirmó de más); si confirmó 4 y salieron 5, es un <b>sobrante</b> (extrajo de más). «Programado» es lo que debía picar según el sistema; si confirmó menos que lo programado se marca <b>confirmó menos</b>.' + (cr.sinPicking ? "" : "") + "</p>" +
      '<div class="filtros-vs">' + selFase(dat, F) + ' <button class="btn-v g" id="vp-xls">📥 Descargar</button></div>' +
      '<div class="kpis"><div class="kpi r"><b>' + falt.reduce((t, x) => t - x.dif, 0) + '</b><span>bultos faltantes (confirmó de más)</span></div><div class="kpi o"><b>' + sob.reduce((t, x) => t + x.dif, 0) + '</b><span>bultos sobrantes (extrajo de más)</span></div><div class="kpi"><b>' + L.length + '</b><span>HU / códigos con error</span></div></div>' +
      '<div style="overflow-x:auto"><table class="tbl-vs tbl-ancha"><tr><th>Picador</th><th>HU</th><th>Código</th><th>Descripción</th><th>Programado</th><th>Picking confirmó</th><th>Validador contó</th><th>Dif.</th><th>Qué pasó</th></tr>' +
      (L.map(x => "<tr><td><b>" + E(x.picador) + "</b><div class='d'>" + E(x.fecha || "") + "</div></td><td>" + E(x.hu) + "<div class='d'>" + E(x.fase) + "</div></td><td><b>" + E(x.codigo) + "</b></td><td class='d'>" + E(x.desc || "") + "</td><td>" + (x.prev == null ? "—" : x.prev) + (x.menos ? "<div class='d' style='color:#d98a00'>confirmó menos</div>" : "") + "</td><td>" + (x.conf == null ? "—" : x.conf) + (x.abierta ? " *" : "") + "</td><td><b>" + (x.cont == null ? "—" : x.cont) + "</b></td><td style='font-weight:800;color:" + (x.dif < 0 ? "#e30a17" : "#d98a00") + "'>" + (x.dif > 0 ? "+" : "") + x.dif + "</td><td style='font-weight:700'>" + E(x.que) + "</td></tr>").join("") || '<tr><td colspan="9" style="color:#00a862;font-weight:700">✔ No hay diferencias de cantidad atribuidas a un HU' + (res.avisos.some(a => /aún no está cerrada/.test(a)) ? " (la validación aún no está cerrada, los códigos pendientes no se cuentan)" : "") + ".</td></tr>") + "</table></div>" +
      '<h4 style="margin:18px 0 4px">Por picador</h4><div style="overflow-x:auto"><table class="tbl-vs"><tr><th>Picador</th><th>Líneas con error</th><th>Bultos faltantes</th><th>Bultos sobrantes</th></tr>' + (Object.values(per).sort((a, b) => b.tareas - a.tareas).map(o => "<tr><td><b>" + E(o.n) + "</b></td><td>" + o.tareas + "</td><td style='color:#e30a17;font-weight:700'>" + o.falt + "</td><td style='color:#d98a00;font-weight:700'>" + o.sob + "</td></tr>").join("") || '<tr><td colspan="4" style="color:#888">—</td></tr>') + "</table></div>" + '<p class="rel">* picking aún sin confirmar (cantidad prevista).</p>';
    q("#vp-fase").onchange = e => { F.fase = e.target.value ? C.clean(e.target.value) : ""; pickCantidad(res, dat, cu, F); };
    q("#vp-xls").onclick = () => xlsConEncabezado("ERRORES_CANTIDAD_FO_" + res.fo + ".xlsx", "CANTIDAD", "ERRORES DE CANTIDAD · FO " + res.fo, dat, F.fase || null, ["PICADOR", "FECHA CONF.", "FASE", "HU", "CODIGO", "DESCRIPCION", "PROGRAMADO", "PICKING CONFIRMO", "VALIDADOR CONTO", "DIFERENCIA", "QUE PASO"], L.map(x => [x.picador, x.fecha || "", x.fase, x.hu, x.codigo, x.desc || "", x.prev == null ? "" : x.prev, x.conf == null ? "" : x.conf, x.cont == null ? "" : x.cont, x.dif, x.que]), [28, 14, 12, 26, 12, 40, 12, 14, 14, 10, 52]);
  }
  /* ---- Paletas que el picker dejó en otro canal / pasillo / lado ---- */
  function parseCanal(t) {
    const s = String(t || "").toUpperCase().replace(/\s+/g, " ").trim(), nums = [];
    (s.match(/\d+(?:\s*-\s*\d+)?/g) || []).forEach(x => { const m = x.match(/(\d+)\s*-\s*(\d+)/); if (m && +m[2] >= +m[1] && +m[2] - +m[1] <= 30) for (let n = +m[1]; n <= +m[2]; n++) nums.push(n); else x.split("-").forEach(y => nums.push(Number(y))); });
    const pm = s.match(/\bP\s*(\d+)/);
    const lado = (s.match(/\b(?:LADO\s*)?([AB])\b/) || [])[1] || "", par = /\bIMPAR\b/.test(s) ? "IMPAR" : /\bPAR\b/.test(s) ? "PAR" : "", zona = (s.match(/FONDO|MEDIO|FRENTE|PEATONAL/) || [])[0] || "";
    return { s, nums, pas: pm ? "P" + pm[1] : "", lado, par, zona, stech: /STECH/.test(s) };
  }
  /** a = canal donde DEBÍA estar (fase del HU), b = canal donde apareció (fase donde lo registró el validador) */
  function confusionCanal(a, b) {
    const A = parseCanal(a.fis), B = parseCanal(b.fis);
    if (!A.s || !B.s) return "CANAL DISTINTO (falta el canal físico en el Drive)";
    if (A.stech !== B.stech) return "CONFUSIÓN DE PASILLO CON STECH";
    if (A.pas && B.pas && A.pas !== B.pas) return "CONFUSIÓN DE PASILLO (" + A.pas + " ≠ " + B.pas + ")";
    if (A.pas && B.pas) {
      if (A.lado && B.lado && A.lado !== B.lado) return "CONFUSIÓN LADO A-B";
      if (A.par && B.par && A.par !== B.par) return "CONFUSIÓN LADO PAR / IMPAR";
      if (A.zona && B.zona && A.zona !== B.zona) return "CONFUSIÓN DE ZONA (" + A.zona.toLowerCase() + " ≠ " + B.zona.toLowerCase() + ")";
      return "MISMO PASILLO, OTRA FASE";
    }
    if (A.par && B.par && A.par !== B.par) return "CONFUSIÓN LADO PAR / IMPAR";
    if (A.nums.length && B.nums.length) {
      if (A.nums.some(n => B.nums.includes(n))) return "MISMO CANAL, OTRA FASE";
      const d = Math.min.apply(null, A.nums.flatMap(x => B.nums.map(y => Math.abs(x - y))));
      if (d <= 1 && A.nums.every(n => B.nums.every(m => n % 2 !== m % 2))) return "CONFUSIÓN LADO PAR / IMPAR";
      return "CONFUSIÓN DE CANAL (" + A.s + " ≠ " + B.s + ")";
    }
    return A.s === B.s ? "MISMO CANAL, OTRA FASE" : "CONFUSIÓN DE CANAL";
  }
  async function pickCanal(res, dat, cu, F) {
    const C = window.CRUCE, cr = res.cruceHU;
    if (!cr || cr.sinPicking) { cu.innerHTML = '<div class="avisos">Este viaje no tiene PICKING cargado, no se puede saber a qué fase debía ir cada HU.</div>'; return; }
    cu.innerHTML = '<p class="rel">Cargando…</p>';
    const filas = cr.paletas.filter(p => p.tipo === "OTRA_FASE" && p.hus.length);
    const canal = {}; dat.fases.forEach(f => { canal[C.clean(f.fase)] = f; });
    const faltan = Array.from(new Set(filas.flatMap(p => [p.fase, ((cr.hus.find(h => h.hu === p.hus[0]) || {}).fase)]).filter(x => x && !canal[x])));
    if (faltan.length) { try { const r = await sb().from("val_fases").select("fase,canal_sistema,canal_fisico").in("fase", faltan); (r.data || []).forEach(f => { canal[C.clean(f.fase)] = f; }); } catch (e) {} }
    const cn = fa => { const f = canal[fa] || {}; return { sis: f.canal_sistema || "", fis: f.canal_fisico || "" }; };
    const sel = filas.filter(p => !F.fase || p.fase === F.fase || ((cr.hus.find(h => h.hu === p.hus[0]) || {}).fase) === F.fase);
    const L = sel.map(p => { const h = cr.hus.find(x => x.hu === p.hus[0]) || {}, debe = cn(h.fase), esta = cn(p.fase), fc = (h.dif || []).find(d => d.fecha) || {};
      return { picador: (C.resp(h.users, fc.hora, dat.U || {}).nombre) || h.users || "—", hu: p.hus[0], pal: p.pal, faseEsta: p.fase, faseDebe: h.fase, debe, esta, tipo: confusionCanal(debe, esta), items: p.items.map(i => i.codigo + " × " + i.cant).join(", "), fecha: ((fc.fecha || "") + " " + (fc.hora || "")).trim() }; });
    // Paletas que el validador marcó como «encontrada en otra ubicación» (anotó dónde la encontró)
    const MK = {}; dat.regs.forEach(r => { if (!(r.ubic_sis || r.ubic_fis)) return; const k = C.clean(r.fase) + "|" + r.paleta; (MK[k] = MK[k] || { fase: C.clean(r.fase), pal: Number(r.paleta), huReg: r.hu, us: r.ubic_sis || "", uf: r.ubic_fis || "", items: {} }).items[r.codigo] = (MK[k].items[r.codigo] || 0) + (Number(r.cantidad) || 0); });
    const M = Object.values(MK).filter(m => !F.fase || m.fase === F.fase).sort((a, b) => a.fase.localeCompare(b.fase) || a.pal - b.pal).map(m => {
      const pp = cr.paletas.find(p => p.fase === m.fase && p.pal === m.pal) || {}, huReal = (pp.hus && pp.hus[0]) || "", hh = cr.hus.find(h => h.hu === huReal) || {}, fcm = (hh.dif || []).find(d => d.fecha) || {}, faseDebe = hh.fase || m.fase, debe = cn(faseDebe);
      return { fase: m.fase, pal: m.pal, hu: m.huReg, huReal, faseDebe, debe, halla: { sis: m.us, fis: m.uf }, items: Object.keys(m.items).map(c => c + " × " + m.items[c]).join(", "), picador: huReal ? ((C.resp(hh.users, fcm.hora, dat.U || {}).nombre) || hh.users || "—") : "—", tipo: confusionCanal(debe, { fis: m.uf }) }; });
    const porTipo = {}; L.forEach(x => { const k = x.tipo.replace(/ \(.*\)$/, ""); porTipo[k] = (porTipo[k] || 0) + 1; });
    cu.innerHTML = '<p class="rel">Cuando el validador registra un HU que <b>pertenece a otra fase</b>, el picker lo dejó en el canal equivocado. Se compara el canal físico donde <b>debía estar</b> contra donde <b>apareció</b> para decir qué se confundió (pasillo, lado A-B, par/impar, zona o pasillo con STECH).</p>' +
      '<div class="filtros-vs">' + selFase(dat, F) + ' <button class="btn-v g" id="vp-xls">📥 Descargar</button></div>' +
      '<div class="kpis"><div class="kpi r"><b>' + M.length + '</b><span>paletas marcadas «en otra ubicación» por el validador</span></div><div class="kpi"><b>' + L.length + '</b><span>HU de otra fase en esta fase</span></div>' + Object.keys(porTipo).map(k => '<div class="kpi"><b>' + porTipo[k] + "</b><span>" + E(k.toLowerCase()) + "</span></div>").join("") + "</div>" +
      '<h4 style="margin:14px 0 4px">Paletas que el validador encontró en otra ubicación</h4><div style="overflow-x:auto"><table class="tbl-vs tbl-ancha"><tr><th>Paleta</th><th>HU</th><th>Contenido</th><th>La encontró en<br><small>ubicación sistema | física</small></th><th>Le correspondía<br><small>fase · canal sistema | físico</small></th><th>Picador</th><th>Qué se confundió</th></tr>' +
      (M.map(x => "<tr><td><b>P" + x.pal + "</b><div class='d'>" + E(x.fase) + "</div></td><td>" + E(x.huReal || x.hu) + (x.huReal && x.huReal !== x.hu ? "<div class='d'>escaneado: " + E(x.hu) + "</div>" : "") + "</td><td class='d'>" + E(x.items) + "</td><td><b>" + E(x.halla.sis || "—") + " | " + E(x.halla.fis || "—") + "</b></td><td>" + E(x.faseDebe) + "<div class='d'>" + E(x.debe.sis || "—") + " | <b>" + E(x.debe.fis || "—") + "</b></div></td><td>" + E(x.picador) + "</td><td style='font-weight:800;color:#a30f1b'>" + E(x.tipo) + "</td></tr>").join("") || '<tr><td colspan="7" style="color:#888">El validador no marcó ninguna paleta como encontrada en otra ubicación.</td></tr>') + "</table></div>" +
      '<h4 style="margin:18px 0 4px">HU de otra fase registrados en esta fase</h4>' +
      '<div style="overflow-x:auto"><table class="tbl-vs tbl-ancha"><tr><th>Picador</th><th>HU</th><th>Contenido</th><th>Debía estar en<br><small>fase · canal sistema | físico</small></th><th>Apareció en<br><small>fase · canal sistema | físico</small></th><th>Qué se confundió</th></tr>' +
      (L.map(x => "<tr><td><b>" + E(x.picador) + "</b><div class='d'>" + E(x.fecha) + "</div></td><td>" + E(x.hu) + "<div class='d'>paleta P" + x.pal + " (" + E(x.faseEsta) + ")</div></td><td class='d'>" + E(x.items) + "</td><td>" + E(x.faseDebe) + "<div class='d'>" + E(x.debe.sis || "—") + " | <b>" + E(x.debe.fis || "—") + "</b></div></td><td>" + E(x.faseEsta) + "<div class='d'>" + E(x.esta.sis || "—") + " | <b>" + E(x.esta.fis || "—") + "</b></div></td><td style='font-weight:800;color:#a30f1b'>" + E(x.tipo) + "</td></tr>").join("") || '<tr><td colspan="6" style="color:#00a862;font-weight:700">✔ No hay paletas dejadas en otro canal (ningún HU registrado pertenece a otra fase).</td></tr>') + "</table></div>";
    q("#vp-fase").onchange = e => { F.fase = e.target.value ? C.clean(e.target.value) : ""; pickCanal(res, dat, cu, F); };
    q("#vp-xls").onclick = () => xlsConEncabezado("CANAL_EQUIVOCADO_FO_" + res.fo + ".xlsx", "CANAL", "PALETAS EN OTRO CANAL · FO " + res.fo, dat, F.fase || null, ["PICADOR", "FECHA CONF.", "HU", "PALETA", "CONTENIDO", "FASE DEBIA", "CANAL SIS. DEBIA", "CANAL FIS. DEBIA", "FASE APARECIO", "CANAL SIS. APARECIO", "CANAL FIS. APARECIO", "QUE SE CONFUNDIO"], L.map(x => [x.picador, x.fecha, x.hu, "P" + x.pal, x.items, x.faseDebe, x.debe.sis, x.debe.fis, x.faseEsta, x.esta.sis, x.esta.fis, x.tipo]), [28, 18, 26, 8, 36, 12, 16, 22, 12, 16, 22, 40]);
  }
  /* Qué HU del picking corresponde a cada paleta del validador (aunque la haya registrado sin HU), quién picó y en cuántas paletas */
  function pickHU(res, dat, cu, F) {
    const C = window.CRUCE, cr = res.cruceHU;
    if (!cr || cr.sinPicking) { cu.innerHTML = '<div class="avisos">Este viaje no tiene PICKING cargado, así que no se puede identificar el HU ni al picador. Súbelo en «Cargar datos».</div>'; return; }
    const t = (F.q || "").toUpperCase().trim(), nombre = (u, h) => (C.resp(u, h, dat.U || {}).nombre) || u || "—";
    const pal = (fase, n) => cr.paletas.find(p => p.fase === fase && p.pal === n);
    const hus = cr.hus.filter(h => (!F.fase || h.fase === F.fase) && (!t || (h.hu + " " + h.users + " " + nombre(h.users, "")).toUpperCase().includes(t)));
    const pals = cr.paletas.filter(p => (!F.fase || p.fase === F.fase) && (!t || (p.huReg + " " + p.huReal).toUpperCase().includes(t)));
    const picadores = {}; hus.forEach(h => { const n = nombre(h.users, (h.dif.find(d => d.hora) || {}).hora); const o = picadores[n] = picadores[n] || { n, hus: 0, pal: 0, multi: 0 }; o.hus++; o.pal += h.n; if (h.n > 1) o.multi++; });
    const col = { CUADRADO: "#00a862", "CON DIFERENCIAS": "#e30a17", "SIN REGISTRAR": "#d98a00" };
    const r0 = cr.resumen;
    cu.innerHTML = '<p class="rel">Cada fila es un <b>HU del picking</b>. Aunque el validador haya registrado paletas «SN» (sin HU), se identifica a qué HU pertenecen por su contenido. Si un HU aparece en varias paletas, no cortaron la tarima.</p>' +
      '<div class="kpis"><div class="kpi"><b>' + r0.hus + '</b><span>HU en el picking</span></div><div class="kpi g"><b>' + r0.cuadrados + '</b><span>HU cuadrados</span></div><div class="kpi"><b>' + r0.multi + '</b><span>HU en varias paletas</span></div><div class="kpi"><b>' + r0.sn + '</b><span>paletas sin HU</span></div><div class="kpi"><b>' + r0.sinReg + '</b><span>HU sin registrar</span></div></div>' +
      '<div class="filtros-vs">' + selFase(dat, F) + ' <input type="text" id="vp-q" placeholder="🔎 HU o picador" value="' + E(F.q || "") + '" style="min-width:220px"> <button class="btn-v g" id="vp-xls">📥 Descargar</button></div>' +
      '<h4 style="margin:14px 0 4px">HU del picking → paletas que lo contienen</h4><div style="overflow-x:auto"><table class="tbl-vs"><tr><th>Fase</th><th>HU (picking)</th><th>Picador</th><th>Confirmado</th><th>Paletas del validador</th><th>N.° paletas</th><th>Estado</th><th>Detalle</th></tr>' +
      (hus.map(h => { const fc = h.dif.find(d => d.fecha) || {}, ps = h.paletas.map(n => { const p = pal(h.fase, n); return "P" + n + (p && p.tipo === "SN" ? " <small>(sin HU)</small>" : ""); }).join(", ") || "—";
        return "<tr><td>" + E(h.fase) + "</td><td><b>" + E(h.hu) + "</b></td><td>" + E(nombre(h.users, fc.hora)) + "</td><td>" + E((fc.fecha || "") + " " + (fc.hora || "")) + "</td><td>" + ps + "</td><td style='font-weight:800;color:" + (h.n > 1 ? "#e30a17" : "#111") + "'>" + h.n + (h.n > 1 ? " ⚠" : "") + "</td><td style='font-weight:800;color:" + (col[h.status] || "#333") + "'>" + E(h.status) + (h.caso ? "<div class='d'>" + E(h.caso) + "</div>" : "") + "</td><td><details><summary>ver</summary>" + h.dif.map(d => "<div class='d'><b>" + E(d.codigo) + "</b> " + E(d.desc) + ": picking " + d.esp + " · registrado " + d.reg + (d.dif ? " (" + (d.dif > 0 ? "+" : "") + d.dif + ")" : "") + "</div>").join("") + (h.obs ? "<div class='d' style='color:#a30f1b'>" + E(h.obs) + "</div>" : "") + "</details></td></tr>"; }).join("") || '<tr><td colspan="8" style="color:#888">Sin HU para mostrar.</td></tr>') + "</table></div>" +
      '<h4 style="margin:18px 0 4px">Paletas del validador → HU real identificado</h4><div style="overflow-x:auto"><table class="tbl-vs"><tr><th>Fase</th><th>Paleta</th><th>HU escaneado</th><th>HU real</th><th>Contenido</th><th>Caso</th></tr>' +
      (pals.map(p => "<tr><td>" + E(p.fase) + "</td><td><b>P" + p.pal + "</b></td><td>" + E(p.huReg) + "</td><td><b>" + E(p.huReal || "—") + "</b>" + (p.nPal > 1 ? "<div class='d'>paleta " + p.idx + " de " + p.nPal + " del HU</div>" : "") + "</td><td class='d'>" + p.items.map(i => E(i.codigo) + " × " + i.cant).join("<br>") + "</td><td style='font-weight:700;color:" + (p.caso ? "#a30f1b" : "#00a862") + "'>" + E(p.caso || "OK") + "</td></tr>").join("") || '<tr><td colspan="6" style="color:#888">Sin paletas.</td></tr>') + "</table></div>" +
      '<h4 style="margin:18px 0 4px">Por picador</h4><div style="overflow-x:auto"><table class="tbl-vs"><tr><th>Picador</th><th>HU picados</th><th>Paletas armadas</th><th>HU en varias paletas</th></tr>' +
      (Object.values(picadores).sort((a, b) => b.hus - a.hus).map(o => "<tr><td><b>" + E(o.n) + "</b></td><td>" + o.hus + "</td><td>" + o.pal + "</td><td style='font-weight:700;color:" + (o.multi ? "#e30a17" : "#111") + "'>" + o.multi + "</td></tr>").join("") || '<tr><td colspan="4" style="color:#888">—</td></tr>') + "</table></div>";
    q("#vp-fase").onchange = e => { F.fase = e.target.value ? C.clean(e.target.value) : ""; pickHU(res, dat, cu, F); };
    q("#vp-q").onchange = e => { F.q = e.target.value; pickHU(res, dat, cu, F); };
    q("#vp-xls").onclick = () => xlsConEncabezado("HU_Y_PALETAS_FO_" + res.fo + ".xlsx", "HU", "HU Y PALETAS · FO " + res.fo, dat, F.fase || null, ["FASE", "HU (PICKING)", "PICADOR", "FECHA CONF.", "HORA CONF.", "PALETAS DEL VALIDADOR", "N.° PALETAS", "ESTADO", "CASO"], hus.map(h => { const fc = h.dif.find(d => d.fecha) || {}; return [h.fase, h.hu, nombre(h.users, fc.hora), fc.fecha || "", fc.hora || "", h.paletas.map(n => "P" + n + ((pal(h.fase, n) || {}).tipo === "SN" ? " (sin HU)" : "")).join(", "), h.n, h.status, h.caso || ""]; }), [12, 26, 30, 12, 10, 28, 10, 18, 22]);
  }
  function staffVistaPickingTareas(res, dat) {
    const cu = q("#vp-cuerpo"), F = ST.fp = ST.fp || {};
    const fasesViaje = dat.fases.map(f => f.fase), FI = {}; dat.fases.forEach(f => FI[window.CRUCE.clean(f.fase)] = f);
    const huReg = {}; dat.regs.forEach(r => { huReg[window.CRUCE.clean(r.fase) + "|" + window.CRUCE.huKey(r.hu)] = 1; });
    const todo = dat.pick.filter(r => String(r.status || "").toUpperCase() !== "A").map(r => {
      const u = String(r.confirmado_por || "").trim(), nom = u && dat.U[u.toUpperCase()] ? dat.U[u.toUpperCase()][0].nombre : "", fa = window.CRUCE.clean(r.fase), conf = String(r.status || "").toUpperCase() === "C";
      return { fase: fa, codigo: window.CRUCE.clean(r.producto), desc: r.descripcion || "", hu: r.hu || "", prev: r.ctd_prev, real: r.ctd_real, conf, usuario: u, nombre: nom, fecha: r.fecha_conf || "", hora: r.hora_conf || "", dt: conf ? fechaDT(r.fecha_conf, r.hora_conf) : null, enConteo: r.hu ? (huReg[fa + "|" + window.CRUCE.huKey(r.hu)] ? "Sí" : "No") : "—" };
    });
    if (!todo.length) { cu.innerHTML = '<div class="avisos">Este viaje no tiene PICKING cargado. Súbelo en «Cargar datos».</div>'; return; }
    const pintar = () => {
      const d1 = F.d1 ? new Date(F.d1 + "T00:00:00") : null, d2 = F.d2 ? new Date(F.d2 + "T23:59:59") : null, t = (F.q || "").toUpperCase().trim();
      const filas = todo.filter(r => (!F.fase || r.fase === F.fase) &&
        (!d1 || (r.dt && r.dt >= d1)) && (!d2 || (r.dt && r.dt <= d2)) &&
        (!F.despues || (r.dt && (() => { const f = FI[r.fase], ref = f ? (f.estado === "CERRADO" && f.fin ? new Date(f.fin) : f.inicio ? new Date(f.inicio) : null) : null; return ref && r.dt > ref; })())) &&
        (!t || (r.codigo + " " + r.hu + " " + r.usuario + " " + r.nombre).toUpperCase().includes(t)));
      cu.innerHTML = '<p class="rel">Detalle de las tareas de <b>PICKING</b>: código, HU (UMp destino), quién confirmó y a qué hora. Filtra por fecha o marca «solo después de validar» para ver lo que se confirmó cuando el validador ya había revisado esa mercadería.</p>' +
        '<div class="filtros-vs"><select id="vp-fase"><option value="">Todas las fases</option>' + fasesViaje.map(f => '<option' + (F.fase === window.CRUCE.clean(f) ? " selected" : "") + ">" + E(f) + "</option>").join("") + "</select> " +
        'Desde <input type="date" id="vp-d1" value="' + E(F.d1 || "") + '"> Hasta <input type="date" id="vp-d2" value="' + E(F.d2 || "") + '"> <input type="text" id="vp-q" placeholder="Buscar código, HU o picador" value="' + E(F.q || "") + '" style="min-width:200px"> ' +
        '<label style="display:inline-flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" id="vp-des"' + (F.despues ? " checked" : "") + '> Solo confirmadas después de validar</label> <button class="btn-v g" id="vp-xls">📥 Descargar esta vista</button></div>' +
        '<div class="rel">' + filas.length + " de " + todo.length + " tareas</div>" +
        '<div style="overflow-x:auto"><table class="tbl-vs"><tr><th>Fase</th><th>Código</th><th>Descripción</th><th>HU (UMp destino)</th><th>Cant.</th><th>Estado</th><th>Confirmado por</th><th>Fecha</th><th>Hora</th><th>HU en conteo</th></tr>' +
        filas.slice(0, 1500).map(r => "<tr><td>" + E(r.fase) + "</td><td><b>" + E(r.codigo) + "</b></td><td>" + E(r.desc) + "</td><td>" + E(r.hu) + "</td><td>" + (r.conf ? r.real : r.prev) + "</td><td style='font-weight:700;color:" + (r.conf ? "#00a862" : "#d98a00") + "'>" + (r.conf ? "Confirmada" : "Abierta") + "</td><td>" + E(r.usuario) + (r.nombre ? '<div class="d" style="font-size:11px;color:#666">' + E(r.nombre) + "</div>" : "") + "</td><td>" + E(r.fecha) + "</td><td>" + E(r.hora) + "</td><td style='font-weight:700;color:" + (r.enConteo === "Sí" ? "#00a862" : r.enConteo === "No" ? "#e30a17" : "#999") + "'>" + r.enConteo + "</td></tr>").join("") + "</table></div>" + (filas.length > 1500 ? '<div class="rel">Se muestran las primeras 1500; usa los filtros o descarga el Excel para ver todas.</div>' : "");
      const en = (id, k, ev) => { const el = q(id); el[ev || "onchange"] = () => { F[k] = el.type === "checkbox" ? el.checked : el.value; pintar(); }; };
      q("#vp-fase").onchange = e => { F.fase = e.target.value ? window.CRUCE.clean(e.target.value) : ""; pintar(); };
      en("#vp-d1", "d1"); en("#vp-d2", "d2"); en("#vp-des", "despues");
      const qi = q("#vp-q"); qi.onchange = () => { F.q = qi.value; pintar(); };
      q("#vp-xls").onclick = () => xlsConEncabezado("PICKING_FO_" + res.fo + ".xlsx", "PICKING", "PICKING · FO " + res.fo, dat, F.fase || null, ["FASE", "CODIGO", "DESCRIPCION", "HU (UMP DESTINO)", "CANTIDAD", "ESTADO", "CONFIRMADO POR", "NOMBRE", "FECHA CONFIRMACION", "HORA CONFIRMACION", "HU EN CONTEO DEL VALIDADOR"], filas.map(r => [r.fase, r.codigo, r.desc, r.hu, r.conf ? r.real : r.prev, r.conf ? "Confirmada" : "Abierta", r.usuario, r.nombre, r.fecha, r.hora, r.enConteo]), [12, 12, 44, 24, 10, 12, 16, 30, 14, 14, 14]);
    };
    pintar();
  }
  function libro(res) {
    const wb = XLSX.utils.book_new(), add = (nombre, aoa, anchos) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = anchos.map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, nombre); };
    add("CRUCE", [["VIAJE", "CODIGO / SKU", "DESCRIPCION", "UN", "CANTIDAD SOLICITADA", "CONTEO", "DIFERENCIA", "STATUS", "OBS"]].concat(
      res.filas.map(f => [String(f.viaje), String(f.codigo), f.desc, f.un, f.esp, f.reg, f.dif, f.status, f.obs])), [14, 14, 44, 6, 12, 10, 11, 14, 60]);
    const sinPk = res.cruceHU.sinPicking;
    add("ERRORES DE PICKING", [["FECHA", "VIAJE", "FASE", "CANAL", "HU", "CODIGO", "DESCRIPCION", "STATUS", "TIPO", "DIFERENCIA", "USUARIO PICKING", "RESPONSABLE", "GRUPO"]].concat(
      sinPk ? [["Este viaje no tiene PICKING cargado."]] : res.eri.map(e => [e.fecha, String(e.fo), String(e.fase), e.sistema, e.hu, String(e.codigo), e.desc, e.status, e.tipo, e.dif, e.usuarioPicking, e.resp, e.grupo])),
      [12, 12, 12, 20, 22, 12, 40, 12, 18, 10, 16, 36, 14]);
    add("PROBLEMAS DE HU", [["FECHA", "VIAJE", "FASE", "HU REAL", "HU ESCANEADO", "PALETA DE LA FASE", "PALETA DEL HU", "OBSERVACION", "RESPONSABLE", "GRUPO"]].concat(
      sinPk ? [["Este viaje no tiene PICKING cargado."]] : res.hu.map(h => [h.fecha, String(h.fo), String(h.fase), h.hu, h.huEscaneado, h.paletaRegistrada, h.pal, h.obs, h.resp, h.grupo])),
      [12, 12, 12, 24, 20, 12, 12, 44, 40, 14]);
    if (res.avisos.length) add("AVISOS", [["AVISOS"]].concat(res.avisos.map(a => [a])), [120]);
    return wb;
  }
  function descargarExcel(res) { XLSX.writeFile(libro(res), "CRUCE_FO_" + res.fo + ".xlsx"); toast("Excel descargado ✔"); }

  return { aux: { iniciar: auxIniciar }, staff: { render: staffRender }, _libro: libro };
})();
