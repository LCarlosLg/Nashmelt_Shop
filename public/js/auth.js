// Pantallas de acceso: clientes (login / registro) y administrador. Todo se valida en el servidor;
// aquí solo se envían los formularios y se muestran los errores. La sesión vive en una cookie HttpOnly.
import { state } from "./state.js";
import { AD_IDLE } from "./config.js";
import { $, toast, closeAll, confirmSession } from "./utils.js";
import { login, adminLogin, register, logout as apiLogout, fetchMe, fetchProviders } from "./api.js";
import { flush } from "./cart.js";

// main.js se encarga de recargar datos y pantalla cuando cambia la sesión
let onSession = async () => {};
export function setSessionHook(fn) { onSession = fn; }

export const isAdminRoute = () => location.hash === "#admin";
const isAdmin = () => !!state.USER && state.USER.role === "admin";

// "Luis Carlos López García" → "Luis López" (nombre + primer apellido)
function shortName(full) {
  const w = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (w.length >= 4) return w[0] + " " + w[2];
  return w.slice(0, 2).join(" ");
}

// Foto de perfil de Google; si no hay (o no carga) se muestra la inicial del nombre
function showProfile(U) {
  const img = $("uimg"), short = shortName(U.name);
  $("uname").textContent = short;
  $("uini").textContent = (short[0] || "?");
  $("uav").title = U.name;
  img.onerror = () => { img.hidden = true; };
  if (U.picture) { img.hidden = false; if (img.getAttribute("src") !== U.picture) img.src = U.picture; }
  else { img.hidden = true; img.removeAttribute("src"); }
}

// Muestra u oculta login, botón "Salir" y "Regresar al panel" según la sesión
export function ui() {
  const U = state.USER, adm = isAdmin();
  $("login").hidden = !!U || isAdminRoute();
  $("out").hidden = !U || adm;
  $("back").hidden = !(adm && !isAdminRoute());
  $("uacc").hidden = !U || adm;
  if (U && !adm) showProfile(U);
}

// Envía un formulario: bloquea el botón, muestra el error del servidor y, si sale bien, recarga la sesión
async function attempt(btnId, errId, fn) {
  const btn = $(btnId), err = $(errId);
  err.textContent = "";
  btn.disabled = true;
  try { await fn(); await onSession(); return true; }
  catch (x) { err.textContent = x.message || "No se pudo completar la acción."; return false; }
  finally { btn.disabled = false; }
}

/* ---------- Clientes ---------- */
async function signin() {
  if (await attempt("lgo", "lerr", () => login($("le").value.trim(), $("lw").value))) $("lw").value = "";
}

async function signup() {
  const n = $("rn").value.trim(), em = $("re").value.trim(), pw = $("rw").value, e = $("lerr");
  if (n.length < 2) { e.textContent = "Escribe tu nombre."; return; }
  if (!/^\S+@\S+\.\S+$/.test(em)) { e.textContent = "Escribe un correo válido."; return; }
  if (pw.length < 8) { e.textContent = "La contraseña debe tener al menos 8 caracteres."; return; }
  if (pw !== $("rw2").value) { e.textContent = "Las contraseñas no coinciden."; return; }
  if (!$("rpv").checked) { e.textContent = "Para crear tu cuenta debes aceptar el Aviso de Privacidad."; return; }
  if (await attempt("rgo", "lerr", () => register({ name: n, email: em, phone: $("rp").value.trim(), password: pw }))) {
    $("rw").value = ""; $("rw2").value = ""; $("rpv").checked = false;
  }
}

/* ---------- Administrador ---------- */
async function admIn() {
  if (await attempt("ago", "gmsg", () => adminLogin($("au").value.trim(), $("aw").value))) $("aw").value = "";
}

// Cierra la sesión (guarda antes el carrito pendiente)
async function logout() {
  await flush();
  try { await apiLogout(); } catch (e) { /* la sesión caduca sola en el servidor */ }
  await onSession();
  hidePasswords();
}

export async function admOut(idle) {
  if (state.dirty && !idle) { toast("Publica tus cambios antes de salir"); return; }
  state.dirty = false;
  await logout();
  if (idle) toast("Sesión de administrador cerrada por inactividad");
}

// Ojo de las contraseñas: alterna entre ocultas y visibles (ícono ojo abierto / ojo tachado)
function hidePasswords() {
  document.querySelectorAll("[data-eye]").forEach((b) => {
    $(b.dataset.eye).type = "password";
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", "Mostrar contraseña");
  });
}

function initEyes() {
  document.querySelectorAll("[data-eye]").forEach((b) => {
    b.onmousedown = (e) => e.preventDefault();   // el campo conserva el foco (y el teclado en el celular)
    b.onclick = () => {
      const inp = $(b.dataset.eye), show = inp.type === "password";
      inp.type = show ? "text" : "password";
      b.setAttribute("aria-pressed", String(show));
      b.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
    };
  });
}

// Acceso con Google: el botón solo aparece si el servidor lo tiene configurado
async function initGoogle() {
  $("lgg").onclick = () => { location.href = "/api/auth/google"; };
  if (new URLSearchParams(location.search).get("google")) {
    $("lerr").textContent = "No se pudo entrar con Google. Inténtalo de nuevo o usa tu correo.";
    history.replaceState(null, "", location.pathname + location.hash);
  }
  try {
    if ((await fetchProviders()).google) { $("lgg").hidden = false; $("gor").hidden = false; }
  } catch (e) { /* sin conexión: se queda solo el acceso con correo */ }
}

export function initAuth() {
  initEyes();
  initGoogle();
  document.querySelectorAll("[data-lt]").forEach((b) => {
    b.onclick = () => {
      hidePasswords();
      document.querySelectorAll("[data-lt]").forEach((x) => x.classList.toggle("on", x === b));
      $("li").hidden = b.dataset.lt !== "in";
      $("lu").hidden = b.dataset.lt !== "up";
      $("lerr").textContent = "";
    };
  });
  $("lgo").onclick = signin;
  $("rgo").onclick = signup;
  $("ago").onclick = admIn;
  $("back").onclick = () => { location.hash = "#admin"; };
  $("out").onclick = async () => {
    if (!(await confirmSession("¿Seguro que quieres salir de la sesión?"))) return;
    closeAll();
    await logout();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const i = e.target.id;
    if (i === "le" || i === "lw") signin();
    else if (/^r[nepw]/.test(i)) signup();
    else if (i === "au" || i === "aw") admIn();
  });

  // Inactividad del admin: mientras haya actividad se avisa al servidor (cada 4 min) para no perder la sesión
  let lastAct = Date.now(), lastPing = Date.now();
  const touch = () => {
    if (!isAdmin()) return;
    lastAct = Date.now();
    if (lastAct - lastPing > 4 * 60e3) {
      lastPing = lastAct;
      fetchMe().then((u) => { if (!u) { toast("Sesión de administrador cerrada por inactividad"); onSession(); } }).catch(() => {});
    }
  };
  ["click", "keydown", "touchstart"].forEach((t) => addEventListener(t, touch, { passive: true }));
  setInterval(() => { if (isAdmin() && Date.now() - lastAct > AD_IDLE) admOut(true); }, 60e3);
}