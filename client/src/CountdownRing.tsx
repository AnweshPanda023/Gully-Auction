import { useEffect, useState } from "react";
import { playTick } from "./audio.ts";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function CountdownRing({
  endsAt,
  serverNow,
  auctionId,
}: {
  endsAt: number;
  serverNow: number;
  auctionId: string;
}) {
  const [remaining, setRemaining] = useState(() => Math.max(0, endsAt - serverNow));
  const [span, setSpan] = useState(() => Math.max(1000, endsAt - serverNow));

  useEffect(() => {
    const offset = serverNow - Date.now();
    let lastSecond: number | null = null;
    const update = () => {
      const left = endsAt - (Date.now() + offset);
      const next = left > 0 ? left : 0;
      setRemaining(next);
      setSpan((current) => (next > current ? next : current));
      const second = Math.ceil(next / 1000);
      if (second > 0 && second <= 3 && (lastSecond === null || second < lastSecond)) {
        playTick(auctionId, endsAt, second);
        lastSecond = second;
      } else if (second > 3) {
        lastSecond = null;
      }
    };
    update();
    const timer = window.setInterval(update, 100);
    return () => window.clearInterval(timer);
  }, [auctionId, endsAt, serverNow]);

  const progress = span > 0 ? Math.min(1, remaining / span) : 0;
  const urgent = remaining > 0 && remaining <= 5_000;
  const label = remaining > 0 ? `${(remaining / 1000).toFixed(1)}s` : "Closing…";

  return (
    <div className={urgent ? "ring is-urgent" : "ring"} data-testid="timer" role="timer" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ring-track" cx="50" cy="50" r={RADIUS} />
        <circle
          className="ring-value"
          cx="50"
          cy="50"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
        />
      </svg>
      <span>{label}</span>
    </div>
  );
}
