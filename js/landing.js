// Mejoras de la landing con JS. Todo es progresivo: sin JS la página funciona igual que antes.
// 1 Aviso de términos al entrar · 2 Panel del asistente accesible (Esc, foco)
// 3 Menú móvil · 4 Sección activa en el menú · 5 Video solo cuando se ve
// 6 Revelado al hacer scroll en navegadores sin animaciones ligadas al scroll

import { readTerms, saveTerms } from "./consent.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const storage = (() => { try { return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();
const session = (() => { try { return window.sessionStorage; } catch { return { getItem: () => null, setItem() {} }; } })();
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// ---------- 1. Aviso de términos ----------
const banner = $("#terms-banner");
function showBanner({ force = false, fromChat = false } = {}) {
  if (!banner || readTerms(storage)) return;
  if (!force && session.getItem("barberai.terms.later")) return;
  banner.classList.toggle("terms-banner--top", fromChat); // sobre el panel del asistente
  banner.hidden = false;
  document.documentElement.classList.add("has-terms-banner");
  if (fromChat) $("#terms-accept")?.focus({ preventScroll: true });
}
// El chat lo pide cuando alguien intenta escribir sin haber aceptado.
document.addEventListener("barberai:show-terms", (e) => showBanner({ force: true, fromChat: Boolean(e.detail?.fromChat) }));
function hideBanner() {
  banner.classList.add("is-leaving");
  const done = () => { banner.hidden = true; banner.classList.remove("is-leaving", "terms-banner--top"); document.documentElement.classList.remove("has-terms-banner"); };
  if (reducedMotion.matches) done(); else banner.addEventListener("animationend", done, { once: true });
}
$("#terms-accept")?.addEventListener("click", () => {
  saveTerms(storage);
  hideBanner();
  document.dispatchEvent(new CustomEvent("barberai:terms-accepted"));
});
$("#terms-later")?.addEventListener("click", () => { session.setItem("barberai.terms.later", "1"); hideBanner(); });
// Espera a que termine la intro de marca para no taparla.
setTimeout(() => showBanner(), reducedMotion.matches ? 0 : 2400);

// ---------- 2. Panel del asistente: Esc cierra, el foco entra y vuelve ----------
const toggle = $("#assistant");
const drawer = $("#assistant-drawer");
const outside = $$("body > header, body > main, body > footer, body > .launcher");
let opener = null;

function setDrawerOpen(open) {
  for (const el of outside) el.inert = open;
  if (open) {
    // Al hacer clic en una <label>, el foco salta al checkbox: el que abrió es la label recordada.
    const active = document.activeElement;
    if (!opener && active instanceof HTMLElement && active !== document.body && active !== toggle) opener = active;
    // Espera la transición para enfocar sin saltos.
    setTimeout(() => $(".drawer__close", drawer)?.focus({ preventScroll: true }), 60);
  } else {
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }
  syncVideo();
}
// Las <label> de los CTA no son enfocables con el mouse: recordamos la que se usó.
document.addEventListener("pointerdown", (e) => {
  const lbl = e.target.closest?.('label[for="assistant"]');
  if (lbl && !drawer.contains(lbl)) opener = lbl;
}, true);
toggle?.addEventListener("change", () => setDrawerOpen(toggle.checked));
$$('label[for="assistant"]:not(.drawer-overlay)').forEach((l) => { if (!l.hasAttribute("tabindex")) { l.tabIndex = 0; l.setAttribute("role", "button"); } });
document.addEventListener("keydown", (e) => {
  const lbl = e.target.closest?.('label[for="assistant"]');
  if (lbl && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); if (!drawer.contains(lbl)) opener = lbl; lbl.click(); }
  if (e.key === "Escape" && toggle?.checked) {
    if (e.target.closest?.("details[open]")) return; // primero se cierra el detalle abierto
    toggle.checked = false;
    setDrawerOpen(false);
  }
});

// ---------- 3. Menú móvil: se cierra al elegir y con Esc ----------
const navToggle = $("#nav-toggle");
$$(".nav__panel a, .nav__panel label").forEach((el) => el.addEventListener("click", () => { if (navToggle) navToggle.checked = false; }));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && navToggle?.checked) navToggle.checked = false; });

// ---------- 4. Sección activa en el menú ----------
const navLinks = new Map($$('.nav__links a[href^="#"]').map((a) => [a.getAttribute("href").slice(1), a]));
if ("IntersectionObserver" in window && navLinks.size) {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      for (const a of navLinks.values()) a.removeAttribute("aria-current");
      navLinks.get(en.target.id)?.setAttribute("aria-current", "location");
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  for (const id of navLinks.keys()) { const sec = document.getElementById(id); if (sec) io.observe(sec); }
}

// ---------- 5. Video de fondo: solo corre si se ve y si no se pidió pausar ----------
const video = $(".bg-film__video");
const motionPause = $("#motion-pause");
function syncVideo() {
  if (!video) return;
  const shouldPlay = !document.hidden && !motionPause?.checked && !reducedMotion.matches && !toggle?.checked;
  if (shouldPlay && video.paused) video.play().catch(() => {});
  if (!shouldPlay && !video.paused) video.pause();
}
document.addEventListener("visibilitychange", syncVideo);
motionPause?.addEventListener("change", syncVideo);
reducedMotion.addEventListener?.("change", syncVideo);
syncVideo();

// ---------- 6. Revelado de respaldo (Firefox y navegadores sin animation-timeline) ----------
const scrollDriven = window.CSS?.supports?.("animation-timeline: view()");
if (!scrollDriven && !reducedMotion.matches && "IntersectionObserver" in window) {
  const targets = $$(".reveal-line, .lookcard, .xp-row, .principle, .product__shot, .footer__cta");
  document.documentElement.classList.add("js-reveal");
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }, { rootMargin: "0px 0px -12% 0px" });
  targets.forEach((t) => io.observe(t));
  // Seguridad: si algo no se observó a tiempo, que nunca quede oculto.
  setTimeout(() => targets.forEach((t) => t.classList.add("is-in")), 8000);
}

document.documentElement.classList.add("js-landing");
