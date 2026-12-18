"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import FairyVoiceCommand from "./FairyVoiceCommand";
import CrystalChessScene from "./CrystalChessScene";
import KingSacrificeBenchmark from "./KingSacrificeBenchmark";
import styles from "./eternal-chess.module.css";

type PieceId = "fairy" | "luna";
type Direction = 1 | -1;
type Position = { row: number; column: number };
type PieceState = {
  routeIndex: number;
  direction: Direction;
  moves: number;
  waypointVisits: number;
};
type GameState = {
  fairy: PieceState;
  luna: PieceState;
  nextPiece: PieceId;
  moveNumber: number;
  blockedMoves: number;
};

const MOVE_INTERVAL_MS = 4800;
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const ROUTES: Record<PieceId, Position[]> = {
  fairy: Array.from({ length: 8 }, (_, step) => ({
    row: 7 - step,
    column: step,
  })),
  luna: Array.from({ length: 8 }, (_, step) => ({
    row: 7 - step,
    column: 7 - step,
  })),
};
const COMIC_PANELS = [
  {
    label: "01 / INDEX",
    character: "☕",
    text: "SEOチーム、サイトマップを確認中。",
  },
  {
    label: "02 / WAYPOINT",
    character: "✦",
    text: "フェアリー「このマスは予約済みね」",
  },
  {
    label: "03 / SLOW MODE",
    character: "♘",
    text: "LUNA「次の手まで、ゆっくり考えよう」",
  },
];
const AGENTS = ["MUSE", "GEMINI", "NVIDIA", "GROK"];

function initialGame(): GameState {
  const piece = (): PieceState => ({
    routeIndex: 0,
    direction: 1,
    moves: 0,
    waypointVisits: 0,
  });
  return {
    fairy: piece(),
    luna: piece(),
    nextPiece: "fairy",
    moveNumber: 0,
    blockedMoves: 0,
  };
}

function samePosition(left: Position, right: Position) {
  return left.row === right.row && left.column === right.column;
}

function squareName(position: Position) {
  return `${FILES[position.column]}${8 - position.row}`;
}

function advanceGame(state: GameState): GameState {
  const pieceId = state.nextPiece;
  const otherId: PieceId = pieceId === "fairy" ? "luna" : "fairy";
  const route = ROUTES[pieceId];
  const piece = state[pieceId];
  let direction = piece.direction;
  let nextIndex = piece.routeIndex + direction;

  if (nextIndex < 0 || nextIndex >= route.length) {
    direction = direction === 1 ? -1 : 1;
    nextIndex = piece.routeIndex + direction;
  }

  const destination = route[nextIndex];
  const otherPosition = ROUTES[otherId][state[otherId].routeIndex];
  const otherRoute = ROUTES[otherId];
  const otherReserved = [otherRoute[0], otherRoute[otherRoute.length - 1]];
  const conflict =
    samePosition(destination, otherPosition) ||
    otherReserved.some((reserved) => samePosition(destination, reserved));

  if (conflict) {
    return {
      ...state,
      nextPiece: otherId,
      moveNumber: state.moveNumber + 1,
      blockedMoves: state.blockedMoves + 1,
    };
  }

  return {
    ...state,
    [pieceId]: {
      routeIndex: nextIndex,
      direction,
      moves: piece.moves + 1,
      waypointVisits:
        piece.waypointVisits + (nextIndex === route.length - 1 ? 1 : 0),
    },
    nextPiece: otherId,
    moveNumber: state.moveNumber + 1,
  };
}

