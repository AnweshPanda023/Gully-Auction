import { io, type Socket } from "socket.io-client";

/** Stage 1 server contract. Event names match the Socket.IO handlers. */
export const Events = {
  createRoom: "CREATE_ROOM",
  joinRoom: "JOIN_ROOM",
  startGame: "START_GAME",
  placeBid: "PLACE_BID",
  useScout: "USE_SCOUT",
  reconnectRoom: "RECONNECT_ROOM",
  roomSnapshot: "ROOM_SNAPSHOT",
  scoutResult: "SCOUT_RESULT",
  leftRoom: "LEFT_ROOM",
  roomClosed: "ROOM_CLOSED",
} as const;

export const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? "http://localhost:4000";

export const socket: Socket = io(SERVER_URL, {
  autoConnect: true,
});

export function emitWithAck<T>(event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!socket.connected) {
      reject(new Error("Not connected to the game server"));
      return;
    }
    socket.timeout(5000).emit(event, payload, (error: unknown, response: T) => {
      if (error) {
        reject(error instanceof Error ? error : new Error("The server did not respond"));
        return;
      }
      resolve(response);
    });
  });
}
