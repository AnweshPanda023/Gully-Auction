import type { Card } from "../modules/room/room.types.js";

function card(
  id: string,
  name: string,
  role: Card["role"],
  basePrice: number,
  power: number,
  clutch: number,
  trait: string,
  scoreDelta: number,
  tagline: string,
): Card {
  return {
    id,
    name,
    role,
    tagline,
    basePrice,
    power,
    clutch,
    hiddenTrait: { label: trait, scoreDelta },
  };
}

/**
 * Sixteen fictional archetypes, four of each role.
 * Visible power and clutch track the base price. Hidden modifiers are the scout layer:
 * positive deltas are gems, negative deltas are traps. Every base price is at least ₹5 Cr.
 */
export const gullyDeck: readonly Card[] = [
  card("viraaj-chase", 'Viraaj "Chase Master"', "Batter", 16, 84, 88, "Target in his head", 12, "Knows the rate before the umpire does."),
  card("mahi-finish", 'Mahi "Last-Over Finisher"', "Batter", 18, 86, 94, "One ball left", 9, "The last over is his natural habitat."),
  card("arjun-anchor", 'Arjun "Sheet Anchor"', "Batter", 11, 72, 85, "Leaves the wide ones", 6, "Fifty balls, no drama, no chance wasted."),
  card("dev-slog", 'Dev "Slog King"', "Batter", 14, 91, 66, "Caught in the deep", -14, "Every swing looks like six until it hangs in the air."),

  card("jaspreet-yorker", 'Jaspreet "Yorker Machine"', "Bowler", 17, 93, 82, "Full toss under pressure", -16, "The blockhole is a promise, not a guarantee."),
  card("zara-swing", 'Zara "New-Ball Swing"', "Bowler", 13, 80, 77, "Late inswing", 10, "The ball starts wide and finishes on the pad."),
  card("imli-arm", 'Imli "Arm-Ball"', "Bowler", 8, 67, 73, "The straight one", 7, "Turn is the rumour. The arm ball is the plan."),
  card("farid-pace", 'Farid "Raw Pace"', "Bowler", 15, 89, 71, "Sprays the wide yorker", -12, "Pace that wins highlights and concedes wides."),

  card("neel-both", 'Neel "Both Ends"', "All-rounder", 12, 78, 76, "Bowls the tough over", 5, "Bats at four, then takes the over nobody wants."),
  card("rhea-quiet", 'Rhea "Quiet Over"', "All-rounder", 6, 60, 66, "Match on one over", 15, "Nothing to see, until that over changes the total."),
  card("yash-net", 'Yash "Net Hero"', "All-rounder", 10, 83, 74, "Fails when it matters", -13, "Unplayable in the nets. Ordinary under lights."),
  card("pihu-bits", 'Pihu "Bits and Pieces"', "All-rounder", 5, 58, 63, "Unscouted match-winner", 18, "No role on paper. One spell that ends the argument."),

  card("kabir-stand", 'Kabir "Standing Up"', "Keeper", 9, 65, 84, "Stumping reflex", 11, "The bails move before the appeal."),
  card("sana-slip", 'Sana "First Slip"', "Keeper", 7, 62, 79, "One-hand take", 4, "Stands closer than the bat and still catches it."),
  card("om-safe", 'Om "Safe Hands"', "Keeper", 12, 76, 86, "Misses the stumping", -15, "The gloves look safe until the one that matters."),
  card("meher-bye", 'Meher "Bye Line"', "Keeper", 5, 55, 72, "Concedes the bye", -6, "Stops most of them. The extras column remembers the rest."),
];
