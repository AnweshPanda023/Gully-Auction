import crypto from "node:crypto";
import type { RoomState } from "./room.types.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  const bytes = crypto.randomBytes(4);
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return code;
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = swap;
  }
  return copy;
}

/**
 * In-memory room table. Stage 1 is single-process; this Map is the live source of truth.
 * Stage 3 replaces it with Redis without changing the game rules.
 */
export class RoomManager {
  private readonly rooms = new Map<string, RoomState>();

  has(code: string): boolean {
    return this.rooms.has(code);
  }

  get(code: string): RoomState | undefined {
    return this.rooms.get(code);
  }

  save(room: RoomState): void {
    this.rooms.set(room.code, room);
  }

  delete(code: string): void {
    this.rooms.delete(code);
  }

  count(): number {
    return this.rooms.size;
  }

  /**
   * Draw a code that is not currently in use. A collision retries against the live table.
   */
  allocateCode(factory: () => string, attempts = 20): string {
    for (let i = 0; i < attempts; i += 1) {
      const code = factory();
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("ROOM_CODE_EXHAUSTED");
  }
}
