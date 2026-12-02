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
 * 54 fictional gully players. Visible power and clutch roughly follow the base price,
 * with enough hidden-trait swing that the scout token and the "average" cards matter.
 * Every base price is at least the reserve minimum of ₹5 Cr.
 */
export const gullyDeck: readonly Card[] = [
  card("raju-rocket", "Raju Rocket", "Batter", 18, 92, 74, "Last-over nerve", 14, "Clears the terrace on demand."),
  card("imran-wall", "Imran Wall", "Batter", 16, 78, 88, "Night-match specialist", 12, "Leaves anything wide. Never leaves the crease."),
  card("chotu-yorker", "Chotu Yorker", "Bowler", 17, 86, 84, "Tape-ball yorker", 11, "The full toss is a rumour."),
  card("babloo-keeper", "Babloo Gloves", "Keeper", 15, 74, 90, "Stumping reflex", 10, "Bails move before the appeal."),
  card("shehzad-boom", "Shehzad Boom", "All-rounder", 20, 94, 80, "Captain material", 8, "Hits the first ball of every over for six."),
  card("nathu-swing", "Nathu Swing", "Bowler", 16, 84, 79, "Heavy-air inswing", 9, "The ball starts wide and finishes on the pad."),
  card("lata-cut", "Lata Late Cut", "Batter", 14, 80, 86, "Gap finder", 7, "Third man is her private lane."),
  card("farhan-finish", "Farhan Finish", "Batter", 19, 90, 91, "Death-over bully", 6, "Needs five balls. Uses two."),

  card("gopal-anchor", "Gopal Anchor", "Batter", 12, 76, 82, "Chase temperament", 8, "Fifty balls, fifty runs, zero drama."),
  card("parveen-off", "Parveen Offie", "Bowler", 11, 73, 77, "Arm-ball surprise", 9, "The straight one is the wicket ball."),
  card("montu-all", "Montu Allround", "All-rounder", 13, 79, 75, "Both-ends shift", 6, "Bowls an over, then opens."),
  card("zoya-slip", "Zoya Slip", "Keeper", 10, 70, 84, "One-hand grab", 8, "Stands closer than the bat."),
  card("harpreet-hook", "Harpreet Hook", "Batter", 14, 85, 68, "Short-ball hunter", 5, "Anything above the waist leaves the lane."),
  card("salim-seam", "Salim Seam", "Bowler", 12, 77, 74, "New-tape swing", 7, "First three overs are a different sport."),
  card("dinu-dab", "Dinu Dab", "Batter", 9, 68, 80, "Single thief", 6, "Turns dots into doubles."),
  card("kiran-spin", "Kiran Left-arm", "Bowler", 13, 75, 78, "Drift on concrete", 8, "The ball grips where the pitch does not."),
  card("abbu-slog", "Abbu Slog", "Batter", 11, 83, 64, "Mishit momentum", 4, "The top edge still clears long-on."),
  card("neel-point", "Neel Point", "Batter", 10, 69, 81, "Direct-hit arm", 7, "Bowling is optional. The throw is not."),
  card("firoz-cutter", "Firoz Cutter", "Bowler", 12, 74, 76, "Back-of-the-hand", 5, "Looks like pace. Comes off like a spinner."),
  card("meera-sweep", "Meera Sweep", "Batter", 11, 72, 83, "Spin eater", 6, "Fine leg is always vacant for her."),
  card("jaggi-medium", "Jaggi Medium", "Bowler", 9, 66, 73, "Wicket-to-wicket", 8, "No magic. No width. No mercy."),
  card("tito-keeper", "Tito Quick", "Keeper", 12, 71, 85, "Bye saver", 4, "The extras column stays empty."),

  card("pappu-opener", "Pappu Opener", "Batter", 8, 70, 66, "Powerplay license", 9, "The first ten balls are a different player."),
  card("rukmini-arm", "Rukmini Arm", "Bowler", 7, 64, 71, "Slower-ball disguise", 10, "The change of pace is the plan."),
  card("bittu-mid", "Bittu Middle", "Batter", 8, 67, 74, "Rotate strike", 5, "Nobody notices until the total is 140."),
  card("chand-flip", "Chand Flipper", "Bowler", 9, 69, 70, "Wrong'un once", 11, "He bowls it once a match. It is enough."),
  card("asif-cover", "Asif Cover", "Batter", 7, 63, 76, "Timing over muscle", 6, "The sound is the only advertisement."),
  card("lallan-short", "Lallan Short", "Bowler", 8, 72, 61, "Bouncer quota", -4, "A wicket an over, and a wide to go with it."),
  card("sonu-finisher", "Sonu Finisher", "Batter", 9, 74, 69, "Six-or-dot", 3, "Running is a last resort."),
  card("hina-leg", "Hina Legspin", "Bowler", 8, 65, 77, "Googly rumour", 7, "Batters play for the one that never comes."),
  card("om-safe", "Om Safe Hands", "Keeper", 7, 60, 78, "Calm standing up", 5, "Spinners bowl better because he is there."),
  card("ravinder-cut", "Ravinder Cut", "Batter", 6, 62, 68, "Square-lane habit", 4, "Short and wide is a boundary."),
  card("karim-nip", "Karim Nip", "Bowler", 9, 71, 67, "Cross-seam", 6, "Skiddy, chest-high, hard to time."),
  card("pinky-all", "Pinky Shift", "All-rounder", 8, 66, 72, "Fill-in over", 8, "The over nobody wanted becomes the over that matters."),
  card("dev-pull", "Dev Pull", "Batter", 7, 73, 60, "Midwicket muscle", 2, "Anything on the hip is already gone."),
  card("yusuf-line", "Yusuf Line", "Bowler", 6, 61, 70, "Dot-ball string", 9, "Five dots, then the wicket."),
  card("tara-guide", "Tara Guide", "Batter", 6, 58, 75, "Leave discipline", 7, "She lets the wide ones die."),
  card("bunty-hit", "Bunty Long-on", "Batter", 9, 76, 62, "One gear", -2, "There is no second gear. There is only the swing."),
  card("iqbal-roll", "Iqbal Roll", "Bowler", 7, 63, 69, "Arm ball on worn tape", 5, "It slides on instead of turning."),
  card("leela-point", "Leela Point", "Batter", 6, 59, 73, "Soft hands", 6, "The cut dies before the rope. The second run does not."),

  card("shankar-bluff", "Shankar Bluff", "Batter", 15, 81, 77, "Pressure choker", -12, "Looks like the buy of the night until the chase tightens."),
  card("nawab-flash", "Nawab Flash", "Batter", 13, 84, 70, "Drops the big one", -10, "The highlight reel hides the chance he shelves."),
  card("bobby-pace", "Bobby Raw Pace", "Bowler", 14, 82, 66, "Sprays the yorker", -11, "140 clicks, and a free hit waiting behind it."),
  card("gulabo-spin", "Gulabo Mystery", "Bowler", 12, 78, 73, "Friendly full toss", -8, "One gift ball an over. Batters only need one."),
  card("hero-keep", "Hero Gloves", "Keeper", 11, 68, 86, "Runner-out magnet", -7, "The stumping is loud. The missed one is louder."),
  card("mahesh-anchor", "Mahesh Stone", "Batter", 10, 64, 79, "Strike-rate trap", -9, "He occupies the crease and the chase dies around him."),
  card("ritesh-all", "Ritesh Star", "All-rounder", 18, 88, 82, "Fitness doubt", -14, "The card says all-rounder. The hamstring disagrees."),
  card("vicky-death", "Vicky Death", "Bowler", 16, 80, 85, "Slot ball", -13, "The plan is a yorker. The ball is a half-volley."),
  card("anil-opener", "Anil Dasher", "Batter", 8, 75, 63, "Golden duck habit", -8, "He plays the first ball as if the over is already won."),
  card("suresh-safe", "Suresh Ordinary", "Batter", 5, 61, 64, "Cousin of the chase", 15, "Nobody claps. The scoreboard does."),
  card("local-lefty", "Local Lefty", "Bowler", 5, 58, 66, "Angle into the pads", 13, "The left-arm angle does the work the pace cannot."),
  card("gully-kid", "Gully Kid", "All-rounder", 5, 60, 62, "Unknown match-winner", 16, "No reputation. One over that ends the argument."),
  card("auntie-arm", "Auntie Armball", "Bowler", 5, 55, 70, "Disguised pace", 12, "The bat comes through early. The stumps don't."),
  card("night-watch", "Night Watchman", "Batter", 5, 57, 68, "Blockathon", -6, "He survives. The required rate does not."),
];
