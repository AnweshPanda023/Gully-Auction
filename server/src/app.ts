import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { GameEngine, type EngineOptions } from "./modules/game/game.engine.js";
import { attachSocket } from "./sockets/socket.server.js";

const clientPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client");

export function createApp(options?: EngineOptions) {
  const app = express();
  const httpServer = createServer(app);
  const engine = new GameEngine(options);
  const io = new Server(httpServer, {
    cors: { origin: "*" },
  });
  attachSocket(io, engine);

  app.get("/health", (_req, res) => {
    res.json({ ok: true, stage: 1, rooms: engine.roomCount() });
  });

  app.use(express.static(clientPath, { etag: false, maxAge: 0 }));

  return { app, httpServer, io, engine };
}
