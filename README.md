# BARBER.AI

Página de una barbería con un asesor de estilo, y la maqueta de ese asesor en [`maqueta/`](maqueta/index.html).

## Las llaves de API no están en este repositorio

**Por seguridad, no subimos ninguna llave de API.** Quien tenga una llave puede usarla a nuestro nombre y gastar nuestro cupo, y lo que se sube a un repositorio público queda en el historial aunque después se borre.

- La llave va en un archivo `.env`, que solo existe en el computador de quien corre el proyecto. `.gitignore` evita que se suba.
- Solo la lee el servidor (`server.js`). Nunca llega al navegador.
- `.env.example` muestra qué datos hacen falta, sin valores.

Por eso, al descargar el proyecto, el asesor da **respuestas automáticas** sobre el catálogo y lo avisa en cada mensaje: «la IA no está disponible, modo local». Para usar la IA hay que poner una llave propia.

## Cómo correrlo

Necesitas Node 22.9 o superior.

1. Copia `.env.example` como `.env` y escribe tu proveedor, tu llave y el modelo. Sin este paso también funciona, con respuestas automáticas.
   Proveedores: `gemini`, `openai`, `anthropic` u `openrouter`. Con OpenRouter, por ejemplo:

   ```
   AI_PROVIDER=openrouter
   AI_API_KEY=sk-or-...        # tu llave de openrouter.ai/keys
   AI_MODEL=openai/gpt-4o-mini # cualquier id de openrouter.ai/models
   ```

   Con OpenRouter solo se usan proveedores que no guardan los mensajes ni entrenan con ellos.
2. Ejecuta `npm start` y abre `http://localhost:8787`.

Las pruebas se corren con `npm test`.
