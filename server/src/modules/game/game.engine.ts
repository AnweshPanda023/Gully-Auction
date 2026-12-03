import crypto from "node:crypto";
import { defaultConfig, type GameConfig } from "../../config/constants.js";
import { fail, ok, type Result } from "../../shared/errors/game-error.js";
import { validateBid } from "../auction/bid.validator.js";
import { TimeoutScheduler, type Scheduler } from "../auction/auction.timer.js";
import { createPlayer, sessionTokenMatches } from "../player/player.service.js";
import { generateRoomCode, RoomManager, shuffle } from "../room/room.manager.js";
import type {
  Card,
  HiddenTrait,
  PublicRoomSnapshot,
  RoomState,
  ScoutReveal,
  SessionCredentials,
} from "../room/room.types.js";
import { toPublicCard, toPublicSnapshot } from "./dto.js";
import { buildGazette, rankPlayers, toPublicResults } from "./scoring.service.js";
import { createMatchDeck, scoutTokensFor } from "../../data/deck.js";

export interface GameListener {
  onRoomEvent(roomCode: string, event: string, payload: unknown): void;
  onPlayerEvent(playerId: string, event: string, payload: unknown): void;
  onSnapshot(roomCode: string, snapshot: PublicRoomSnapshot): void;
  onRoomClosed(roomCode: string): void;
}

export interface EngineOptions {
  config?: Partial<GameConfig>;
  now?: () => number;
  scheduler?: Scheduler;
  cards?: readonly Card[];
  codeFactory?: () => string;
  listener?: GameListener;
}

export interface BidAck {
  auctionId: string;
  amount: number;
  endsAt: number;
  extended: boolean;
  version: number;
  duplicate: boolean;
  snapshot: PublicRoomSnapshot;
}

const noopListener: GameListener = {
  onRoomEvent() {},
  onPlayerEvent() {},
  onSnapshot() {},
  onRoomClosed() {},
};

/**
 * Single-process game engine.
 *
 * Bid handling and settlement run synchronously on the Node event loop.
 * That is the Stage 1 atomicity guarantee: two bids cannot both commit,
 * because the second call observes the first call's mutation.
 * Stage 3 moves the same checks into a Redis Lua script.
 */
export class GameEngine {
  readonly config: GameConfig;
  private readonly now: () => number;
  private readonly scheduler: Scheduler;
  private readonly rooms = new RoomManager();
  private readonly suppliedDeck: readonly Card[] | null;
  private readonly codeFactory: () => string;
  private readonly playerRoom = new Map<string, string>();
  private listener: GameListener;

  constructor(options: EngineOptions = {}) {
    this.config = { ...defaultConfig, ...options.config };
    this.now = options.now ?? Date.now;
    this.scheduler = options.scheduler ?? new TimeoutScheduler(this.now);
    this.suppliedDeck = options.cards ?? null;
    this.codeFactory = options.codeFactory ?? generateRoomCode;
    this.listener = options.listener ?? noopListener;
  }

  setListener(listener: GameListener): void {
    this.listener = listener;
  }

  roomCount(): number {
    return this.rooms.count();
  }

  shutdown(): void {
    this.scheduler.cancelAll();
  }

  createRoom(name: string): Result<SessionCredentials> {
    const trimmed = name.trim();
    const nameError = this.validateName(trimmed);
    if (nameError) return nameError;

    let code: string;
    try {
      code = this.rooms.allocateCode(this.codeFactory);
    } catch {
      return fail("ROOM_CODE_EXHAUSTED", "Could not allocate a room code");
    }

    const { player, sessionToken } = createPlayer({
      name: trimmed,
      purse: this.config.startingPurse,
      now: this.now(),
    });

    const room = this.blankRoom(code, player.id);
    room.players[player.id] = player;
    room.joinOrder.push(player.id);
    this.rooms.save(room);
    this.playerRoom.set(player.id, code);
    const snapshot = this.publish(room);
    return ok({ roomCode: code, playerId: player.id, sessionToken, snapshot });
  }

