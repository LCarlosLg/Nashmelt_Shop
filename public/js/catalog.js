import { state, defaultFilters, isNew, units, pid, gallery } from "./state.js";
import { CFG, CATS, COLORS, SIZES } from "./config.js";
import { $, esc, money, toast, panel, closeAll, layerOpen, layerClosed } from "./utils.js";
import { save, badges, drawCart } from "./cart.js";

// Filtros activos → sincroniza los controles con el estado
function syncUI() {
  const S = state.S;
  $("pmin").value = S.min; $("pmax").value = S.max;
  $("prL").textContent = money(S.min) + " – " + money(S.max);
  // Solo UN botón de categoría queda activo: "Nuevo" si está encendido; si no, la categoría elegida
  const activa = S.nw ? "Nuevo" : S.cat;
  document.querySelectorAll("#chips .chip").forEach((c) => {
    const on = c.dataset.c === activa;
    c.classList.toggle("on", on);
    c.setAttribute("aria-pressed", String(on));
  });
  document.querySelectorAll("[data-s]").forEach((c) => { c.classList.toggle("on", c.dataset.s === S.sz); c.setAttribute("aria-pressed", String(c.dataset.s === S.sz)); });
  document.querySelectorAll("[data-k]").forEach((c) => { c.classList.toggle("on", c.dataset.k === S.col); c.setAttribute("aria-pressed", String(c.dataset.k === S.col)); });
  $("oOff").classList.toggle("on", S.off); $("oOff").setAttribute("aria-pressed", String(S.off));
  $("favT").classList.toggle("on", S.favOnly); $("favT").setAttribute("aria-pressed", String(S.favOnly));   // el corazón del encabezado se rellena cuando "solo favoritos" está activo
}

const SORTS = {
  pop: (a, b) => b.sold - a.sold,
  new: (a, b) => (b.added || 0) - (a.added || 0) || b.id - a.id,
  lo: (a, b) => a.price - b.price,
  hi: (a, b) => b.price - a.price,
};

// Productos visibles según búsqueda, filtros y orden
function list() {
  const S = state.S, q = S.q.toLowerCase().trim();
  return state.P.filter((p) =>
    p.active !== false && (S.cat === "Todo" || p.cat === S.cat) && p.price >= S.min && p.price <= S.max &&
    (!S.sz || p.sizes.indexOf(S.sz) > -1) && (!S.col || p.color === S.col) && (!S.off || p.old) &&
    (!S.nw || isNew(p)) && (!S.favOnly || state.fav.indexOf(p.id) > -1) &&
    (!q || (p.name + " " + p.cat + " " + p.color).toLowerCase().indexOf(q) > -1)
  ).sort(SORTS[S.sort]);
}

// Color del producto para el circulito de la tarjeta (usa p.hex; si falta, lo busca por nombre en COLORS)
const hexOf = (p) => /^#[0-9a-f]{3,8}$/i.test(p.hex || "") ? p.hex : ((COLORS.find((c) => c[0] === p.color) || [])[1] || "");

function cardHTML(p) {
  const isFav = state.fav.indexOf(p.id) > -1, u = units(p);
  return '<article class="card' + (u ? "" : " so") + '" data-id="' + p.id + '"><div class="pic" data-open="' + p.id +
    '"><img loading="lazy" alt="' + esc(p.name) + '" src="' + p.img + '">' + (isNew(p) ? '<span class="tag nw">NUEVO</span>' : "") +
    (p.old ? '<span class="tag">-' + Math.round((1 - p.price / p.old) * 100) + "%</span>" : "") +
    '<button class="fav' + (isFav ? " on" : "") + '" data-fav="' + p.id + '" aria-pressed="' + isFav + '" aria-label="' + (isFav ? "Quitar de favoritos: " : "Agregar a favoritos: ") + esc(p.name) + '">' + (isFav ? "♥" : "♡") +
    '</button></div><div class="info"><div class="nmr"><div class="nm">' + esc(p.name) + '</div>' +
    (hexOf(p) ? '<span class="cdot" role="img" style="background:' + hexOf(p) + '" title="' + esc(p.color) + '" aria-label="Color: ' + esc(p.color) + '"></span>' : "") + '</div>' +
    (u > 0 && u < CFG.low ? '<div class="rt">¡Últimas ' + u + "!</div>" : "") + '<div class="pr"><b>' + money(p.price) + "</b>" +
    (p.old ? "<s>" + money(p.old) + "</s>" : "") + '<button class="add" data-open="' + p.id + '" aria-label="Elegir talla y agregar: ' + esc(p.name) + '">+</button></div></div></article>';
}

