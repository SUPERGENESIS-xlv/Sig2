"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Brain,
  Clock3,
  Gamepad2,
  Globe,
  Hand,
  Search,
  X,
} from "lucide-react";
import styles from "./computer-tools.module.css";

type ToolId = "browser" | "watch" | "glove";
type ControllerInput = "up" | "down" | "left" | "right" | "A" | "B" | "X" | "Y";

const BOARD_SIZE = 5;
const BOARD_CELLS = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => index);
const CENTER_SQUARE = Math.floor(BOARD_CELLS.length / 2);
const FAIRY_HAND_SEQUENCE: ControllerInput[] = ["right", "up", "left", "down", "right"];

function moveSquare(square: number, direction: ControllerInput): number {
  const row = Math.floor(square / BOARD_SIZE);
  const column = square % BOARD_SIZE;
  const nextRow = Math.max(0, Math.min(BOARD_SIZE - 1, row + (direction === "up" ? -1 : direction === "down" ? 1 : 0)));
  const nextColumn = Math.max(0, Math.min(BOARD_SIZE - 1, column + (direction === "left" ? -1 : direction === "right" ? 1 : 0)));
  return nextRow * BOARD_SIZE + nextColumn;
}

export default function FairyComputerTools() {
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [lastInput, setLastInput] = useState<ControllerInput | null>(null);
  const [fairySquare, setFairySquare] = useState<number | null>(null);
  const [comicVisible, setComicVisible] = useState(false);
  const [controllerOpen, setControllerOpen] = useState(false);
  const [handRunning, setHandRunning] = useState(false);
  const [handStep, setHandStep] = useState(0);
  const [handStatus, setHandStatus] = useState("開始ボタンを押すと、仮想コントローラーを操作します。");
  const [boardStatus, setBoardStatus] = useState("Aを押すと、フェアリーを仮想盤面に配置します。");

  const toggleTool = (tool: ToolId) => {
    if (handRunning) setHandStatus("手袋操作デモを停止しました。");
    setHandRunning(false);
    setActiveTool((current) => current === tool ? null : tool);
  };

  function pressController(input: ControllerInput) {
    setLastInput(input);
    if (input === "A") {
      setFairySquare((current) => current ?? CENTER_SQUARE);
      setBoardStatus("A入力: フェアリーを仮想チェス盤へ配置しました。");
      return;
    }
    if (input === "B") {
      setFairySquare(null);
      setComicVisible(false);
      setBoardStatus("B入力: 仮想盤面からフェアリーを戻しました。");
      return;
    }
    if (input === "X") {
      setFairySquare((current) => current ?? CENTER_SQUARE);
      setComicVisible(true);
      setBoardStatus("X入力: フェアリーの漫画コマを盤面に追加しました。");
      return;
    }
    if (input === "Y") {
      setFairySquare(null);
      setComicVisible(false);
      setBoardStatus("Y入力: 仮想盤面をリセットしました。");
      return;
    }
    if (fairySquare === null) {
      setBoardStatus("先にAでフェアリーを盤面へ配置してください。");
      return;
    }
    setBoardStatus(`${input.toUpperCase()}入力: 仮想コントローラーで1マス移動しました。`);
    setFairySquare((current) =>
      current === null ? null : moveSquare(current, input),
    );
  }

  useEffect(() => {
    if (!handRunning || activeTool !== "glove") return;
    if (handStep >= FAIRY_HAND_SEQUENCE.length) {
      setHandRunning(false);
      setBoardStatus("フェアリーの手による仮想操作デモが完了しました。");
      setHandStatus("フェアリーの手による仮想操作デモが完了しました。");
      return;
    }

    const timer = window.setTimeout(() => {
      const direction = FAIRY_HAND_SEQUENCE[handStep];
      setLastInput(direction);
      setFairySquare((current) =>
        moveSquare(current ?? CENTER_SQUARE, direction),
      );
      setHandStep((current) => current + 1);
      const progress = `フェアリーの手: ${handStep + 1}/${FAIRY_HAND_SEQUENCE.length} 手`;
      setBoardStatus(progress);
      setHandStatus(progress);
    }, 420);

    return () => window.clearTimeout(timer);
  }, [activeTool, handRunning, handStep]);

  function startFairyHand() {
    setActiveTool("glove");
    setFairySquare(CENTER_SQUARE);
    setComicVisible(true);
    setHandStep(0);
    setHandRunning(true);
    setBoardStatus("フェアリーの手によるローカル操作を開始します。");
    setHandStatus("フェアリーの手によるローカル操作を開始します。");
  }

  const searchUrl = searchQuery.trim()
    ? `https://www.google.com/search?${new URLSearchParams({ q: searchQuery.trim() })}`
    : undefined;

  return (
    <section className={styles.tools} aria-label="Fairy computer-use demo tools">
      <div className={styles.dock}>
        <div className={styles.dockLabel}>
          <span>COMPUTER USE / LOCAL TOOLBELT</span>
          <small>アイコンをクリックして操作パネルを開く</small>
        </div>
        <nav className={styles.toolButtons} aria-label="Fairy tools">
          <button
            type="button"
            className={styles.toolButton}
            data-tool="browser"
            aria-label="Browser and controller kits"
            aria-expanded={activeTool === "browser"}
            aria-pressed={activeTool === "browser"}
            onClick={() => toggleTool("browser")}
          >
            <Globe aria-hidden="true" />
            <span>BROWSER</span>
          </button>
          <a
            className={styles.landButton}
            href="/fairy-console/land"
            aria-label="Land editor"
          >
            <Brain aria-hidden="true" />
            <span>LAND</span>
          </a>
          <button
            type="button"
            className={styles.toolButton}
            data-tool="watch"
            aria-label="Notifications and app links"
            aria-expanded={activeTool === "watch"}
            aria-pressed={activeTool === "watch"}
            onClick={() => toggleTool("watch")}
          >
            <Clock3 aria-hidden="true" />
            <span>WATCH</span>
          </button>
          <button
            type="button"
            className={styles.toolButton}
            data-tool="glove"
            aria-label="Fairy hand controller demo"
            aria-expanded={activeTool === "glove"}
            aria-pressed={activeTool === "glove"}
            onClick={() => toggleTool("glove")}
          >
            <Hand aria-hidden="true" />
            <span>GLOVE</span>
          </button>
        </nav>
      </div>

      {activeTool && (
        <section
          className={styles.toolPanel}
          aria-label={`${activeTool} tool panel`}
        >
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.panelKicker}>FAIRY / {activeTool.toUpperCase()}</span>
              <h2>
                {activeTool === "browser"
                  ? "ブラウザー & Controller Kit"
                  : activeTool === "watch"
                    ? "通知とアプリ"
                    : "フェアリーの手"}
              </h2>
            </div>
            <button
              type="button"
              className={styles.closeButton}
              aria-label="Close tool panel"
              onClick={() => toggleTool(activeTool)}
            >
              <X aria-hidden="true" />
            </button>
          </div>

          {activeTool === "browser" && (
            <div className={styles.browserContent}>
              <div className={styles.browserToolsRow}>
                <div className={styles.searchContent}>
                  <label htmlFor="fairy-browser-search">検索語</label>
                  <input
                    id="fairy-browser-search"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setSearchStatus("");
                    }}
                    maxLength={120}
                    placeholder="検索する内容を入力"
                  />
                  <a
                    className={searchUrl ? styles.searchLink : styles.searchLinkDisabled}
                    href={searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-disabled={!searchUrl}
                    onClick={(event) => {
                      if (!searchUrl) {
                        event.preventDefault();
                        return;
                      }
                      setSearchStatus("Googleの検索結果を新しいタブで開きます。");
                    }}
                  >
                    検索結果をブラウザーで開く <Search aria-hidden="true" />
                  </a>
                  <p className={styles.deviceBoundary}>
                    検索語はクリック後にGoogleへ送られます。自動検索やページ操作は行いません。
                  </p>
                  {searchStatus && <p className={styles.localStatus} role="status">{searchStatus}</p>}
                </div>
                <section className={styles.kitShelf} aria-label="Xbox controller kit">
                  <div className={styles.kitHeading}>
                    <Gamepad2 aria-hidden="true" />
                    <h3>Xbox Controller Kit</h3>
                    <span>LOCAL</span>
                  </div>
                  <p>仮想ゲームパッドとチェス盤の操作デモ。</p>
                  <p className={styles.deviceBoundary}>
                    Gamepad API / XInput SDK · 実機・SDKは未接続
                  </p>
                  <button
                    type="button"
                    className={styles.kitButton}
                    aria-expanded={controllerOpen}
                    onClick={() => setControllerOpen((open) => !open)}
                  >
                    {controllerOpen ? "仮想コントローラーを閉じる" : "仮想コントローラーを開く"}
                  </button>
                </section>
              </div>

              {controllerOpen && (
                <div className={styles.controllerContent}>
                  <div className={styles.boardArea}>
                    <div
                      className={styles.demoBoard}
                      role="img"
                      aria-label="5 by 5 local chessboard preview"
                    >
                      {BOARD_CELLS.map((square) => (
                        <span
                          className={styles.boardCell}
                          data-light={(Math.floor(square / BOARD_SIZE) + square % BOARD_SIZE) % 2 === 0}
                          key={square}
                        >
                          {fairySquare === square && "✦"}
                        </span>
                      ))}
                      {comicVisible && (
                        <span className={styles.comicBubble}>
                          フェアリー「次のマスへ！」
                        </span>
                      )}
                    </div>
                    <p className={styles.localStatus} role="status" aria-live="polite">
                      {boardStatus}
                    </p>
                    <small className={styles.deviceBoundary}>
                      LOCAL BOARD ONLY · XInput / OS入力デバイス未接続
                    </small>
                  </div>

                  <div className={styles.controllerPad}>
                    <div className={styles.dpad} role="group" aria-label="Virtual directional pad">
                      <button type="button" aria-label="Move up" onClick={() => pressController("up")}><ArrowUp /></button>
                      <button type="button" aria-label="Move left" onClick={() => pressController("left")}><ArrowLeft /></button>
                      <button type="button" aria-label="Move down" onClick={() => pressController("down")}><ArrowDown /></button>
                      <button type="button" aria-label="Move right" onClick={() => pressController("right")}><ArrowRight /></button>
                    </div>
                    <div className={styles.faceButtons} role="group" aria-label="Virtual Xbox buttons">
                      {(["Y", "X", "B", "A"] as const).map((button) => (
                        <button
                          type="button"
                          data-button={button}
                          aria-label={`Virtual controller ${button} button`}
                          aria-pressed={lastInput === button}
                          onClick={() => pressController(button)}
                          key={button}
                        >
                          {button}
                        </button>
                      ))}
                    </div>
                    <p>方向キーで移動 · Aで配置 · Xで漫画コマ · Bで回収 · Yでリセット</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTool === "watch" && (
            <div className={styles.watchContent}>
              <div className={styles.notifications}>
                <span className={styles.notificationDot} />
                <div>
                  <b>FAIRY / ローカル通知</b>
                  <p>Landの色・動き設定はこのブラウザーに保存されます。</p>
                </div>
                <small>LOCAL</small>
              </div>
              <div className={styles.appLinks}>
                <a href="/fairy-console/land">Land editor <span>↗</span></a>
                <a href="/fairy-console/nfc-demo">NFC / RFID receipt <span>↗</span></a>
                <a href="/fairy-console/eternal-chess">Eternal Chess — Slow Moves, No Collisions. <span>↗</span></a>
              </div>
              <p className={styles.deviceBoundary}>
                OS通知・他アプリのアカウントには接続しません。時計パネルから手袋の動作設定は変更できません。
              </p>
            </div>
          )}

          {activeTool === "glove" && (
            <div className={styles.gloveContent}>
              <div className={styles.handMark} aria-hidden="true"><Hand /></div>
              <div>
                <p>フェアリーの手が仮想コントローラーを順番に入力し、漫画コマを盤面上で動かします。</p>
                <p className={styles.deviceBoundary}>
                  カメラ・Metaハンドトラッキング・物理Xboxは未接続。開始ボタンを押した時だけ、この画面内で再生します。
                </p>
                <div className={styles.gloveActions}>
                  <button type="button" onClick={startFairyHand} disabled={handRunning}>
                    {handRunning ? "操作中…" : "フェアリーの手で操作"}
                  </button>
                  {handRunning && (
                    <button
                      type="button"
                      className={styles.stopButton}
                      onClick={() => {
                        setHandRunning(false);
                        setHandStatus("手袋操作デモを停止しました。");
                      }}
                    >
                      停止
                    </button>
                  )}
                </div>
                <p className={styles.localStatus} role="status" aria-live="polite">
                  {handStatus}
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