  joinRoom(code: string, name: string): Result<SessionCredentials> {
    const trimmed = name.trim();
    const nameError = this.validateName(trimmed);
    if (nameError) return nameError;

    const room = this.rooms.get(code.toUpperCase());
    if (!room) return fail("ROOM_NOT_FOUND", "No room uses that code");
    if (room.phase !== "LOBBY") {
      return fail("GAME_ALREADY_STARTED", "This match has already started");
    }
    if (room.joinOrder.length >= this.config.maxPlayers) {
      return fail("ROOM_FULL", "This room is full");
    }

    const { player, sessionToken } = createPlayer({
      name: trimmed,
      purse: this.config.startingPurse,
      now: this.now(),
    });
    room.players[player.id] = player;
    room.joinOrder.push(player.id);
    room.version += 1;
    this.playerRoom.set(player.id, room.code);
    const snapshot = this.publish(room);
    this.listener.onRoomEvent(room.code, "PLAYER_JOINED", {
      playerId: player.id,
      name: player.name,
      version: room.version,
    });
    return ok({ roomCode: room.code, playerId: player.id, sessionToken, snapshot });
  }

  reconnect(
    code: string,
    playerId: string,
    sessionToken: string,
  ): Result<SessionCredentials & { scout: ScoutReveal | null }> {
    const room = this.rooms.get(code.toUpperCase());
    if (!room) return fail("ROOM_NOT_FOUND", "That room no longer exists");
    const player = room.players[playerId];
    if (!player) return fail("SESSION_EXPIRED", "Your seat in this room has expired");
    if (!sessionTokenMatches(player.sessionTokenHash, sessionToken)) {
      return fail("SESSION_INVALID", "Session token was rejected");
    }
    if (player.abandoned) {
      return fail("SESSION_EXPIRED", "The reconnection window has closed");
    }
    const elapsed = this.now() - player.lastSeenAt;
    if (!player.connected && elapsed > this.config.reconnectWindowMs) {
      return fail("SESSION_EXPIRED", "The reconnection window has closed");
    }

    player.connected = true;
    player.lastSeenAt = this.now();
    this.scheduler.cancel(this.abandonKey(player.id));
    this.playerRoom.set(player.id, room.code);
    room.version += 1;

    if (room.paused) this.resumeIfPossible(room);

    this.publish(room);
    const scout =
      player.scoutReveal && player.scoutReveal.auctionId === room.currentAuctionId
        ? player.scoutReveal
        : null;
    if (scout) {
      this.listener.onPlayerEvent(player.id, "SCOUT_RESULT", {
        auctionId: scout.auctionId,
        cardId: scout.cardId,
        hiddenTrait: scout.hiddenTrait,
      });
    }
    return ok({
      roomCode: room.code,
      playerId: player.id,
      sessionToken,
      snapshot: this.snapshot(room, player.id),
      scout,
    });
  }

  leaveRoom(playerId: string): Result<{ roomCode: string }> {
    const located = this.locate(playerId);
    if (!located) return fail("NOT_IN_ROOM", "You are not in a room");
    const { room, player } = located;

    if (room.phase === "LOBBY") {
      this.removeFromLobby(room, player.id);
      return ok({ roomCode: room.code });
    }

    player.connected = false;
    player.abandoned = true;
    player.lastSeenAt = this.now();
    this.scheduler.cancel(this.abandonKey(player.id));
    room.version += 1;
    this.listener.onPlayerEvent(player.id, "LEFT_ROOM", { code: room.code });
    this.publish(room);
    if (room.paused) this.resumeIfPossible(room);
    return ok({ roomCode: room.code });
  }

  startGame(playerId: string): Result<PublicRoomSnapshot> {
    const located = this.locate(playerId);
    if (!located) return fail("NOT_IN_ROOM", "You are not in a room");
    const { room, player } = located;

    if (player.id !== room.hostId) {
      return fail("NOT_HOST", "Only the host can start the match");
    }
    if (room.phase !== "LOBBY") {
      return fail("GAME_ALREADY_STARTED", "The match has already started");
    }
    const connected = room.joinOrder.filter((id) => room.players[id]?.connected).length;
    if (connected < this.config.minPlayers) {
      return fail(
        "NOT_ENOUGH_PLAYERS",
        `Need at least ${this.config.minPlayers} connected players to start`,
      );
    }

    const playerCount = room.joinOrder.length;
    const tokens = scoutTokensFor(playerCount);
    for (const id of room.joinOrder) {
      const seated = room.players[id];
      if (seated) seated.scoutsLeft = tokens;
    }
    room.deck = this.suppliedDeck
      ? (this.config.shuffleDeck ? shuffle(this.suppliedDeck) : [...this.suppliedDeck]).map((card) =>
          structuredClone(card),
        )
      : createMatchDeck(playerCount, this.config.shuffleDeck ? Math.random : undefined);
    room.startedAt = this.now();
    room.phase = "SOLD";
    room.version += 1;
    this.advance(room);
    return ok(this.snapshot(room));
  }