export function render() {
  syncUI();
  const r = list(), v = r.slice(0, state.S.n);
  $("cnt").textContent = r.length + " productos";
  $("grid").innerHTML = v.length ? v.map(cardHTML).join("") : '<div class="empty">No encontramos productos con esos filtros</div>';
  $("more").style.display = r.length > state.S.n ? "block" : "none";
}

// Cualquier cambio de filtro vuelve a la primera página
function change(fn) { fn(state.S); state.S.n = CFG.page; render(); }

// Deja los filtros en blanco y ajusta el rango de precios al catálogo cargado (se llama tras cada login)
export function setupFilters() {
  state.S = defaultFilters();
  $("q").value = ""; $("sort").value = "pop";
  ["pmin", "pmax"].forEach((id) => { const e = $(id); e.min = state.minP; e.max = state.maxP; e.step = 10; });
}

export function initCatalog() {
  initModal();
  $("chips").innerHTML = ["Todo", "Nuevo"].concat(CATS).map((c) =>
    '<button class="chip' + (c === "Todo" ? " on" : "") + '" data-c="' + c + '">' + c + "</button>").join("");
  $("fs").innerHTML = SIZES.map((s) => '<button class="opt" data-s="' + s + '">' + s + "</button>").join("");
  $("fc").innerHTML = COLORS.map((c) =>
    '<button class="sw" title="' + c[0] + '" aria-label="Color ' + c[0] + '" data-k="' + c[0] + '" style="background:' + c[1] + '"></button>').join("");

  let tm;
  $("q").addEventListener("input", (e) => {
    clearTimeout(tm);
    tm = setTimeout(() => change((S) => { S.q = e.target.value; }), 180);
  });
  $("sort").onchange = (e) => { state.S.sort = e.target.value; render(); };
  $("more").onclick = () => { state.S.n += CFG.page; render(); };
  $("chips").onclick = (e) => {
    const c = e.target.dataset.c;
    // "Nuevo" funciona como una categoría más: no se combina con otra y al elegir cualquier categoría se apaga
    if (c) change((S) => {
      if (c === "Nuevo") { S.nw = !S.nw; if (S.nw) S.cat = "Todo"; }
      else { S.cat = c; S.nw = false; }
    });
    if (c) e.target.blur();   // quita el foco del botón: evita que se vea "pegado" (aro de foco / estado táctil)
  };
  $("pmin").oninput = (e) => change((S) => { S.min = Math.min(+e.target.value, S.max); });
  $("pmax").oninput = (e) => change((S) => { S.max = Math.max(+e.target.value, S.min); });
  $("fs").onclick = (e) => { const s = e.target.dataset.s; if (s) change((S) => { S.sz = S.sz === s ? "" : s; }); };
  $("fc").onclick = (e) => { const k = e.target.dataset.k; if (k) change((S) => { S.col = S.col === k ? "" : k; }); };
  $("oOff").onclick = () => change((S) => { S.off = !S.off; });
  $("favT").onclick = () => { change((S) => { S.favOnly = !S.favOnly; }); scrollTo({ top: 0, behavior: "smooth" }); };
  $("reset").onclick = () => { setupFilters(); render(); };
  $("fo").onclick = () => panel(true);
  $("fx").onclick = () => panel(false);

  // favoritos y apertura del detalle
  $("grid").onclick = (e) => {
    const f = e.target.closest("[data-fav]");
    if (f) {
      e.stopPropagation();
      const id = +f.dataset.fav, k = state.fav.indexOf(id);
      k > -1 ? state.fav.splice(k, 1) : state.fav.push(id);
      save(); badges(); render();
      return;
    }
    const o = e.target.closest("[data-open]");
    if (o) openModal(+o.dataset.open);
  };
}

