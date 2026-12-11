// Catálogo de estilos: la única fuente de la que el asistente puede recomendar.
// tags = preferencias de estilo que el corte satisface. Nada aquí describe a personas.

export const CATALOG_SOURCE = "Catálogo de estilos BARBER.AI v1";

export const CATALOG = Object.freeze([
  { id: "textured-crop", name: "Corte texturizado", img: "assets/generated/cut-textured-crop.webp", desc: "Textura natural, flequillo corto y mate.", maintenance: "bajo", tags: ["bajo", "corto", "moderno", "liso", "ondulado", "sin-producto", "oficina", "textura"] },
  { id: "taper-fade", name: "Degradado suave", img: "assets/generated/cut-taper-fade.webp", desc: "Laterales definidos y algo de volumen arriba.", maintenance: "medio", tags: ["medio", "degradado", "moderno", "laterales-cortos", "oficina", "volumen", "ondulado", "liso", "remolino"] },
  { id: "crew-cut", name: "Corte militar", img: "assets/generated/cut-crew-cut.webp", desc: "Limpio, práctico y fácil de peinar.", maintenance: "bajo", tags: ["bajo", "corto", "clasico", "sin-producto", "oficina", "laterales-cortos", "liso", "practico"] },
  { id: "low-fade", name: "Degradado bajo", img: "assets/generated/cut-low-fade.webp", desc: "Empieza sobre la oreja. Discreto, con textura arriba.", maintenance: "medio", tags: ["medio", "degradado", "discreto", "oficina", "liso", "ondulado", "moderno"] },
  { id: "mid-fade", name: "Degradado medio", img: "assets/generated/cut-mid-fade.webp", desc: "Media altura, perfilado marcado.", maintenance: "medio", tags: ["medio", "degradado", "marcado", "moderno", "laterales-cortos", "fiesta", "liso", "ondulado", "rizado"] },
  { id: "curly-fade", name: "Degradado con rizos", img: "assets/generated/cut-curly-fade.webp", desc: "Degradado alto que deja los rizos arriba.", maintenance: "medio", tags: ["medio", "degradado", "rizado", "volumen", "moderno", "laterales-cortos"] },
  { id: "modern-mullet", name: "Mullet moderno", img: "assets/generated/cut-modern-mullet.webp", desc: "Creativo y audaz, nuca larga.", maintenance: "medio", tags: ["medio", "largo", "audaz", "cambio", "fiesta", "ondulado", "rizado", "liso"] },
  { id: "slick-back", name: "Peinado hacia atrás", img: "assets/generated/cut-slick-back.webp", desc: "Elegante y clásico, con brillo.", maintenance: "alto", tags: ["alto", "largo", "elegante", "clasico", "formal", "liso", "ondulado", "producto"] },
  { id: "buzz-cut", name: "Rapado uniforme", img: "assets/generated/cut-buzz-cut.webp", desc: "Uniforme, cero peinado.", maintenance: "muy bajo", tags: ["muy-bajo", "bajo", "corto", "sin-producto", "practico", "liso", "ondulado", "rizado", "cambio"] },
  { id: "beard-design", name: "Diseño de barba", img: "assets/generated/service-beard-design.webp", desc: "Contorno a navaja según cómo crece tu barba.", maintenance: "medio", tags: ["barba", "perfilado"] },
]);

export const byId = new Map(CATALOG.map((c) => [c.id, c]));

export function catalogRef(id) {
  const c = byId.get(id);
  return c ? { title: `${CATALOG_SOURCE} · ${c.name}`, ref: `#${c.id}` } : null;
}