  placeBid(
    playerId: string,
    auctionId: string,
    amount: number,
    requestId: string,
  ): Result<BidAck> {
    const located = this.locate(playerId);
    if (!located) return fail("NOT_IN_ROOM", "You are not in a room");
    const { room, player } = located;

    const cacheKey = `${player.id}:${requestId}`;
    const cached = room.requestCache.get(cacheKey);
    if (cached) {
      if (cached.accepted) {
        return ok({
          auctionId,
          amount,
          endsAt: room.endsAt,
          extended: false,
          version: room.version,
          duplicate: true,
          snapshot: this.snapshot(room, player.id),
        });
      }
      return fail(cached.code, cached.message);
    }

    if (!this.allowBidRate(room, player.id)) {
      const rejection = { code: "RATE_LIMITED", message: "Too many bid attempts", accepted: false };
      room.requestCache.set(cacheKey, rejection);
      return fail(rejection.code, rejection.message);
    }

    const decision = validateBid({
      room,
      player,
      auctionId,
      amount,
      now: this.now(),
      config: this.config,
    });
    if (!decision.ok) {
      room.requestCache.set(cacheKey, {
        code: decision.code,
        message: decision.message,
        accepted: false,
      });
      this.listener.onPlayerEvent(player.id, "BID_REJECTED", {
        auctionId,
        requestId,
        code: decision.code,
        message: decision.message,
      });
      return decision;
    }

    room.highestBid = amount;
    room.highestBidderId = player.id;
    let extended = false;
    if (decision.data.extended) {
      room.endsAt = this.now() + this.config.antiSnipeExtensionMs;
      extended = true;
      this.armAuction(room);
    }
    room.version += 1;
    room.requestCache.set(cacheKey, { code: "OK", message: "accepted", accepted: true });
    this.trimRequestCache(room);

    this.publish(room);
    const snapshot = this.snapshot(room, player.id);
    const payload = {
      auctionId,
      playerId: player.id,
      playerName: player.name,
      amount,
      endsAt: room.endsAt,
      extended,
      version: room.version,
    };
    this.listener.onRoomEvent(room.code, "BID_ACCEPTED", payload);
    if (extended) {
      this.listener.onRoomEvent(room.code, "TIMER_UPDATED", {
        auctionId,
        endsAt: room.endsAt,
        serverNow: this.now(),
        version: room.version,
        highestBid: room.highestBid,
        highestBidderId: room.highestBidderId,
      });
    }

    return ok({
      auctionId,
      amount,
      endsAt: room.endsAt,
      extended,
      version: room.version,
      duplicate: false,
      snapshot,
    });
  }

