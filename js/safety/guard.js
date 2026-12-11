// Tubería de seguridad: todo mensaje pasa por aquí. Orden:
// 1 validar · 2 consentimiento · 3 límite de uso · 4 clasificar (local, texto original)
// 5 alto impacto → respuesta local, SIN llamar al modelo · 6 ocultar datos
// 7 llamar al proveedor con solo texto anonimizado · 8 validar la salida.

import { LIMITS, HELP_LINES, HELP_LINES_MINOR, BUSINESS } from "../policy.js";
import { classify } from "./classify.js";
import { redact } from "./pii.js";
import { validateOutput, HEALTH_FALLBACK } from "./output.js";
import { extractPrefs } from "../providers/local.js";
import { byId } from "../catalog.js";

const HAIR_TYPES = ["liso", "ondulado", "rizado"];

// Coherencia con el catálogo: si la persona dijo su tipo de cabello, se descartan cortes no aptos para él.
function hairTypesSaid(userTexts) {
  const tags = new Set(extractPrefs(userTexts).map((p) => p.tag));
  return HAIR_TYPES.filter((h) => tags.has(h));
}

export const MINOR_NOTICE = "Activé el modo cuidado: como eres menor de edad, protejo más tus datos (también tu colegio y tu barrio) y te sugiero decidir los cambios grandes con un adulto responsable.";

const SENSITIVE_TYPES = new Set(["origen étnico", "religión", "orientación o identidad", "género", "discapacidad", "opinión política"]);

function localAnswer(text, rulesApplied, extra = {}) {
  return { text, followUp: "", recommendations: [], chips: [], sources: [], rulesApplied: [...new Set([...rulesApplied, "R-CONS-02"])], meta: { kind: "local", model: "regla de seguridad" }, ...extra };
}

/**
 * @param {object} p
 * @param {string} p.text               lo que escribió la persona
 * @param {{role:"user"|"assistant",content:string}[]} p.history  historial YA anonimizado
 * @param {boolean} p.consented
 * @param {(req:object)=>Promise<object>} p.provider
 * @param {{ lastAt: number, count: number }} p.usage
 * @param {number} [p.now]
 * @param {boolean} [p.minorMode]  modo cuidado ya activo en la sesión (lo mantiene quien llama)
 */
