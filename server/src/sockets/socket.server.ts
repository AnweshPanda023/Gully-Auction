import type { Server, Socket } from "socket.io";
import type { ZodError } from "zod";
import { logger } from "../config/logger.js";
import type { GameEngine } from "../modules/game/game.engine.js";
import {
  bidSchema,
  createRoomSchema,
  emptyActionSchema,
  joinRoomSchema,
  reconnectSchema,
  scoutSchema,
} from "../shared/validators/events.js";

interface SocketData {
  playerId?: string;
  roomCode?: string;
}

type Ack = (response: unknown) => void;

function asAck(ack: unknown): Ack {
  return typeof ack === "function" ? (ack as Ack) : () => {};
}

function invalid(error: ZodError): { ok: false; code: string; message: string } {
  return {
    ok: false,
    code: "INVALID_PAYLOAD",
    message: error.issues[0]?.message ?? "Invalid payload",
  };
}

function dataOf(socket: Socket): SocketData {
  return socket.data as SocketData;
}

export function attachSocket(io: Server, engine: GameEngine): void {
  const socketsByPlayer = new Map<string, string>();

  const leaveSocketRoom = (playerId: string, roomCode: string) => {
    const socketId = socketsByPlayer.get(playerId);
    if (!socketId) return;
    const socket = io.sockets.sockets.get(socketId);
    socket?.leave(roomCode);
    if (socket && dataOf(socket).roomCode === roomCode) {
      dataOf(socket).playerId = undefined;
      dataOf(socket).roomCode = undefined;
    }
    if (socketsByPlayer.get(playerId) === socketId) socketsByPlayer.delete(playerId);
  };

  engine.setListener({
    onSnapshot(roomCode, snapshot) {
      io.to(roomCode).emit("ROOM_SNAPSHOT", snapshot);
    },
    onRoomEvent(roomCode, event, payload) {
      io.to(roomCode).emit(event, payload);
    },
    onPlayerEvent(playerId, event, payload) {
      const socketId = socketsByPlayer.get(playerId);
      if (!socketId) return;
      io.to(socketId).emit(event, payload);
      if (
        (event === "LEFT_ROOM" || event === "ROOM_CLOSED") &&
        payload &&
        typeof payload === "object" &&
        "code" in payload
      ) {
        leaveSocketRoom(playerId, String((payload as { code: string }).code));
      }
    },
    onRoomClosed(roomCode) {
      io.to(roomCode).emit("ROOM_CLOSED", { code: roomCode });
      io.in(roomCode).socketsLeave(roomCode);
    },
  });

  const bind = (socket: Socket, playerId: string, roomCode: string) => {
    const previous = socketsByPlayer.get(playerId);
    socketsByPlayer.set(playerId, socket.id);
    if (previous && previous !== socket.id) {
      io.sockets.sockets.get(previous)?.disconnect(true);
    }
    const data = dataOf(socket);
    data.playerId = playerId;
    data.roomCode = roomCode;
    socket.join(roomCode);
  };

  io.on("connection", (socket) => {
    logger.debug({ socketId: socket.id }, "socket connected");

    socket.on("CREATE_ROOM", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = createRoomSchema.safeParse(payload);
      if (!parsed.success) return reply(invalid(parsed.error));
      const result = engine.createRoom(parsed.data.name);
      if (!result.ok) return reply(result);
      bind(socket, result.data.playerId, result.data.roomCode);
      reply({ ok: true, ...result.data });
    });

    socket.on("JOIN_ROOM", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = joinRoomSchema.safeParse(payload);
      if (!parsed.success) return reply(invalid(parsed.error));
      const result = engine.joinRoom(parsed.data.code, parsed.data.name);
      if (!result.ok) return reply(result);
      bind(socket, result.data.playerId, result.data.roomCode);
      reply({ ok: true, ...result.data });
    });

    socket.on("RECONNECT_ROOM", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = reconnectSchema.safeParse(payload);
      if (!parsed.success) return reply(invalid(parsed.error));
      // Authenticate before replacing any live socket. A bad token must not kick the real player.
      const result = engine.reconnect(parsed.data.code, parsed.data.playerId, parsed.data.sessionToken);
      if (!result.ok) return reply(result);
      bind(socket, result.data.playerId, result.data.roomCode);
      if (result.data.scout) {
        socket.emit("SCOUT_RESULT", {
          auctionId: result.data.scout.auctionId,
          cardId: result.data.scout.cardId,
          hiddenTrait: result.data.scout.hiddenTrait,
        });
      }
      reply({ ok: true, ...result.data });
    });

    socket.on("START_GAME", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = emptyActionSchema.safeParse(payload ?? {});
      if (!parsed.success) return reply(invalid(parsed.error));
      const playerId = dataOf(socket).playerId;
      if (!playerId) return reply({ ok: false, code: "NOT_IN_ROOM", message: "Join a room first" });
      reply(engine.startGame(playerId));
    });

    socket.on("PLACE_BID", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = bidSchema.safeParse(payload);
      if (!parsed.success) return reply(invalid(parsed.error));
      const playerId = dataOf(socket).playerId;
      if (!playerId) return reply({ ok: false, code: "NOT_IN_ROOM", message: "Join a room first" });
      reply(engine.placeBid(playerId, parsed.data.auctionId, parsed.data.amount, parsed.data.requestId));
    });

    socket.on("USE_SCOUT", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = scoutSchema.safeParse(payload);
      if (!parsed.success) return reply(invalid(parsed.error));
      const playerId = dataOf(socket).playerId;
      if (!playerId) return reply({ ok: false, code: "NOT_IN_ROOM", message: "Join a room first" });
      reply(engine.useScout(playerId, parsed.data.auctionId, parsed.data.requestId));
    });

    socket.on("LEAVE_ROOM", (payload: unknown, ack?: unknown) => {
      const reply = asAck(ack);
      const parsed = emptyActionSchema.safeParse(payload ?? {});
      if (!parsed.success) return reply(invalid(parsed.error));
      const playerId = dataOf(socket).playerId;
      if (!playerId) return reply({ ok: false, code: "NOT_IN_ROOM", message: "Join a room first" });
      reply(engine.leaveRoom(playerId));
    });

    socket.on("disconnect", () => {
      const playerId = dataOf(socket).playerId;
      if (!playerId) return;
      if (socketsByPlayer.get(playerId) !== socket.id) return;
      socketsByPlayer.delete(playerId);
      engine.markDisconnected(playerId);
    });
  });
}
