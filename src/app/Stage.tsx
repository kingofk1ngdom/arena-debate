"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  Share2,
  Play,
  Pause,
  SkipForward,
  Quote,
  Download,
  Copy,
  Check,
} from "lucide-react";
import { cast, providers, phases, type Turn, type Session } from "@/lib/cast";
import { Modal, request } from "./Arena";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function* receive(id: string, index: number, signal: AbortSignal) {
  while (!signal.aborted) {
    const res = await fetch("/api/arena", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "next", id, index }),
      signal,
    });
    if (res.status === 409) {
      await wait(900);
      continue;
    }
    if (!res.ok || !res.body) throw Error();
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop()!;
      for (const block of blocks) yield JSON.parse(block.slice(6));
    }
    return;
  }
}
function download(t: Turn, topic: string) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 1200;
  const ctx = c.getContext("2d")!,
    agent = cast[t.speaker];
  ctx.fillStyle = "#20211f";
  ctx.fillRect(0, 0, 1200, 1200);
  ctx.fillStyle = agent?.color || "#efd7a7";
  ctx.font = "60px Georgia";
  ctx.fillText("Arena", 85, 115);
  ctx.fillRect(85, 165, 1030, 3);
  function wrap(text: string, size: number, y: number) {
    ctx.font = `${size}px Georgia`;
    let line = "";
    for (const w of text.split(/\s+/)) {
      if (ctx.measureText(line + w).width > 1020) {
        ctx.fillText(line, 85, y, 1020);
        line = "";
        y += size * 1.25;
      }
      line += w + " ";
    }
    ctx.fillText(line, 85, y, 1020);
  }
  ctx.fillStyle = "#f8f4e9";
  wrap(
    "“" + t.text + "”",
    t.text.length > 440 ? 37 : t.text.length > 260 ? 46 : 56,
    270,
  );
  ctx.fillStyle = agent?.color || "#efd7a7";
  ctx.font = "42px Georgia";
  ctx.fillText(agent ? `${agent.name}  /  ${agent.role}` : "Judge", 85, 950);
  ctx.fillStyle = "#ccc9c0";
  wrap(topic, 28, 1030);
  const a = document.createElement("a");
  a.download = "arena-quote.png";
  a.href = c.toDataURL();
  a.click();
}
export default function Stage({
  session: s,
  home,
}: {
  session: Session;
  home: () => void;
}) {
  const [turns, setTurns] = useState<Turn[]>(s.done ? [] : s.turns),
    [draft, setDraft] = useState(""),
    [paused, pause] = useState(false),
    [speed, setSpeed] = useState(1),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(false),
    [choice, choose] = useState(-1),
    [counts, setCounts] = useState([0, 0, 0, 0]),
    [voteError, setVoteError] = useState(false),
    [share, setShare] = useState<Turn | null>(),
    [copied, copy] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    control = useRef({ paused, speed, skip: false });
  const n = turns.length,
    last = turns.at(-1),
    done = last?.phase === 5,
    speaker = n === (s.demo ? 24 : 64) ? 4 : n % 4;
  useEffect(() => {
    Object.assign(control.current, { paused, speed });
  }, [paused, speed]);
  useEffect(() => {
    if (done) return;
    const ac = new AbortController(),
      ctl = control.current;
    ctl.skip = false;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    async function run() {
      const still = async () => {
        while (ctl.paused && !ac.signal.aborted) await wait(80);
        ac.signal.throwIfAborted();
      };
      let out = "",
        turn: Turn | undefined;
      async function type(chunk: string) {
        for (const word of chunk.match(/\S+\s*|\s+/g) || []) {
          await still();
          out += word;
          if (!reduced && !ctl.skip) {
            setDraft(out);
            await wait((s.demo ? 145 : 260) / ctl.speed);
          }
        }
      }
      await still();
      if (s.done) {
        turn = s.turns[n];
        await type(turn.text);
      } else
        for await (const event of receive(s.id, n, ac.signal)) {
          if (event.chunk) await type(event.chunk);
          if (event.turn) turn = event.turn;
        }
      if (!turn) throw Error();
      await still();
      setDraft(turn.text);
      const delay = reduced ? Math.max(3000, turn.text.length * 52) : s.demo ? 1300 : 2100;
      for (let k = 0; k < delay && !ctl.skip; k += 100 * ctl.speed) {
        await still();
        await wait(100);
      }
      await still();
      setDraft("");
      setTurns((prev) => [...prev, turn!]);
    }
    run().catch(() => {
      if (!ac.signal.aborted) setError(true);
    });
    return () => ac.abort();
  }, [n, s, done, retry]);
  useEffect(() => {
    if (follow.current && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [draft, n]);
  useEffect(() => {
    // Read after the page loads, because the server cannot see localStorage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    choose(Number(localStorage.getItem(s.id) ?? -1));
    const refresh = () =>
      fetch("/api/arena?id=" + s.id)
        .then((r) => r.json())
        .then(setCounts)
        .catch(() => {});
    void refresh();
    const timer = setInterval(refresh, 6500);
    return () => clearInterval(timer);
  }, [s.id]);
  async function vote(i: number) {
    try {
      const voter = localStorage.getItem("arenaVoter") || crypto.randomUUID();
      localStorage.setItem("arenaVoter", voter);
      setCounts(await request({ action: "vote", choice: i, id: s.id, voter }));
      localStorage.setItem(s.id, String(i));
      choose(i);
      setVoteError(false);
    } catch {
      setVoteError(true);
    }
  }
  const alliance = turns.filter((t) => t.bond !== undefined).at(-1);
  const phase = done
    ? 5
    : n < 4
      ? 0
      : n < (s.demo ? 12 : 52)
        ? 1
        : 2 + Math.floor((n - (s.demo ? 12 : 52)) / 4);
  const best = turns
    .filter((t) => !t.failed && t.speaker < 4)
    .sort(
      (a, b) =>
        Number(!!b.mission) - Number(!!a.mission) ||
        a.text.length - b.text.length,
    )[0];
  function open(t?: Turn) {
    setShare(t || null);
    copy(false);
  }
  return (
    <main className="stage">
      <div className="row">
        <button onClick={home}>
          <ArrowLeft />
          New debate
        </button>
        <button onClick={() => open(best)}>
          <Share2 />
          Share
        </button>
      </div>
      <h1 id="debate-title" tabIndex={-1}>
        {s.topic}
      </h1>
      <div className="stagegrid">
        <section className="chat">
          <div className="row bar">
            <span>
              {s.done ? "Replay" : s.demo ? "Scripted demo" : "Live"} ·{" "}
              {phase + 1}/6 · {phases[phase]}
            </span>
            {!done && (
              <div className="row">
                <button
                  aria-label={`Playback speed: ${speed}× (change speed)`}
                  onClick={() =>
                    setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)
                  }
                >
                  {speed}×
                </button>
                <button
                  aria-label={paused ? "Play" : "Pause"}
                  onClick={() => pause(!paused)}
                >
                  {paused ? <Play /> : <Pause />}
                </button>
                <button
                  aria-label="Finish turn"
                  onClick={() => {
                    control.current.skip = true;
                    pause(false);
                  }}
                >
                  <SkipForward />
                </button>
              </div>
            )}
          </div>
          <div
            className="log"
            role="region"
            aria-label="Debate transcript"
            tabIndex={0}
            ref={log}
            onScroll={(e) => {
              const el = e.currentTarget;
              follow.current =
                el.scrollHeight - el.clientHeight - el.scrollTop < 90;
            }}
          >
            {[
              ...turns,
              ...(done ? [] : [{ speaker, phase, text: draft } as Turn]),
            ].map((t, i) => {
              const a = cast[t.speaker];
              return (
                <div key={i}>
                  {t.phase !== turns[i - 1]?.phase && (
                    <div className="divider">{phases[t.phase]}</div>
                  )}
                  <article className={i === n ? "active" : ""}>
                    <div className="row">
                      <strong style={{ color: a?.color }}>
                        {a?.name || "Judge"} <small>{a?.role}</small>
                        {t.via !== undefined &&
                          t.via !== (a ? s.order[t.speaker] : undefined) && (
                            <small>via {providers[t.via]}</small>
                          )}
                      </strong>
                      {i < n && !t.failed && (
                        <button
                          aria-label="Share this quote"
                          onClick={() => open(t)}
                        >
                          <Quote />
                        </button>
                      )}
                    </div>
                    <p className={t.failed ? "error" : ""}>{t.text || "…"}</p>
                    {t.mission && <small>Mission revealed · {t.mission}</small>}
                  </article>
                </div>
              );
            })}
          </div>
          <span className="sr" aria-live="polite">
            {last && `${cast[last.speaker]?.name || "Judge"}: ${last.text}`}
          </span>
          {error && (
            <button
              className="error bar"
              onClick={() => {
                setDraft("");
                setError(false);
                setRetry(retry + 1);
              }}
            >
              Connection interrupted. Retry turn
            </button>
          )}
          {done && (
            <button className="primary" onClick={() => location.reload()}>
              <Play />
              Watch again
            </button>
          )}
        </section>
        <aside>
          <h2>Scoreboard</h2>
          <p>Vote for the strongest speaker</p>
          {cast.map((a, i) => {
            const history = turns
              .filter((t) => t.speaker === i && t.vote)
              .map((t) => t.vote);
            const change = history.findLastIndex(
              (v, k) => k > 0 && v !== history[k - 1],
            );
            return (
              <button
                key={i}
                className={"seat " + (!done && speaker === i ? "current" : "")}
                style={{ color: a.color }}
                aria-pressed={choice === i}
                onClick={() => vote(i)}
              >
                <span
                  className="face"
                  style={{ backgroundImage: `url(/${i}.svg)` }}
                />
                <span>
                  <strong>{a.name}</strong>
                  <small>{providers[s.order[i]]}</small>
                  <small>
                    {change > 0 ? `${history[change - 1]} → ` : ""}
                    {history.at(-1) || "No stance yet"}
                  </small>
                </span>
                <b>
                  {choice === i && <Check />}
                  {counts[i]}
                </b>
              </button>
            );
          })}
          <p>{counts.reduce((a, b) => a + b)} audience votes</p>
          {voteError && (
            <p className="error">Could not save vote. Try again.</p>
          )}
          {s.chaos && (
            <p>
              Chaos mode ·{" "}
              {alliance
                ? `${cast[alliance.speaker].name} ${alliance.break ? "betrayed" : "allied with"} ${cast[alliance.bond!].name}`
                : "No alliances yet"}
            </p>
          )}
        </aside>
      </div>
      {share !== undefined && (
        <Modal title="Share debate" close={() => setShare(undefined)}>
          <p>{s.topic}</p>
          <input
            aria-label="Debate link"
            readOnly
            value={location.href}
            onFocus={(e) => e.target.select()}
          />
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.href);
                copy(true);
              } catch {
                document
                  .querySelector("dialog input")
                  ?.dispatchEvent(new FocusEvent("focus"));
                alert("Select the link above and copy it manually.");
              }
            }}
          >
            <Copy />
            {copied
              ? "Copied"
              : done || s.done
                ? "Copy replay link"
                : "Copy debate link"}
          </button>
          {share && (
            <>
              <h3>Best quote</h3>
              <p>
                “{share.text}” — {cast[share.speaker]?.name || "Judge"}
              </p>
              <button
                className="primary"
                onClick={() => download(share, s.topic)}
              >
                <Download />
                Download quote card
              </button>
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
