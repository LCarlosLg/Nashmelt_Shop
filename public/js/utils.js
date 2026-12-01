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

/* ===== Paneles flotantes: filtros (móvil), carrito, modal y fondo oscuro ===== */
export function panel(open) {
  $("filters").classList.toggle("open", open);
  $("ov").classList.toggle("show", open);
}
export function cartOpen(o) {
  $("drawer").classList.toggle("open", o);
  $("ov").classList.toggle("show", o);
}
export function closeAll() {
  cartOpen(false);
  panel(false);
  $("modal").classList.remove("show");
  $("ov").classList.remove("show");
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