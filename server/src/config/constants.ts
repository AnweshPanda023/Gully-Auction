export interface GameConfig {
  startingPurse: number;
  squadSize: number;
  minPlayers: number;
  maxPlayers: number;
  auctionDurationMs: number;
  antiSnipeThresholdMs: number;
  antiSnipeExtensionMs: number;
  /** Minimum base price used by the reserve formula. Every card costs at least this much. */
  minBasePrice: number;
  minBidIncrement: number;
  reconnectWindowMs: number;
  /** Pause after a card is sold or unsold before the next auction. Tests use 0. */
  settlementPauseMs: number;
  shuffleDeck: boolean;
  bidRateLimit: number;
  bidRateWindowMs: number;
}

export const defaultConfig: GameConfig = {
  startingPurse: 100,
  squadSize: 5,
  minPlayers: 4,
  maxPlayers: 8,
  auctionDurationMs: 10_000,
  antiSnipeThresholdMs: 5_000,
  antiSnipeExtensionMs: 5_000,
  minBasePrice: 5,
  minBidIncrement: 1,
  reconnectWindowMs: 60_000,
  settlementPauseMs: 2_000,
  shuffleDeck: true,
  bidRateLimit: 20,
  bidRateWindowMs: 1_000,
};

export const SERVER_PORT = Number(process.env.PORT) || 4000;
