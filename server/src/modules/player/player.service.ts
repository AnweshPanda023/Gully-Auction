import crypto from "node:crypto";
import type { Player } from "../room/room.types.js";

export function createSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function sessionTokenMatches(hash: string, token: string): boolean {
  const actual = hashSessionToken(token);
  const left = Buffer.from(hash, "hex");
  const right = Buffer.from(actual, "hex");
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function createPlayer(input: {
  name: string;
  purse: number;
  now: number;
}): { player: Player; sessionToken: string } {
  const sessionToken = createSessionToken();
  const player: Player = {
    id: crypto.randomUUID(),
    sessionTokenHash: hashSessionToken(sessionToken),
    name: input.name.trim(),
    purse: input.purse,
    squad: [],
    scoutsLeft: 1,
    connected: true,
    abandoned: false,
    lastSeenAt: input.now,
    joinedAt: input.now,
    scoutReveal: null,
  };
  return { player, sessionToken };
}
