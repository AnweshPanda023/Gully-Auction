import { useState } from "react";
import type { PublicCard, PublicPlayer } from "./types.ts";

function slotsFor(player: PublicPlayer, squadSize: number): Array<PublicCard | null> {
  const squad = player.squad ?? [];
  return Array.from({ length: squadSize }, (_, index) => squad[index] ?? null);
}

function CardLine({ card, revealTraits }: { card: PublicCard; revealTraits: boolean }) {
  const trait = revealTraits ? card.hiddenTrait : undefined;
  return (
    <li data-testid="squad-card">
      <strong>{card.name}</strong>
      <span>
        {" "}
        · {card.role} · ₹{card.basePrice} Cr · Power {card.power} · Clutch {card.clutch}
      </span>
      {trait ? (
        <span>
          {" "}
          · {trait.label} ({trait.scoreDelta > 0 ? `+${trait.scoreDelta}` : trait.scoreDelta})
        </span>
      ) : null}
    </li>
  );
}

export function SquadPanel({
  players,
  squadSize,
  selfId,
}: {
  players: PublicPlayer[];
  squadSize: number;
  selfId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const ordered = [...players].sort((a, b) => {
    if (a.id === selfId) return -1;
    if (b.id === selfId) return 1;
    return 0;
  });

  return (
    <section className="panel" data-testid="squad-section">
      <button
        type="button"
        className="ghost"
        data-testid="squad-toggle"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Hide squads" : "My Squad & Opponents"}
      </button>
      {open ? (
        <div className="squad-bench" data-testid="squad-panel">
          {ordered.map((player) => {
            const slots = slotsFor(player, squadSize);
            const openSlots = slots.filter((slot) => slot === null).length;
            const mine = player.id === selfId;
            return (
              <article key={player.id} data-testid={mine ? "my-squad" : "opponent-squad"}>
                <h3>
                  {mine ? "My squad" : player.name}
                  {player.isHost ? " · host" : ""}
                </h3>
                <p data-testid="purse">
                  ₹{player.purse} Cr left · {openSlots} open slot{openSlots === 1 ? "" : "s"}
                </p>
                <ul>
                  {slots.map((card, index) =>
                    card ? (
                      <CardLine key={card.id} card={card} revealTraits={false} />
                    ) : (
                      <li key={`${player.id}-open-${index}`} data-testid="open-slot">
                        Open slot
                      </li>
                    ),
                  )}
                </ul>
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
