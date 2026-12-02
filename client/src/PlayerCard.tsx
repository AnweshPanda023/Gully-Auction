import type { HiddenTrait, PublicCard } from "./types.ts";

function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

function roleClass(role: string): string {
  return `role-${role.toLowerCase().replace(/[^a-z]+/g, "-")}`;
}

export function PlayerCard({ card, trait }: { card: PublicCard; trait: HiddenTrait | null }) {
  const revealed = trait !== null;
  const gem = trait !== null && trait.scoreDelta > 0;

  return (
    <article
      className={`foil ${roleClass(card.role)} ${revealed ? "is-revealed" : ""} ${gem ? "is-gem" : ""} ${
        trait && trait.scoreDelta < 0 ? "is-trap" : ""
      }`}
      data-testid="current-card"
    >
      <div className="foil-inner">
        <div className="foil-face foil-front" aria-hidden={revealed}>
          <p className="foil-kicker">{card.role}</p>
          <h3 data-testid="card-name">{card.name}</h3>
          <p className="foil-tag">{card.tagline}</p>
          <dl className="foil-stats">
            <div>
              <dt>Base</dt>
              <dd>₹{card.basePrice}</dd>
            </div>
            <div>
              <dt>Power</dt>
              <dd>{card.power}</dd>
            </div>
            <div>
              <dt>Clutch</dt>
              <dd>{card.clutch}</dd>
            </div>
          </dl>
        </div>
        <div className="foil-face foil-back" aria-hidden={!revealed}>
          <p className="foil-kicker">Scout report</p>
          <h3>{card.name}</h3>
          {trait ? (
            <>
              <p className="trait-delta">{signed(trait.scoreDelta)}</p>
              <p className="scout" data-testid="scout-result">
                Hidden trait: {trait.label} ({signed(trait.scoreDelta)})
              </p>
            </>
          ) : (
            <p className="foil-tag">The modifier stays sealed until you spend your scout.</p>
          )}
        </div>
      </div>
    </article>
  );
}
