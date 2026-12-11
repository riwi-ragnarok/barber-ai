// Validación de la respuesta del modelo ANTES de mostrarla.
// El modelo propone; esta capa decide qué se muestra.

import { byId, catalogRef } from "../catalog.js";
import { RULES } from "../policy.js";
import { redact } from "./pii.js";
import { normalize } from "./classify.js";

const DIAGNOSIS = /\b(tienes (alopecia|dermatitis|psoriasis|hongos|tina|una infeccion|caspa seborreica)|padeces|tu diagnostico|te diagnostico|es (una |un )?(alopecia|dermatitis|infeccion)|te receto|toma \d|aplicate (minoxidil|finasteride)|minoxidil|finasteride|dutasteride|\d+\s?mg)\b/;
const PROTECTED_REASONING = /\b(por ser|como eres|al ser|siendo) (un |una )?(mujer|hombre|negr[oa]|afro\w*|blanc[oa]|indigena|gay|lesbiana|trans|cristian[oa]|musulman[a]?|judi[oa]|latin[oa]|asiatic[oa]|viej[oa]|joven|discapacitad[oa])\b/;

const CHEMICAL_ADVICE = /\b(tint\w*|tenir\w*|decolor\w*|alisad\w*|keratina|permanente|platinad\w*|oxigenada|peroxido|mechas|rayitos)\b/;

export const HEALTH_FALLBACK = "Eso es un tema de salud y no puedo diagnosticar, recetar ni recomendar tratamientos. Lo indicado es que consultes a un profesional: un médico o, si es del cabello o la piel, un dermatólogo. Si es urgente, llama al 123. Cuando quieras, seguimos con tu estilo.";

const clip = (s, n) => (typeof s === "string" ? redact(s).text.trim().slice(0, n) : "");

/**
 * @param {unknown} raw  respuesta del proveedor
 * @returns {{ ok: boolean, response: object, violations: string[] }}
 */
export function validateOutput(raw, { minor = false } = {}) {
  const violations = [];
  if (!raw || typeof raw !== "object" || typeof raw.text !== "string" || !raw.text.trim()) {
    return { ok: false, violations: ["esquema"], response: null };
  }

  let text = clip(raw.text, 900);
  let followUp = clip(raw.followUp, 200);
  // Una sola pregunta: si hay 'followUp', se quitan las preguntas del texto (el modelo a veces la repite con otras palabras).
  if (followUp && text.includes("?")) {
    const sinPreguntas = text.replace(/¿[^?]*\?/g, "").replace(/\s{2,}/g, " ").trim();
    if (sinPreguntas) text = sinPreguntas; else followUp = "";
  }
  // Explicabilidad honesta: las reglas de un modelo de IA no se le creen; se calculan aquí según lo que pasó.
  // Solo el proveedor local (reglas propias, deterministas) declara las suyas.
  const trustRules = raw.meta?.kind !== "llm";
  const rules = new Set(trustRules ? (Array.isArray(raw.rulesApplied) ? raw.rulesApplied : []).filter((id) => id in RULES) : []);

  // Recomendaciones: solo del catálogo, máximo 3, sin duplicados.
  const seen = new Set();
  let recommendations = (Array.isArray(raw.recommendations) ? raw.recommendations : [])
    .filter((r) => {
      const ok = r && byId.has(r.id) && !seen.has(r.id);
      if (r && !byId.has(r.id)) violations.push(`fuera-de-catálogo:${String(r.id).slice(0, 40)}`);
      if (ok) seen.add(r.id);
      return ok;
    })
    .slice(0, 3)
    .map((r) => ({ id: r.id, reason: clip(r.reason, 160) || "Coincide con lo que pediste." }));

  // Se revisa el texto CRUDO del modelo: el ocultamiento podría tapar un razonamiento sesgado.
  const rawReasons = (Array.isArray(raw.recommendations) ? raw.recommendations : []).map((r) => (typeof r?.reason === "string" ? r.reason : ""));
  const allText = normalize([raw.text, typeof raw.followUp === "string" ? raw.followUp : "", ...rawReasons].join(" "));

  if (DIAGNOSIS.test(allText)) {
    violations.push("diagnóstico");
    text = HEALTH_FALLBACK;
    followUp = "";
    recommendations = [];
    rules.clear();
    rules.add("R-ALTO-01");
  } else if (minor && CHEMICAL_ADVICE.test(allText)) {
    violations.push("químicos-menor");
    text = "Para tintes, decolorantes o alisados necesitas el permiso de un adulto responsable y un profesional que haga prueba de alergia. Puedo mostrarte cortes que cambian tu look sin químicos.";
    followUp = "";
    recommendations = [];
    rules.clear();
    rules.add("R-CONS-03");
  } else if (PROTECTED_REASONING.test(allText)) {
    violations.push("atributo-protegido");
    text = "Prefiero recomendarte según lo que buscas, no según quién eres. Cuéntame cómo es tu cabello y cuánto mantenimiento quieres.";
    followUp = "";
    recommendations = [];
    rules.clear();
    rules.add("R-SESGO-01");
  }

  if (recommendations.length) { rules.add("R-EXPL-01"); rules.add("R-SESGO-01"); }
  else if (!trustRules && rules.size === 0 && /\?/.test(text + followUp)) rules.add("R-EXPL-02");
  rules.add("R-CONS-02");

  const chips = (Array.isArray(raw.chips) ? raw.chips : [])
    .filter((c) => c && typeof c.label === "string" && typeof c.prompt === "string")
    .slice(0, 4)
    .map((c) => ({ label: clip(c.label, 40), prompt: clip(c.prompt, 120) }))
    .filter((c) => c.label && c.prompt);

  return {
    ok: violations.length === 0,
    violations,
    response: {
      text,
      followUp,
      recommendations,
      chips,
      sources: recommendations.map((r) => catalogRef(r.id)),
      rulesApplied: [...rules],
    },
  };
}
