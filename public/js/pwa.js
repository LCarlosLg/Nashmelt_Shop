// Tienda instalable (PWA): registra el service worker y muestra el botón "Instalar la app"
// Android / Windows / Mac (Chrome, Edge): instalación con un toque. iPhone / iPad (Safari): se explica el paso manual.
import { $, esc, toast } from "./utils.js";

if ("serviceWorker" in navigator) {
  addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => { /* sin soporte: la tienda funciona igual */ }); });
}

const btn = $("inst");
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let deferred = null;

// Ventana de ayuda con un solo botón (mismos estilos que la de confirmar)
function info(title, html) {
  const w = document.createElement("div");
  w.className = "cdlg sess";
  w.innerHTML = '<div class="cbox" role="dialog" aria-modal="true" aria-labelledby="pit"><h3 id="pit">' + esc(title) + "</h3><p>" + html +
    '</p><div class="cbt" style="grid-template-columns:1fr"><button class="cyes" type="button">Entendido</button></div></div>';
  document.body.appendChild(w);
  const close = () => { w.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  w.onclick = (e) => { if (e.target === w || e.target.closest(".cyes")) close(); };
  document.addEventListener("keydown", onKey, true);
  w.querySelector(".cyes").focus();
}

if (btn && !standalone) {
  if (ios) btn.hidden = false;                       // Safari no avisa: se muestra siempre y se explica el paso manual
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  btn.onclick = async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      deferred = null;
      btn.hidden = true;
    } else {
      info("Instala Nashmelt en tu iPhone", "En Safari toca el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba) y elige <b>«Agregar a pantalla de inicio»</b>.");
    }
  };
}
addEventListener("appinstalled", () => { if (btn) btn.hidden = true; toast("¡Nashmelt instalada!"); });