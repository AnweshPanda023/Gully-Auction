import { describe, expect, it } from "vitest";
import { GameEngine } from "../modules/game/game.engine.js";
import { ManualScheduler } from "../modules/auction/auction.timer.js";
import type { Card, PublicRoomSnapshot } from "../modules/room/room.types.js";
import type { GameListener } from "../modules/game/game.engine.js";
import { createMatchDeck } from "../data/deck.js";

function card(
  id: string,
  basePrice: number,
  power: number,
  clutch: number,
  delta: number,
  trait = `SECRET_${id}`,
): Card {
  return {
    id,
    name: id,
    role: "Batter",
    tagline: "test",
    basePrice,
    power,
    clutch,
    hiddenTrait: { label: trait, scoreDelta: delta },
  };
}

function harness(cards: Card[], config: Record<string, unknown> = {}) {
  let now = 1_000_000;
  const scheduler = new ManualScheduler();
  const privateEvents: { playerId: string; event: string; payload: unknown }[] = [];
  const roomEvents: { roomCode: string; event: string; payload: unknown }[] = [];
  const broadcasts: PublicRoomSnapshot[] = [];
  const listener: GameListener = {
    onRoomEvent(roomCode, event, payload) {
      roomEvents.push({ roomCode, event, payload });
    },
    onPlayerEvent(playerId, event, payload) {
      privateEvents.push({ playerId, event, payload });
    },
    onSnapshot(_roomCode, snapshot) {
      broadcasts.push(snapshot);
    },
    onRoomClosed() {},
  };
  const engine = new GameEngine({
    now: () => now,
    scheduler,
    cards,
    listener,
    config: {
      settlementPauseMs: 0,
      shuffleDeck: false,
      minPlayers: 2,
      maxPlayers: 8,
      squadSize: 5,
      auctionDurationMs: 10_000,
      antiSnipeThresholdMs: 5_000,
      antiSnipeExtensionMs: 5_000,
      minBasePrice: 5,
      ...config,
    },
  });

  return {
    engine,
    scheduler,
    privateEvents,
    roomEvents,
    broadcasts,
    now: () => now,
    setNow(value: number) {
      now = value;
    },
    fire() {
      scheduler.runDue(now);
    },
  };
}

function must<T>(result: { ok: true; data: T } | { ok: false; code: string; message: string }): T {
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result.data;
}

