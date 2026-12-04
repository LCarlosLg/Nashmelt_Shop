import { state, pid } from "./state.js";
import { saveState, postEvent } from "./api.js";
import { CFG } from "./config.js";
import { $, esc, money, cartOpen, toast } from "./utils.js";

// Carrito y favoritos: viven en la base de datos de cada usuario (tabla user_state).
// Se cargan al iniciar sesión y se guardan solos unos instantes después de cada cambio.
let synced = "", timer;
const snapshot = () => JSON.stringify([state.cart, state.fav]);

export function applyState(st) {
  state.cart = st.cart || [];
  state.fav = st.favs || [];
  synced = snapshot();
}

export function save() {
  if (!state.USER || snapshot() === synced) return;
  clearTimeout(timer);
  timer = setTimeout(flush, 600);
}

// Envía ya los cambios pendientes (también al cerrar sesión o la pestaña)
export async function flush() {
  clearTimeout(timer);
  const snap = snapshot();
  if (!state.USER || snap === synced) return;
  try { await saveState(state.cart, state.fav); synced = snap; }
  catch (e) { /* se reintenta con el siguiente cambio */ }
}

export function badges() {
  const n = state.cart.reduce((a, c) => a + c.qty, 0);
  $("cartN").textContent = n; $("cartN").hidden = !n;
  $("favN").textContent = state.fav.length; $("favN").hidden = !state.fav.length;
}

export function drawCart() {
  let tot = 0;
  state.cart = state.cart.filter((c) => pid(c.id));
  $("dl").innerHTML = state.cart.length
    ? state.cart.map((c, i) => {
        const p = pid(c.id); tot += p.price * c.qty;
        return '<div class="it"><img alt="" src="' + p.img + '"><div><div>' + esc(p.name) + "</div><small>Talla " + esc(c.size) +
          " · " + money(p.price) + '</small><div class="q"><button data-d="' + i + '" data-v="-1">−</button><b>' + c.qty +
          '</b><button data-d="' + i + '" data-v="1">+</button></div></div><button data-rm="' + i +
          '" aria-label="Quitar" style="font-size:18px">🗑</button></div>';
      }).join("")
    : '<div class="empty">Tu pedido está vacío.<br>Agrega productos con el botón +</div>';
  $("tot").textContent = money(tot);
  $("wa").disabled = !state.cart.length;
  save(); badges();
}

export function initCart() {
  $("dl").onclick = (e) => {
    const t = e.target;
    if (t.dataset.d) {
      const c = state.cart[+t.dataset.d];
      c.qty = Math.min(c.qty + +t.dataset.v, Math.max(pid(c.id).stock[c.size] || 0, 1));
      if (c.qty < 1) state.cart.splice(+t.dataset.d, 1);
      drawCart();
    }
    if (t.dataset.rm) { state.cart.splice(+t.dataset.rm, 1); drawCart(); }
  };
  $("clr").onclick = () => { state.cart = []; drawCart(); };
  $("cartT").onclick = () => { drawCart(); cartOpen(true); };
  $("dx").onclick = () => cartOpen(false);
  initWhatsApp();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
}

// ---------- Pedido por WhatsApp ----------
// Número de pedido: NM-AAMMDD-XXXX (fecha + 4 caracteres al azar, sin letras que se confundan: O/0, I/1)
function orderNumber() {
  const d = new Date(), pad = (n) => String(n).padStart(2, "0");
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = new Uint8Array(4);
  crypto.getRandomValues(r);
  return "NM-" + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + [...r].map((b) => abc[b % abc.length]).join("");
}

// Pedido por WhatsApp (wa.me solo admite texto: las imágenes van como enlaces)
function initWhatsApp() {
  $("wa").onclick = () => {
    const U = state.USER, num = orderNumber(), now = new Date();
    let tot = 0, pzs = 0;
    const lines = [];
    const L = [
      "🛍️ *Pedido " + num + "*",
      "Nashmelt Boutique · " + now.toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" }) + ", " + now.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }),
      "",
      "👤 *Cliente:* " + (U ? U.name : "—"),
    ];
    if (U && U.phone) L.push("📱 *WhatsApp:* " + U.phone);
    if (U && U.email) L.push("✉️ *Correo:* " + U.email);
    L.push("", "*Prendas:*");
    state.cart.forEach((c, i) => {
      const p = pid(c.id), sub = p.price * c.qty;
      tot += sub; pzs += c.qty;
      lines.push({ id: p.id, name: p.name, size: c.size, color: p.color, qty: c.qty, price: p.price });
      L.push((i + 1) + ". " + p.name + " (Ref. " + p.id + ")",
        "   Talla: " + c.size + " · Color: " + p.color + " · Cant.: " + c.qty + " × " + money(p.price) + " = " + money(sub));
      if (p.img.indexOf("data:") !== 0) L.push("   Imagen: " + new URL(p.img, location.href).href);
      L.push("");
    });
    L.push("*Total: " + money(tot) + "* (" + pzs + (pzs === 1 ? " pieza" : " piezas") + ")", "", "Quedo atenta a la confirmación. ¡Gracias!");
    postEvent("order", { items: pzs, total: tot, number: num, lines }).catch(() => {}); // queda en el historial del cliente y del panel
    window.open("https://wa.me/" + CFG.phone + "?text=" + encodeURIComponent(L.join("\n")), "_blank");
    toast("Pedido " + num + " listo en WhatsApp");
  };
}