// ---------- Modal de producto (talla y cantidad) ----------
// Ventana de detalle del producto (elegir talla y cantidad)
function openModal(id) {
  state.cur = pid(id);
  state.selS = state.cur.sizes.filter((s) => state.cur.stock[s] > 0)[0] || "";
  state.qty = 1; state.gi = 0;
  drawModal();
  $("modal").classList.add("show");
  $("ov").classList.add("show");
  layerOpen("modal", closeAll);
}

const SHARE_IC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';

function drawModal() {
  const p = state.cur, { selS, qty } = state;
  const prev = document.activeElement, inModal = prev && $("modal").contains(prev) ? prev : null;
  const keep = inModal ? ["data-ms", "data-mq", "data-gnav", "data-gi", "id"].map((a) => inModal.hasAttribute(a) ? "[" + a + '="' + inModal.getAttribute(a) + '"]' : "").filter(Boolean)[0] : "";
  const g = gallery(p), gi = Math.min(state.gi, g.length - 1), multi = g.length > 1;
  $("modal").innerHTML =
    '<div class="mgal"><div class="mimg" data-zoom role="button" tabindex="0" aria-label="Ver completa la foto de la prenda"><img alt="' + esc(p.name) +
    '" src="' + esc(g[gi]) + '">' +
    (multi ? '<button type="button" class="gnav gp" data-gnav="-1" aria-label="Foto anterior">‹</button>' +
             '<button type="button" class="gnav gn" data-gnav="1" aria-label="Foto siguiente">›</button>' +
             '<span class="gcount">' + (gi + 1) + " / " + g.length + "</span>" : "") +
    '<span class="zh">' + ZOOM_IC + 'Ver completa</span></div>' +
    (multi ? '<div class="thumbs">' + g.map((u, i) => '<button type="button" class="th' + (i === gi ? " on" : "") + '" data-gi="' + i +
      '" aria-label="Ver foto ' + (i + 1) + '"><img alt="" src="' + esc(u) + '"></button>').join("") + "</div>" : "") +
    '</div><div class="mb"><div class="mtop"><button type="button" id="msh" aria-label="Compartir enlace de esta prenda" title="Compartir">' + SHARE_IC + '</button><button type="button" id="mx" aria-label="Cerrar" style="font-size:22px">×</button></div><h2>' +
    esc(p.name) + '</h2><div class="pr"><b style="font-size:22px">' + money(p.price) + "</b>" + (p.old ? "<s>" + money(p.old) + "</s>" : "") +
    '</div><div class="rt">Color: ' + p.color + "</div>" + (p.desc ? "<div>" + esc(p.desc) + "</div>" : "") +
    '<div><h3 style="margin:0 0 6px;font-size:14px">Talla</h3><div class="opts">' +
    p.sizes.map((s) => '<button class="opt' + (s === selS ? " on" : "") + '" data-ms="' + s + '"' + (p.stock[s] > 0 ? "" : " disabled") + ">" +
      s + (p.stock[s] > 0 && p.stock[s] < CFG.low ? " (" + p.stock[s] + ")" : "") + "</button>").join("") +
    '</div>' + (p.stock[selS] > 0 && p.stock[selS] < CFG.low ? '<div class="rt low">¡Quedan ' + p.stock[selS] + (p.stock[selS] === 1 ? " disponible!" : " disponibles!") + "</div>" : "") + '</div><div class="q"><button data-mq="-1">−</button><b>' + qty + '</b><button data-mq="1">+</button></div><button class="wa" id="madd"' +
    (selS ? "" : " disabled") + ">" + (selS ? "Guardar en mi pedido" : "Agotado") + "</button></div>";
  if (keep) { const el = $("modal").querySelector(keep); if (el && !el.disabled) el.focus({ preventScroll: true }); }
}

