import type { Card, Player, PublicResult, RankedResult, RoomState } from "../room/room.types.js";

export function cardScore(card: Card): number {
  return card.power + card.clutch + card.hiddenTrait.scoreDelta;
}

export function teamScore(squad: readonly Card[]): number {
  return squad.reduce((sum, card) => sum + cardScore(card), 0);
}

export function totalPower(squad: readonly Card[]): number {
  return squad.reduce((sum, card) => sum + card.power, 0);
}

interface ScoreRow {
  player: Player;
  teamScore: number;
  totalPower: number;
  complete: boolean;
}

/**
 * Rank order:
 * 1. Complete squads (exactly the required size) finish above incomplete squads.
 * 2. Higher team score (power + clutch + hidden trait delta).
 * 3. Higher total power.
 * 4. Higher remaining purse.
 * 5. Still tied: shared rank. The next distinct row skips (1, 2, 2, 4).
 */
export function compareResults(a: ScoreRow, b: ScoreRow): number {
  if (a.complete !== b.complete) return a.complete ? -1 : 1;
  if (a.teamScore !== b.teamScore) return b.teamScore - a.teamScore;
  if (a.totalPower !== b.totalPower) return b.totalPower - a.totalPower;
  if (a.player.purse !== b.player.purse) return b.player.purse - a.player.purse;
  return 0;
}

export function rankPlayers(room: RoomState, squadSize: number): RankedResult[] {
  const rows: ScoreRow[] = room.joinOrder
    .map((id) => room.players[id])
    .filter((player): player is Player => Boolean(player))
    .map((player) => ({
      player,
      teamScore: teamScore(player.squad),
      totalPower: totalPower(player.squad),
      complete: player.squad.length === squadSize,
    }));

  rows.sort(compareResults);

  const ranked: RankedResult[] = [];
  let rank = 1;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (i > 0 && compareResults(row, rows[i - 1]!) !== 0) {
      rank = i + 1;
    }
    ranked.push({
      playerId: row.player.id,
      name: row.player.name,
      rank,
      teamScore: row.teamScore,
      totalPower: row.totalPower,
      purseLeft: row.player.purse,
      complete: row.complete,
      squad: row.player.squad,
    });
  }
  return ranked;
}

export function buildGazette(roomCode: string, results: readonly RankedResult[]): string {
  const lines = [
    "GULLY GAZETTE",
    `Room ${roomCode}`,
    "",
    ...results.map((result) => {
      const flag = result.complete ? "" : " · incomplete squad";
      return `${result.rank}. ${result.name} — ${result.teamScore} pts · ₹${result.purseLeft} Cr left${flag}`;
    }),
  ];
  return lines.join("\n");
}

export function toPublicResults(results: readonly RankedResult[]): PublicResult[] {
  return results.map((result) => ({
    playerId: result.playerId,
    name: result.name,
    rank: result.rank,
    teamScore: result.teamScore,
    totalPower: result.totalPower,
    purseLeft: result.purseLeft,
    complete: result.complete,
    squad: result.squad.map((card) => ({
      id: card.id,
      name: card.name,
      role: card.role,
      tagline: card.tagline,
      basePrice: card.basePrice,
      power: card.power,
      clutch: card.clutch,
      hiddenTrait: { ...card.hiddenTrait },
      score: cardScore(card),
    })),
  }));
}
