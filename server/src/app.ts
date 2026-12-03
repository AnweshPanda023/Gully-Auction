import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { GameEngine, type EngineOptions } from "./modules/game/game.engine.js";
import { attachSocket } from "./sockets/socket.server.js";

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");

const allowedOrigins = [
  "https://gullyauction.apgames.space",
  "http://localhost:4000",
  "http://127.0.0.1:4000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

export function createApp(options?: EngineOptions) {
  const app = express();
  const httpServer = createServer(app);
  const engine = new GameEngine(options);
  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins },
  });
  attachSocket(io, engine);

  app.use((req, res, next) => {
    const origin = req.header("origin");
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, stage: 1, rooms: engine.roomCount() });
  });

  app.use(express.static(clientDist));

  return { app, httpServer, io, engine };
}
