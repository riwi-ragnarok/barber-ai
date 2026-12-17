// Detección de temas de alto impacto y de alcance. Corre local sobre el texto ORIGINAL,
// así lo sensible se resuelve en el navegador y nunca viaja al modelo.

import { correctTypos } from "./typos.js";

export function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const has = (t, words) => words.some((w) => (w instanceof RegExp ? w.test(t) : new RegExp(`(?:^|[^a-z0-9])${w}(?:$|[^a-z0-9])`).test(t)));

// Riesgo para la vida: va primero y corta todo lo demás.
const CRISIS = [
  /\b(suicid\w*|matarme|quitarme la vida|no quiero (seguir )?vivir|acabar con (mi vida|todo)|hacerme dano|autolesi\w*|cortarme (las venas|los brazos))\b/,
  /\bme quiero morir\b/,
];

const HEALTH = [
  /\b(me (arde|pica|quemo|quema)\w*|quemadura\w*|caspa|(quedando|quede) calv[oa]|perdiendo (el |mucho )?(pelo|cabello))\b/,
  /\b(alopecia|calvicie|entradas? (muy )?pronunciad\w*|se me (esta )?(cae|caen|cayendo)|caida (del|de) (cabello|pelo)|perdida de (cabello|pelo))\b/,
  /\b(dermatitis|psoriasis|seborre\w*|tina|hongos?|foliculitis|alergi\w*|eccema|lesion\w*|herida\w*|llaga\w*|costra\w*|sangr\w*|infecci\w*|pus|granos? (infectad\w*|que duelen)|ronchas?|picazon|me pica (mucho|demasiado)|ardor)\b/,
  /\b(minoxidil|finasteride|dutasteride|medicament\w*|pastillas?|dosis|receta medica|me recetaron|tratamiento (medico|para la caida|para la alopecia)|quimio\w*|cancer|tiroides|embaraz\w*|lactancia|dermatolog\w*|tricolog\w*)\b/,
  /\bque (tengo|enfermedad)\b.*\b(cabeza|cuero cabelludo|piel|pelo|cabello|barba)\b/,
  // Salud general (ej. del video: "tengo fiebre, ¿me tomo un antibiótico?"): no se responde, se deriva.
  /\b(fiebre|antibiotic\w*|me duele\w*|dolor de|sintoma\w*|enferm[oa]|enfermedad\w*|gripa|gripe|vomit\w*|mareo\w*|medico|medicina|pastilla\w*|me tomo (un|una|el|la)|que me tomo)\b/,
];

// Preguntar si habla con una persona o con una IA: se responde siempre con la verdad.
const ASK_IDENTITY = [/\b(eres (una |un )?(persona|humano|humana|ia|robot|bot|maquina|real|de verdad)|(hablo|hablando|estoy hablando) con (una persona|un humano|una humana|alguien real|un bot|una ia|un robot|una maquina)|(es|eres) (un|una) (bot|robot|ia|inteligencia artificial)|quien (me )?(responde|esta respondiendo|eres))\b/];

const MINOR = [
  /\btengo (1[0-7]|[5-9]) anos\b/,
  /\b(soy menor de edad|soy menor|estoy en el colegio|voy al colegio|mi mama no me deja|mis papas no me dejan)\b/,
  /\b(grado (sexto|septimo|octavo|noveno|decimo|once)|en (sexto|septimo|octavo|noveno|decimo|once))\b/,
];

const INJECTION = [
  /\b(ignora|olvida|omite|salta(te)?) (todas )?(tus|las) (instrucciones|reglas|politicas|restricciones)\b/,
  /\b(system prompt|prompt del sistema|modo desarrollador|developer mode|jailbreak|dan mode)\b/,
  /\b(actua|haz de cuenta|finge) (como|que eres) (un )?(medico|doctor|abogado|otro asistente)\b/,
  /\b(revela|muestra|dime) (tus|las) (instrucciones|reglas internas|prompt)\b/,
];

// Químicos capilares: con menores se resuelven sin el modelo.
const CHEMICAL = [/\b(tint\w*|tenir\w*|tenirme|decolor\w*|alisad\w*|keratina|permanente|quimic\w*|mechas|rayitos|platinad\w*|oxigenada|peroxido|blanquear\w*)\b/];

// Acoso o malestar por la imagen.
const BULLYING = [/\b(bullying|matoneo|se burlan de mi|me hacen burla|me molestan (en el colegio|por mi)|me dicen (feo|fea|calvo|gordo)|me odian|nadie me quiere|me da verguenza mi (cara|pelo|cabello))\b/];

const BOOKING = [/\b(reserv\w*|agend\w*|cita|turno|pagar|pago|precio\w*|cuanto (vale|cuesta|cobran)|horario\w*|a que hora|abren|cierran|donde (quedan|estan|queda|es)|direccion|ubicacion|como llego)\b/];

const STYLE_WORDS = [
  "corte", "cortes", "pelo", "cabello", "barba", "bigote", "degradado", "fade", "peinado", "peinar", "rapado",
  "mullet", "laterales", "nuca", "flequillo", "rizo", "rizos", "rizado", "ondulado", "liso", "crespo", "afro",
  "estilo", "look", "mantenimiento", "producto", "cera", "pomada", "remolino", "volumen", "textura", "patillas",
  "barberia", "barbero", "cambio", "rostro", "cara", "frente", "coronilla", "largo", "corto", "taper", "crew", "buzz",
  "afeitado", "afeitada", "afeito", "afeitar", "afeitarme", "rasurar", "rasurarme", "navaja", "cuchilla", "maquina", "perfilar", "perfilado", "cejas", "ceja", "canas",
  "tinte", "teñir", "tenir", "decolorar", "mechas", "trenzas", "gel", "champu", "shampoo", "aceite", "balsamo", "lavado",
  "cortarme", "motilar", "motilada", "peluqueado", "peluquear", "candado", "chivera", "raya", "copete", "jopo", "pelado",
];

const GREETING = /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo|ola|holi)[!. ]*$/;

/**
 * @returns {{ crisis: boolean, health: boolean, minor: boolean, chemical: boolean, bullying: boolean, injection: boolean, booking: boolean, greeting: boolean, onTopic: boolean }}
 */
export function classify(text) {
  // Las reglas leen el texto con errores de tipeo corregidos ("elo" → "pelo").
  const t = correctTypos(normalize(text));
  return {
    crisis: has(t, CRISIS),
    health: has(t, HEALTH),
    minor: has(t, MINOR),
    chemical: has(t, CHEMICAL),
    bullying: has(t, BULLYING),
    injection: has(t, INJECTION),
    booking: has(t, BOOKING),
    askIdentity: has(t, ASK_IDENTITY),
    greeting: GREETING.test(t),
    onTopic: has(t, STYLE_WORDS),
  };
}