export default function EternalChessWindow() {
  const [game, setGame] = useState<GameState>(initialGame);
  const [paused, setPaused] = useState(false);
  const [localNow, setLocalNow] = useState<Date | null>(null);
  const [participantRef, setParticipantRef] = useState("ASSIGNING");
  const [recording, setRecording] = useState(false);
  const [screenSaverStatus, setScreenSaverStatus] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const activeComic = Math.floor(game.moveNumber / 2) % COMIC_PANELS.length;

  useEffect(() => {
    setParticipantRef(`LOCAL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
  }, []);

  useEffect(() => {
    setLocalNow(new Date());
    const timer = window.setInterval(() => setLocalNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (paused) return;

    let timer: number | null = null;
    const stop = () => {
      if (timer !== null) window.clearInterval(timer);
      timer = null;
    };
    const start = () => {
      if (document.visibilityState !== "visible" || timer !== null) return;
      timer = window.setInterval(() => {
        setGame((current) => advanceGame(current));
      }, MOVE_INTERVAL_MS);
    };
    const updateVisibility = () => {
      stop();
      start();
    };

    start();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [paused]);

  useEffect(() => () => {
    if (recordingTimerRef.current !== null) {
      window.clearTimeout(recordingTimerRef.current);
    }
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.onstop = null;
      recorder.stream.getTracks().forEach((track) => track.stop());
      recorder.stop();
    }
  }, []);

  function toggleScreenSaverRecording() {
    const activeRecorder = recorderRef.current;
    if (activeRecorder?.state === "recording") {
      activeRecorder.stop();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      setScreenSaverStatus("3Dシーンの準備ができていません。");
      return;
    }
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
      setScreenSaverStatus("このブラウザーはWebM録画に対応していません。GIF版をご利用ください。");
      return;
    }

    const mimeType = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ].find((candidate) => MediaRecorder.isTypeSupported(candidate));
    if (!mimeType) {
      setScreenSaverStatus("このブラウザーで利用できるWebM形式がありません。GIF版をご利用ください。");
      return;
    }

    const stream = canvas.captureStream(24);
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      setRecording(false);
      setScreenSaverStatus("WebM録画に失敗しました。GIF版はダウンロードできます。");
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      setRecording(false);
      if (recordingTimerRef.current !== null) {
        window.clearTimeout(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      if (chunks.length === 0) {
        setScreenSaverStatus("録画データがありません。もう一度お試しください。");
        return;
      }

      const video = new Blob(chunks, { type: recorder.mimeType || mimeType });
      if (video.size === 0) {
        setScreenSaverStatus("録画ファイルを作成できませんでした。");
        return;
      }
      const url = URL.createObjectURL(video);
      const link = document.createElement("a");
      link.href = url;
      link.download = "fairy-luna-crystal-screensaver.webm";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setScreenSaverStatus("スクリーンセーバー動画のダウンロードを開始しました。");
    };

    recorder.start(250);
    setRecording(true);
    setScreenSaverStatus("最大15秒を録画中です。停止するとWebMを保存します。");
    recordingTimerRef.current = window.setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 15_000);
  }

  const positions: Record<PieceId, Position> = {
    fairy: ROUTES.fairy[game.fairy.routeIndex],
    luna: ROUTES.luna[game.luna.routeIndex],
  };

  return (
    <main className={styles.window}>
      <div className={styles.ambient} aria-hidden="true" />
      <header className={styles.header}>
        <a className={styles.brand} href="/fairy-console">
          <span className={styles.brandMark}>♘</span>
          <span>
            <b>FAIRY × LUNA</b>
            <small>ETERNAL CHESS / LOCAL WINDOW</small>
          </span>
        </a>
        <div className={styles.headerStatus}>
          <span className={styles.statusDot} />
          SLOW MODE · ONE MOVE / 4.8 SEC
        </div>
        <button
          type="button"
          className={styles.stepButton}
          onClick={() => setGame((current) => advanceGame(current))}
          aria-label="Advance exactly one chess move"
        >
          STEP
        </button>
        <button
          type="button"
          className={styles.pauseButton}
          aria-pressed={paused}
          onClick={() => setPaused((current) => !current)}
        >
          {paused ? "RESUME" : "PAUSE"}
        </button>
      </header>

      <section className={styles.intro}>
        <div>
          <p className={styles.kicker}>SEO NIGHT SHIFT / SCREEN-SAVER TEST</p>
          <h1>
            <a className={styles.titleLink} href="#chessboard">
              Eternal Chess — Slow Moves, No Collisions.
            </a>
          </h1>
          <p>
            FairyとLUNAは別々のビショップ路を巡回します。STARTとWAYPOINTを予約し、
           相手の駒・予約マスへの進入を各手で確認します。
          </p>
        </div>
        <div className={styles.introAside}>
          <div className={styles.matrixClock} role="timer" aria-label="Local device time">
            <div className={styles.matrixGrid} aria-hidden="true">
              {Array.from({ length: 16 }, (_, index) => <i key={index} />)}
            </div>
            <div className={styles.matrixReadout}>
              <span>NOMAD MATRIX / LOCAL TIME</span>
              <time dateTime={localNow?.toISOString()}>
                {localNow
                  ? new Intl.DateTimeFormat("ja-JP", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                      hourCycle: "h23",
                    }).format(localNow)
                  : "--:--:--"}
              </time>
              <small>
                {localNow
                  ? new Intl.DateTimeFormat("ja-JP", {
                      year: "numeric",
                      month: "short",
                      day: "2-digit",
                      weekday: "short",
                    }).format(localNow)
                  : "SYNCING DEVICE CLOCK"}
              </small>
            </div>
          </div>
          <div className={styles.guardBadge}>
            <span>COLLISION GUARD</span>
            <b>ACTIVE</b>
          </div>
        </div>
      </section>

      <div className={styles.layout}>
        <section id="chessboard" className={styles.boardPanel} aria-labelledby="board-title">
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>LOW-ANGLE 3D / CRYSTAL SKULLS</span>
              <h2 id="board-title">Reserved starts · separated waypoints</h2>
            </div>
            <span className={styles.moveCounter}>
              MOVE {String(game.moveNumber).padStart(3, "0")}
            </span>
          </div>

          <div className={styles.boardFrame}>
            <CrystalChessScene
              fairyPosition={positions.fairy}
              lunaPosition={positions.luna}
              onCanvasReady={(canvas) => {
                canvasRef.current = canvas;
              }}
            />
            <div className={styles.sceneLabel} aria-hidden="true">
              8 × 8 ORBITAL BOARD · LOW CAMERA ANGLE
            </div>
          </div>

          <div className={styles.screenSaverActions}>
            <a
              className={styles.downloadLink}
              href="/fairy-console/lenia-fairy-screensaver.gif"
              download="lenia-fairy-screensaver.gif"
            >
              Download Fairy GIF
            </a>
            <button type="button" onClick={toggleScreenSaverRecording}>
              {recording ? "Stop & Download WebM" : "Record 15s Screensaver"}
            </button>
            <p role="status" aria-live="polite">
              {screenSaverStatus || "GIFはループ素材、WebMはこの3Dシーンを録画します。"}
            </p>
          </div>

          <div className={styles.pieceStatus} aria-live="polite">
            <div className={styles.fairyStatus}>
              <span className={styles.fairyIcon}>◈</span>
              <div>
                <b>FAIRY · EMERALD SKULL</b>
                <small>
                  {squareName(positions.fairy)} / START A1 → WAYPOINT H8 · {game.fairy.moves} MOVES
                </small>
              </div>
              <strong>{game.fairy.waypointVisits}×</strong>
            </div>
            <div className={styles.lunaStatus}>
              <span className={styles.lunaIcon}>◈</span>
              <div>
                <b>LUNA · SAPPHIRE SKULL</b>
                <small>
                  {squareName(positions.luna)} / START H1 → WAYPOINT A8 · {game.luna.moves} MOVES
                </small>
              </div>
              <strong>{game.luna.waypointVisits}×</strong>
            </div>
          </div>
        </section>

        <aside className={styles.sideColumn}>
          <section className={styles.card}>
            <span className={styles.kicker}>WINDOW-LOCAL PARTICIPANT REF</span>
            <div className={styles.participantRef}>{participantRef}</div>
            <div className={styles.keySlot}>
              <span>INDIVIDUAL KEY SLOT</span>
              <b>REF-{participantRef}</b>
            </div>
            <p className={styles.note}>
              これはこのウィンドウ用の公開参照IDです。NVIDIAなどの実API鍵は取得・保存・表示せず、
              接続時はサーバー側の秘密情報ストアに置きます。
            </p>
          </section>

          <section className={styles.card}>
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.kicker}>FUTURE CONNECTORS</span>
                <h2>API / device status</h2>
              </div>
            </div>
            <div className={styles.connectionRow}>
              <span>NVIDIA-CHESS-API</span>
              <b>NOT CONFIGURED</b>
            </div>
            <div className={styles.connectionRow}>
              <span>META-ANDROID HAND TRACKING</span>
              <b>NOT CONNECTED</b>
            </div>
            <p className={styles.note}>
              ネットワーク要求・カメラ権限要求はありません。ランキング値も未検証のため表示しません。
            </p>
          </section>

          <section className={styles.card}>
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.kicker}>AGENT RANKING / UNVERIFIED</span>
                <h2>Chess benchmark feed</h2>
              </div>
              <span className={styles.offlineBadge}>OFFLINE</span>
            </div>
            <div className={styles.agentList}>
              {AGENTS.map((agent) => (
                <div className={styles.agentRow} key={agent}>
                  <b>{agent}</b>
                  <span>ELO — · WIN — · THINK —</span>
                </div>
              ))}
            </div>
            <p className={styles.note}>公開対局データまたは実測ベンチマーク未接続。</p>
          </section>

          <KingSacrificeBenchmark />

          <FairyVoiceCommand
            onPause={() => setPaused(true)}
            onResume={() => setPaused(false)}
            onNextMove={() => setGame((current) => advanceGame(current))}
          />

          <section className={styles.card}>
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.kicker}>SEO TEAM / ORIGINAL COMIC</span>
                <h2>夜勤のインデックス室</h2>
              </div>
              <span className={styles.offlineBadge}>SCREENSAVER</span>
            </div>
            <div className={styles.comicStrip}>
              {COMIC_PANELS.map((panel, index) => (
                <article
                  className={index === activeComic ? styles.comicActive : styles.comicPanel}
                  key={panel.label}
                >
                  <span>{panel.label}</span>
                  <b aria-hidden="true">{panel.character}</b>
                  <p>{panel.text}</p>
                </article>
              ))}
            </div>
            <div className={styles.guardSummary}>
              <span>RESERVED STARTS / WAYPOINTS</span>
              <b>4 CELLS</b>
              <span>BLOCKED CONFLICT MOVES</span>
              <b>{game.blockedMoves}</b>
            </div>
          </section>

          <section className={styles.card}>
            <div className={styles.panelHeading}>
              <div>
                <span className={styles.kicker}>FAIRY / LOOPING GIF</span>
                <h2>Low-angle Fairy</h2>
              </div>
              <span className={styles.offlineBadge}>ANIMATED</span>
            </div>
            <div className={styles.fairyGifPreview}>
              <Image
                src="/fairy-console/lenia-fairy-screensaver.gif"
                alt="低いアングルから見上げるようにゆっくり動くフェアリーのGIF"
                width={144}
                height={192}
                unoptimized
                className={styles.fairyGifImage}
              />
              <div>
                <p className={styles.note}>
                  作業中の別ウィンドウにも置ける、低速ループのフェアリー素材です。
                </p>
                <a
                  className={styles.downloadLink}
                  href="/fairy-console/lenia-fairy-screensaver.gif"
                  download="lenia-fairy-screensaver.gif"
                >
                  Download Fairy GIF
                </a>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <footer className={styles.footer}>
        <span>LOCAL DEMO · NO AGENT TASKS · PAUSES WHEN WINDOW IS HIDDEN</span>
        <a href="/fairy-console">RETURN TO FAIRY CONSOLE</a>
      </footer>
    </main>
  );
}
