"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ArrowRight,
  Shuffle,
  ChevronDown,
  Info,
  LibraryBig,
  BookOpen,
  Lightbulb,
  Play,
  X,
  Eye,
  AudioLines,
  ArrowUpRight,
  Check,
} from "lucide-react";
import {
  cast,
  providers,
  topics,
  resolveOrder,
  type Session,
  type Listing,
} from "@/lib/cast";
import Stage from "./Stage";
export async function request(body: object) {
  const r = await fetch("/api/arena", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Please try again.");
  return data;
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Brand({ id }: { id: number }) {
  return (
    <span className="brand">
      {id === 0 ? (
        <svg viewBox="0 0 5 5" fill="currentColor">
          <path d="M0 0h1v1h1v1h1V1h1V0h1v5H4V3H3v1H2V3H1v2H0Z" />
        </svg>
      ) : id === 1 ? (
        <svg
          viewBox="0 0 24 24"
          strokeWidth="2.4"
          stroke="currentColor"
          fill="none"
        >
          <path d="M1 12C13 12 8 5 20 5M16 1l5 4-5 4M1 12C13 12 8 19 20 19M16 15l5 4-5 4" />
        </svg>
      ) : id === 2 ? (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 0Q13 11 24 12Q13 13 12 24Q11 13 0 12Q11 11 12 0" />
        </svg>
      ) : (
        <b>g</b>
      )}
      {providers[id]}
    </span>
  );
}
function focusDestination(id: string) {
  const heading = document.getElementById(id);
  heading?.focus({ preventScroll: true });
  if (id === "gallery-title") {
    document.getElementById("gallery")?.scrollIntoView();
  } else {
    window.scrollTo(0, 0);
  }
}
export default function Arena({
  demo,
  live,
  names,
}: {
  demo: boolean;
  live: boolean[];
  names: string[];
}) {
  const [session, setSession] = useState<Session>(),
    [topic, setTopic] = useState(topics[0]),
    [chaos, setChaos] = useState(false),
    [order, setOrder] = useState([0, 1, 2, 3]),
    [modal, setModal] = useState(""),
    [list, setList] = useState<Listing[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [all, setAll] = useState(false);
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (pendingFocus.current) {
      focusDestination(pendingFocus.current);
      pendingFocus.current = null;
    }
  }, [session]);
  async function enter(id?: string) {
    setLoading(true);
    setError("");
    try {
      const s = await request(
        id ? { action: "open", id } : { action: "start", topic, chaos, order },
      );
      pendingFocus.current = "debate-title";
      setSession(s);
      history.replaceState(null, "", "?debate=" + s.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("debate");
    // Open a shared link once, when the page first loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id) void enter(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!session)
      fetch("/api/arena")
        .then((r) => r.json())
        .then(setList)
        .catch(() => setError("The gallery is temporarily unavailable."));
  }, [session]);
  function home(gallery = false) {
    const target = gallery ? "gallery-title" : "home-title";
    if (session) {
      pendingFocus.current = target;
      setSession(undefined);
    } else {
      focusDestination(target);
    }
    history.replaceState(null, "", "/");
    setError("");
  }
  // What the cards show: a role whose provider has no key is played by one that has.
  const shown = resolveOrder(order, live);
  function shuffle() {
    if (new Set(shown).size < 2) return;
    const mix = () => {
      const next = shown.slice();
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[j], next[i]] = [next[i], next[j]];
      }
      return next;
    };
    let next = mix();
    // Prefer a mix where every role changes provider; accept any change.
    for (let k = 0; k < 40; k++) {
      if (next.every((v, i) => v !== shown[i])) break;
      next = mix();
    }
    while (next.every((v, i) => v === shown[i])) next = mix();
    setOrder(next);
  }
  const who = Number(modal),
    close = () => setModal("");
  return (
    <>
      <header>
        <nav className="row">
          <button className="logo" onClick={() => home()}>
            <svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true">
              <path d="M1 10 18 2l17 8v2H1zm2 4h30v2H3zm2 4h4v11H5zm7.4 0h4v11h-4zm7.2 0h4v11h-4zm7.4 0h4v11h-4zM3 31h30v3H3z" />
            </svg>
            Arena
          </button>
          <div className="links">
            <button onClick={() => home(true)} aria-label="Debate gallery">
              <LibraryBig />
              <span>Gallery</span>
            </button>
            <button onClick={() => setModal("guide")} aria-label="How it works">
              <BookOpen />
              <span>How it works</span>
            </button>
            <i />
            <button className="status" onClick={() => setModal("mode")}>
              <em />
              {(session?.demo ?? demo) ? "Demo mode" : "Live mode"}
            </button>
          </div>
        </nav>
      </header>
      {session ? (
        <Stage key={session.id} session={session} home={() => home()} />
      ) : (
        <main>
          <section className="hero">
            <h1 id="home-title" tabIndex={-1}>
              What’s up for <i>debate?</i>
            </h1>
            <p>Four AI voices. Six rounds. You decide who wins.</p>
          </section>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              void enter();
            }}
          >
            <textarea
              aria-label="Debate topic"
              value={topic}
              maxLength={180}
              placeholder="Type your debate question…"
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              onChange={(e) => setTopic(e.target.value)}
            />
            <div className="row tools">
              <button type="button" onClick={() => setModal("topics")}>
                <Lightbulb />
                Suggested topics
                <ChevronDown size={14} />
              </button>
              <i />
              <button
                type="button"
                role="switch"
                aria-checked={chaos}
                onClick={() => setChaos(!chaos)}
              >
                <span className="toggle" />
                Chaos mode
              </button>
              <button
                type="button"
                aria-label="About chaos mode"
                onClick={() => setModal("chaos")}
              >
                <Info size={15} />
              </button>
              <button className="primary" disabled={loading}>
                {loading ? "Opening…" : "Start debate"}
                <ArrowRight />
              </button>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </form>
          <section className="panel">
            <div className="heading">
              <h2>Meet the panel</h2>
              <span />
              <button onClick={shuffle}>
                <Shuffle />
                Shuffle roles
              </button>
            </div>
            <div className="cards" aria-live="polite">
              {cast.map((a, i) => (
                <button
                  key={i}
                  className="card"
                  onClick={() => setModal(String(i))}
                >
                  <div
                    className="portrait"
                    style={{ backgroundImage: `url(/${i}.svg)` }}
                  />
                  <div className="caption">
                    <div className="name" style={{ color: a.color }}>
                      {a.name}
                    </div>
                    <div>{a.role}</div>
                    <Brand id={shown[i]} />
                  </div>
                </button>
              ))}
            </div>
          </section>
          <section id="gallery">
            <div className="heading">
              <h2 id="gallery-title" tabIndex={-1}>
                Popular debates
              </h2>
              <span />
              {list.length > 3 && (
                <button aria-expanded={all} onClick={() => setAll(!all)}>
                  {all ? "Show less" : "View all"} <ArrowUpRight />
                </button>
              )}
            </div>
            {list.slice(0, all ? 30 : 3).map((d) => (
              <button
                disabled={loading}
                key={d.id}
                className="listing"
                onClick={() => enter(d.id)}
              >
                <span>
                  <Play size={15} />
                </span>
                <strong>{d.topic}</strong>
                <small>
                  {d.demo ? "Demo" : "Replay"}
                  {d.chaos ? " · Chaos" : ""}
                </small>
                <small>
                  <Eye />
                  {d.views}
                </small>
              </button>
            ))}
          </section>
        </main>
      )}
      {modal && (
        <Modal
          close={close}
          title={
            modal === "topics"
              ? "Suggested topics"
              : modal === "guide"
                ? "How it works"
                : modal === "chaos"
                  ? "Chaos mode"
                  : modal === "mode"
                    ? demo
                      ? "Demo mode"
                      : "Live mode"
                    : cast[who].name
          }
        >
          {modal === "topics" ? (
            topics.map((q) => (
              <button
                key={q}
                className="suggestion"
                onClick={() => {
                  setTopic(q);
                  close();
                }}
              >
                {q}
                {topic === q && <Check />}
              </button>
            ))
          ) : modal === "guide" ? (
            <>
              <p>
                Write a question or choose a suggestion. Shuffle roles to switch
                which provider plays each personality.
              </p>
              <p>
                The panel opens, debates, challenges, defends and votes. A
                separate judge weighs the arguments and picks a winner.
              </p>
              <p>
                Cast your own vote anytime. Share the transcript or download
                your favorite line as a quote card. Finished debates appear in
                the public gallery.
              </p>
            </>
          ) : modal === "chaos" ? (
            <p>
              Secret missions interrupt the debate. Watch for unlikely
              alliances, surprise reversals and betrayals. Each mission is
              revealed after the speaker finishes.
            </p>
          ) : modal === "mode" ? (
            <p>
              {demo
                ? "This arena uses scripted sample dialogue because no AI provider key is configured. Suggested topics have tailored examples; custom questions use a general script. No AI credits are used."
                : `Real AI models answer your public topic and the debate transcript. AI responses may contain mistakes. Do not enter personal information.${
                    live.every(Boolean)
                      ? ""
                      : ` Connected now: ${names.filter((_, i) => live[i]).join(", ")}. Roles without their own provider are played by a connected one.`
                  }`}
            </p>
          ) : (
            <>
              <div
                className="portrait"
                style={{ backgroundImage: `url(/${who}.svg)` }}
              />
              <h3>{cast[who].role}</h3>
              <Brand id={shown[who]} />
              <p>{cast[who].bio}</p>
              <p>Direction: {cast[who].prompt}</p>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
