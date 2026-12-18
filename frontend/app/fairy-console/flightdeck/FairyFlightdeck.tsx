"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LunaChessLauncher from "../LunaChessLauncher";
import styles from "./flightdeck.module.css";

type RouteResult = {
  origin: string;
  destination: string;
  path: string[];
  estimated_minutes: number;
  distance_km: number;
  optimization: string;
  input_source: string;
};

type SignedEvent = {
  payload: {
    event_id: string;
    session_id: string;
    sequence: number;
    event_type: string;
    server_time_utc: string;
    details: {
      authentication?: string;
      route?: RouteResult;
    };
  };
  signature: string;
  verified: boolean;
};

type EngineState = {
  demo_only: boolean;
  status: "logged_out" | "active";
  session_id: string | null;
  sequence: number;
  route: RouteResult | null;
  events: SignedEvent[];
  server_time_utc: string;
  public_key: string;
  signature_algorithm: string;
};

type Module = "engine" | "navigation" | "timestamps";
type Action = "login" | "optimize" | "logout";

const MODULES: { id: Module; label: string; glyph: string }[] = [
  { id: "engine", label: "Engine", glyph: "◈" },
  { id: "navigation", label: "Route", glyph: "⌖" },
  { id: "timestamps", label: "Time log", glyph: "◷" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRouteResult(value: unknown): value is RouteResult {
  if (!isRecord(value)) return false;
  return (
    typeof value.origin === "string" &&
    typeof value.destination === "string" &&
    Array.isArray(value.path) &&
    value.path.every((point) => typeof point === "string") &&
    typeof value.estimated_minutes === "number" &&
    typeof value.distance_km === "number" &&
    typeof value.optimization === "string" &&
    typeof value.input_source === "string"
  );
}

function isSignedEvent(value: unknown): value is SignedEvent {
  if (!isRecord(value) || !isRecord(value.payload) || !isRecord(value.payload.details)) {
    return false;
  }
  const { payload } = value;
  return (
    typeof payload.event_id === "string" &&
    typeof payload.session_id === "string" &&
    typeof payload.sequence === "number" &&
    typeof payload.event_type === "string" &&
    typeof payload.server_time_utc === "string" &&
    typeof value.signature === "string" &&
    typeof value.verified === "boolean"
  );
}

function apiError(value: unknown): string | undefined {
  if (isRecord(value) && typeof value.error === "string") return value.error;
  return undefined;
}

function isEngineState(value: unknown): value is EngineState {
  if (!isRecord(value)) return false;
  return (
    value.demo_only === true &&
    (value.status === "logged_out" || value.status === "active") &&
    (typeof value.session_id === "string" || value.session_id === null) &&
    typeof value.sequence === "number" &&
    Array.isArray(value.events) &&
    value.events.every(isSignedEvent) &&
    (value.route === null || isRouteResult(value.route)) &&
    typeof value.server_time_utc === "string" &&
    typeof value.public_key === "string" &&
    typeof value.signature_algorithm === "string"
  );
}

async function requestEngineState(): Promise<EngineState> {
  const response = await fetch("/api/fairy/engine/state", { cache: "no-store" });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(apiError(body) ?? `Engine state request failed (${response.status}).`);
  }
  if (!isEngineState(body)) throw new Error("Engine API returned an invalid state document.");
  return body;
}

function eventLabel(eventType: string): string {
  const labels: Record<string, string> = {
    demo_login: "ローカルセッション開始",
    route_optimized: "経路を最適化",
    demo_logout: "ローカルセッション終了",
  };
  return labels[eventType] ?? eventType;
}

function shortId(value: string | null): string {
  if (!value) return "NO ACTIVE SESSION";
  return `${value.slice(0, 7)}…${value.slice(-4)}`;
}

function localClock(date: Date): string {
  return new Intl.DateTimeFormat("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export default function FairyFlightdeck() {
  const [module, setModule] = useState<Module>("engine");
  const [state, setState] = useState<EngineState | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const initialized = useRef(false);
  const [pendingAction, setPendingAction] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guide, setGuide] = useState("操作はローカルデモ内で記録されます。実アカウントや車両には接続していません。");
  const [copied, setCopied] = useState(false);

  const refreshState = useCallback(async () => {
    if (!initialized.current) setLoading(true);
    setError(null);
    try {
      setState(await requestEngineState());
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Engine state could not be loaded.",
      );
    } finally {
      initialized.current = true;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshState();
    setNow(new Date());
    const clockTimer = window.setInterval(() => setNow(new Date()), 1000);
    const syncTimer = window.setInterval(() => void refreshState(), 15000);
    return () => {
      window.clearInterval(clockTimer);
      window.clearInterval(syncTimer);
    };
  }, [refreshState]);

  const active = state?.status === "active";
  const latestEvent = state?.events[state.events.length - 1] ?? null;
  const route = state?.route ?? null;
  const calendar = useMemo(() => {
    if (!now) return null;
    const year = now.getFullYear();
    const month = now.getMonth();
    return {
      label: new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(now),
      offset: new Date(year, month, 1).getDay(),
      days: new Date(year, month + 1, 0).getDate(),
      today: now.getDate(),
    };
  }, [now]);

  async function performAction(action: Action) {
    if (pendingAction) return;
    setPendingAction(action);
    setError(null);
    setCopied(false);
    try {
      const response = await fetch("/api/fairy/engine/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(apiError(body) ?? `Engine action failed (${response.status}).`);
      }
      const nextState = await requestEngineState();
      setState(nextState);
      if (action === "login") {
        setGuide("デモセッションを開始しました。ゲームエンジンのログインを模したローカル状態です。");
      } else if (action === "optimize") {
        setGuide("固定された試験用グラフを走査し、所要時間が最短の経路を選びました。");
        setModule("navigation");
      } else {
        setGuide("デモセッションを終了し、サーバーUTCでイベントを記録しました。");
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Engine action could not be completed.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function exportTimestampLog() {
    if (!state) return;
    const content = JSON.stringify(
      {
        demo_only: true,
        signature_algorithm: state.signature_algorithm,
        public_key: state.public_key,
        exported_at_utc: state.server_time_utc,
        events: state.events,
      },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "fairy-engine-timestamp-log.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setCopied(true);
  }

  return (
    <main className={styles.flightdeck}>
      <div className={styles.circuitBackdrop} aria-hidden="true" />
      <header className={styles.topbar}>
        <a className={styles.brand} href="/fairy-console" aria-label="Fairy Co-driver console">
          <span className={styles.brandGlyph}>✦</span>
          <span>
            <b>FAIRY // FLIGHTDECK</b>
            <small>SIG2 GAME ENGINE CONTROL ROOM</small>
          </span>
        </a>
        <div className={styles.topStatus}>
          <span className={error ? styles.statusPulseError : styles.statusPulse} />
          LOCAL DEMO {error ? "· API ERROR" : state?.demo_only ? "· API CONNECTED" : "· CONNECTING"}
        </div>
        <div className={styles.clock}>
          <span>LOCAL CLOCK</span>
          <b>{now ? localClock(now) : "--:--:--"}</b>
        </div>
        <button
          className={styles.syncButton}
          type="button"
          onClick={() => void refreshState()}
          disabled={loading}
          aria-label="サーバー時刻と状態を同期"
        >
          ↻ <span>SYNC</span>
        </button>
      </header>

      <div className={styles.workspace}>
        <nav className={styles.rail} aria-label="Flightdeck modules">
          {MODULES.map((item) => (
            <button
              type="button"
              key={item.id}
              className={module === item.id ? styles.railButtonActive : styles.railButton}
              aria-current={module === item.id ? "page" : undefined}
              onClick={() => setModule(item.id)}
              title={item.label}
            >
              <span>{item.glyph}</span>
              <small>{item.label}</small>
            </button>
          ))}
          <a className={styles.railButton} href="/fairy-console/nfc-demo" title="NFC receipt demo">
            <span>▣</span>
            <small>NFC</small>
          </a>
          <a className={styles.railButton} href="/fairy-console/f1-field-test" title="F1 field test">
            <span>F1</span>
            <small>F1</small>
          </a>
          <LunaChessLauncher compact />
          <a className={styles.railHome} href="/" aria-label="ChartUI home">⌂</a>
        </nav>

        <aside className={styles.fairyPanel} aria-label="Fairy guide">
          <div className={styles.fairyVisual}>
            <Image
              src="/fairy-console/lenia-fairy-portrait.png"
              alt="提供されたLenia Fairyの参考画像"
              fill
              sizes="(max-width: 760px) 90vw, 260px"
              className={styles.fairyImage}
            />
            <div className={styles.fairyScrim} />
            <div className={styles.fairyTag}>
              <span className={styles.statusPulse} />
              FAIRY / GUIDE 01
            </div>
            <div className={styles.fairyIdentity}>
              <span>LENIA</span>
              <b>ナビゲーション・ガイド</b>
            </div>
          </div>
          <div className={styles.guideText} aria-live="polite">
            <span className={styles.guideGlyph}>✦</span>
            <p>{guide}</p>
          </div>
          <button
            type="button"
            className={styles.guideButton}
            onClick={() => setGuide("右の操作盤からローカルセッションを開始し、経路計算後に署名付きUTC時刻を確認できます。")}
          >
            操作ガイドを表示 <span>↗</span>
          </button>
          <div className={styles.fairyDisclaimer}>
            AI / 音声 / 車両制御は未接続
          </div>
        </aside>

        <section className={styles.mainWindow} aria-label="Game engine control window">
          <div className={styles.windowTitlebar}>
            <div className={styles.windowDots} aria-hidden="true"><i /><i /><i /></div>
            <span>ROOT / SIG2 / {module.toUpperCase()}</span>
            <span className={styles.windowStatus}>{active ? "SESSION ACTIVE" : "STANDBY"}</span>
          </div>
          <div className={styles.moduleHeader}>
            <div>
              <p className={styles.kicker}>CURE-OS / EXPERIMENTAL INTERFACE</p>
              <h1>{module === "engine" ? "ゲームエンジン制御" : module === "navigation" ? "経路最適化" : "署名タイムライン"}</h1>
              <p className={styles.moduleSub}>
                {module === "engine"
                  ? "ローカルセッション・イベント記録・状態遷移"
                  : module === "navigation"
                    ? "試験用グラフに対する最短所要時間の探索"
                    : "サーバーUTC / 単調増加シーケンス / Ed25519"}
              </p>
            </div>
            <div className={styles.moduleTabs} role="tablist" aria-label="Control room view">
              {MODULES.map((item) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={module === item.id}
                  key={item.id}
                  onClick={() => setModule(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className={styles.errorBanner} role="alert">
              <span>API ERROR</span>
              <p>{error}</p>
              <button type="button" onClick={() => void refreshState()}>再接続</button>
            </div>
          )}

          {module === "engine" && (
            <div className={styles.engineView}>
              <div className={styles.engineStage}>
                <div className={styles.engineGrid} aria-hidden="true" />
                <div className={styles.engineOrb} aria-hidden="true"><i /><i /><i /></div>
                <div className={styles.engineHudTop}>
                  <span><i className={styles.statusPulse} /> ENGINE SIMULATOR</span>
                  <span>UNITY RUNTIME · NOT CONNECTED</span>
                </div>
                <div className={styles.engineHudBottom}>
                  <span>MODE <b>DETERMINISTIC DEMO</b></span>
                  <span>SESSION <b>{shortId(state?.session_id ?? null)}</b></span>
                </div>
              </div>
              <div className={styles.actionPanel}>
                <div className={styles.actionHeading}>
                  <div>
                    <span className={styles.kicker}>SESSION CONTROLS</span>
                    <h2>ボタン操作</h2>
                  </div>
                  <span className={active ? styles.activeBadge : styles.idleBadge}>
                    {active ? "ACTIVE" : loading ? "SYNCING" : "IDLE"}
                  </span>
                </div>
                <div className={styles.actionButtons}>
                  <button
                    type="button"
                    className={styles.primaryAction}
                    onClick={() => void performAction("login")}
                    disabled={loading || Boolean(pendingAction) || active}
                  >
                    <span>01</span> {pendingAction === "login" ? "開始中…" : "デモログイン開始"}
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryAction}
                    onClick={() => void performAction("optimize")}
                    disabled={loading || Boolean(pendingAction) || !active}
                  >
                    <span>02</span> {pendingAction === "optimize" ? "計算中…" : "ルートを最適化"}
                  </button>
                  <button
                    type="button"
                    className={styles.tertiaryAction}
                    onClick={() => void performAction("logout")}
                    disabled={loading || Boolean(pendingAction) || !active}
                  >
                    <span>03</span> {pendingAction === "logout" ? "終了中…" : "ログアウト"}
                  </button>
                </div>
                <p className={styles.demoBoundary}>
                  <b>LOCAL DEMO ONLY</b> 実アカウント認証・Unity Editor・実車への接続はありません。
                </p>
              </div>
            </div>
          )}

          {module === "navigation" && (
            <div className={styles.routeView}>
              <div className={styles.routeCanvas}>
                <div className={styles.routeCanvasHeader}>
                  <span>OFFLINE GRAPH / FASTEST-TIME SEARCH</span>
                  <span className={styles.syntheticBadge}>SYNTHETIC INPUT</span>
                </div>
                <div className={styles.routeLineup}>
                  {(route?.path ?? ["Root Drive", "?", "Observatory"]).map((point, index, points) => (
                    <div className={styles.routePointGroup} key={`${point}-${index}`}>
                      <div className={styles.routePoint}>
                        <i>{String(index + 1).padStart(2, "0")}</i>
                        <b>{point}</b>
                      </div>
                      {index < points.length - 1 && <span className={styles.routeConnector} aria-hidden="true">······›</span>}
                    </div>
                  ))}
                </div>
                {route ? (
                  <div className={styles.routeResult}>
                    <div><span>EST. TIME</span><b>{route.estimated_minutes}<small> min</small></b></div>
                    <div><span>DISTANCE</span><b>{route.distance_km.toFixed(1)}<small> km</small></b></div>
                    <div><span>METHOD</span><b>FASTEST PATH</b></div>
                  </div>
                ) : (
                  <div className={styles.emptyRoute}>
                    <span>⌖</span>
                    <p>セッションを開始してから、試験用グラフの経路計算を実行してください。</p>
                  </div>
                )}
              </div>
              <div className={styles.routeDetails}>
                <div className={styles.detailHeading}>
                  <span className={styles.kicker}>PREDICTION BOUNDARY</span>
                  <b>推定値について</b>
                </div>
                <p>この経路はローカルの固定グラフをDijkstra法で探索したデモ結果です。</p>
                <ul>
                  <li>GPS・道路地図・交通情報：未接続</li>
                  <li>距離と所要時間：試験用重み</li>
                  <li>実走行への案内・制御：行いません</li>
                </ul>
                <button
                  type="button"
                  className={styles.secondaryAction}
                  onClick={() => void performAction("optimize")}
                  disabled={loading || Boolean(pendingAction) || !active}
                >
                  {pendingAction === "optimize" ? "計算中…" : "もう一度最適化"}
                </button>
              </div>
            </div>
          )}

          {module === "timestamps" && (
            <div className={styles.timestampView}>
              <div className={styles.timestampSummary}>
                <div>
                  <span className={styles.kicker}>SERVER UTC / LATEST SYNC</span>
                  <b>{state?.server_time_utc ?? "APIを待機中…"}</b>
                </div>
                <div className={styles.signatureChip}>
                  <span className={styles.statusPulse} />
                  {state?.signature_algorithm ?? "Ed25519"} · API SELF-CHECK
                </div>
              </div>
              <div className={styles.ledgerHeader}>
                <span>SEQ</span><span>EVENT / SESSION</span><span>SERVER UTC</span><span>VERIFY</span>
              </div>
              <div className={styles.ledger}>
                {state?.events.length ? [...state.events].reverse().map((event) => (
                  <article className={styles.ledgerRow} key={event.payload.event_id}>
                    <b className={styles.ledgerSequence}>{String(event.payload.sequence).padStart(3, "0")}</b>
                    <div className={styles.ledgerEvent}>
                      <b>{eventLabel(event.payload.event_type)}</b>
                      <small>{event.payload.event_id} · {shortId(event.payload.session_id)}</small>
                    </div>
                    <time dateTime={event.payload.server_time_utc}>{event.payload.server_time_utc}</time>
                    <span className={event.verified ? styles.verified : styles.unverified}>
                      {event.verified ? "VALID" : "CHECK"}
                    </span>
                  </article>
                )) : (
                  <div className={styles.ledgerEmpty}>
                    <span>◷</span>
                    <p>署名済みイベントはまだありません。ボタン操作でサーバーUTCの記録を作成します。</p>
                  </div>
                )}
              </div>
              <div className={styles.ledgerFooter}>
                <span>EVENTS <b>{state?.events.length ?? 0}</b> / LAST SEQUENCE <b>{state?.sequence ?? "—"}</b></span>
                <button type="button" onClick={() => void exportTimestampLog()} disabled={!state || state.events.length === 0}>
                  {copied ? "JSON EXPORTED ✓" : "EXPORT JSON ↗"}
                </button>
              </div>
              <p className={styles.keyNotice}>
                公開鍵もJSONに含まれます。デモ署名鍵はAPIプロセス内の一時鍵で、再起動後の永続検証には使えません。
              </p>
            </div>
          )}

          <footer className={styles.windowFooter}>
            <span>SESSION ID <b>{shortId(state?.session_id ?? null)}</b></span>
            <span>EVENT SEQ <b>{String(state?.sequence ?? 0).padStart(3, "0")}</b></span>
            <span>API CLOCK <b>{state?.server_time_utc ?? "—"}</b></span>
          </footer>
        </section>

        <aside className={styles.statusColumn} aria-label="System status widgets">
          <section className={styles.widget}>
            <div className={styles.widgetHeading}><span>ENGINE / STATE</span><i>01</i></div>
            <div className={styles.stateWidget}>
              <span className={active ? styles.stateOrbActive : styles.stateOrb} />
              <div><b>{active ? "SESSION ACTIVE" : "STANDBY"}</b><small>{active ? "LOCAL GAME SESSION" : "AWAITING OPERATOR"}</small></div>
            </div>
            <div className={styles.widgetRow}><span>RUN ID</span><b>{shortId(state?.session_id ?? null)}</b></div>
            <div className={styles.widgetRow}><span>EVENTS</span><b>{state?.events.length ?? "—"}</b></div>
          </section>

          <section className={styles.widget}>
            <div className={styles.widgetHeading}><span>HOST TELEMETRY</span><i>02</i></div>
            <div className={styles.telemetryUnavailable}>
              <span>— —</span>
              <b>NOT SAMPLED</b>
              <small>OS / GPU / MEMORY API未接続</small>
            </div>
            <div className={styles.waveform} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            <small className={styles.widgetFootnote}>装飾波形 · 実測値ではありません</small>
          </section>

          <section className={styles.widget}>
            <div className={styles.widgetHeading}><span>SERVER CLOCK / UTC</span><i>03</i></div>
            <div className={styles.utcClock}>{state?.server_time_utc ? state.server_time_utc.slice(11, 19) : "--:--:--"}<small>Z</small></div>
            <div className={styles.utcDate}>{state?.server_time_utc ?? "APIを待機中…"}</div>
            <div className={styles.widgetRow}><span>LAST EVENT</span><b>{latestEvent ? `#${latestEvent.payload.sequence}` : "NONE"}</b></div>
          </section>

          <section className={`${styles.widget} ${styles.calendarWidget}`}>
            <div className={styles.widgetHeading}><span>LOCAL CALENDAR</span><i>04</i></div>
            <div className={styles.calendarTitle}>{calendar?.label ?? "Syncing…"}</div>
            <div className={styles.calendarGrid}>
              {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => <span className={styles.calendarDayName} key={`${day}-${index}`}>{day}</span>)}
              {calendar && (
                <>
                  {Array.from({ length: calendar.offset }, (_, index) => <span key={`blank-${index}`} />)}
                  {Array.from({ length: calendar.days }, (_, index) => (
                    <span className={index + 1 === calendar.today ? styles.today : styles.calendarDay} key={index + 1}>{index + 1}</span>
                  ))}
                </>
              )}
            </div>
            <small className={styles.widgetFootnote}>端末のローカル日付</small>
          </section>
        </aside>
      </div>

      <nav className={styles.dock} aria-label="Quick module navigation">
        {MODULES.map((item) => (
          <button type="button" key={item.id} onClick={() => setModule(item.id)} aria-label={item.label} aria-pressed={module === item.id}>
            <span>{item.glyph}</span>
          </button>
        ))}
        <a href="/fairy-console/nfc-demo" aria-label="NFC receipt demo">▣</a>
        <a href="/fairy-console/f1-field-test" aria-label="F1 field test">F1</a>
      </nav>
      <div className={styles.bottomNote}>
        <span>FAIRY CONTROL ROOM / LOCAL PROTOTYPE</span>
        <span>NO GPS · NO REAL AUTH · NO VEHICLE CONTROL</span>
      </div>
    </main>
  );
}
