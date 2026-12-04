import { CFG } from "./config.js";

export const $ = (id) => document.getElementById(id);

export function esc(t) {
  return String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

export const money = (n) => CFG.cur + n.toLocaleString("es-MX");

export function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 1800);
}

/* ===== Botón "Atrás" (celular, laptop y app instalada) =====
   Cada capa que se abre (carrito, filtros, producto, foto ampliada) agrega una entrada al historial.
   Así "Atrás" cierra primero esa capa en lugar de sacar a la clienta de la tienda. */
const layers = [];            // capas abiertas, la última es la que está arriba
const closers = {};           // cómo se cierra cada capa sin tocar el historial
const opener = {};            // quién tenía el foco al abrir cada capa (para devolvérselo al cerrar)
let skip = 0;                 // "Atrás" que provocamos nosotros al cerrar con la X, el fondo oscuro o Esc

// Accesibilidad: mientras hay una ventana, pantalla de acceso o panel encima, lo de atrás no recibe foco ni lector de pantalla
const BG = "body > .skip, body > header, body > main, body > footer, body > nav, body > .banner, body > .chips";
export function syncInert() {
  const gate = ["login", "agate", "admin"].some((id) => { const e = $(id); return e && !e.hidden; });
  const over = gate || layers.some((l) => l !== "filters");   // el panel de filtros vive dentro de <main>
  document.querySelectorAll(BG).forEach((e) => { e.inert = over; });
  const zoom = layers.includes("zoom");
  const modal = $("modal"); if (modal) modal.inert = zoom;
  const drawer = $("drawer");                // cerrado queda fuera de pantalla: que el teclado no pueda entrar
  if (drawer) drawer.inert = zoom || !drawer.classList.contains("open");
  const fo = $("fo"), fil = $("filters");    // en móvil el panel de filtros también es una ventana deslizable
  if (fo && fil) fil.inert = getComputedStyle(fo).display !== "none" && !fil.classList.contains("open");
}
addEventListener("resize", () => syncInert());
const FOCUS = { modal: "#mx", cart: "#dx", filters: "#filters button" };   // dónde cae el foco al abrir

function released(name) {
  syncInert();
  const o = opener[name]; delete opener[name];
  if (name !== "zoom" && o && o.focus && document.contains(o)) requestAnimationFrame(() => o.focus({ preventScroll: true }));
}

export function layerOpen(name, closeFn) {
  if (layers.includes(name)) return;
  opener[name] = document.activeElement;
  layers.push(name);
  closers[name] = closeFn;
  history.pushState({ nmLayer: name }, "");
  syncInert();
  const sel = FOCUS[name];
  if (sel) requestAnimationFrame(() => { const el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); });
}
export function layerClosed(name) {          // se cerró desde la pantalla: se quita su entrada del historial
  const i = layers.indexOf(name);
  if (i < 0) return;                         // ya se cerró con el botón Atrás
  const n = layers.length - i;
  const gone = layers.splice(i);
  skip++;
  history.go(-n);
  gone.forEach(released);
}
addEventListener("popstate", () => {
  if (skip > 0) { skip--; return; }
  const name = layers.pop();                 // botón Atrás: cierra la capa de arriba
  if (name) { closers[name](); released(name); }
});

/* ===== Paneles flotantes: filtros (móvil), carrito, modal y fondo oscuro ===== */
export function panel(open) {
  const was = $("filters").classList.contains("open");
  $("filters").classList.toggle("open", open);
  $("ov").classList.toggle("show", open);
  if (open && !was) layerOpen("filters", () => panel(false));
  else if (!open && was) layerClosed("filters");
}
export function cartOpen(o) {
  const was = $("drawer").classList.contains("open");
  $("drawer").classList.toggle("open", o);
  $("ov").classList.toggle("show", o);
  if (o && !was) layerOpen("cart", () => cartOpen(false));
  else if (!o && was) layerClosed("cart");
}
export function closeAll() {
  cartOpen(false);
  panel(false);
  const wasModal = $("modal").classList.contains("show");
  $("modal").classList.remove("show");
  $("ov").classList.remove("show");
  if (wasModal) layerClosed("modal");
}
export function initOverlay() {
  $("ov").onclick = closeAll;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAll(); });
}

// "Luis Carlos López García" → "Luis López" (nombre + primer apellido)
export function shortName(full) {
  const w = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (w.length >= 4) return w[0] + " " + w[2];
  return w.slice(0, 2).join(" ");
}

// Ventana de confirmación con "Cancelar" / "Aceptar". Devuelve una promesa: true si la clienta acepta.
// Reutiliza los estilos de la ventana de eliminar (.cdlg / .cbox) con los colores de la marca (.sess).
export function confirmSession(title) {
  return new Promise((resolve) => {
    const prev = document.activeElement, w = document.createElement("div");
    w.className = "cdlg sess";
    w.innerHTML = '<div class="cbox" role="alertdialog" aria-modal="true" aria-labelledby="cst"><div class="cico">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg></div>' +
      '<h3 id="cst">' + esc(title) + '</h3><div class="cbt"><button class="cno" type="button">Cancelar</button>' +
      '<button class="cyes" type="button">Aceptar</button></div></div>';
    document.body.appendChild(w);
    const no = w.querySelector(".cno"), yes = w.querySelector(".cyes");
    const done = (v) => {
      document.removeEventListener("keydown", onKey, true);
      w.remove();
      if (prev && prev.focus) prev.focus();
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); done(false); }
      else if (e.key === "Tab") { e.preventDefault(); (document.activeElement === no ? yes : no).focus(); }
    };
    w.onclick = (e) => {
      if (e.target === w || e.target.closest(".cno")) done(false);
      else if (e.target.closest(".cyes")) done(true);
    };
    document.addEventListener("keydown", onKey, true);
    no.focus();   // por seguridad, "Cancelar" queda seleccionado
  });
}