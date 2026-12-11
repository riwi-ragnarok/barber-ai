// "remote" = usa /api/chat (server.js). Si el servidor no responde o no tiene llave,
// el chat cae al modo local y lo dice en la etiqueta. La llave de la IA NUNCA va aquí: va en .env.
export const CONFIG = Object.freeze({
  provider: "remote", // "local" | "remote"
  endpoint: "/api/chat",
});
