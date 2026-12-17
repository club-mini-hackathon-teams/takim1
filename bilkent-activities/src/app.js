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
  // Hotwire (Turbo + Stimulus) straight from node_modules, loaded through the import map in the layout
  app.get("/vendor/turbo.js", (req, res) => res.sendFile(root + "node_modules/@hotwired/turbo/dist/turbo.es2017-esm.js"));
  app.get("/vendor/stimulus.js", (req, res) => res.sendFile(root + "node_modules/@hotwired/stimulus/dist/stimulus.js"));
  app.use(session({
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax" },
  }));
  // The extensions call the API with the browser's site login (session cookie); a Bearer token still works for scripts.
  app.use("/api", express.json(), apiRoutes(db));

  app.use(express.urlencoded({ extended: false }));
  app.use(webRoutes(db));
  return app;
}
