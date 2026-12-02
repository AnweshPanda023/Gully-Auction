import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(16, "Name must be 16 characters or fewer")
  .regex(/^[\p{L}\p{N} _.'-]+$/u, "Name contains unsupported characters");

export const createRoomSchema = z.object({
  name: nameSchema,
});

export const joinRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4}$/, "Room code must be 4 letters or digits"),
  name: nameSchema,
});

export const reconnectSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4}$/, "Room code must be 4 letters or digits"),
  playerId: z.string().uuid(),
  sessionToken: z.string().min(20).max(200),
});

export const bidSchema = z.object({
  auctionId: z.string().uuid(),
  amount: z.number().int().positive().max(100),
  requestId: z.string().trim().min(8).max(80),
});

export const scoutSchema = z.object({
  auctionId: z.string().uuid(),
  requestId: z.string().trim().min(8).max(80),
});

export const emptyActionSchema = z.object({}).passthrough();