describe("game engine", () => {
  const deck = [
    card("alpha", 5, 40, 30, 10, "TRAIT_SECRET_ALPHA"),
    card("bravo", 8, 50, 20, -4, "TRAIT_SECRET_BRAVO"),
    card("charlie", 5, 10, 10, 1, "TRAIT_SECRET_CHARLIE"),
  ];

  it("rejects a start from a non-host and from a short lobby", () => {
    const { engine } = harness(deck, { minPlayers: 4, maxPlayers: 4 });
    const host = must(engine.createRoom("Host"));
    const friend = must(engine.joinRoom(host.roomCode, "Friend"));
    expect(engine.startGame(friend.playerId)).toMatchObject({ ok: false, code: "NOT_HOST" });
    expect(engine.startGame(host.playerId)).toMatchObject({ ok: false, code: "NOT_ENOUGH_PLAYERS" });

    must(engine.joinRoom(host.roomCode, "Three"));
    must(engine.joinRoom(host.roomCode, "Four"));
    expect(engine.joinRoom(host.roomCode, "Five")).toMatchObject({ ok: false, code: "ROOM_FULL" });
    const started = must(engine.startGame(host.playerId));
    expect(started.phase).toBe("BIDDING");
    expect(started.currentCard?.id).toBe("alpha");
  });

  it("keeps rooms isolated and retries colliding room codes", () => {
    const codes = ["AAAA", "AAAA", "BBBB"];
    let index = 0;
    const engine = new GameEngine({
      codeFactory: () => codes[index++] ?? "ZZZZ",
      cards: deck,
      config: { minPlayers: 2 },
    });
    const first = must(engine.createRoom("One"));
    const second = must(engine.createRoom("Two"));
    expect(first.roomCode).toBe("AAAA");
    expect(second.roomCode).toBe("BBBB");
    expect(engine.joinRoom("NOPE", "Ghost")).toMatchObject({ ok: false, code: "ROOM_NOT_FOUND" });
    expect(engine.joinRoom(first.roomCode, "Late")).toMatchObject({ ok: true });
  });

  it("enforces the reserve, accepts one leader, and extends only valid late bids", () => {
    const h = harness(deck);
    const host = must(h.engine.createRoom("Host"));
    const guest = must(h.engine.joinRoom(host.roomCode, "Guest"));
    const live = must(h.engine.startGame(host.playerId));
    const currentAuction = live.currentAuctionId!;

    expect(JSON.stringify(live)).not.toContain("hiddenTrait");
    expect(JSON.stringify(live)).not.toContain("TRAIT_SECRET_ALPHA");
    expect(JSON.stringify(live)).not.toContain("sessionTokenHash");

    expect(h.engine.placeBid(host.playerId, currentAuction, 81, "req-too-high")).toMatchObject({
      ok: false,
      code: "RESERVE_EXCEEDED",
    });
    expect(h.engine.placeBid(host.playerId, currentAuction, 4, "req-below")).toMatchObject({
      ok: false,
      code: "BELOW_BASE_PRICE",
    });

    const endsBefore = live.endsAt;
    h.setNow(endsBefore - 1_000);
    const rejected = h.engine.placeBid(guest.playerId, currentAuction, 4, "req-low-late");
    expect(rejected.ok).toBe(false);
    const afterReject = must(h.engine.reconnect(host.roomCode, host.playerId, host.sessionToken));
    expect(afterReject.snapshot.endsAt).toBe(endsBefore);

    const accepted = must(h.engine.placeBid(host.playerId, currentAuction, 10, "req-host"));
    expect(accepted.extended).toBe(true);
    expect(accepted.snapshot.endsAt).toBe(h.now() + 5_000);
    expect(accepted.snapshot.highestBidderId).toBe(host.playerId);

    const duplicate = must(h.engine.placeBid(host.playerId, currentAuction, 10, "req-host"));
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.snapshot.version).toBe(accepted.snapshot.version);

    const endsAfterLead = accepted.snapshot.endsAt;
    expect(h.engine.placeBid(host.playerId, currentAuction, 12, "req-self")).toMatchObject({
      ok: false,
      code: "ALREADY_LEADING",
    });
    expect(must(h.engine.reconnect(host.roomCode, host.playerId, host.sessionToken)).snapshot.endsAt).toBe(
      endsAfterLead,
    );
    expect(h.engine.placeBid(guest.playerId, currentAuction, 10, "req-tie")).toMatchObject({
      ok: false,
      code: "BID_TOO_LOW",
    });
    const raised = must(h.engine.placeBid(guest.playerId, currentAuction, 11, "req-guest"));
    expect(raised.snapshot.highestBidderId).toBe(guest.playerId);
    expect(raised.snapshot.highestBid).toBe(11);
  });

  it("settles once, unsolds a silent card, and reveals traits only at the end", () => {
    const h = harness(deck.slice(0, 2), { squadSize: 1, minPlayers: 2 });
    const host = must(h.engine.createRoom("Host"));
    const guest = must(h.engine.joinRoom(host.roomCode, "Guest"));
    const started = must(h.engine.startGame(host.playerId));
    const firstAuction = started.currentAuctionId!;

    const scout = must(h.engine.useScout(host.playerId, firstAuction, "scout-1"));
    expect(scout.hiddenTrait).toEqual({ label: "TRAIT_SECRET_ALPHA", scoreDelta: 10 });
    expect(scout.snapshot.currentCard?.hiddenTrait).toEqual({ label: "TRAIT_SECRET_ALPHA", scoreDelta: 10 });
    expect(JSON.stringify(scout.snapshot.players)).not.toContain("TRAIT_SECRET_ALPHA");
    expect(h.privateEvents.some((event) => event.event === "SCOUT_RESULT")).toBe(true);
    expect(JSON.stringify(h.roomEvents)).not.toContain("TRAIT_SECRET_ALPHA");
    expect(h.engine.useScout(host.playerId, firstAuction, "scout-2")).toMatchObject({
      ok: false,
      code: "NO_SCOUT",
    });
    expect(h.engine.useScout(guest.playerId, firstAuction, "scout-guest")).toMatchObject({ ok: true });

    h.setNow(started.endsAt);
    h.fire();
    h.fire();

    const mid = must(h.engine.reconnect(guest.roomCode, guest.playerId, guest.sessionToken));
    expect(mid.snapshot.phase).toBe("BIDDING");
    expect(mid.snapshot.currentCard?.id).toBe("bravo");
    expect(mid.snapshot.lastSettlement?.status).toBe("UNSOLD");
    expect(mid.snapshot.players.every((player) => player.squadCount === 0)).toBe(true);
    expect(JSON.stringify(mid.snapshot)).not.toContain("TRAIT_SECRET");

    const secondAuction = mid.snapshot.currentAuctionId!;
    must(h.engine.placeBid(guest.playerId, secondAuction, 8, "buy-bravo"));
    h.setNow(mid.snapshot.endsAt);
    // The bid was early, so the original deadline is unchanged.
    h.fire();

    const done = must(h.engine.reconnect(host.roomCode, host.playerId, host.sessionToken));
    expect(done.snapshot.phase).toBe("RESULTS");
    expect(done.snapshot.results).toHaveLength(2);
    const guestResult = done.snapshot.results?.find((row) => row.playerId === guest.playerId);
    expect(guestResult?.complete).toBe(true);
    expect(guestResult?.purseLeft).toBe(92);
    expect(guestResult?.squad[0]?.hiddenTrait?.label).toBe("TRAIT_SECRET_BRAVO");
    expect(guestResult?.teamScore).toBe(50 + 20 - 4);
    const hostResult = done.snapshot.results?.find((row) => row.playerId === host.playerId);
    expect(hostResult?.complete).toBe(false);
    expect(hostResult && guestResult && hostResult.rank > guestResult.rank).toBe(true);

    const purseBefore = guestResult?.purseLeft;
    h.fire();
    const again = must(h.engine.reconnect(guest.roomCode, guest.playerId, guest.sessionToken));
    expect(again.snapshot.results?.find((row) => row.playerId === guest.playerId)?.purseLeft).toBe(purseBefore);
  });

  it("deducts the purse once when the deadline fires", () => {
    const h = harness(deck, { squadSize: 2 });
    const host = must(h.engine.createRoom("Host"));
    must(h.engine.joinRoom(host.roomCode, "Guest"));
    const started = must(h.engine.startGame(host.playerId));
    must(h.engine.placeBid(host.playerId, started.currentAuctionId!, 20, "only-bid"));
    h.setNow(started.endsAt);
    h.fire();
    const after = must(h.engine.reconnect(host.roomCode, host.playerId, host.sessionToken));
    const buyer = after.snapshot.players.find((player) => player.id === host.playerId);
    expect(buyer?.purse).toBe(80);
    expect(buyer?.squadCount).toBe(1);
    expect(after.snapshot.currentCard?.id).toBe("bravo");
    h.fire();
    const still = must(h.engine.reconnect(host.roomCode, host.playerId, host.sessionToken));
    expect(still.snapshot.players.find((player) => player.id === host.playerId)?.purse).toBe(80);
  });

  it("transfers the host and restores a disconnected player inside the window", () => {
    const h = harness(deck, { minPlayers: 1, reconnectWindowMs: 60_000 });
    const host = must(h.engine.createRoom("Host"));
    const guest = must(h.engine.joinRoom(host.roomCode, "Guest"));
    expect(h.engine.leaveRoom(host.playerId).ok).toBe(true);
    const started = must(h.engine.startGame(guest.playerId));
    expect(started.hostId).toBe(guest.playerId);

    h.engine.markDisconnected(guest.playerId);
    expect(h.engine.placeBid(guest.playerId, started.currentAuctionId!, 5, "while-gone")).toMatchObject({
      ok: false,
      code: "PLAYER_DISCONNECTED",
    });

    h.setNow(h.now() + 10_000);
    const back = must(h.engine.reconnect(guest.roomCode, guest.playerId, guest.sessionToken));
    expect(back.snapshot.players[0]?.connected).toBe(true);
    expect(h.engine.reconnect(guest.roomCode, guest.playerId, "not-the-token")).toMatchObject({
      ok: false,
      code: "SESSION_INVALID",
    });

    h.engine.markDisconnected(guest.playerId);
    h.setNow(h.now() + 60_001);
    h.fire();
    expect(h.engine.reconnect(guest.roomCode, guest.playerId, guest.sessionToken)).toMatchObject({
      ok: false,
      code: "SESSION_EXPIRED",
    });
  });

  it("does not let a stale auction id move the current bid", () => {
    const h = harness(deck);
    const host = must(h.engine.createRoom("Host"));
    must(h.engine.joinRoom(host.roomCode, "Guest"));
    const started = must(h.engine.startGame(host.playerId));
    expect(
      h.engine.placeBid(host.playerId, "00000000-0000-4000-8000-000000000000", 10, "stale-req"),
    ).toMatchObject({ ok: false, code: "STALE_AUCTION" });
    expect(started.highestBidderId).toBeNull();
    const fresh = must(h.engine.reconnect(host.roomCode, host.playerId, host.sessionToken));
    expect(fresh.snapshot.highestBidderId).toBeNull();
  });

  it("masks hidden modifiers on room snapshots unless that player scouted the live card", () => {
    const h = harness(deck, { minPlayers: 2 });
    const host = must(h.engine.createRoom("Host"));
    const guest = must(h.engine.joinRoom(host.roomCode, "Guest"));
    const started = must(h.engine.startGame(host.playerId));
    const liveCard = deck[0]!;

    expect(started.currentCard?.name).toBe(liveCard.name);
    expect(started.currentCard).not.toHaveProperty("hiddenTrait");
    expect(JSON.stringify(h.broadcasts)).not.toContain(liveCard.hiddenTrait.label);

    const scout = must(h.engine.useScout(host.playerId, started.currentAuctionId!, "scout-deck"));
    expect(scout.snapshot.currentCard?.hiddenTrait).toEqual(liveCard.hiddenTrait);
    expect(JSON.stringify(scout.snapshot.players)).not.toContain(liveCard.hiddenTrait.label);
    expect(JSON.stringify(h.broadcasts)).not.toContain(liveCard.hiddenTrait.label);

    const guestView = must(h.engine.reconnect(host.roomCode, guest.playerId, guest.sessionToken));
    expect(guestView.snapshot.currentCard?.name).toBe(liveCard.name);
    expect(JSON.stringify(guestView.snapshot)).not.toContain("hiddenTrait");
    expect(JSON.stringify(guestView.snapshot)).not.toContain(liveCard.hiddenTrait.label);

    const hostOnly = h.privateEvents.filter(
      (event) => event.playerId === host.playerId && event.event === "ROOM_SNAPSHOT",
    );
    expect(JSON.stringify(hostOnly)).toContain(liveCard.hiddenTrait.label);
  });

  it("deals a room-sized deck and lets a captain spend a scout on the next card", () => {
    let now = 1_000;
    const scheduler = new ManualScheduler();
    const engine = new GameEngine({
      now: () => now,
      scheduler,
      config: { minPlayers: 3, shuffleDeck: false, settlementPauseMs: 0 },
    });
    const host = must(engine.createRoom("Host"));
    must(engine.joinRoom(host.roomCode, "Two"));
    must(engine.joinRoom(host.roomCode, "Three"));
    const started = must(engine.startGame(host.playerId));
    const expected = createMatchDeck(3);

    expect(started.currentCard?.name).toBe(expected[0]?.name);
    expect(started.players.every((player) => player.scoutsLeft === 3)).toBe(true);

    const first = must(engine.useScout(host.playerId, started.currentAuctionId!, "scout-one"));
    expect(first.snapshot.players.find((player) => player.id === host.playerId)?.scoutsLeft).toBe(2);
    now = started.endsAt;
    scheduler.runDue(now);
    const next = must(engine.reconnect(host.roomCode, host.playerId, host.sessionToken));
    expect(next.snapshot.currentCard?.name).toBe(expected[1]?.name);
    expect(next.snapshot.currentCard).not.toHaveProperty("hiddenTrait");
    const second = must(engine.useScout(host.playerId, next.snapshot.currentAuctionId!, "scout-two"));
    expect(second.snapshot.players.find((player) => player.id === host.playerId)?.scoutsLeft).toBe(1);
    expect(second.snapshot.currentCard?.hiddenTrait).toEqual(expected[1]?.hiddenTrait);
  });
});
