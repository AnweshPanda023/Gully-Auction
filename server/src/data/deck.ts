import type { Card, CardRole, HiddenTrait } from "../modules/room/room.types.js";
import { shuffle } from "../modules/room/room.manager.js";

export interface PlayerTemplate {
  id: string;
  name: string;
  role: CardRole;
  tagline: string;
}

const ROLES: readonly CardRole[] = ["Batter", "Bowler", "All-rounder", "Keeper"];

function star(id: string, name: string, role: CardRole, tagline: string): PlayerTemplate {
  return { id, name, role, tagline };
}

/** Sixteen real stars. Price, power, and clutch are rolled fresh for each match. */
export const PLAYER_TEMPLATES: readonly PlayerTemplate[] = [
  star("virat-kohli", 'Virat Kohli "Chase Master"', "Batter", "The chase is a calculation, then a finish."),
  star("rohit-sharma", 'Rohit Sharma "Hitman"', "Batter", "The first over is already in the stands."),
  star("suryakumar-yadav", 'Suryakumar Yadav "Mr. 360"', "Batter", "There is no field for the shot he has in mind."),
  star("shubman-gill", 'Shubman Gill "Prince"', "Batter", "Time on the ball, and the cover drive to prove it."),

  star("jasprit-bumrah", 'Jasprit Bumrah "Yorker Machine"', "Bowler", "The blockhole is a promise he usually keeps."),
  star("rashid-khan", 'Rashid Khan "Spin Wizard"', "Bowler", "The googly leaves later than the batter can play it."),
  star("mitchell-starc", 'Mitchell Starc "New-Ball Swing"', "Bowler", "The ball starts wide and finishes on the stump."),
  star("kagiso-rabada", 'Kagiso Rabada "Raw Pace"', "Bowler", "Short of a length, and the batter is already late."),

  star("hardik-pandya", 'Hardik Pandya "Clutch Finisher"', "All-rounder", "The last over with the bat, or the one with the ball."),
  star("ravindra-jadeja", 'Ravindra Jadeja "Rockstar"', "All-rounder", "A direct hit, a wicket, then a boundary."),
  star("ben-stokes", 'Ben Stokes "Crisis Man"', "All-rounder", "The game looks lost until he is still there."),
  star("glenn-maxwell", 'Glenn Maxwell "Big Show"', "All-rounder", "One over of hitting, then the ball turns the other way."),

  star("ms-dhoni", 'MS Dhoni "Captain Cool"', "Keeper", "The stumping is finished before the appeal."),
  star("rishabh-pant", 'Rishabh Pant "Fearless"', "Keeper", "The charge comes before the bowler has let go."),
  star("jos-buttler", 'Jos Buttler "Keeper Opener"', "Keeper", "Gloves off, and the powerplay is already gone."),
  star("quinton-de-kock", 'Quinton de Kock "Left-Hand Fire"', "Keeper", "Opens the batting and still takes the edge."),
];

