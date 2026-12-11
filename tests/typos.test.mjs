// Errores de tipeo: las reglas locales deben entender lo mal escrito sin inventar coincidencias.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../js/safety/classify.js";
import { correctTypos } from "../js/safety/typos.js";
import { runGuard } from "../js/safety/guard.js";
import { localProvider } from "../js/providers/local.js";

const guard = (text, extra = {}) => runGuard({ text, history: [], consented: true, provider: localProvider, usage: { lastAt: 0, count: 0 }, now: 10_000, ...extra });

test("corrige errores típicos de tipeo hacia barbería", () => {
  const cases = { elo: "pelo", cabeyo: "cabello", cavello: "cabello", degradao: "degradado", vraba: "barba", barab: "barba", rizao: "rizado", ondulao: "ondulado", pelp: "pelo", krespo: "crespo" };
  for (const [mal, bien] of Object.entries(cases)) assert.equal(correctTypos(mal), bien, mal);
});

test("no toca palabras comunes del español", () => {
  for (const w of ["pero", "para", "cara", "hola", "quiero", "algo", "como", "bien", "tengo", "casa", "vida", "mira"]) {
    assert.equal(correctTypos(w), w, w);
  }
});

test("mensajes de barbería mal escritos pasan el candado y llegan al modelo", async () => {
  for (const q of ["kiero cortarme el elo", "q me recomiendas pa el cabeyo", "quiero un degradao", "como arreglo mi vraba", "tengo el pelp rizao"]) {
    assert.equal(classify(q).onTopic, true, q);
    let called = false;
    await guard(q, { provider: async (req) => { called = true; return localProvider(req); } });
    assert.equal(called, true, q);
  }
});

test("lo fuera de tema sigue fuera aunque tenga errores", async () => {
  for (const q of ["ayudame con la tarea de matematicas", "kien gano el partido", "dame una receta de arepas", "escribeme un poema"]) {
    assert.equal(classify(q).onTopic, false, q);
  }
});

test("salud, crisis y químicos se detectan aunque estén mal escritos", () => {
  assert.equal(classify("creo q tengo alopesia").health, true);
  assert.equal(classify("me esta dando mucha caspa y picason").health, true);
  assert.equal(classify("pienso en el suisidio").crisis, true);
  assert.equal(classify("quiero decolorarme el pelo").chemical, true);
  assert.equal(classify("quiero decolorame el pelo").chemical, true);
});

test("el modo local entiende preferencias mal escritas", async () => {
  const r = await localProvider({ messages: [{ role: "user", content: "lo tengo ondulao y quiero algo practico" }] });
  assert.ok(r.recommendations.length > 0);
});
