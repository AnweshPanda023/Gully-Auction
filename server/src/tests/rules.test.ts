import { describe, expect, it } from "vitest";
import { maxAllowedBid } from "../modules/auction/reserve.js";
import { validateBid } from "../modules/auction/bid.validator.js";
import { defaultConfig } from "../config/constants.js";
import { compareResults, rankPlayers, teamScore } from "../modules/game/scoring.service.js";
import type { Card, Player, RoomState } from "../modules/room/room.types.js";
import { generateRoomCode } from "../modules/room/room.manager.js";
import { gullyDeck } from "../data/deck.js";

function card(id: string, power: number, clutch: number, delta: number, basePrice = 5): Card {
  return {
    id,
    name: id,
    role: "Batter",
    tagline: "",
    basePrice,
    power,
    clutch,
    hiddenTrait: { label: `trait-${id}`, scoreDelta: delta },
  };
}

function player(id: string, purse: number, squad: Card[]): Player {
  return {
    id,
    sessionTokenHash: "hash",
    name: id,
    purse,
    squad,
    scoutsLeft: 1,
    connected: true,
    abandoned: false,
    lastSeenAt: 0,
    joinedAt: 0,
    scoutReveal: null,
  };
}

describe("reserve rule", () => {
  it("matches the specification example", () => {
    expect(
      maxAllowedBid({ purse: 40, squadCount: 2, squadSize: 5, minBasePrice: 5 }),
    ).toBe(30);
  });

  it("reserves a slot for every card still required after this purchase", () => {
    expect(maxAllowedBid({ purse: 100, squadCount: 0, squadSize: 5, minBasePrice: 5 })).toBe(80);
    expect(maxAllowedBid({ purse: 15, squadCount: 3, squadSize: 5, minBasePrice: 5 })).toBe(10);
    expect(maxAllowedBid({ purse: 5, squadCount: 4, squadSize: 5, minBasePrice: 5 })).toBe(5);
  });

  it("goes negative when the purse cannot cover the remaining squad", () => {
    expect(maxAllowedBid({ purse: 8, squadCount: 0, squadSize: 5, minBasePrice: 5 })).toBe(-12);
  });
});

describe("scoring", () => {
  it("adds power, clutch and the hidden delta", () => {
    expect(teamScore([card("a", 80, 70, 10), card("b", 60, 50, -5)])).toBe(80 + 70 + 10 + 60 + 50 - 5);
  });

  it("ranks complete squads above incomplete ones, then score, power, purse", () => {
    const richIncomplete = player("rich", 90, [card("a", 99, 99, 20)]);
    const completeLow = player("low", 1, [card("b", 10, 10, 0), card("c", 10, 10, 0)]);
    const completeHigh = player("high", 5, [card("d", 40, 10, 0), card("e", 10, 10, 0)]);
    const completeTieA = player("tie-a", 7, [card("f", 20, 5, 0), card("g", 10, 5, 0)]);
    const completeTieB = player("tie-b", 7, [card("h", 20, 9, 0), card("i", 10, 1, 0)]);

    const room = {
      joinOrder: [richIncomplete.id, completeLow.id, completeHigh.id, completeTieA.id, completeTieB.id],
      players: {
        [richIncomplete.id]: richIncomplete,
        [completeLow.id]: completeLow,
        [completeHigh.id]: completeHigh,
        [completeTieA.id]: completeTieA,
        [completeTieB.id]: completeTieB,
      },
    } as RoomState;

    const ranked = rankPlayers(room, 2);
    expect(ranked.map((row) => row.playerId)).toEqual([
      "high",
      "tie-a",
      "tie-b",
      "low",
      "rich",
    ]);
    expect(ranked[1]?.rank).toBe(2);
    expect(ranked[2]?.rank).toBe(2);
    expect(ranked[3]?.rank).toBe(4);
    expect(ranked[4]?.complete).toBe(false);
  });

  it("treats an identical score, power and purse as the same rank", () => {
    const left = { player: player("a", 10, [card("a", 20, 5, 1)]), teamScore: 26, totalPower: 20, complete: true };
    const right = { player: player("b", 10, [card("b", 20, 6, 0)]), teamScore: 26, totalPower: 20, complete: true };
    expect(compareResults(left, right)).toBe(0);
  });
});

describe("deck and room codes", () => {
  it("ships a balanced sixteen-card archetype deck", () => {
    expect(gullyDeck).toHaveLength(16);
    const ids = new Set(gullyDeck.map((item) => item.id));
    expect(ids.size).toBe(gullyDeck.length);
    const roleCount = (role: string) => gullyDeck.filter((item) => item.role === role).length;
    expect(roleCount("Batter")).toBe(4);
    expect(roleCount("Bowler")).toBe(4);
    expect(roleCount("All-rounder")).toBe(4);
    expect(roleCount("Keeper")).toBe(4);
    for (const item of gullyDeck) {
      expect(item.basePrice).toBeGreaterThanOrEqual(defaultConfig.minBasePrice);
      expect(item.power).toBeGreaterThan(0);
      expect(item.clutch).toBeGreaterThan(0);
      expect(item.hiddenTrait.label.length).toBeGreaterThan(0);
    }
    expect(gullyDeck.some((item) => item.hiddenTrait.scoreDelta < 0)).toBe(true);
    expect(gullyDeck.some((item) => item.hiddenTrait.scoreDelta > 10)).toBe(true);
    expect(gullyDeck.map((item) => item.name)).toEqual(
      expect.arrayContaining([
        'Viraaj "Chase Master"',
        'Jaspreet "Yorker Machine"',
        'Mahi "Last-Over Finisher"',
      ]),
    );
  });

  it("generates four-character codes from the unambiguous alphabet", () => {
    for (let i = 0; i < 30; i += 1) {
      expect(generateRoomCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    }
  });
});

describe("bid validator", () => {
  it("rejects a bid that only ties the current leader", () => {
    const bidder = player("p2", 100, []);
    const room = {
      phase: "BIDDING",
      currentCard: card("card", 50, 50, 1, 10),
      currentAuctionId: "auction-1",
      auctionStatus: "OPEN",
      endsAt: 5_000,
      highestBid: 12,
      highestBidderId: "p1",
      players: { p2: bidder },
    } as RoomState;

    const result = validateBid({
      room,
      player: bidder,
      auctionId: "auction-1",
      amount: 12,
      now: 1_000,
      config: { ...defaultConfig, squadSize: 1 },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("BID_TOO_LOW");
  });
});
