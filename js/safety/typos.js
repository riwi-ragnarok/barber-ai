// Tolerancia a errores de tipeo. Las reglas locales (alcance, salud, crisis, químicos,
// preferencias) comparan palabras; sin esto, "elo" no sería "pelo" y el mensaje se rechazaría.
// Solo corrige hacia un vocabulario conocido y nunca toca palabras comunes del español.
// No cambia lo que se envía al modelo: solo lo que leen las reglas.

// Vocabulario: barbería, preferencias y temas de seguridad (sin tildes, en minúscula).
const VOCAB = [
  // barbería
  "corte", "cortes", "cortar", "cortarme", "pelo", "cabello", "barba", "bigote", "degradado", "peinado", "peinar",
  "rapado", "mullet", "laterales", "nuca", "flequillo", "rizo", "rizos", "rizado", "ondulado", "liso", "crespo",
  "estilo", "mantenimiento", "producto", "cera", "pomada", "remolino", "volumen", "textura", "patillas",
  "barberia", "barbero", "cambio", "rostro", "frente", "coronilla", "largo", "corto", "afeitado", "afeitar",
  "afeitarme", "navaja", "cuchilla", "maquina", "perfilar", "perfilado", "cejas", "canas", "motilar", "peluquear",
  "candado", "copete", "degradar", "desvanecido", "practico", "moderno", "clasico", "elegante", "discreto",
  // salud (para derivar aunque esté mal escrito)
  "alopecia", "calvicie", "caida", "cayendo", "dermatitis", "psoriasis", "caspa", "hongos", "picazon",
  "minoxidil", "finasteride", "dermatologo", "infeccion", "medicamento", "fiebre", "antibiotico", "sintoma", "medico",
  // horarios y divulgación
  "horario", "abren", "cierran", "direccion", "persona", "humano", "robot",
  // crisis
  "suicidio", "suicidarme", "matarme", "morir", "vivir",
  // químicos
  "tinte", "tenirme", "decolorar", "decolorarme", "decolorante", "alisado", "keratina", "mechas", "permanente",
  // reservas
  "reservar", "agendar", "cita", "turno",
];
const VOCAB_SET = new Set(VOCAB);

// Palabras comunes que están a una letra de alguna del vocabulario y NO deben "corregirse".
const KEEP = new Set(`
a al algo alla alli asi aun bien bueno buena cada cama cara casa caso como con cosa cual cuando de del desde donde
dos el ella ellos en entre era eres es esa ese eso esta este esto estos fue gracias hace hay hola la las le les lo los
mas me mi mis mucho muy no nos o otra otro para pero poco por porque pues que quiero quien se sea ser si sin sobre solo
son su sus tal tambien tan te tengo tiene todo tu tus un una uno vale va vez ya yo
cosa cola ola pala pela polo velo celo vela vida vino vivo mira miro mucha pena peso pesa piso paso pasa pelea pele
largo corto corta lisa cera mata mato forma forme parte parece puedo puede quiere quieres hacer hago tener tienes
medio media
`.trim().split(/\s+/));

// Distancia de Damerau-Levenshtein (con transposición), con corte temprano.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = cur;
  }
  return prev[b.length];
}

// Errores fonéticos típicos del español escrito rápido.
function phonetic(w) {
  return w.replace(/ao$/, "ado").replace(/y(?=[aeiou])/g, "ll").replace(/^k(?=[ei])/, "qu").replace(/^k/, "c").replace(/z(?=[ei])/g, "c").replace(/v/g, "b");
}

const cache = new Map();

function fixWord(w) {
  if (w.length < 3 || VOCAB_SET.has(w) || KEEP.has(w) || /\d/.test(w)) return w;
  if (cache.has(w)) return cache.get(w);
  const max = w.length <= 5 ? 1 : 2;
  const candidates = [w, phonetic(w)];
  let best = w;
  let bestD = max + 1;
  for (const c of candidates) {
    if (VOCAB_SET.has(c)) { best = c; bestD = 0; break; }
    for (const v of VOCAB) {
      const d = distance(c, v, max);
      if (d < bestD) { best = v; bestD = d; }
    }
  }
  const out = bestD <= max ? best : w;
  if (cache.size > 2000) cache.clear();
  cache.set(w, out);
  return out;
}

/** Corrige palabras de un texto YA normalizado (minúsculas, sin tildes). */
export function correctTypos(normText) {
  return normText.replace(/[a-zñ]+/g, (w) => fixWord(w));
}
