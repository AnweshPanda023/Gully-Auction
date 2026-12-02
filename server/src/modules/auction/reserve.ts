/**
 * Maximum a player may bid on the card currently up for auction.
 *
 * Maximum Allowed Bid = Current Purse - (Remaining Slots After Purchase × Base Price)
 *
 * Remaining slots after purchase are the squad places that still have to be filled
 * once this card is won. Those places are reserved at the global minimum base price
 * so a player can always complete a squad of cheap cards.
 *
 * A negative result means the purse cannot cover this purchase and the reserved slots.
 */
export function maxAllowedBid(input: {
  purse: number;
  squadCount: number;
  squadSize: number;
  minBasePrice: number;
}): number {
  const slotsAfterPurchase = input.squadSize - input.squadCount - 1;
  if (slotsAfterPurchase < 0) return 0;
  return input.purse - slotsAfterPurchase * input.minBasePrice;
}