  useScout(playerId: string, auctionId: string, requestId: string): Result<{
    auctionId: string;
    cardId: string;
    hiddenTrait: HiddenTrait;
    snapshot: PublicRoomSnapshot;
  }> {
    const located = this.locate(playerId);
    if (!located) return fail("NOT_IN_ROOM", "You are not in a room");
    const { room, player } = located;

    const cacheKey = `${player.id}:scout:${requestId}`;
    const cached = room.requestCache.get(cacheKey);
    if (cached?.accepted && player.scoutReveal) {
      return ok({
        auctionId: player.scoutReveal.auctionId,
        cardId: player.scoutReveal.cardId,
        hiddenTrait: player.scoutReveal.hiddenTrait,
        snapshot: this.snapshot(room, player.id),
      });
    }
    if (cached && !cached.accepted) return fail(cached.code, cached.message);

    if (room.phase !== "BIDDING" || !room.currentCard || room.currentAuctionId !== auctionId) {
      const rejection = fail("NO_AUCTION", "You can only scout the card currently up for auction");
      room.requestCache.set(cacheKey, { code: rejection.code, message: rejection.message, accepted: false });
      return rejection;
    }
    if (!player.connected || player.abandoned) {
      return fail("PLAYER_DISCONNECTED", "Reconnect before scouting");
    }
    if (player.scoutsLeft <= 0) {
      const rejection = fail("NO_SCOUT", "You have no scout tokens left");
      room.requestCache.set(cacheKey, { code: rejection.code, message: rejection.message, accepted: false });
      return rejection;
    }
    if (
      player.scoutReveal?.auctionId === room.currentAuctionId &&
      player.scoutReveal.cardId === room.currentCard.id
    ) {
      const rejection = fail("NO_SCOUT", "You have already scouted this card");
      room.requestCache.set(cacheKey, { code: rejection.code, message: rejection.message, accepted: false });
      return rejection;
    }

    player.scoutsLeft -= 1;
    const hiddenTrait = {
      label: room.currentCard.hiddenTrait.label,
      scoreDelta: room.currentCard.hiddenTrait.scoreDelta,
    };
    player.scoutReveal = { auctionId, cardId: room.currentCard.id, hiddenTrait };
    room.version += 1;
    room.requestCache.set(cacheKey, { code: "OK", message: "accepted", accepted: true });

    this.listener.onPlayerEvent(player.id, "SCOUT_RESULT", {
      auctionId,
      cardId: room.currentCard.id,
      hiddenTrait,
    });
    this.publish(room);
    return ok({ auctionId, cardId: room.currentCard.id, hiddenTrait, snapshot: this.snapshot(room, player.id) });
  }

  markDisconnected(playerId: string): void {
    const located = this.locate(playerId);
    if (!located) return;
    const { room, player } = located;
    if (!player.connected) return;
    player.connected = false;
    player.lastSeenAt = this.now();
    room.version += 1;
    this.scheduler.schedule(this.abandonKey(player.id), this.now() + this.config.reconnectWindowMs, () => {
      this.expirePlayer(player.id);
    });
    this.listener.onRoomEvent(room.code, "PLAYER_DISCONNECTED", {
      playerId: player.id,
      version: room.version,
    });
    this.publish(room);
  }

  private expirePlayer(playerId: string): void {
    const located = this.locate(playerId);
    if (!located) return;
    const { room, player } = located;
    if (player.connected) return;
    if (this.now() - player.lastSeenAt < this.config.reconnectWindowMs) return;

    if (room.phase === "LOBBY") {
      this.removeFromLobby(room, player.id);
      return;
    }

    player.abandoned = true;
    room.version += 1;
    this.publish(room);
    if (room.paused) this.resumeIfPossible(room);
  }

  private removeFromLobby(room: RoomState, playerId: string): void {
    this.listener.onPlayerEvent(playerId, "LEFT_ROOM", { code: room.code });
    delete room.players[playerId];
    room.joinOrder = room.joinOrder.filter((id) => id !== playerId);
    this.playerRoom.delete(playerId);
    this.scheduler.cancel(this.abandonKey(playerId));

    if (room.joinOrder.length === 0) {
      this.scheduler.cancel(this.auctionKey(room.code));
      this.scheduler.cancel(this.advanceKey(room.code));
      this.rooms.delete(room.code);
      this.listener.onRoomClosed(room.code);
      return;
    }

    if (room.hostId === playerId) {
      room.hostId = room.joinOrder[0]!;
    }
    room.version += 1;
    this.publish(room);
  }

  private advance(room: RoomState): void {
    if (this.shouldFinish(room)) {
      this.finish(room);
      return;
    }
    if (!this.hasConnectedBidder(room)) {
      room.paused = true;
      room.pauseReason = "WAITING_FOR_PLAYERS";
      room.phase = "SOLD";
      room.currentCard = null;
      room.currentAuctionId = null;
      room.auctionStatus = null;
      room.version += 1;
      this.scheduler.cancel(this.auctionKey(room.code));
      this.publish(room);
      return;
    }
    this.openNextAuction(room);
  }

