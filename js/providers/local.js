// Proveedor local (sin red): recomienda con reglas sobre el catálogo.
// Sirve para probar toda la capa de seguridad antes de conectar un modelo real
// y como respaldo si la API falla. Devuelve el mismo esquema que exigirá al modelo.

import { CATALOG } from "../catalog.js";
import { normalize } from "../safety/classify.js";
import { correctTypos } from "../safety/typos.js";

// preferencia → { tag del catálogo, cómo se explica }
const PREFS = [
  { tag: "bajo", label: "poco mantenimiento", re: /\b(facil(es)? de mantener|poco mantenimiento|bajo mantenimiento|practic\w*|sin complicaciones|rapido de peinar|no requiera mucho)\b/ },
  { tag: "sin-producto", label: "sin producto", re: /\b(sin producto|cero producto|no (me gusta )?(usar|echarme|ponerme) (mucho )?producto|nada de producto)\b/ },
  { tag: "degradado", label: "degradado", re: /\b(degradado|fade|taper|desvanecido)\b/ },
  { tag: "laterales-cortos", label: "laterales cortos", re: /\b(laterales cortos|lados cortos|corto a los lados|cortos? (de|a) los lados|rapado a los lados)\b/ },
  { tag: "corto", label: "corto", re: /\b(bien corto|muy corto|corto arriba|algo corto|mas corto)\b/ },
  { tag: "largo", label: "con largo", re: /\b(largo|melena|dejarlo crecer|con largo)\b/ },
  { tag: "liso", label: "cabello liso", re: /\b(liso|lacio)\b/ },
  { tag: "ondulado", label: "cabello ondulado", re: /\b(ondulad\w*|ondas)\b/ },
  { tag: "rizado", label: "cabello rizado", re: /\b(rizad\w*|rizos?|crespo|churco|chuto|cabello afro|pelo afro)\b/ },
  { tag: "volumen", label: "volumen arriba", re: /\b(volumen|altura arriba|alto arriba)\b/ },
  { tag: "oficina", label: "apto para la oficina", re: /\b(oficina|trabajo formal|entrevista|reunion\w*)\b/ },
  { tag: "formal", label: "formal", re: /\b(formal|boda|matrimonio|evento|elegante)\b/ },
  { tag: "elegante", label: "elegante", re: /\b(elegante|clasico y elegante|sofisticad\w*)\b/ },
  { tag: "fiesta", label: "para salir", re: /\b(fiesta|salir|rumba|fin(es)? de semana)\b/ },
  { tag: "cambio", label: "un cambio", re: /\b(cambio|radical|atrevid\w*|diferente|me aburri)\b/ },
  { tag: "audaz", label: "audaz", re: /\b(audaz|llamativ\w*|creativ\w*|atrevid\w*)\b/ },
  { tag: "moderno", label: "moderno", re: /\b(modern\w*|actual|de moda|tendencia)\b/ },
  { tag: "clasico", label: "clásico", re: /\b(clasic\w*|tradicional|de siempre)\b/ },
  { tag: "discreto", label: "discreto", re: /\b(discret\w*|sutil|que no se note mucho)\b/ },
  { tag: "remolino", label: "controlar el remolino", re: /\bremolino\w*\b/ },
  { tag: "barba", label: "barba", re: /\b(barba|bigote|perfilar la barba|candado)\b/ },
];

const HAIR_TYPES = ["liso", "ondulado", "rizado"];

export function extractPrefs(texts) {
  const t = correctTypos(normalize(texts.join(" \n ")));
  return PREFS.filter((p) => p.re.test(t));
}

