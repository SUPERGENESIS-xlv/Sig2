"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import FairyComputerTools from "./FairyComputerTools";
import LunaChessLauncher from "./LunaChessLauncher";
import ThinkingMeter from "./ThinkingMeter";
import {
  DEFAULT_LAND_SETTINGS,
  LAND_SETTINGS_EVENT,
  THINKING_BASE_DURATION_MS,
  getThemeStyle,
  readLandSettings,
  type LandSettings,
} from "./land/land-settings";
import styles from "./console.module.css";

type Message = {
  id: number;
  role: "driver" | "you";
  text: string;
};

type DriverPhase = "idle" | "listening" | "thinking" | "speaking";

const INITIAL_MESSAGES: Message[] = [
  {
    id: 0,
    role: "driver",
    text: "こんにちは。ここはローカル試作です。GPTや車両制御にはまだ接続していません。",
  },
];

function makeLocalReply(prompt: string): string {
  const normalized = prompt.toLowerCase();
  if (normalized.includes("tcp") || normalized.includes("proxy")) {
    return "ブラウザーから任意のTCP接続はできません。NewmanはHTTPコレクションを実行するツールで、汎用TCPプロキシではありません。";
  }
  if (normalized.includes("dns") || normalized.includes("ドメイン")) {
    return "DNS Robotは外部サービスです。リンクを開く操作はできますが、この画面からドメイン照会は送信していません。";
  }
  if (normalized.includes("gpu") || normalized.includes("描画")) {
    return "表示中の光と軌跡はUIアニメーションです。OSのGPU利用率や実車データは読み取っていません。";
  }
  return "受け取りました。現在は会話UIの動作確認用の応答です。GPTを使う場合は、秘密鍵を保持するサーバー側APIを接続します。";
}