  private resumeIfPossible(room: RoomState): void {
    if (!room.paused) return;
    if (room.phase === "RESULTS") return;
    if (this.shouldFinish(room)) {
      this.finish(room);
      return;
    }
    if (!this.hasConnectedBidder(room)) return;
    this.openNextAuction(room);
  }

  private shouldFinish(room: RoomState): boolean {
    if (room.deck.length === 0 && room.phase !== "LOBBY" && !room.currentCard) return true;
    if (room.deck.length === 0 && room.auctionStatus === "SETTLED") return true;
    const stillNeedCards = room.joinOrder.some((id) => {
      const player = room.players[id];
      return player && !player.abandoned && player.squad.length < this.config.squadSize;
    });
    if (!stillNeedCards && room.auctionStatus !== "OPEN") return true;
    return false;
  }

  private hasConnectedBidder(room: RoomState): boolean {
    return room.joinOrder.some((id) => {
      const player = room.players[id];
      return (
        player &&
        player.connected &&
        !player.abandoned &&
        player.squad.length < this.config.squadSize
      );
    });
  }

  private openNextAuction(room: RoomState): void {
    const card = room.deck.shift();
    if (!card) {
      this.finish(room);
      return;
    }
    for (const id of room.joinOrder) {
      const seated = room.players[id];
      if (seated) seated.scoutReveal = null;
    }
    room.paused = false;
    room.pauseReason = null;
    room.phase = "BIDDING";
    room.currentCard = card;
    room.highestBid = 0;
    room.highestBidderId = null;
    room.currentAuctionId = crypto.randomUUID();
    room.auctionStatus = "OPEN";
    room.endsAt = this.now() + this.config.auctionDurationMs;
    room.version += 1;
    this.armAuction(room);
    this.publish(room);
  }

  private armAuction(room: RoomState): void {
    const auctionId = room.currentAuctionId;
    if (!auctionId) return;
    this.scheduler.schedule(this.auctionKey(room.code), room.endsAt, () => {
      this.onAuctionDeadline(room.code, auctionId);
    });
  }

