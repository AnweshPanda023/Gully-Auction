import type { PublicCard, PublicResult } from "./types.ts";

function traitText(card: PublicCard): string {
  if (!card.hiddenTrait) return "Trait hidden";
  const delta = card.hiddenTrait.scoreDelta;
  const signed = delta > 0 ? `+${delta}` : String(delta);
  return `${card.hiddenTrait.label} (${signed})`;
}

export function Podium({
  results,
  summary,
  selfId,
}: {
  results: PublicResult[];
  summary: string | null;
  selfId: string | null;
}) {
  const ordered = [...results].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  return (
    <section className="panel podium" data-testid="podium">
      <h2>Final lights</h2>
      <ol className="places">
        {ordered.map((result) => (
          <li
            key={result.playerId}
            className={`place place-${Math.min(result.rank, 4)}`}
            data-testid="podium-rank"
            data-rank={result.rank}
          >
            <p className="rank-mark">{result.rank}</p>
            <h3>
              {result.name}
              {result.playerId === selfId ? " · you" : ""}
              {result.complete ? "" : " · incomplete squad"}
            </h3>
            <p data-testid="team-score">
              {result.teamScore} pts · ₹{result.purseLeft} Cr left · power {result.totalPower}
            </p>
            <ul>
              {result.squad.map((card) => (
                <li key={card.id} data-testid="revealed-card">
                  <strong>{card.name}</strong>
                  <span>
                    {" "}
                    · {card.role} · Power {card.power} · Clutch {card.clutch} · {traitText(card)}
                    {card.score != null ? ` · ${card.score}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {summary ? (
        <pre className="summary" data-testid="match-summary">
          {summary}
        </pre>
      ) : null}
    </section>
  );
}
