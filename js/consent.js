// Registro de autorización (Ley 1581, art. 9: autorización previa, expresa e informada).
// En el navegador solo se guarda la prueba de la aceptación. Nunca el contenido del chat.
// En producción, este registro también debe guardarse en el servidor del responsable.

import { POLICY_VERSION } from "./policy.js";

const KEY = "barberai.consent";

export function readConsent(storage) {
  try {
    const rec = JSON.parse(storage.getItem(KEY) || "null");
    return rec && rec.version === POLICY_VERSION && rec.accepted === true ? rec : null;
  } catch {
    return null;
  }
}

export function saveConsent(storage, { adultOrGuardian }) {
  const rec = { accepted: true, adultOrGuardian: Boolean(adultOrGuardian), version: POLICY_VERSION, at: new Date().toISOString() };
  try { storage.setItem(KEY, JSON.stringify(rec)); } catch { /* modo privado: vale solo para esta pestaña */ }
  return rec;
}

export function revokeConsent(storage) {
  try { storage.removeItem(KEY); } catch { /* nada que borrar */ }
}

// ---------- Términos y condiciones (aviso al entrar) ----------
const TERMS_KEY = "barberai.terms";

export function readTerms(storage) {
  try {
    const rec = JSON.parse(storage.getItem(TERMS_KEY) || "null");
    return rec && rec.version === POLICY_VERSION ? rec : null;
  } catch {
    return null;
  }
}

export function saveTerms(storage) {
  const rec = { version: POLICY_VERSION, at: new Date().toISOString() };
  try { storage.setItem(TERMS_KEY, JSON.stringify(rec)); } catch { /* modo privado */ }
  return rec;
}

export function revokeTerms(storage) {
  try { storage.removeItem(TERMS_KEY); } catch { /* nada */ }
}