  private onAuctionDeadline(code: string, auctionId: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.phase !== "BIDDING") return;
    if (room.currentAuctionId !== auctionId) return;
    if (room.auctionStatus !== "OPEN") return;
    if (this.now() < room.endsAt) {
      this.armAuction(room);
      return;
    }
    this.settle(room);
  }

  private settle(room: RoomState): void {
    if (room.phase !== "BIDDING" || room.auctionStatus !== "OPEN" || !room.currentCard || !room.currentAuctionId) {
      return;
    }
    // Close the auction before any other work so a re-entrant timer cannot settle it twice.
    room.auctionStatus = "SETTLED";
    const card = room.currentCard;
    const auctionId = room.currentAuctionId;
    const winner = room.highestBidderId ? room.players[room.highestBidderId] : undefined;

    if (winner && room.highestBid > 0) {
      if (winner.purse < room.highestBid) {
        throw new Error("Purse integrity failure: winning bid exceeds purse");
      }
      winner.purse -= room.highestBid;
      if (winner.purse < 0) {
        throw new Error("Purse integrity failure: negative purse");
      }
      if (winner.squad.length >= this.config.squadSize) {
        throw new Error("Squad integrity failure: winner has no free slot");
      }
      winner.squad.push(card);
      room.history.push({
        auctionId,
        card,
        winnerId: winner.id,
        winnerName: winner.name,
        winningBid: room.highestBid,
        status: "SOLD",
        completedAt: this.now(),
      });
      this.listener.onRoomEvent(room.code, "CARD_SOLD", {
        auctionId,
        card: toPublicCard(card, false),
        winnerId: winner.id,
        winnerName: winner.name,
        winningBid: room.highestBid,
      });
    } else {
      room.history.push({
        auctionId,
        card,
        winnerId: null,
        winnerName: null,
        winningBid: null,
        status: "UNSOLD",
        completedAt: this.now(),
      });
      this.listener.onRoomEvent(room.code, "CARD_UNSOLD", {
        auctionId,
        card: toPublicCard(card, false),
      });
    }

    room.currentCard = null;
    room.phase = "SOLD";
    room.version += 1;
    this.publish(room);

    if (this.config.settlementPauseMs <= 0) {
      this.advance(room);
      return;
    }
    this.scheduler.schedule(this.advanceKey(room.code), this.now() + this.config.settlementPauseMs, () => {
      const latest = this.rooms.get(room.code);
      if (!latest || latest.phase !== "SOLD") return;
      this.advance(latest);
    });
  }

  private finish(room: RoomState): void {
    this.scheduler.cancel(this.auctionKey(room.code));
    this.scheduler.cancel(this.advanceKey(room.code));
    room.phase = "SIMULATE";
    room.currentCard = null;
    room.currentAuctionId = null;
    room.auctionStatus = null;
    room.paused = false;
    room.pauseReason = null;
    const results = rankPlayers(room, this.config.squadSize);
    room.results = results;
    room.summary = buildGazette(room.code, results);
    room.completedAt = this.now();
    room.phase = "RESULTS";
    room.version += 1;
    this.listener.onRoomEvent(room.code, "MATCH_RESULTS", {
      rankings: toPublicResults(results),
      summary: room.summary,
      version: room.version,
    });
    this.publish(room);
  }

  private publish(room: RoomState): PublicRoomSnapshot {
    const snapshot = this.snapshot(room);
    this.listener.onSnapshot(room.code, snapshot);
    if (room.phase !== "SIMULATE" && room.phase !== "RESULTS") {
      for (const playerId of room.joinOrder) {
        const scout = room.players[playerId]?.scoutReveal;
        if (!scout || scout.auctionId !== room.currentAuctionId || scout.cardId !== room.currentCard?.id) {
          continue;
        }
        this.listener.onPlayerEvent(playerId, "ROOM_SNAPSHOT", this.snapshot(room, playerId));
      }
    }
    return snapshot;
  }

  private snapshot(room: RoomState, viewerId?: string): PublicRoomSnapshot {
    return toPublicSnapshot(room, this.now(), this.config, viewerId);
  }

  private locate(playerId: string): { room: RoomState; player: NonNullable<RoomState["players"][string]> } | null {
    const code = this.playerRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const player = room.players[playerId];
    if (!player) return null;
    return { room, player };
  }

  private blankRoom(code: string, hostId: string): RoomState {
    return {
      code,
      hostId,
      phase: "LOBBY",
      players: {},
      joinOrder: [],
      deck: [],
      currentCard: null,
      highestBid: 0,
      highestBidderId: null,
      endsAt: 0,
      currentAuctionId: null,
      auctionStatus: null,
      version: 1,
      paused: false,
      pauseReason: null,
      history: [],
      startedAt: null,
      completedAt: null,
      results: null,
      summary: null,
      requestCache: new Map(),
      bidTimestamps: new Map(),
    };
  }

  private allowBidRate(room: RoomState, playerId: string): boolean {
    const now = this.now();
    const recent = (room.bidTimestamps.get(playerId) ?? []).filter(
      (stamp) => now - stamp < this.config.bidRateWindowMs,
    );
    if (recent.length >= this.config.bidRateLimit) {
      room.bidTimestamps.set(playerId, recent);
      return false;
    }
    recent.push(now);
    room.bidTimestamps.set(playerId, recent);
    return true;
  }

  private trimRequestCache(room: RoomState): void {
    if (room.requestCache.size <= 500) return;
    for (const [key, value] of room.requestCache) {
      if (room.requestCache.size <= 400) break;
      if (!value.accepted) room.requestCache.delete(key);
    }
  }

  private validateName(name: string): Result<never> | null {
    if (name.length < 1 || name.length > 16) {
      return fail("INVALID_NAME", "Name must be 1 to 16 characters");
    }
    if (!/^[\p{L}\p{N} _.'-]+$/u.test(name)) {
      return fail("INVALID_NAME", "Name contains unsupported characters");
    }
    return null;
  }

  private auctionKey(code: string): string {
    return `auction:${code}`;
  }

  private advanceKey(code: string): string {
    return `advance:${code}`;
  }

  private abandonKey(playerId: string): string {
    return `abandon:${playerId}`;
  }
}
