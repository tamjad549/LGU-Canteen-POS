require("dotenv").config({ quiet: true });
module.exports = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || "0.0.0.0",
  secure: process.env.COOKIE_SECURE === "true",
  secret: process.env.SESSION_SECRET,
  origins: [
    process.env.APP_ORIGIN ||
      process.env.RENDER_EXTERNAL_URL ||
      "http://localhost:3000",
    ...(process.env.ALLOWED_ORIGINS || "").split(","),
  ]
    .map((s) => s.trim())
    .filter(Boolean),
  db: {
    client: "mysql2",
    connection: {
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "lgu_app",
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || "lgu_canteen",
      ssl: process.env.DB_SSL === "true"
        ? { minVersion: "TLSv1.2", rejectUnauthorized: true }
        : undefined,
      timezone: "Z",
      dateStrings: true,
      ...(process.env.DB_SSL === "true"
        ? { ssl: { rejectUnauthorized: true } }
        : {}),
    },
    pool: {
      min: 0,
      max: 10,
      afterCreate(connection, done) {
        connection.query("SET time_zone = '+00:00'", (err) =>
          done(err, connection),
        );
      },
    },
    migrations: {
      directory: require("path").join(__dirname, "../db/migrations"),
    },
  },
};