export default function FairyNavigationConsole() {
  const [paired, setPaired] = useState(true);
  const [phase, setPhase] = useState<DriverPhase>("listening");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [landSettings, setLandSettings] = useState<LandSettings>(DEFAULT_LAND_SETTINGS);
  const [thinkingPrompt, setThinkingPrompt] = useState("");
  const [thinkingProgress, setThinkingProgress] = useState(0);
  const [thinkingDurationMs, setThinkingDurationMs] = useState(THINKING_BASE_DURATION_MS);
  const nextId = useRef(1);
  const messagesRef = useRef<HTMLOListElement | null>(null);
  const replyTimer = useRef<number | null>(null);
  const idleTimer = useRef<number | null>(null);

  useEffect(() => {
    const updateSettings = () => setLandSettings(readLandSettings().settings);
    updateSettings();
    window.addEventListener("storage", updateSettings);
    window.addEventListener(LAND_SETTINGS_EVENT, updateSettings);
    return () => {
      window.removeEventListener("storage", updateSettings);
      window.removeEventListener(LAND_SETTINGS_EVENT, updateSettings);
    };
  }, []);

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages, phase]);

  useEffect(() => {
    if (phase !== "thinking") {
      setThinkingProgress(0);
      return;
    }

    const startedAt = performance.now();
    const updateProgress = () => {
      setThinkingProgress(
        Math.min(100, ((performance.now() - startedAt) / thinkingDurationMs) * 100),
      );
    };
    updateProgress();
    const timer = window.setInterval(updateProgress, 50);
    return () => window.clearInterval(timer);
  }, [phase, thinkingDurationMs]);

  useEffect(() => () => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
  }, []);

  function togglePairing() {
    if (paired) {
      if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
      if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
      replyTimer.current = null;
      idleTimer.current = null;
      setPhase("idle");
    } else {
      setPhase("listening");
    }
    setPaired((current) => !current);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !paired || phase === "thinking") return;

    if (idleTimer.current !== null) window.clearTimeout(idleTimer.current);
    idleTimer.current = null;
    setDraft("");
    setThinkingPrompt(text);
    setThinkingProgress(0);
    const duration = THINKING_BASE_DURATION_MS / landSettings.motionRate;
    setThinkingDurationMs(duration);
    setMessages((current) => [...current, { id: nextId.current++, role: "you", text }]);
    setPhase("thinking");

    replyTimer.current = window.setTimeout(() => {
      setThinkingProgress(100);
      setMessages((current) => [
        ...current,
        { id: nextId.current++, role: "driver", text: makeLocalReply(text) },
      ]);
      setPhase("speaking");
      idleTimer.current = window.setTimeout(() => {
        setPhase(paired ? "listening" : "idle");
      }, 1200);
    }, duration);
  }

  const phaseLabel: Record<DriverPhase, string> = {
    idle: "ペアリング待ち",
    listening: "待機中",
    thinking: "ローカル応答を準備中",
    speaking: "応答を表示中",
  };

  return (
    <main
      className={styles.console}
      style={getThemeStyle(landSettings.theme)}
    >
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <a className={styles.brand} href="/" aria-label="ChartUI home">
            <span className={styles.brandGlyph}>✦</span>
            <span>
              <span className={styles.brandName}>FAIRY CO-DRIVER</span>
              <span className={styles.brandSub}>NAVIGATION EXPERIMENT / 01</span>
            </span>
          </a>
          <div className={styles.topbarCenter}>
            <span className={styles.liveDot} />
            <span>ローカルUI試作</span>
          </div>
          <div className={styles.topbarStatus}>VEHICLE I/O · OFF</div>
        </header>

        <section className={styles.intro}>
          <div>
            <p className={styles.kicker}>CURE-OS / SPATIAL INTERFACE STUDY</p>
            <h1>道案内を、会話できる風景へ。</h1>
            <p className={styles.introCopy}>
              カーナビの情報面に、フェアリーをペアリングドライバーとして配置した画面モックです。
            </p>
          </div>
          <div className={styles.consoleActions}>
            <a className={styles.nfcDemoLink} href="/fairy-console/nfc-demo">
              NFCレシート検証デモ <span aria-hidden="true">↗</span>
            </a>
            <a className={styles.nfcDemoLink} href="/fairy-console/land">
              LAND エディター <span aria-hidden="true">↗</span>
            </a>
            <a className={styles.nfcDemoLink} href="/fairy-console/flightdeck">
              制御室を開く <span aria-hidden="true">↗</span>
            </a>
            <a className={styles.nfcDemoLink} href="/fairy-console/f1-field-test">
              F1フィールドテスト <span aria-hidden="true">↗</span>
            </a>
            <LunaChessLauncher />
            <div className={styles.safetyBadge}>
              <span className={styles.safetyDot} />
              DEMO ONLY <span>·</span> GPT / TCP / OS GPU 未接続
            </div>
          </div>
        </section>

        <FairyComputerTools />

        <div className={styles.dashboard}>
          <section className={`${styles.panel} ${styles.driverPanel}`} aria-labelledby="driver-title">
            <div className={styles.panelHeading}>
              <div>
                <p className={styles.kicker}>PAIRING DRIVER</p>
                <h2 id="driver-title">Lenia Fairy</h2>
              </div>
              <span className={styles.panelIndex}>01</span>
            </div>

            <div className={styles.portrait} data-phase={phase}>
              <Image
                src="/fairy-console/cockpit-reference.jpeg"
                alt="車内を背景に妖精をドライバーとして配置した参考画像"
                fill
                priority
                unoptimized
                sizes="(max-width: 700px) 90vw, 320px"
                className={styles.portraitImage}
              />
              <div className={styles.portraitShade} />
              <div className={styles.portraitHalo} aria-hidden="true" />
              <div className={styles.portraitCaption}>
                <span>FAIRY / DRIVER 01</span>
                <span className={styles.phaseChip}>
                  {phase === "thinking"
                    ? `THINKING MODE · ${Math.round(thinkingProgress)}%`
                    : phaseLabel[phase]}
                </span>
              </div>
            </div>

            <p className={styles.driverNote}>
              <span className={styles.liveDot} />
              {paired ? "ペアリング済み（この画面内のみ）" : "ペアリングは停止中"}
            </p>
            <button
              type="button"
              className={paired ? styles.pairButtonActive : styles.pairButton}
              aria-pressed={paired}
              onClick={togglePairing}
            >
              {paired ? "ペアリングを解除" : "ドライバーをペアリング"}
            </button>
          </section>

          <div className={styles.mainColumn}>
            <section className={`${styles.panel} ${styles.routePanel}`} aria-labelledby="route-title">
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.kicker}>OSGPU FIELD / VISUAL REFERENCE</p>
                  <h2 id="route-title">Glass-tube route field</h2>
                </div>
                <span className={styles.dataBadge}>SYNTHETIC</span>
              </div>
              <div className={styles.routeStage}>
                <Image
                  src="/fairy-console/glass-knot-reference.png"
                  alt="ガラス管結び目の静止画。ライブデータではない参考画像"
                  fill
                  priority
                  unoptimized
                  sizes="(max-width: 700px) 90vw, 760px"
                  className={styles.routeImage}
                />
                <div className={styles.routeScrim} />
                <svg
                  className={styles.routeOverlay}
                  viewBox="0 0 760 300"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="シミュレーション経路"
                >
                  <path className={styles.routeLine} d="M66 222 C156 220 171 104 285 148 S424 253 502 166 S620 73 700 88" />
                  <circle className={styles.routeWaypoint} cx="66" cy="222" r="5" />
                  <circle className={styles.routeWaypoint} cx="700" cy="88" r="5" />
                </svg>
                <span className={styles.routeMarker} aria-hidden="true" />
                <span className={`${styles.mapLabel} ${styles.mapLabelStart}`}>START / LOCAL</span>
                <span className={`${styles.mapLabel} ${styles.mapLabelEnd}`}>WAYPOINT / DEMO</span>
                <span className={styles.mapDisclaimer}>軌跡と座標は演出用。位置情報・実走行なし。</span>
              </div>
              <div className={styles.routeFooter}>
                <span><i className={styles.legendDot} />合成ルート</span>
                <span>REPLAY CLOCK <b>PAUSED</b></span>
                <span>OS GPU <b>NOT SAMPLED</b></span>
              </div>
            </section>

            <section className={`${styles.panel} ${styles.chatPanel}`} aria-labelledby="chat-title">
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.kicker}>VOICE / TEXT INTERACTION</p>
                  <h2 id="chat-title">フェアリー会話デバイス</h2>
                </div>
                <span className={styles.backendBadge}>GPT BACKEND · OFFLINE</span>
              </div>
              <ol ref={messagesRef} className={styles.messages} aria-live="polite" aria-relevant="additions">
                {messages.map((message) => (
                  <li
                    className={message.role === "driver" ? styles.driverMessage : styles.userMessage}
                    key={message.id}
                  >
                    <span className={styles.messageRole}>{message.role === "driver" ? "LENIA" : "YOU"}</span>
                    <p>{message.text}</p>
                  </li>
                ))}
                {phase === "thinking" && (
                  <li className={styles.driverMessage} aria-label="THINKING MODE / local visual simulation">
                    <span className={styles.messageRole}>LENIA / THINKING</span>
                    <ThinkingMeter prompt={thinkingPrompt} progress={thinkingProgress} />
                  </li>
                )}
              </ol>
              <form className={styles.chatForm} onSubmit={handleSubmit}>
                <label className={styles.srOnly} htmlFor="fairy-message">メッセージ</label>
                <input
                  id="fairy-message"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={paired ? "ルート・DNS・TCPについて入力…" : "先にドライバーをペアリング"}
                  maxLength={280}
                  disabled={!paired || phase === "thinking"}
                />
                <button type="submit" disabled={!paired || phase === "thinking" || !draft.trim()}>
                  送信
                </button>
              </form>
              <p className={styles.localNotice}>応答は固定ルールによるローカルデモです。入力はサーバーへ送信されません。</p>
            </section>
          </div>

          <aside className={styles.sideColumn} aria-label="System and network status">
            <section className={`${styles.panel} ${styles.systemPanel}`} aria-labelledby="system-title">
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.kicker}>OS / RENDER BRIDGE</p>
                  <h2 id="system-title">接続ステータス</h2>
                </div>
              </div>
              <div className={styles.statusList}>
                <div className={styles.statusRow}>
                  <span><i className={styles.statusOff} />GPT service</span>
                  <b>未接続</b>
                </div>
                <div className={styles.statusRow}>
                  <span><i className={styles.statusOff} />OS GPU telemetry</span>
                  <b>未接続</b>
                </div>
                <div className={styles.statusRow}>
                  <span><i className={styles.statusOff} />TCP bridge</span>
                  <b>未接続</b>
                </div>
                <div className={styles.statusRow}>
                  <span><i className={styles.statusOn} />CSS motion</span>
                  <b>ローカル動作中</b>
                </div>
              </div>
            </section>

            <section className={`${styles.panel} ${styles.networkPanel}`} aria-labelledby="network-title">
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.kicker}>NETWORK TOOLS</p>
                  <h2 id="network-title">診断の境界</h2>
                </div>
                <span className={styles.panelIndex}>02</span>
              </div>
              <a
                className={styles.toolLink}
                href="https://dnsrobot.net/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.toolIcon}>DNS</span>
                <span className={styles.toolCopy}>
                  <b>DNS Robot</b>
                  <small>外部サイトでDNS伝播を確認 ↗</small>
                </span>
              </a>
              <div className={styles.toolRow}>
                <span className={styles.toolIcon}>TCP</span>
                <span className={styles.toolCopy}>
                  <b>TCP Client</b>
                  <small>ブラウザーからの生TCP接続は不可</small>
                </span>
              </div>
              <a
                className={styles.toolLink}
                href="https://learning.postman.com/docs/reference/newman-cli/command-line-integration-with-newman/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.toolIcon}>HTTP</span>
                <span className={styles.toolCopy}>
                  <b>Newman</b>
                  <small>HTTP APIコレクション実行 ↗</small>
                </span>
              </a>
              <p className={styles.networkNote}>
                Newmanは汎用TCPプロキシではありません。TCP実験には、許可先を限定したローカルブリッジが別途必要です。
              </p>
            </section>

            <section className={`${styles.panel} ${styles.referencePanel}`} aria-labelledby="reference-title">
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.kicker}>REFERENCE / NOT TELEMETRY</p>
                  <h2 id="reference-title">Deep-field model</h2>
                </div>
              </div>
              <div className={styles.referenceImage}>
                <Image
                  src="/fairy-console/deep-field-reference.jpg"
                  alt="リテスト模型として提供された宇宙深部の参考画像"
                  fill
                  unoptimized
                  sizes="(max-width: 700px) 90vw, 340px"
                />
              </div>
              <p>宇宙画像は背景素材です。測定データ・ナビ座標ではありません。</p>
            </section>
          </aside>
        </div>

        <footer className={styles.footer}>
          <span>LOCAL PROTOTYPE / NO VEHICLE CONTROL / NO NETWORK PROBE</span>
          <a href="/">ChartUI home</a>
        </footer>
      </div>
    </main>
  );
}