// ---------- Enlace directo a una prenda ----------
// Comparte https://tu-tienda/?p=ID. Quien lo abra inicia sesión (o se registra) y la prenda se abre sola.
function shareProduct(p) {
  const url = location.origin + "/?p=" + p.id;
  if (navigator.share) {
    navigator.share({ title: p.name, text: p.name + " · " + money(p.price) + " en Nashmelt Boutique", url }).catch(() => {});
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => toast("Enlace copiado ✓"), () => toast(url));
  } else toast(url);
}

const PENDING = "nm_p";   // prenda pedida por enlace; se conserva mientras la clienta inicia sesión (también con Google)
export function capturePendingLink() {
  const u = new URLSearchParams(location.search), id = u.get("p");
  if (id === null) return;
  if (/^\d{1,9}$/.test(id)) { try { sessionStorage.setItem(PENDING, id); } catch (e) { /* sin almacenamiento */ } }
  u.delete("p");
  const rest = u.toString();
  history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
}
export function openPendingLink() {
  let id = null;
  try { id = sessionStorage.getItem(PENDING); } catch (e) { /* sin almacenamiento */ }
  if (!id || !state.USER || !state.P.length) return;      // espera a que haya sesión y catálogo
  try { sessionStorage.removeItem(PENDING); } catch (e) { /* nada */ }
  const p = pid(+id);
  if (p && p.active !== false) openModal(p.id); else toast("Esa prenda ya no está disponible");
}

// ---------- Foto completa (visor) ----------
const ZOOM_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M11 8v6M8 11h6"/></svg>';

// Muestra la foto del producto completa, sin recortes. Se cierra con un toque, con la X o con Esc.
function openZoom(p, src) {
  const prev = document.activeElement, z = document.createElement("div");
  z.className = "zoom";
  z.setAttribute("role", "dialog");
  z.setAttribute("aria-modal", "true");
  z.setAttribute("aria-label", "Foto ampliada de " + p.name);
  z.innerHTML = '<button class="zx" type="button" aria-label="Cerrar foto">×</button><img alt="' + esc(p.name) + '" src="' + esc(src || p.img) + '">';
  const done = () => {
    document.removeEventListener("keydown", onKey, true);
    z.remove();
    if (prev && prev.focus) prev.focus();
    layerClosed("zoom");
  };
  const onKey = (e) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); done(); } };   // Esc cierra solo el visor, no el modal
  z.onclick = done;
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(z);
  layerOpen("zoom", done);
  z.querySelector(".zx").focus();
}

function initModal() {
  $("modal").onkeydown = (e) => {   // teclado: Enter o espacio sobre la foto
    if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-zoom]")) { e.preventDefault(); openZoom(state.cur, gallery(state.cur)[state.gi]); }
  };
  $("modal").onclick = (e) => {
    const t = e.target, p = state.cur;
    const nav = t.closest && t.closest("[data-gnav]");
    if (nav) { const n = gallery(p).length; state.gi = (state.gi + +nav.dataset.gnav + n) % n; drawModal(); return; }
    const th = t.closest && t.closest("[data-gi]");
    if (th) { state.gi = +th.dataset.gi; drawModal(); return; }
    if (t.closest && t.closest("[data-zoom]")) { openZoom(p, gallery(p)[state.gi]); return; }
    if (t.closest && t.closest("#msh")) { shareProduct(p); return; }
    if (t.id === "mx") closeAll();
    if (t.dataset.ms) { state.selS = t.dataset.ms; drawModal(); }
    if (t.dataset.mq) {
      state.qty = Math.min(Math.max(p.stock[state.selS] || 1, 1), Math.max(1, state.qty + +t.dataset.mq));
      drawModal();
    }
    if (t.id === "madd") {
      const { selS, qty } = state;
      const it = state.cart.filter((c) => c.id === p.id && c.size === selS)[0];
      if ((it ? it.qty : 0) + qty > (p.stock[selS] || 0)) { toast("Solo hay " + p.stock[selS] + " disponibles"); return; }
      it ? (it.qty += qty) : state.cart.push({ id: p.id, size: selS, qty });
      save(); badges(); drawCart(); closeAll(); toast("Agregado a tu pedido ✓");
    }
  };
}