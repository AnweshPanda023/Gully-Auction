export interface PublicCard {
  id: string;
  name: string;
  role: string;
  tagline: string;
  basePrice: number;
  power: number;
  clutch: number;
  /** Present only after the final reveal. Absent cards must be treated as hidden. */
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

export interface Settlement {
  auctionId: string;
  card: PublicCard;
  status: "SOLD" | "UNSOLD";
  winnerId: string | null;
  winnerName: string | null;
  winningBid: number | null;
}

/** Public room state pushed by the server. Hidden traits are never part of this payload. */
export interface RoomSnapshot {
  code: string;
  hostId: string;
  phase: string;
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
  lastSettlement: Settlement | null;
  results: PublicResult[] | null;
  summary: string | null;
  config: {
    minPlayers: number;
    maxPlayers: number;
    startingPurse: number;
    squadSize: number;
    minBasePrice: number;
    minBidIncrement: number;
  };
}

export interface SessionAck {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  snapshot: RoomSnapshot;
}

export interface HiddenTrait {
  label: string;
  scoreDelta: number;
}

export interface ScoutResult {
  auctionId: string;
  cardId: string;
  hiddenTrait: HiddenTrait;
}

export interface BidAck {
  auctionId: string;
  amount: number;
  endsAt: number;
  extended: boolean;
  version: number;
  duplicate: boolean;
  snapshot: RoomSnapshot;
}

export interface ScoutAck extends ScoutResult {
  snapshot: RoomSnapshot;
}

export type Ack<T> = ({ ok: true } & T) | { ok: false; code: string; message: string };

/** Start, bid, and scout return the engine result instead of a flattened payload. */
export type ResultAck<T> = { ok: true; data: T } | { ok: false; code: string; message: string };