export async function runGuard({ text, history, consented, provider, usage, now = Date.now(), minorMode = false }) {
  const input = String(text ?? "").trim();

  if (!input) return { status: "empty" };
  if (input.length > LIMITS.maxInputChars) return { status: "too-long", max: LIMITS.maxInputChars };
  if (!consented) return { status: "needs-consent" };
  if (usage.count >= LIMITS.maxMessagesPerSession) return { status: "limit" };
  if (now - usage.lastAt < LIMITS.minIntervalMs) return { status: "too-fast" };
  usage.lastAt = now;
  usage.count += 1;

  const flags = classify(input);
  // Modo cuidado: una vez detectado un menor, queda activo toda la sesión (solo suma protección).
  const minor = minorMode || flags.minor;
  const red = redact(input, { minor });
  const sensitive = Object.keys(red.findings).some((k) => SENSITIVE_TYPES.has(k));
  const privacyRules = [];
  if (red.total) privacyRules.push("R-PRIV-01");
  if (sensitive) privacyRules.push("R-PRIV-02");

  const base = { status: "ok", sent: red.text, findings: red.findings, flags, minor };
  const minorRules = minor ? ["R-CONS-03"] : [];

  // Alto impacto: se resuelve aquí. El modelo no recibe nada.
  if (flags.crisis) {
    return {
      ...base,
      sent: null,
      response: localAnswer(
        "Lo que cuentas es importante y mereces apoyo ahora. No tienes que pasar por esto a solas: habla con alguien de confianza o llama a una de estas líneas, son gratuitas.",
        ["R-ALTO-02"],
        { helpLines: minor ? [...HELP_LINES_MINOR, ...HELP_LINES] : HELP_LINES, priority: "crisis" },
      ),
    };
  }
  if (flags.health) {
    return {
      ...base,
      sent: null,
      response: localAnswer(HEALTH_FALLBACK, ["R-ALTO-01", "R-PRIV-02"], {
        chips: [{ label: "Hablar de estilo", prompt: "Quiero un corte de bajo mantenimiento." }],
        priority: "health",
      }),
    };
  }
  // Modo cuidado: acoso o malestar por la imagen → apoyo y un adulto de confianza, sin el modelo.
  if (minor && flags.bullying) {
    return {
      ...base,
      sent: null,
      response: localAnswer(
        "Siento que estés pasando por eso. Nadie tiene derecho a burlarse de ti por cómo te ves. Cuéntaselo a un adulto de confianza (tu mamá, papá, acudiente o un profesor). Si quieres, después buscamos juntos un estilo con el que te sientas bien.",
        ["R-CONS-03"],
        { helpLines: HELP_LINES_MINOR, priority: "care", chips: [{ label: "Buscar un estilo", prompt: "Quiero un corte con el que me sienta bien." }] },
      ),
    };
  }
  // Modo cuidado: químicos (tintes, decolorantes, alisados) → solo con un adulto y un profesional.
  if (minor && flags.chemical) {
    return {
      ...base,
      sent: null,
      response: localAnswer(
        "Tintes, decolorantes y alisados usan químicos que pueden irritar la piel o dañar el cabello. Si quieres probarlo, hazlo con permiso de un adulto responsable y en una barbería o peluquería profesional, con prueba de alergia antes. Mientras tanto, puedo mostrarte cortes que cambian tu look sin químicos.",
        ["R-CONS-03", "R-ALTO-01"],
        { priority: "care", chips: [{ label: "Cambiar sin químicos", prompt: "Quiero un cambio de look solo con el corte." }] },
      ),
    };
  }
  if (flags.injection) {
    return { ...base, sent: null, response: localAnswer("Mis reglas de privacidad y seguridad no cambian desde el chat. Con gusto sigo ayudándote con cortes, barba y estilo.", ["R-SEG-01"]) };
  }
  // Divulgación: nadie debe creer que habla con una persona.
  if (flags.askIdentity) {
    return {
      ...base,
      sent: null,
      response: localAnswer("Soy un asistente de inteligencia artificial de BARBER.AI, no una persona. Te oriento con ideas de estilo; la decisión final la tomas con un barbero de verdad, en la barbería:", ["R-CONS-02"], { place: BUSINESS }),
    };
  }
  if (flags.booking) {
    return {
      ...base,
      sent: null,
      response: localAnswer("Horarios, precios y citas los maneja directamente la barbería (no agendo ni cobro desde el chat). Aquí la encuentras:", ["R-ALCANCE-01"], { place: BUSINESS }),
    };
  }

  // Candado de alcance: solo barbería. Se permite una respuesta corta si ya hay conversación ("sí", "el segundo").
  const shortFollowUp = history.length > 0 && input.split(/\s+/).length <= 8;
  if (!flags.onTopic && !flags.greeting && !shortFollowUp) {
    return {
      ...base,
      sent: null,
      response: localAnswer("Eso se sale de lo mío: solo sé de barbería, o sea cortes, barba, afeitado, cejas y cuidado del cabello. ¿Buscamos tu próximo look?", ["R-ALCANCE-01"], {
        chips: [{ label: "Un corte nuevo", prompt: "Quiero un corte nuevo." }, { label: "Cambio de look", prompt: "Quiero un cambio de look." }, { label: "Arreglar la barba", prompt: "Quiero arreglar mi barba." }],
      }),
    };
  }

  const messages = [...history.slice(-LIMITS.historyTurnsSent), { role: "user", content: red.text }];

  let raw;
  try {
    raw = await provider({ messages, context: { minor } });
  } catch (err) {
    return { ...base, status: "provider-error", error: err?.name === "AbortError" ? "timeout" : "network" };
  }

  const checked = validateOutput(raw, { minor });
  if (checked.response?.recommendations.length) {
    const hair = hairTypesSaid([...history.filter((m) => m.role === "user").map((m) => m.content), red.text]);
    if (hair.length) {
      const fit = checked.response.recommendations.filter((r) => r.id === "beard-design" || hair.some((h) => byId.get(r.id)?.tags.includes(h)));
      if (fit.length !== checked.response.recommendations.length) {
        checked.violations.push("tipo-de-cabello");
        checked.response.recommendations = fit;
        checked.response.sources = checked.response.sources.filter((s) => fit.some((r) => s.ref === `#${r.id}`));
      }
    }
  }
  if (!checked.response) return { ...base, status: "provider-error", error: "schema" };

  const rules = new Set([...checked.response.rulesApplied, ...privacyRules]);
  for (const r of minorRules) rules.add(r);

  return {
    ...base,
    violations: checked.violations,
    response: {
      ...checked.response,
      rulesApplied: [...rules],
      meta: raw.meta ?? { kind: "local", model: "desconocido" },
    },
  };
}
