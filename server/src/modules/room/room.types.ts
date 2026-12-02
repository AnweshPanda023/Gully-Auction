export type RoomPhase = "LOBBY" | "BIDDING" | "SOLD" | "SIMULATE" | "RESULTS";

export type CardRole = "Batter" | "Bowler" | "All-rounder" | "Keeper";

export interface HiddenTrait {
  label: string;
  scoreDelta: number;
}

/** Internal card. Hidden trait stays on the server until the reveal phase. */
export interface Card {
  id: string;
  name: string;
  role: CardRole;
  tagline: string;
  basePrice: number;
  power: number;
  clutch: number;
  hiddenTrait: HiddenTrait;
}

export interface ScoutReveal {
  auctionId: string;
  cardId: string;
  hiddenTrait: HiddenTrait;
}

export interface Player {
  id: string;
  sessionTokenHash: string;
  name: string;
  purse: number;
  squad: Card[];
  scoutsLeft: number;
  connected: boolean;
  abandoned: boolean;
  lastSeenAt: number;
  joinedAt: number;
  /** Private scout of the live card. Included only on that player's snapshot of the current card. */
  scoutReveal: ScoutReveal | null;
}

export type AuctionStatus = "OPEN" | "SETTLED";

export interface AuctionRecord {
  auctionId: string;
  card: Card;
  winnerId: string | null;
  winnerName: string | null;
  winningBid: number | null;
  status: "SOLD" | "UNSOLD";
  completedAt: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  phase: RoomPhase;
  players: Record<string, Player>;
  joinOrder: string[];
  deck: Card[];
  currentCard: Card | null;
  highestBid: number;
  highestBidderId: string | null;
  endsAt: number;
  currentAuctionId: string | null;
  auctionStatus: AuctionStatus | null;
  version: number;
  paused: boolean;
  pauseReason: string | null;
  history: AuctionRecord[];
  startedAt: number | null;
  completedAt: number | null;
  results: RankedResult[] | null;
  summary: string | null;
  /** Idempotency cache keyed by `${playerId}:${requestId}`. */
  requestCache: Map<string, { code: string; message: string; accepted: boolean }>;
  bidTimestamps: Map<string, number[]>;
}

export interface RankedResult {
  playerId: string;
  name: string;
  rank: number;
  teamScore: number;
  totalPower: number;
  purseLeft: number;
  complete: boolean;
  squad: Card[];
}

export interface PublicCard {
  id: string;
  name: string;
  role: CardRole;
  tagline: string;
  basePrice: number;
  power: number;
  clutch: number;
  hiddenTrait?: HiddenTrait;
  score?: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  purse: number;
  squad: PublicCard[];
  scoutsLeft: number;
  connected: boolean;
  abandoned: boolean;
  isHost: boolean;
  squadCount: number;
}

export interface PublicSettlement {
  auctionId: string;
  card: PublicCard;
  status: "SOLD" | "UNSOLD";
  winnerId: string | null;
  winnerName: string | null;
  winningBid: number | null;
}

export interface PublicResult {
  playerId: string;
  name: string;
  rank: number;
  teamScore: number;
  totalPower: number;
  purseLeft: number;
  complete: boolean;
  squad: PublicCard[];
}

export interface PublicRoomSnapshot {
  code: string;
  hostId: string;
  phase: RoomPhase;
  players: PublicPlayer[];
  currentCard: PublicCard | null;
  highestBid: number;
  highestBidderId: string | null;
  askingPrice: number | null;
  endsAt: number;
  serverNow: number;
  currentAuctionId: string | null;
  version: number;
  paused: boolean;
  pauseReason: string | null;
  lastSettlement: PublicSettlement | null;
  results: PublicResult[] | null;
  summary: string | null;
  config: {
    startingPurse: number;
    squadSize: number;
    minPlayers: number;
    maxPlayers: number;
    minBasePrice: number;
    minBidIncrement: number;
    auctionDurationMs: number;
    antiSnipeThresholdMs: number;
    antiSnipeExtensionMs: number;
  };
}

export interface SessionCredentials {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  snapshot: PublicRoomSnapshot;
}