export function recommend(prefs) {
  const tags = new Set(prefs.map((p) => p.tag));
  const hair = HAIR_TYPES.filter((h) => tags.has(h));
  const scored = CATALOG.map((c, order) => {
    if (c.id === "beard-design") return { c, score: tags.has("barba") ? 10 : -1, order, matched: tags.has("barba") ? ["barba"] : [] };
    if ((tags.has("bajo") || tags.has("sin-producto")) && c.maintenance === "alto") return { c, score: -1, order, matched: [] };
    if (tags.has("sin-producto") && c.tags.includes("producto")) return { c, score: -1, order, matched: [] };
    if (tags.has("corto") && c.tags.includes("largo")) return { c, score: -1, order, matched: [] };
    if (tags.has("largo") && c.tags.includes("corto")) return { c, score: -1, order, matched: [] };
    if (hair.length && !hair.some((h) => c.tags.includes(h))) return { c, score: -1, order, matched: [] };
    const matched = prefs.filter((p) => c.tags.includes(p.tag)).map((p) => p.label);
    return { c, score: matched.length, order, matched };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, 3);
}

const HAIR_CHIPS = [
  { label: "Liso", prompt: "Tengo el cabello liso." },
  { label: "Ondulado", prompt: "Tengo el cabello ondulado." },
  { label: "Rizado", prompt: "Tengo el cabello rizado." },
];
const LENGTH_CHIPS = [
  { label: "Corto y práctico", prompt: "Lo quiero corto y práctico, fácil de mantener." },
  { label: "Con algo de largo", prompt: "Lo quiero con algo de largo." },
  { label: "Un cambio total", prompt: "Quiero un cambio atrevido." },
];
const START_CHIPS = [
  { label: "Un corte nuevo", prompt: "Quiero un corte nuevo." },
  { label: "Cambio de look", prompt: "Quiero un cambio de look." },
  { label: "Arreglar la barba", prompt: "Quiero arreglar mi barba." },
];

const LENGTH_TAGS = ["corto", "largo", "bajo"];

// La pregunta y los botones salen juntos: cada botón responde lo que se pregunta.
function nextQuestion({ beard, knowsHair, knowsLength }) {
  if (beard) return { followUp: "¿Quieres mirar también un corte?", chips: START_CHIPS.slice(0, 2) };
  if (!knowsHair) return { followUp: "Para afinar, ¿cómo es tu cabello?", chips: HAIR_CHIPS };
  if (!knowsLength) return { followUp: "¿Lo quieres corto y práctico o con algo de largo?", chips: LENGTH_CHIPS.slice(0, 2) };
  return { followUp: "¿Te animas a algo más atrevido?", chips: LENGTH_CHIPS.slice(2) };
}

// Reconoce lo que pidió antes de preguntar, para no sonar a formulario.
function opener(t) {
  if (/\b(barba|bigote|candado)\b/.test(t)) return "¡De una, hablemos de tu barba!";
  if (/\b(cambio|radical|atrevid\w*)\b/.test(t)) return "¡Me encanta, un cambio siempre renueva!";
  if (/\b(cort\w*|motil\w*|pelad\w*|pelo|cabello)\b/.test(t)) return "¡Claro, te ayudo con tu corte!";
  return "¡Con gusto!";
}

/** @param {{ messages: {role: "user"|"assistant", content: string}[], context?: { minor?: boolean } }} req */
export async function localProvider(req) {
  const userTexts = req.messages.filter((m) => m.role === "user").map((m) => m.content);
  const last = userTexts[userTexts.length - 1] ?? "";
  const lastNorm = correctTypos(normalize(last));
  const isGreeting = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo|holi)[!. ]*$/.test(lastNorm);

  const meta = { kind: "local", model: "reglas locales sobre el catálogo" };

  if (isGreeting) {
    return {
      text: "¡Hola! Soy tu asesor de estilo. ¿Qué tienes en mente hoy?",
      recommendations: [],
      chips: START_CHIPS,
      rulesApplied: ["R-EXPL-02"],
      meta,
    };
  }

  // Si el último mensaje es sobre barba, la respuesta es solo de barba (no mezcla cortes de cabello).
  const askingBeard = /\b(barba|bigote|candado)\b/.test(lastNorm);
  const prefs = askingBeard ? extractPrefs([last]) : extractPrefs(userTexts.slice(-3));
  const picks = askingBeard ? recommend(prefs).filter((p) => p.c.id === "beard-design") : recommend(prefs);
  const tags = new Set(prefs.map((p) => p.tag));
  const knowsHair = HAIR_TYPES.some((h) => tags.has(h));

  if (!picks.length) {
    const onTopic = /\b(cort\w*|pelo|cabello|barba|estilo|peinad\w*|look|motil\w*|pelad\w*|cambio)\b/.test(lastNorm);
    if (!onTopic) {
      return {
        text: "Eso se sale de lo mío: solo sé de cortes, barba y estilo. ¿Buscamos tu próximo look?",
        recommendations: [],
        chips: START_CHIPS,
        rulesApplied: ["R-ALCANCE-01"],
        meta,
      };
    }
    // Pregunta UNA cosa a la vez: primero el tipo de cabello, luego el largo.
    return {
      text: knowsHair
        ? `${opener(lastNorm)} ¿Lo quieres corto y práctico o con algo de largo?`
        : `${opener(lastNorm)} Para empezar, ¿cómo es tu cabello?`,
      recommendations: [],
      chips: knowsHair ? LENGTH_CHIPS : HAIR_CHIPS,
      rulesApplied: ["R-EXPL-02"],
      meta,
    };
  }

  const used = [...new Set(picks.flatMap((p) => p.matched))];
  const beard = tags.has("barba");
  const next = nextQuestion({ beard, knowsHair, knowsLength: LENGTH_TAGS.some((l) => tags.has(l)) });
  return {
    text: beard
      ? `Para tu barba (${used.join(", ")}), esta es la opción que mejor encaja. Tu barbero define el contorno en persona.`
      : `Con lo que me cuentas (${used.join(", ")}), te pueden quedar muy bien estos. Tu barbero los ajusta en persona.`,
    recommendations: picks.map((p) => ({ id: p.c.id, reason: `Coincide con: ${p.matched.join(", ")}.` })),
    followUp: next.followUp,
    chips: next.chips,
    rulesApplied: ["R-SESGO-01", "R-EXPL-01"],
    meta,
  };
}
