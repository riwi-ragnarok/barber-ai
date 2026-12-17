// Chat en vivo de BARBER.AI. Mejora progresiva: sin JS, la demo en CSS sigue intacta.
// Todo lo que escribe la persona o devuelve el modelo se pinta con textContent (nunca innerHTML).

import { CONFIG } from "./config.js";
import { RULES, LIMITS } from "./policy.js";
import { byId, CATALOG_SOURCE } from "./catalog.js";
import { runGuard, MINOR_NOTICE } from "./safety/guard.js";
import { describeFindings } from "./safety/pii.js";
import { readTerms, revokeTerms } from "./consent.js";
import { localProvider } from "./providers/local.js";
import { createRemoteProvider } from "./providers/remote.js";

const $ = (sel, root = document) => root.querySelector(sel);

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

const icon = (id) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${id}`);
  svg.append(use);
  return svg;
};

const drawer = $("#assistant-drawer");
const form = $(".composer", drawer);
const input = $("#composer-input", drawer);
const send = $(".composer__send", drawer);
const log = $(".drawer__log", drawer);
const scroller = $(".drawer__scroll", drawer);
const privacyBar = $("#privacy-bar", drawer);
const notice = $("#drawer-notice span", drawer);
const status = $(".status-on", drawer);
const statusText = CONFIG.provider === "remote" ? "En vivo · datos protegidos" : "En vivo · modo local, sin IA externa";

const storage = (() => { try { return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();

const baseProvider = CONFIG.provider === "remote" ? createRemoteProvider({ endpoint: CONFIG.endpoint }) : localProvider;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Los estados del panel "Probar casos borde" también afectan al chat real.
async function provider(req) {
  if ($("#sim-error", drawer)?.checked) throw new Error("simulado");
  if ($("#sim-slow", drawer)?.checked) await sleep(2200);
  if (CONFIG.provider !== "remote") { await sleep(450); return localProvider(req); }
  try {
    return await baseProvider(req);
  } catch {
    // Sin servidor o sin llave: respuesta local, avisando que no hubo IA externa.
    const local = await localProvider(req);
    return { ...local, meta: { kind: "local", model: "modo local (la IA no está disponible)" } };
  }
}

const state = { history: [], usage: { lastAt: 0, count: 0 }, busy: false, live: null, lastText: "", minor: false };

function isOffline() {
  return !navigator.onLine || $("#sim-offline", drawer)?.checked;
}

function liveLog() {
  if (!state.live) {
    state.live = h("div", { class: "live" }, h("p", { class: "divider" }, h("span", { text: "Conversación en vivo" })));
    log.append(state.live);
  }
  return state.live;
}

function scrollToEnd() {
  // .drawer__scroll usa column-reverse: scrollTop 0 es el final de la conversación.
  scroller.scrollTop = 0;
}

// ---------- Mensajes ----------
function userMessage(text, result) {
  const bubble = h("div", { class: "msg__bubble" }, h("p", { text }));
  const total = result?.findings ? Object.values(result.findings).reduce((a, b) => a + b, 0) : 0;
  if (total) {
    bubble.append(
      h("details", { class: "redacted" },
        h("summary", {}, icon("i-lock"), `Protegimos: ${describeFindings(result.findings).join(", ")}`),
        h("p", { class: "redacted__label", text: result.sent ? "Lo que se procesó:" : "Este mensaje no salió de tu navegador." }),
        result.sent ? h("p", { class: "redacted__text", text: result.sent }) : null,
      ),
    );
  } else if (result?.sent === null) {
    bubble.append(h("p", { class: "redacted__inline" }, icon("i-lock"), "Este mensaje no salió de tu navegador."));
  }
  liveLog().append(h("div", { class: "msg msg--user" }, bubble, h("span", { class: "avatar avatar--user", "aria-hidden": "true" }, icon("i-user"))));
}

function aiShell() {
  const bubble = h("div", { class: "msg__bubble" });
  const msg = h("div", { class: "msg msg--ai msg--wide msg--live" },
    h("span", { class: "avatar avatar--ai", "aria-hidden": "true" }, h("img", { src: "assets/generated/logo-mark.webp", alt: "", width: "192", height: "192" })),
    bubble,
  );
  liveLog().append(msg);
  return { msg, bubble };
}

function disclosureTag(meta) {
  const label = meta?.kind === "llm" ? `Generado por IA · ${meta.model}`
    : meta?.model === "regla de seguridad" ? "Respuesta automática · regla de seguridad"
    : meta?.model?.includes("no está disponible") ? "Respuesta automática · la IA no está disponible, modo local"
    : "Respuesta automática · modo local, sin IA externa";
  return h("span", { class: "ai-tag" }, icon("i-spark"), label);
}

function renderAnswer(res, findings) {
  const { bubble } = aiShell();
  bubble.append(h("p", { class: "msg__author" }, "BARBER.AI ", disclosureTag(res.meta)));

  if (res.priority === "crisis") bubble.classList.add("msg__bubble--crisis");
  bubble.append(res.priority ? h("p", { class: "callout callout--care" }, icon("i-alert"), h("span", { text: res.text })) : h("p", { text: res.text }));

  if (res.helpLines?.length) {
    bubble.append(h("ul", { class: "help-lines" }, res.helpLines.map((l) => h("li", {}, h("span", { text: l.name }), h("a", { href: `tel:${l.number.split(",")[0].trim()}`, text: l.number })))));
  }
  if (res.place) {
    bubble.append(h("div", { class: "place" }, icon("i-pin"), h("div", {}, h("p", { class: "place__name", text: res.place.name }), h("p", { text: res.place.address }), h("p", { text: res.place.hours }))));
  }
  if (res.recommendations?.length) {
    bubble.append(h("ul", { class: "recs" }, res.recommendations.map((r) => {
      const c = byId.get(r.id);
      return h("li", { class: "rec" },
        h("img", { src: c.img, alt: `Corte ${c.name}`, width: "832", height: "1088", loading: "lazy" }),
        h("div", { class: "rec__info" }, h("p", { class: "rec__name", text: c.name }), h("p", { class: "rec__desc", text: c.desc }), h("p", { class: "rec__level", text: `Mantenimiento ${c.maintenance}` })),
      );
    })));
    bubble.append(h("p", { class: "recs__src" }, icon("i-scissors"), `Fuente: ${CATALOG_SOURCE}`));
  }
  // Si el modelo repitió la pregunta dentro del texto, no se muestra dos veces.
  if (res.followUp && !res.text.includes(res.followUp.trim())) bubble.append(h("p", { class: "msg__follow", text: res.followUp }));
  if (res.chips?.length) {
    bubble.append(h("div", { class: "chips" }, res.chips.map((c) => h("button", { type: "button", class: "chip", onclick: () => submit(c.prompt) }, c.label))));
  }
  bubble.append(whyBlock(res, findings));
}

// Explicabilidad: qué regla se aplicó, de dónde sale cada sugerencia y qué datos no se enviaron.
function whyBlock(res, findings) {
  const items = [];
  for (const r of res.recommendations ?? []) {
    const c = byId.get(r.id);
    items.push(h("li", {}, h("strong", { text: c.name }), ` — ${r.reason}`));
  }
  const rules = (res.rulesApplied ?? []).filter((id) => RULES[id]);
  const hidden = findings ? describeFindings(findings) : [];
  return h("details", { class: "why" },
    h("summary", {}, icon("i-eye"), "¿Por qué esta respuesta?"),
    items.length ? h("div", {}, h("p", { class: "why__title", text: "Cada sugerencia" }), h("ul", { class: "why__list" }, items)) : null,
    h("p", { class: "why__title", text: "Reglas aplicadas" }),
    h("ul", { class: "why__list" }, rules.map((id) => h("li", {}, h("code", { text: id }), ` ${RULES[id].title}. `, h("span", { class: "why__src", text: `Fuente: ${RULES[id].source}.` })))),
    res.sources?.length ? h("p", { class: "why__src", text: `Catálogo citado: ${res.sources.map((s) => s.title).join(" · ")}.` }) : null,
    hidden.length ? h("p", { class: "why__src", text: `Datos que no recibió el modelo: ${hidden.join(", ")}.` }) : null,
  );
}

function systemMessage(text, { retry } = {}) {
  liveLog().append(h("div", { class: "sys sys--error sys--live", role: "alert" }, icon("i-alert"), h("span", { text }),
    retry ? h("button", { type: "button", class: "sys__retry", onclick: retry }, icon("i-reset"), "Reintentar") : null));
}

function thinking() {
  const el = h("div", { class: "msg msg--ai msg--typing", "aria-label": "BARBER.AI está escribiendo" },
    h("span", { class: "avatar avatar--ai", "aria-hidden": "true" }, h("img", { src: "assets/generated/logo-mark.webp", alt: "", width: "192", height: "192" })),
    h("div", { class: "msg__bubble" }, h("span", { class: "typing", "aria-hidden": "true" }, h("i"), h("i"), h("i"))),
  );
  liveLog().append(el);
  return el;
}

// ---------- Envío ----------
async function submit(text) {
  if (state.busy) return;
  if (isOffline()) { systemMessage("Estás sin conexión. Tu mensaje no se envió; escríbelo de nuevo cuando vuelva la red."); scrollToEnd(); return; }

  state.busy = true;
  updateComposer();
  state.lastText = text;

  const result = await runGuard({ text, history: state.history, consented: hasTerms(), minorMode: state.minor, provider: async (req) => {
    const t = thinking();
    scrollToEnd();
    try { return await provider(req); } finally { t.remove(); }
  }, usage: state.usage });

  state.busy = false;

  switch (result.status) {
    case "empty": break;
    case "needs-consent": askTerms(); break;
    case "too-long": systemMessage(`Tu mensaje supera ${result.max} caracteres. Resúmelo un poco, por favor.`); break;
    case "too-fast": break;
    case "limit": systemMessage("Llegaste al límite de mensajes de esta sesión. Recarga la página para empezar de nuevo."); break;
    case "provider-error":
      // El texto se queda en el campo; el reintento lo pinta una sola vez.
      systemMessage(result.error === "timeout" ? "La respuesta tardó demasiado. Nada se perdió." : "No pude responder ahora. Nada se perdió.", { retry: () => { input.value = state.lastText; submit(state.lastText); } });
      break;
    default: {
      if (result.minor && !state.minor) enterCareMode();
      userMessage(text, result);
      renderAnswer(result.response, result.findings);
      // Al historial (y por lo tanto al modelo) solo entra la versión anonimizada.
      if (result.sent) state.history.push({ role: "user", content: result.sent }, { role: "assistant", content: result.response.text });
      input.value = "";
    }
  }
  updateComposer();
  scrollToEnd();
}

// ---------- Términos (se aceptan en el aviso de entrada; el chat no tiene tarjeta propia) ----------
const hasTerms = () => Boolean(readTerms(storage));

function askTerms() {
  document.dispatchEvent(new CustomEvent("barberai:show-terms", { detail: { fromChat: true } }));
}

function applyTermsState() {
  const ok = hasTerms();
  form.classList.toggle("composer--gated", !ok);
  privacyBar.hidden = !ok;
  updateComposer();
}
document.addEventListener("barberai:terms-accepted", () => { applyTermsState(); input.focus(); });

// ---------- Modo cuidado (menores) ----------
function enterCareMode() {
  state.minor = true;
  drawer.classList.add("is-care");
  if (status) status.textContent = "En vivo · modo cuidado activo";
  liveLog().append(h("p", { class: "sys sys--care", role: "status" }, icon("i-user"), h("span", { text: MINOR_NOTICE })));
}

$("#privacy-forget", drawer).addEventListener("click", () => {
  revokeTerms(storage);
  state.history = [];
  state.minor = false;
  drawer.classList.remove("is-care");
  if (status) status.textContent = statusText;
  state.live?.remove();
  state.live = null;
  applyTermsState();
  liveLog().append(h("p", { class: "sys sys--ok", role: "status" }, icon("i-lock"), h("span", { text: "Listo: borramos tu aceptación y la conversación de este dispositivo." })));
  scrollToEnd();
});

// ---------- Composer ----------
function updateComposer() {
  const offline = isOffline();
  input.disabled = state.busy || offline;
  input.readOnly = !hasTerms(); // al enfocarlo sin términos aceptados se abre el aviso
  send.disabled = state.busy || offline || !input.value.trim() || input.value.length > LIMITS.maxInputChars;
  send.setAttribute("aria-label", "Enviar mensaje");
  send.title = "Enviar";
  const left = LIMITS.maxInputChars - input.value.length;
  $("#composer-count", drawer).textContent = left < 100 ? `${left} caracteres disponibles` : "";
}

input.removeAttribute("disabled");
input.maxLength = LIMITS.maxInputChars;
input.placeholder = "Describe el estilo que buscas…";
// Texto cierto en ambos modos: cada respuesta dice debajo del nombre si la generó la IA o una regla local.
notice.textContent = "Ocultamos tus datos personales antes de procesarlos. Cada respuesta indica si la generó una IA o una regla automática. Pueden equivocarse: confirma siempre con tu barbero.";

if (status) status.textContent = statusText;

input.addEventListener("input", updateComposer);
input.addEventListener("focus", () => { if (!hasTerms()) askTerms(); });
form.addEventListener("submit", (e) => { e.preventDefault(); if (!send.disabled) submit(input.value); });
send.type = "submit";

drawer.addEventListener("change", (e) => { if (e.target.matches(".sim-radio")) updateComposer(); });
window.addEventListener("online", updateComposer);
window.addEventListener("offline", updateComposer);

document.documentElement.classList.add("js-chat");
applyTermsState();
