import { useEffect, useRef, useState } from "react";
import { playGavel, playHammer, playScoutChime, setMuted, subscribeMute, unlockAudio } from "./audio.ts";
import { CountdownRing } from "./CountdownRing.tsx";
import { HammerBanner } from "./HammerBanner.tsx";
import { PlayerCard } from "./PlayerCard.tsx";
import { Podium } from "./Podium.tsx";
import { SquadPanel } from "./SquadPanel.tsx";
import { clearSession, loadSession, saveSession } from "./session.ts";
import { Events, emitWithAck, socket } from "./socket.ts";
import type {
  Ack,
  BidAck,
  HiddenTrait,
  ResultAck,
  RoomSnapshot,
  ScoutAck,
  ScoutResult,
  SessionAck,
} from "./types.ts";
import "./App.css";

function applyIfNewer(current: RoomSnapshot | null, next: RoomSnapshot): RoomSnapshot {
  if (current && current.code === next.code && next.version < current.version) {
    return current;
  }
  return next;
}

function requestId(): string {
  return crypto.randomUUID();
}

type Screen = "lobby" | "arena" | "hammer" | "podium" | "tally";

function screenFor(snapshot: RoomSnapshot | null): Screen {
  if (!snapshot || snapshot.phase === "LOBBY") return "lobby";
  if (snapshot.phase === "BIDDING") return "arena";
  if (snapshot.phase === "SOLD") return "hammer";
  if (snapshot.phase === "RESULTS") return "podium";
  return "tally";
}

