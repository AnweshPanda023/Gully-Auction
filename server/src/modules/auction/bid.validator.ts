import type { GameConfig } from "../../config/constants.js";
import { fail, type Result } from "../../shared/errors/game-error.js";
import { ok } from "../../shared/errors/game-error.js";
import type { Player, RoomState } from "../room/room.types.js";
import { maxAllowedBid } from "./reserve.js";

export interface BidCheckInput {
  room: RoomState;
  player: Player;
  auctionId: string;
  amount: number;
  now: number;
  config: GameConfig;
}

/**
 * Pure bid check. Does not mutate the room.
 *
 * Opening bid: a bid equal to the card's base price is valid when nobody has bid.
 * Later bids must exceed the current highest bid by at least the minimum increment.
 * "Exceeds the current highest bid" applies once a bid exists. The base price is the
 * opening floor, and buying at that floor is allowed.
 */
export function validateBid(input: BidCheckInput): Result<{ maxAllowed: number; extended: boolean }> {
  const { room, player, auctionId, amount, now, config } = input;

  if (room.phase !== "BIDDING") {
    return fail("NOT_BIDDING", "Bidding is closed right now");
  }
  if (!room.currentCard || !room.currentAuctionId || room.auctionStatus !== "OPEN") {
    return fail("NO_AUCTION", "There is no active auction");
  }
  if (room.currentAuctionId !== auctionId) {
    return fail("STALE_AUCTION", "That auction is no longer active");
  }
  if (now >= room.endsAt) {
    return fail("AUCTION_CLOSED", "The auction has already ended");
  }
  if (!player.connected || player.abandoned) {
    return fail("PLAYER_DISCONNECTED", "Reconnect before bidding");
  }
  if (player.squad.length >= config.squadSize) {
    return fail("SQUAD_FULL", "Your squad is already full");
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return fail("INVALID_BID", "Bid must be a positive whole number of crores");
  }

  const card = room.currentCard;
  const floor = room.highestBidderId
    ? room.highestBid + config.minBidIncrement
    : card.basePrice;

  if (room.highestBidderId === player.id) {
    return fail("ALREADY_LEADING", "You already hold the highest bid");
  }
  if (amount < card.basePrice) {
    return fail("BELOW_BASE_PRICE", `Bid must be at least ₹${card.basePrice} Cr`);
  }
  if (amount < floor) {
    return fail("BID_TOO_LOW", `Bid must be at least ₹${floor} Cr`);
  }

  const maxAllowed = maxAllowedBid({
    purse: player.purse,
    squadCount: player.squad.length,
    squadSize: config.squadSize,
    minBasePrice: config.minBasePrice,
  });

  if (maxAllowed < card.basePrice) {
    return fail(
      "CANNOT_MEET_RESERVE",
      "Your reserve for the rest of the squad does not leave enough for this card",
    );
  }
  if (amount > maxAllowed) {
    return fail(
      "RESERVE_EXCEEDED",
      `The most you can bid is ₹${maxAllowed} Cr so the rest of your squad stays affordable`,
    );
  }
  if (amount > player.purse) {
    return fail("INSUFFICIENT_PURSE", "That bid is more than your purse");
  }

  const remainingMs = room.endsAt - now;
  const extended = remainingMs < config.antiSnipeThresholdMs;
  return ok({ maxAllowed, extended });
}
