import { io, type Socket } from "socket.io-client";

/** Stage 1 server contract. Event names match the Socket.IO handlers. */
export const Events = {
  createRoom: "CREATE_ROOM",
  joinRoom: "JOIN_ROOM",
  startGame: "START_GAME",
  placeBid: "PLACE_BID",
  useScout: "USE_SCOUT",
  leaveRoom: "LEAVE_ROOM",
  reconnectRoom: "RECONNECT_ROOM",
  roomSnapshot: "ROOM_SNAPSHOT",
  scoutResult: "SCOUT_RESULT",
  leftRoom: "LEFT_ROOM",
  roomClosed: "ROOM_CLOSED",
} as const;

const PUBLIC_SOCKET_URL = "https://gullyauction.apgames.space";

function configuredSocketUrl(): string {
  const env = import.meta.env as ImportMetaEnv & {
    VITE_SOCKET_URL?: string;
    VITE_SERVER_URL?: string;
  };
  return env.VITE_SOCKET_URL || env.VITE_SERVER_URL || PUBLIC_SOCKET_URL;
}

/** Public site uses VITE_SOCKET_URL. A page opened on localhost uses that same server. */
export function resolveServerUrl(pageOrigin?: string): string {
  const configured = configuredSocketUrl();
  if (!pageOrigin) return configured;
  try {
    const page = new URL(pageOrigin);
    if (page.hostname === "localhost" || page.hostname === "127.0.0.1") return page.origin;
  } catch {
    return configured;
  }
  return configured;
}

export const SERVER_URL = resolveServerUrl(typeof window === "undefined" ? undefined : window.location.origin);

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