/** Balanced scout layer. Positive deltas are gems. Negative deltas are traps. */
export const SCOUT_TRAIT_POOL: readonly HiddenTrait[] = [
  { label: "Target in his head", scoreDelta: 12 },
  { label: "One ball left", scoreDelta: 9 },
  { label: "Leaves the wide ones", scoreDelta: 6 },
  { label: "Late inswing", scoreDelta: 10 },
  { label: "The straight one", scoreDelta: 7 },
  { label: "Bowls the tough over", scoreDelta: 5 },
  { label: "Match on one over", scoreDelta: 15 },
  { label: "Unscouted match-winner", scoreDelta: 18 },
  { label: "Stumping reflex", scoreDelta: 11 },
  { label: "One-hand take", scoreDelta: 4 },
  { label: "Reads the slower ball", scoreDelta: 8 },
  { label: "Finds the gap", scoreDelta: 6 },
  { label: "Yorks the tail", scoreDelta: 13 },
  { label: "Catches the skier", scoreDelta: 9 },
  { label: "Turns the strike", scoreDelta: 5 },
  { label: "Holds the catch", scoreDelta: 7 },
  { label: "Beats the outside edge", scoreDelta: 14 },
  { label: "Finishes the chase", scoreDelta: 16 },
  { label: "Saves the boundary", scoreDelta: 4 },
  { label: "Sets the field", scoreDelta: 3 },
  { label: "Takes the single", scoreDelta: 6 },
  { label: "Closes the over", scoreDelta: 11 },
  { label: "Caught in the deep", scoreDelta: -14 },
  { label: "Full toss under pressure", scoreDelta: -16 },
  { label: "Sprays the wide yorker", scoreDelta: -12 },
  { label: "Fails when it matters", scoreDelta: -13 },
  { label: "Misses the stumping", scoreDelta: -15 },
  { label: "Concedes the bye", scoreDelta: -6 },
  { label: "Holes out to long-on", scoreDelta: -10 },
  { label: "No-ball on the free hit", scoreDelta: -8 },
  { label: "Drops the sitter", scoreDelta: -11 },
  { label: "Plays across the line", scoreDelta: -7 },
  { label: "Loses the length", scoreDelta: -9 },
  { label: "Runs himself out", scoreDelta: -14 },
  { label: "Telegraphs the slower one", scoreDelta: -5 },
  { label: "Fumbles the take", scoreDelta: -4 },
  { label: "Bowls the half-volley", scoreDelta: -8 },
  { label: "Chases the wide one", scoreDelta: -6 },
  { label: "Misses the yorker", scoreDelta: -12 },
  { label: "Freezes in the last over", scoreDelta: -17 },
  { label: "Overthrows the return", scoreDelta: -3 },
  { label: "Plays for turn that is not there", scoreDelta: -9 },
  { label: "Gives the charge and misses", scoreDelta: -11 },
  { label: "Leaks the single", scoreDelta: -4 },
];

export function cardsPerRole(playerCount: number): number {
  return Math.min(11, Math.max(5, Math.ceil((playerCount * 5.5) / 4)));
}

/** Three tokens in a small room. Four once five or more captains are seated. */
export function scoutTokensFor(playerCount: number): number {
  return playerCount >= 5 ? 4 : 3;
}

function roll(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Stable numbers when a match is built without a rng. A live match rolls these again. */
function stableStat(id: string, salt: number, min: number, span: number): number {
  let hash = salt;
  for (const char of id) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return min + (hash % span);
}

/**
 * Builds this match's deck from the sixteen stars.
 * Each role contributes as many as the room formula asks for, capped by the stars on hand.
 * Price, power, and clutch are rolled for this match. Traits are shuffled on top.
 * Pass no rng for a stable order and stable stats.
 */
export function createMatchDeck(playerCount: number, rng?: () => number): Card[] {
  const order = <T>(items: readonly T[]): T[] => (rng ? shuffle(items, rng) : [...items]);
  const picked: PlayerTemplate[] = [];
  for (const role of ROLES) {
    const pool = PLAYER_TEMPLATES.filter((template) => template.role === role);
    const take = Math.min(pool.length, cardsPerRole(playerCount));
    picked.push(...order(pool).slice(0, take));
  }
  const stars = order(picked);
  const traits = order(SCOUT_TRAIT_POOL);
  return stars.map((template, index) => ({
    id: template.id,
    name: template.name,
    role: template.role,
    tagline: template.tagline,
    basePrice: rng ? roll(rng, 5, 18) : stableStat(template.id, 1, 5, 14),
    power: rng ? roll(rng, 55, 94) : stableStat(template.id, 2, 55, 40),
    clutch: rng ? roll(rng, 55, 94) : stableStat(template.id, 3, 55, 40),
    hiddenTrait: {
      label: traits[index % traits.length]!.label,
      scoreDelta: traits[index % traits.length]!.scoreDelta,
    },
  }));
}
