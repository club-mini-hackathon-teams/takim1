// Builds the Express app. server.js starts it; tests build their own with an in-memory database.
import express from "express";
import session from "express-session";
import { fileURLToPath } from "node:url";
import { openDb } from "./db.js";
import webRoutes from "./routes/web.js";
import apiRoutes from "./routes/api.js";

const root = fileURLToPath(new URL("..", import.meta.url));

export function buildApp({ db = openDb() } = {}) {
  const app = express();
  app.locals.db = db;
  app.set("view engine", "ejs");
  app.set("views", root + "views");

  app.use(express.static(root + "public"));
  app.use("/api", express.json(), apiRoutes(db));

  app.use(express.urlencoded({ extended: false }));
  app.use(session({
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax" },
  }));
  app.use(webRoutes(db));
  return app;
}
