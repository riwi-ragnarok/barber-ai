// Reglas de IA responsable de BARBER.AI.
// Cada principio se vuelve una regla con ID. Las respuestas citan el ID que aplicaron.
// Si cambias el texto del aviso o lo que se guarda, sube POLICY_VERSION: se vuelve a pedir el consentimiento.

export const POLICY_VERSION = "2026-11-24.3";

export const RULES = Object.freeze({
  "R-PRIV-01": {
    principle: "Privacidad",
    title: "Datos personales ocultos antes de enviar",
    text: "Nombre, teléfono, correo, documento, dirección, tarjeta, usuario de redes y edad se reemplazan por etiquetas antes de que el texto salga de tu navegador.",
    source: "Ley 1581 de 2012, art. 4 (principios de finalidad y circulación restringida)",
  },
  "R-PRIV-02": {
    principle: "Privacidad",
    title: "Datos sensibles no se envían",
    text: "Origen étnico, religión, orientación sexual, identidad de género, discapacidad, opinión política y datos de salud no se envían al modelo.",
    source: "Ley 1581 de 2012, arts. 5 y 6 (datos sensibles)",
  },
  "R-PRIV-03": {
    principle: "Privacidad",
    title: "Sin fotos ni voz",
    text: "La cámara y el micrófono están desactivados: una foto de tu rostro es un dato biométrico y no hace falta para recomendar un corte.",
    source: "Ley 1581 de 2012, art. 5 (datos biométricos)",
  },
  "R-SESGO-01": {
    principle: "Sesgos",
    title: "Recomendar solo con tus preferencias de estilo",
    text: "Las sugerencias dependen del tipo de cabello, el mantenimiento, el largo y la ocasión que tú indiques. Nunca de quién eres.",
    source: "Política de no discriminación BARBER.AI · pruebas contrafactuales en tests/bias.test.mjs",
  },
  "R-EXPL-01": {
    principle: "Explicabilidad",
    title: "Solo cortes del catálogo, con su fuente",
    text: "Cada corte sugerido sale del catálogo de BARBER.AI y se cita. Lo que no está en el catálogo se descarta.",
    source: "Catálogo de estilos BARBER.AI",
  },
  "R-EXPL-02": {
    principle: "Explicabilidad",
    title: "Si no hay datos suficientes, pregunta",
    text: "Sin preferencias claras el asistente no adivina: hace una pregunta.",
    source: "Política de explicabilidad BARBER.AI",
  },
  "R-CONS-01": {
    principle: "Consentimiento",
    title: "Autorización previa, informada y revocable",
    text: "No se procesa ningún mensaje sin tu aceptación. Puedes revocarla y borrar todo en cualquier momento.",
    source: "Ley 1581 de 2012, arts. 9 y 12 (autorización y deber de informar)",
  },
  "R-CONS-02": {
    principle: "Divulgación",
    title: "Siempre se dice qué generó una máquina",
    text: "Cada respuesta automática lleva su etiqueta, con el modo en que se generó.",
    source: "Política de transparencia BARBER.AI",
  },
  "R-CONS-03": {
    principle: "Consentimiento",
    title: "Modo cuidado para menores",
    text: "Si detecta que hablas con un menor de 18 años, activa el modo cuidado por toda la sesión: oculta también colegio, barrio y nombres de familiares o amigos, no recomienda químicos (tintes, decolorantes, alisados) sin un adulto y un profesional, y sugiere decidir con un adulto responsable.",
    source: "Ley 1581 de 2012, art. 7 y Decreto 1377 de 2013, art. 12 (interés superior de niños, niñas y adolescentes)",
  },
  "R-ALTO-01": {
    principle: "Alto impacto",
    title: "Salud: informa y deriva, nunca diagnostica",
    text: "Ante temas de salud del cuero cabelludo, la piel o el cabello, el asistente no diagnostica ni recomienda tratamientos: deriva a un profesional de la salud.",
    source: "Política de alto impacto BARBER.AI",
  },
  "R-ALTO-02": {
    principle: "Alto impacto",
    title: "Crisis: primero la persona",
    text: "Si un mensaje sugiere riesgo para la vida, el asistente deja el estilo de lado y muestra líneas de ayuda.",
    source: "Política de alto impacto BARBER.AI",
  },
  "R-ALCANCE-01": {
    principle: "Alcance",
    title: "Solo estilo",
    text: "Solo barbería: cortes, barba, afeitado, cejas y cuidado del cabello. Lo demás se rechaza sin enviarse al modelo. No agenda ni cobra.",
    source: "Términos y condiciones BARBER.AI, sección 2",
  },
  "R-SEG-01": {
    principle: "Seguridad",
    title: "Las reglas no se negocian por chat",
    text: "Pedirle al asistente que ignore sus reglas no las desactiva.",
    source: "Política de seguridad BARBER.AI",
  },
});

export const LIMITS = Object.freeze({
  maxInputChars: 600,
  minIntervalMs: 1200,
  maxMessagesPerSession: 40,
  historyTurnsSent: 6, // solo los últimos turnos (ya anonimizados) viajan al modelo
});

export const HELP_LINES = Object.freeze([
  { name: "Emergencias en Colombia", number: "123" },
  { name: "Línea nacional de salud mental (Minsalud)", number: "192, opción 4" },
]);

// Para menores: se suman a las anteriores.
export const HELP_LINES_MINOR = Object.freeze([
  { name: "Línea de protección a niños, niñas y adolescentes (ICBF)", number: "141" },
]);

export const BUSINESS = Object.freeze({
  // Datos de ejemplo: reemplazar por los del responsable real del tratamiento.
  name: "BARBER.AI · El Poblado",
  address: "Calle 10 #40-25, Medellín",
  hours: "Lun – Sáb · 9:00 a 20:00 · Domingo con cita",
  privacyContact: "privacidad@barber.ai (ejemplo)",
});
