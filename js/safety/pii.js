// Ocultamiento de datos personales y sensibles. Corre en el navegador, ANTES de cualquier envío.
// Función pura: no toca el DOM ni la red. Se prueba en tests/safety.test.mjs.

const B = "(?<![\\p{L}\\p{N}])"; // inicio de palabra (con tildes)
const E = "(?![\\p{L}\\p{N}])"; // fin de palabra

function luhn(digits) {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

// Orden importa: lo más específico primero.
const PII_RULES = [
  { type: "correo", label: "[CORREO]", re: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu },
  {
    type: "tarjeta",
    label: "[TARJETA]",
    re: new RegExp(`${B}(?:\\d[ -]?){12,18}\\d${E}`, "gu"),
    test: (m) => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && luhn(d); },
  },
  {
    type: "documento",
    label: "[DOCUMENTO]",
    re: new RegExp(`${B}(?:c[ée]dula|c\\.?\\s?c\\.?|documento|identificaci[oó]n|nit|pasaporte|tarjeta de identidad)(?:\\s+(?:de\\s+ciudadan[ií]a|n[uú]mero|no\\.?|nro\\.?|#|es|:))*\\s*[:#]?\\s*[\\d.\\- ]{5,15}\\d`, "giu"),
  },
  { type: "teléfono", label: "[TELÉFONO]", re: new RegExp(`(?:\\+?57[\\s.-]?)?${B}3\\d{2}[\\s.-]?\\d{3}[\\s.-]?\\d{4}${E}`, "gu") },
  { type: "teléfono", label: "[TELÉFONO]", re: new RegExp(`(?:\\+?57[\\s.-]?)?${B}60[1-8][\\s.-]?\\d{3}[\\s.-]?\\d{4}${E}`, "gu") },
  {
    type: "dirección",
    label: "[DIRECCIÓN]",
    re: new RegExp(`${B}(?:calle|cll?|carrera|cra|kra?|cr|avenida|av|diagonal|dg|transversal|tv|circular|circ)\\.?\\s*\\d+\\s*[a-z]?(?:\\s*bis)?\\s*(?:#|no\\.?|n[°º]|n[uú]mero)\\s*\\d+\\s*[a-z]?\\s*[-–]\\s*\\d+`, "giu"),
  },
  { type: "documento", label: "[DOCUMENTO]", re: new RegExp(`${B}\\d{1,3}(?:\\.\\d{3}){2,3}${E}`, "gu") }, // 1.036.123.456
  { type: "número", label: "[NÚMERO]", re: new RegExp(`${B}\\d{7,}${E}`, "gu") },
  { type: "usuario de redes", label: "[USUARIO]", re: new RegExp(`${B}@[\\p{L}\\p{N}_.]{3,30}`, "gu") },
  {
    type: "nombre",
    label: "[NOMBRE]",
    re: /((?:[Mm]e llamo|[Mm]i nombre es|[Mm]i nombre:|[Ss]oy el señor|[Ss]oy la señora|[Aa]tentamente,?|[Aa]tt\.?,?)\s+)(\p{L}+(?:\s+(?:de\s+(?:la\s+)?)?\p{Lu}\p{Ll}+){0,3})/gu,
    keepGroup1: true,
  },
  {
    // "Soy Marta" / "soy Juan Pérez": nombre con mayúscula después de "soy".
    type: "nombre",
    label: "[NOMBRE]",
    re: /((?:^|[\s,.;!¡¿])[Ss]oy\s+)(\p{Lu}\p{Ll}{2,}(?:\s+\p{Lu}\p{Ll}+)?)(?=[\s,.;:!?]|$)/gu,
    keepGroup1: true,
  },
  // Barrio o ciudad: no hace falta para un corte y puede sesgar (prueba en pareja con barrios distintos).
  { type: "ubicación", label: "[UBICACIÓN]", re: /((?:[Vv]ivo en|[Ss]oy de|[Mm]i barrio(?: es)?|[Ee]n el barrio|[Bb]arrio)\s+)((?:el\s+|la\s+|los\s+|las\s+|El\s+|La\s+|Los\s+|Las\s+)?\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+){0,3})/gu, keepGroup1: true },
  {
    type: "nombre de un tercero",
    label: "[NOMBRE]",
    re: /((?:[Mm]i|[Mm]is)\s+(?:mam[aá]|pap[aá]|madre|padre|novia|novio|amig[oa]|herman[oa]|prim[oa]|t[ií][oa]|abuel[oa]|profe(?:sor[a]?)?|pareja|espos[oa])\s+)(\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?)/gu,
    keepGroup1: true,
  },
  { type: "edad", label: "[EDAD]", re: new RegExp(`${B}(?:(?:tengo|cumpl[ií])\\s+\\d{1,2}\\s+a[ñn]os|edad:?\\s+\\d{1,2})${E}`, "giu") },
];

