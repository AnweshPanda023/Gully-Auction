const KEY = "gully-auction-session";

/** Room code is the id the server uses. The token is required by RECONNECT_ROOM. */
export interface StoredSession {
  roomId: string;
  playerId: string;
  sessionToken: string;
  name: string;
}

export function loadSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.roomId || !parsed.playerId || !parsed.sessionToken) return null;
    return {
      roomId: parsed.roomId,
      playerId: parsed.playerId,
      sessionToken: parsed.sessionToken,
      name: parsed.name ?? "",
    };
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  sessionStorage.removeItem(KEY);
}
