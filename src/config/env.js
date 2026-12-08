require("dotenv").config();

if (!process.env.JWT_SECRET) throw new Error("Falta JWT_SECRET en el .env");

module.exports = {
  puerto: Number(process.env.PORT) || 3000,
  corsOrigen: process.env.CORS_ORIGIN || "http://localhost:5173",
  // URL base que usa Swagger para "Try it out" (ej. la URL de API Gateway con su stage).
  urlApi: process.env.API_URL || "/",
  // Webpay devuelve al comprador a la API (necesita una dirección completa) y la API lo lleva al frontend.
  urlPublicaApi: /^https?:\/\//.test(process.env.API_URL ?? "")
    ? process.env.API_URL.replace(/\/+$/, "")
    : `http://localhost:${Number(process.env.PORT) || 3000}`,
  urlFrontend: (process.env.FRONTEND_URL || (process.env.CORS_ORIGIN || "http://localhost:5173").split(",")[0])
    .trim()
    .replace(/\/+$/, ""),
  // ID de cliente OAuth (tipo "Aplicación web") de Google Cloud; vacío = "Continuar con Google" desactivado
  googleClientId: (process.env.GOOGLE_CLIENT_ID || "").trim(),
  db: {
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
  jwt: {
    secreto: process.env.JWT_SECRET,
    expira: process.env.JWT_EXPIRA || "1h",
  },
};
