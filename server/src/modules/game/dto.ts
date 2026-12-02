import type { GameConfig } from "../../config/constants.js";
import { toPublicResults } from "./scoring.service.js";
import type { Card, PublicCard, PublicPlayer, PublicRoomSnapshot, RoomState } from "../room/room.types.js";
import { cardScore } from "./scoring.service.js";

export function isRevealPhase(phase: RoomState["phase"]): boolean {
  return phase === "SIMULATE" || phase === "RESULTS";
}

/** Public card view. Hidden trait and score are attached only after the match reveal. */
export function toPublicCard(card: Card, reveal: boolean): PublicCard {
  const visible: PublicCard = {
    id: card.id,
    name: card.name,
    role: card.role,
    tagline: card.tagline,
    basePrice: card.basePrice,
    power: card.power,
    clutch: card.clutch,
  };
  if (!reveal) return visible;
  return {
    ...visible,
    hiddenTrait: { label: card.hiddenTrait.label, scoreDelta: card.hiddenTrait.scoreDelta },
    score: cardScore(card),
  };
}

export function toPublicSnapshot(room: RoomState, now: number, config: GameConfig): PublicRoomSnapshot {
  const reveal = isRevealPhase(room.phase);
  const last = room.history.at(-1) ?? null;

  const players: PublicPlayer[] = [];
  for (const id of room.joinOrder) {
    const player = room.players[id];
    if (!player) continue;
    players.push({
      id: player.id,
      name: player.name,
      purse: player.purse,
      squad: player.squad.map((card) => toPublicCard(card, reveal)),
      scoutsLeft: player.scoutsLeft,
      connected: player.connected,
      abandoned: player.abandoned,
      isHost: player.id === room.hostId,
      squadCount: player.squad.length,
    });
  }

  const askingPrice = room.currentCard
    ? room.highestBidderId
      ? room.highestBid
      : room.currentCard.basePrice
    : null;

  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    players,
    currentCard: room.currentCard ? toPublicCard(room.currentCard, false) : null,
    highestBid: room.highestBid,
    highestBidderId: room.highestBidderId,
    askingPrice,
    endsAt: room.endsAt,
    serverNow: now,
    currentAuctionId: room.currentAuctionId,
    version: room.version,
    paused: room.paused,
    pauseReason: room.pauseReason,
    lastSettlement: last
      ? {
          auctionId: last.auctionId,
          card: toPublicCard(last.card, reveal),
          status: last.status,
          winnerId: last.winnerId,
          winnerName: last.winnerName,
          winningBid: last.winningBid,
        }
      : null,
    results: room.results && reveal ? toPublicResults(room.results) : null,
    summary: reveal ? room.summary : null,
    config: {
      startingPurse: config.startingPurse,
      squadSize: config.squadSize,
      minPlayers: config.minPlayers,
      maxPlayers: config.maxPlayers,
      minBasePrice: config.minBasePrice,
      minBidIncrement: config.minBidIncrement,
      auctionDurationMs: config.auctionDurationMs,
      antiSnipeThresholdMs: config.antiSnipeThresholdMs,
      antiSnipeExtensionMs: config.antiSnipeExtensionMs,
    },
  };
}