const TITLES: Record<Screen, string> = {
  lobby: "Lobby",
  arena: "Live Arena",
  hammer: "Hammer",
  podium: "Podium",
  tally: "Scoreboard",
};

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [scout, setScout] = useState<ScoutResult | null>(null);
  const [bidAmount, setBidAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"create" | "join" | "start" | "bid" | "scout" | "leave" | null>(null);
  const [restoring, setRestoring] = useState(() => loadSession() !== null);
  const [muted, setMutedState] = useState(() => {
    try {
      return localStorage.getItem("gully-auction-muted") === "1";
    } catch {
      return false;
    }
  });
  const seenBid = useRef<{ auction: string; bid: number } | null>(null);

  useEffect(() => subscribeMute(setMutedState), []);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    const stored = loadSession();
    if (stored) {
      setName(stored.name);
      setCode(stored.roomId);
      setPlayerId(stored.playerId);
    }

    let cancelled = false;

    const forgetSeat = () => {
      clearSession();
      setSnapshot(null);
      setPlayerId(null);
      setScout(null);
      setRestoring(false);
    };

    const onConnect = () => {
      setConnected(true);
      void recover();
    };
    const onDisconnect = () => setConnected(false);
    const onSnapshot = (next: RoomSnapshot) => {
      setSnapshot((current) => applyIfNewer(current, next));
    };
    const onScout = (result: ScoutResult) => setScout(result);

    async function recover() {
      const session = loadSession();
      if (!session || cancelled) {
        if (!cancelled) setRestoring(false);
        return;
      }
      setRestoring(true);
      try {
        const response = await emitWithAck<Ack<SessionAck & { scout: ScoutResult | null }>>(
          Events.reconnectRoom,
          {
            code: session.roomId,
            playerId: session.playerId,
            sessionToken: session.sessionToken,
          },
        );
        if (cancelled) return;
        if (!response.ok) {
          clearSession();
          setPlayerId(null);
          setSnapshot(null);
          setError(response.message);
          return;
        }
        saveSession({
          roomId: response.roomCode,
          playerId: response.playerId,
          sessionToken: response.sessionToken,
          name: session.name,
        });
        setPlayerId(response.playerId);
        setCode(response.roomCode);
        setSnapshot((current) => applyIfNewer(current, response.snapshot));
        if (response.scout) setScout(response.scout);
        setError(null);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Could not restore the room");
        }
      } finally {
        if (!cancelled) setRestoring(false);
      }
    }

    setConnected(socket.connected);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on(Events.roomSnapshot, onSnapshot);
    socket.on(Events.scoutResult, onScout);
    socket.on(Events.leftRoom, forgetSeat);
    socket.on(Events.roomClosed, forgetSeat);
    if (socket.connected) void recover();

    return () => {
      cancelled = true;
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off(Events.roomSnapshot, onSnapshot);
      socket.off(Events.scoutResult, onScout);
      socket.off(Events.leftRoom, forgetSeat);
      socket.off(Events.roomClosed, forgetSeat);
    };
  }, []);

  useEffect(() => {
    if (!snapshot?.currentAuctionId || !snapshot.currentCard) return;
    const floor = snapshot.highestBidderId
      ? snapshot.highestBid + snapshot.config.minBidIncrement
      : snapshot.currentCard.basePrice;
    setBidAmount(String(floor));
  }, [
    snapshot?.currentAuctionId,
    snapshot?.highestBid,
    snapshot?.highestBidderId,
    snapshot?.currentCard,
    snapshot?.config.minBidIncrement,
  ]);

  useEffect(() => {
    setScout((current) => {
      if (!current || current.auctionId === snapshot?.currentAuctionId) return current;
      return null;
    });
  }, [snapshot?.currentAuctionId]);

  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.phase === "BIDDING" && snapshot.currentAuctionId) {
      const previous = seenBid.current;
      if (
        previous &&
        previous.auction === snapshot.currentAuctionId &&
        snapshot.highestBid > previous.bid &&
        snapshot.highestBidderId
      ) {
        playGavel(snapshot.currentAuctionId, snapshot.highestBid);
      }
      seenBid.current = { auction: snapshot.currentAuctionId, bid: snapshot.highestBid };
    }
    if (snapshot.phase === "SOLD" && snapshot.lastSettlement) {
      playHammer(snapshot.lastSettlement.auctionId, snapshot.lastSettlement.status === "SOLD");
    }
  }, [snapshot]);

  function takeSnapshot(next: RoomSnapshot) {
    setSnapshot((current) => applyIfNewer(current, next));
  }

  async function createRoom() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a name first.");
      return;
    }
    setPending("create");
    setError(null);
    try {
      const response = await emitWithAck<Ack<SessionAck>>(Events.createRoom, { name: trimmed });
      if (!response.ok) {
        setError(response.message);
        return;
      }
      setPlayerId(response.playerId);
      saveSession({
        roomId: response.roomCode,
        playerId: response.playerId,
        sessionToken: response.sessionToken,
        name: trimmed,
      });
      takeSnapshot(response.snapshot);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create a room");
    } finally {
      setPending(null);
    }
  }

  async function joinRoom() {
    const trimmed = name.trim();
    const roomCode = code.trim().toUpperCase();
    if (!trimmed) {
      setError("Enter a name first.");
      return;
    }
    if (!/^[A-Z0-9]{4}$/.test(roomCode)) {
      setError("Room code must be 4 letters or digits.");
      return;
    }
    setPending("join");
    setError(null);
    try {
      const response = await emitWithAck<Ack<SessionAck>>(Events.joinRoom, {
        name: trimmed,
        code: roomCode,
      });
      if (!response.ok) {
        setError(response.message);
        return;
      }
      setPlayerId(response.playerId);
      setCode(response.roomCode);
      saveSession({
        roomId: response.roomCode,
        playerId: response.playerId,
        sessionToken: response.sessionToken,
        name: trimmed,
      });
      takeSnapshot(response.snapshot);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not join the room");
    } finally {
      setPending(null);
    }
  }

  async function startGame() {
    setPending("start");
    setError(null);
    try {
      const response = await emitWithAck<ResultAck<RoomSnapshot>>(Events.startGame, {});
      if (!response.ok) {
        setError(response.message);
        return;
      }
      takeSnapshot(response.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start the match");
    } finally {
      setPending(null);
    }
  }

  async function placeBid() {
    if (!snapshot?.currentAuctionId) {
      setError("There is no auction to bid on.");
      return;
    }
    const amount = Number(bidAmount);
    if (!Number.isInteger(amount) || amount <= 0) {
      setError("Enter a whole number of crores.");
      return;
    }
    setPending("bid");
    setError(null);
    try {
      const response = await emitWithAck<ResultAck<BidAck>>(Events.placeBid, {
        auctionId: snapshot.currentAuctionId,
        amount,
        requestId: requestId(),
      });
      if (!response.ok) {
        setError(response.message);
        return;
      }
      takeSnapshot(response.data.snapshot);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not place the bid");
    } finally {
      setPending(null);
    }
  }

  async function leaveGame() {
    setPending("leave");
    setError(null);
    try {
      const response = await emitWithAck<ResultAck<{ roomCode: string }>>(Events.leaveRoom, {});
      if (!response.ok) {
        setError(response.message);
        return;
      }
      clearSession();
      setSnapshot(null);
      setPlayerId(null);
      setScout(null);
      setCode("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not leave the match");
    } finally {
      setPending(null);
    }
  }

  async function useScout() {
    if (!snapshot?.currentAuctionId) {
      setError("There is no card to scout.");
      return;
    }
    setPending("scout");
    setError(null);
    try {
      const response = await emitWithAck<ResultAck<ScoutAck>>(Events.useScout, {
        auctionId: snapshot.currentAuctionId,
        requestId: requestId(),
      });
      if (!response.ok) {
        setError(response.message);
        return;
      }
      setScout({
        auctionId: response.data.auctionId,
        cardId: response.data.cardId,
        hiddenTrait: response.data.hiddenTrait,
      });
      playScoutChime();
      takeSnapshot(response.data.snapshot);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not use the scout");
    } finally {
      setPending(null);
    }
  }

  const screen = screenFor(snapshot);
  const me = snapshot?.players.find((player) => player.id === playerId) ?? null;
  const leader = snapshot?.players.find((player) => player.id === snapshot.highestBidderId) ?? null;
  const bidding = snapshot?.phase === "BIDDING" && snapshot.currentCard && snapshot.currentAuctionId;
  const visibleScout =
    scout && snapshot?.currentCard && scout.cardId === snapshot.currentCard.id ? scout : null;
  const revealedTrait: HiddenTrait | null =
    visibleScout?.hiddenTrait ?? snapshot?.currentCard?.hiddenTrait ?? null;
  const connectionLabel = restoring ? "Restoring your seat…" : connected ? "Floodlights live" : "Signal lost";

  return (
    <main className={`stage stage-${screen}`}>
      <header className="topbar">
        <div>
          <p className="eyebrow">Gully Auction</p>
          <h1>{TITLES[screen]}</h1>
        </div>
        <div className="topbar-actions">
          {snapshot && playerId ? (
            <button
              type="button"
              className="exit"
              data-testid="leave-game"
              disabled={pending !== null}
              onClick={() => void leaveGame()}
            >
              {pending === "leave" ? "Leaving…" : "Exit"}
            </button>
          ) : null}
          {snapshot ? (
            <p className="room-pill" data-testid="room-code-display">
              {snapshot.code}
            </p>
          ) : null}
          <button
            type="button"
            className="mute"
            data-testid="mute-toggle"
            aria-pressed={muted}
            onClick={() => {
              unlockAudio();
              setMuted(!muted);
            }}
          >
            {muted ? "Sound off" : "Sound on"}
          </button>
          <p className={connected ? "status ok" : "status"} data-testid="connection">
            {connectionLabel}
          </p>
        </div>
      </header>

      {error ? (
        <p className="error" role="alert" data-testid="error">
          {error}
        </p>
      ) : null}

      {screen === "lobby" ? (
        <section className="panel lobby-panel" data-testid="snapshot">
          {!snapshot ? (
            <form
              className="entry"
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <p className="lede">Three captains to start. Sixteen stars, new stats every match.</p>
              <label>
                Name
                <input
                  id="name"
                  data-testid="name"
                  value={name}
                  maxLength={16}
                  autoComplete="nickname"
                  placeholder="Your captain name"
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <button
                id="create-room"
                data-testid="create-room"
                type="button"
                disabled={!connected || pending !== null || restoring}
                onClick={() => void createRoom()}
              >
                {pending === "create" ? "Creating…" : "Create room"}
              </button>
              <label>
                Room code
                <input
                  id="room-code"
                  data-testid="room-code"
                  value={code}
                  maxLength={4}
                  autoCapitalize="characters"
                  placeholder="ABCD"
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                />
              </label>
              <button
                id="join-room"
                data-testid="join-room"
                type="button"
                disabled={!connected || pending !== null || restoring}
                onClick={() => void joinRoom()}
              >
                {pending === "join" ? "Joining…" : "Join room"}
              </button>
            </form>
          ) : (
            <>
              <p className="lede">
                {snapshot.players.length}/{snapshot.config.maxPlayers} captains · host starts at{" "}
                {snapshot.config.minPlayers}
              </p>
              <ul className="roster">
                {snapshot.players.map((player) => (
                  <li key={player.id} data-testid="player">
                    <span>{player.name}</span>
                    {player.id === playerId ? <em> you</em> : null}
                    {player.isHost ? <em> host</em> : null}
                    <span> · ₹{player.purse} Cr</span>
                    <span>{player.connected ? "" : " · disconnected"}</span>
                  </li>
                ))}
              </ul>
              {me?.isHost ? (
                <button
                  id="start-game"
                  data-testid="start-game"
                  type="button"
                  disabled={!connected || pending !== null}
                  onClick={() => void startGame()}
                >
                  {pending === "start" ? "Starting…" : "Start game"}
                </button>
              ) : (
                <p>Waiting for the host to start.</p>
              )}
            </>
          )}
        </section>
      ) : null}

      {snapshot && screen === "arena" ? (
        <section className="panel arena" data-testid="auction">
          {snapshot.currentCard ? (
            <PlayerCard card={snapshot.currentCard} trait={revealedTrait} />
          ) : (
            <p data-testid="current-card">No card is up for auction.</p>
          )}

          {bidding ? (
            <CountdownRing
              endsAt={snapshot.endsAt}
              serverNow={snapshot.serverNow}
              auctionId={snapshot.currentAuctionId!}
            />
          ) : null}
          {snapshot.paused ? <p className="pause">{snapshot.pauseReason ?? "Auction paused"}</p> : null}

          <p className="bid-line" data-testid="highest-bid">
            {leader
              ? `Highest bid ₹${snapshot.highestBid} Cr · ${leader.name}`
              : `No bids yet${snapshot.askingPrice != null ? ` · asking ₹${snapshot.askingPrice} Cr` : ""}`}
          </p>

          <div className="row">
            <input
              id="bid-amount"
              data-testid="bid-amount"
              inputMode="numeric"
              aria-label="Bid amount in crores"
              value={bidAmount}
              onChange={(event) => setBidAmount(event.target.value)}
            />
            <button
              id="place-bid"
              data-testid="place-bid"
              type="button"
              disabled={!connected || pending !== null || !bidding}
              onClick={() => void placeBid()}
            >
              {pending === "bid" ? "Bidding…" : "Place bid"}
            </button>
          </div>

          <button
            id="use-scout"
            className="scout-button"
            data-testid="use-scout"
            type="button"
            disabled={!connected || pending !== null || !bidding || (me?.scoutsLeft ?? 0) < 1}
            onClick={() => void useScout()}
          >
            {pending === "scout" ? "Scouting…" : `Scout (${me?.scoutsLeft ?? 0} left)`}
          </button>
        </section>
      ) : null}

      {snapshot && screen === "hammer" && snapshot.lastSettlement ? (
        <HammerBanner settlement={snapshot.lastSettlement} />
      ) : null}

      {snapshot && (screen === "arena" || screen === "hammer") ? (
        <SquadPanel players={snapshot.players} squadSize={snapshot.config.squadSize} selfId={playerId} />
      ) : null}

      {snapshot && screen === "tally" ? (
        <section className="panel tally">
          <h2>Lights on the scoreboard</h2>
          <p>The auction is closed. Totals are being read out.</p>
        </section>
      ) : null}

      {snapshot && screen === "podium" ? (
        <Podium results={snapshot.results ?? []} summary={snapshot.summary} selfId={playerId} />
      ) : null}
    </main>
  );
}
