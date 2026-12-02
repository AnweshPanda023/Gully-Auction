import type { Settlement } from "./types.ts";

export function HammerBanner({ settlement }: { settlement: Settlement }) {
  const sold = settlement.status === "SOLD";
  return (
    <section
      className={sold ? "hammer is-sold" : "hammer is-unsold"}
      data-testid="hammer-banner"
      role="status"
    >
      <p className="hammer-word">{sold ? "Sold" : "Unsold"}</p>
      <p className="hammer-card">{settlement.card.name}</p>
      <p className="hammer-detail">
        {sold
          ? `${settlement.winnerName ?? "A captain"} takes it for ₹${settlement.winningBid} Cr`
          : "No bid. The card goes back into the night."}
      </p>
    </section>
  );
}