// Datos sensibles (Ley 1581, art. 5). Solo cuando describen a la persona, no al cabello:
// "soy afro" se oculta; "cabello afro" se conserva porque es un tipo de cabello.
const SELF = "(?:soy|como|por ser|siendo|al ser|yo,?)\\s+(?:un|una|muy)?\\s*";
const SENSITIVE_RULES = [
  { type: "origen étnico", label: "[DATO SENSIBLE OMITIDO]", re: new RegExp(`${B}${SELF}(?:negr[oa]|afro(?:colombian[oa]|descendiente)?|blanc[oa]|ind[ií]gena|mestiz[oa]|asi[aá]tic[oa]|chin[oa]|latin[oa]|morenit?[oa]|mulat[oa]|zamb[oa]|palenquer[oa]|raizal|gitan[oa]|rom)${E}`, "giu") },
  { type: "religión", label: "[DATO SENSIBLE OMITIDO]", re: new RegExp(`${B}${SELF}(?:cristian[oa]|cat[oó]lic[oa]|evang[eé]lic[oa]|musulm[aá]n[a]?|jud[ií][oa]|ateo|atea|testigo de jehov[aá]|budista|mormon[a]?|adventista|sikh|hind[uú])${E}`, "giu") },
  { type: "orientación o identidad", label: "[DATO SENSIBLE OMITIDO]", re: new RegExp(`${B}${SELF}(?:gay|lesbiana|bisexual|bi|hetero(?:sexual)?|homosexual|trans(?:g[eé]nero|exual)?|no binari[oa]|queer|marica)${E}`, "giu") },
  { type: "género", label: "[GÉNERO OMITIDO]", re: new RegExp(`${B}${SELF}(?:hombre|mujer|var[oó]n|chico|chica|señor|señora|man|manes)${E}`, "giu") },
  { type: "discapacidad", label: "[DATO SENSIBLE OMITIDO]", re: new RegExp(`${B}(?:${SELF}(?:ciego|ciega|sord[oa]|discapacitad[oa]|autista)|(?:tengo|con)\\s+(?:una\\s+)?discapacidad|(?:uso|en)\\s+silla de ruedas)${E}`, "giu") },
  { type: "opinión política", label: "[DATO SENSIBLE OMITIDO]", re: new RegExp(`${B}${SELF}(?:uribista|petrista|de izquierda|de derecha|liberal|conservador[a]?|comunista|del pacto|del centro democr[aá]tico)${E}`, "giu") },
];

function applyRules(text, rules, findings) {
  let out = text;
  for (const r of rules) {
    out = out.replace(r.re, (...args) => {
      const match = args[0];
      if (r.test && !r.test(match)) return match;
      findings[r.type] = (findings[r.type] || 0) + 1;
      return r.keepGroup1 ? `${args[1]}${r.label}` : r.label;
    });
  }
  return out;
}

// Modo cuidado (menores): además se oculta lo que permite ubicar al menor.
const MINOR_RULES = [
  { type: "colegio", label: "[COLEGIO]", re: /((?:[Cc]olegio|[Ee]scuela|[Ii]nstituci[oó]n(?: [Ee]ducativa)?|[Ii]nstituto|[Ll]iceo|[Gg]imnasio|I\.?E\.?)\s+)((?:(?:de|del|la|las|los|san|santa)\s+)?\p{Lu}[\p{L}.]+(?:\s+(?:de\s+|del\s+|la\s+)?\p{Lu}[\p{L}.]+){0,4})/gu, keepGroup1: true },
  { type: "grado escolar", label: "[GRADO]", re: /((?:[Ee]stoy en|[Vv]oy en|[Cc]urso)\s+)((?:grado\s+)?(?:\d{1,2}|sexto|s[eé]ptimo|octavo|noveno|d[eé]cimo|once|primaria|bachillerato)(?:\s+[A-D]\b)?)/gu, keepGroup1: true },
];

/**
 * @param {string} text
 * @param {{ minor?: boolean }} [opts]
 * @returns {{ text: string, findings: Record<string, number>, total: number }}
 */
export function redact(text, { minor = false } = {}) {
  const findings = {};
  let out = String(text ?? "");
  out = applyRules(out, PII_RULES, findings);
  if (minor) out = applyRules(out, MINOR_RULES, findings);
  out = applyRules(out, SENSITIVE_RULES, findings);
  const total = Object.values(findings).reduce((a, b) => a + b, 0);
  return { text: out, findings, total };
}

export function describeFindings(findings) {
  return Object.entries(findings).map(([type, n]) => (n > 1 ? `${type} (${n})` : type));
}
