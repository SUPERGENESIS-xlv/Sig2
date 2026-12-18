"use client";

import { useEffect, useState } from "react";
import ThinkingMeter from "../ThinkingMeter";
import {
  DEFAULT_LAND_SETTINGS,
  FAIRY_THEMES,
  getThemeStyle,
  readLandSettings,
  saveLandSettings,
  type LandSettings,
} from "./land-settings";
import styles from "./land.module.css";

const PREVIEW_PROMPT = "ルートの色と応答の進み方を調整しています。";

export default function FairyLandEditor() {
  const [settings, setSettings] = useState(DEFAULT_LAND_SETTINGS);
  const [notice, setNotice] = useState("設定はこのブラウザー内に保存されます。");
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewRunning, setPreviewRunning] = useState(false);

  useEffect(() => {
    const stored = readLandSettings();
    setSettings(stored.settings);
    if (stored.warning) setNotice(stored.warning);
  }, []);

  useEffect(() => {
    if (!previewRunning) return;

    const start = performance.now();
    const duration = 1800 / settings.motionRate;
    const timer = window.setInterval(() => {
      const progress = Math.min(100, ((performance.now() - start) / duration) * 100);
      setPreviewProgress(progress);
      if (progress >= 100) setPreviewRunning(false);
    }, 60);

    return () => window.clearInterval(timer);
  }, [previewRunning, settings.motionRate]);

  function updateSettings(update: Partial<LandSettings>) {
    const next = { ...settings, ...update };
    setSettings(next);

    try {
      saveLandSettings(next);
      setNotice("設定を保存しました。Fairy会話画面とリーダー表示に適用されます。");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `設定を保存できませんでした: ${error.message}`
          : "設定を保存できませんでした。",
      );
    }
  }

  function previewThinking() {
    setPreviewProgress(0);
    setPreviewRunning(true);
  }

  return (
    <main className={styles.land}>
      <header className={styles.topbar}>
        <a className={styles.brand} href="/fairy-console" aria-label="Fairy console">
          <span className={styles.brandGlyph}>✦</span>
          <span>
            <b>FAIRY // LAND</b>
            <small>GPU + GUI VISUAL EDITOR</small>
          </span>
        </a>
        <span className={styles.localBadge}>LOCAL SETTINGS · NO KEYS</span>
      </header>

      <section className={styles.intro}>
        <div>
          <p className={styles.kicker}>CURE-OS / SPATIAL INTERFACE STUDY</p>
          <h1>Land — Fairyの色と動きを整える。</h1>
          <p>
            赤いチャットボックス、リーダー表示、THINKING MODEの進み方をローカルで試します。
          </p>
        </div>
        <a className={styles.backLink} href="/fairy-console">
          CONSOLEへ戻る <span aria-hidden="true">↗</span>
        </a>
      </section>

      <div className={styles.editorGrid}>
        <section className={styles.controls} aria-label="Land editor controls">
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>01 / APPEARANCE</span>
              <h2>会話ボックスの配色</h2>
            </div>
            <span className={styles.panelIndex}>LAND</span>
          </div>

          <fieldset className={styles.palette}>
            <legend>FAIRY CHAT COLOR</legend>
            <div className={styles.themeOptions}>
              {FAIRY_THEMES.map((theme) => (
                <button
                  type="button"
                  className={styles.themeOption}
                  style={getThemeStyle(theme.id)}
                  aria-pressed={settings.theme === theme.id}
                  key={theme.id}
                  onClick={() => updateSettings({ theme: theme.id })}
                >
                  <span className={styles.swatch} aria-hidden="true" />
                  <span>
                    <b>{theme.name}</b>
                    <small>{theme.label}</small>
                  </span>
                  {settings.theme === theme.id && (
                    <span className={styles.selectedMark} aria-label="Selected">✓</span>
                  )}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={styles.readerChoice}>
            <legend>TAG READER / VISUAL MODE</legend>
            <div className={styles.modeOptions}>
              <button
                type="button"
                aria-pressed={settings.readerMode === "nfc"}
                onClick={() => updateSettings({ readerMode: "nfc" })}
              >
                <b>NFC</b>
                <small>NDEF URI</small>
              </button>
              <button
                type="button"
                aria-pressed={settings.readerMode === "rfid"}
                onClick={() => updateSettings({ readerMode: "rfid" })}
              >
                <b>RFID</b>
                <small>UID display</small>
              </button>
            </div>
            <p>
              ここで切り替えるのは画面上の表示だけです。NFC/RFID機器、電波、タグ読取には接続しません。
            </p>
          </fieldset>

          <div className={styles.motionControl}>
            <label htmlFor="thinking-motion-rate">
              <span>THINKING MOTION RATE</span>
              <b>{settings.motionRate.toFixed(1)}×</b>
            </label>
            <input
              id="thinking-motion-rate"
              type="range"
              min="0.6"
              max="1.6"
              step="0.1"
              value={settings.motionRate}
              onChange={(event) =>
                updateSettings({ motionRate: Number(event.currentTarget.value) })
              }
            />
            <div className={styles.rangeLabels}>
              <span>ゆっくり</span>
              <span>はやく</span>
            </div>
            <p>プロンプト受信 → 文脈 → THINKING → 描画を、時間に沿って少しずつ表示。</p>
          </div>

          <p className={styles.saveNotice} role="status" aria-live="polite">
            {notice}
          </p>
        </section>

        <section className={styles.previewPanel} aria-labelledby="land-preview-title">
          <div className={styles.panelHeading}>
            <div>
              <span className={styles.kicker}>02 / LIVE PREVIEW</span>
              <h2 id="land-preview-title">Lenia Fairy · GUIモック</h2>
            </div>
            <span className={styles.previewBadge}>SIMULATION</span>
          </div>

          <div className={styles.desktopPreview}>
            <div className={styles.desktopTopline}>
              <span>FAIRY OS / WORKSPACE</span>
              <span>GPU TELEMETRY · OFFLINE</span>
            </div>
            <div className={styles.previewWindows}>
              <div className={styles.terminalWindow}>
                <div className={styles.windowTitle}>
                  <span><i /><i /><i /></span>
                  <b>LOCAL PROMPT TRACE</b>
                </div>
                <p>&gt; prompt received</p>
                <p>&gt; context field / visual only</p>
                <p>&gt; model and GPU are not connected</p>
                <span className={styles.cursor} aria-hidden="true" />
              </div>

              <div
                className={styles.chatPreview}
                style={getThemeStyle(settings.theme)}
                data-reader={settings.readerMode}
              >
                <div className={styles.chatPreviewHead}>
                  <span>✦ FAIRY CHAT</span>
                  <b>{settings.readerMode.toUpperCase()} / PREVIEW</b>
                </div>
                <div className={styles.fairyBubble}>
                  <small>LENIA · LOCAL MOCK</small>
                  <p>こんにちは。色と応答のリズムを試しています。</p>
                </div>
                {previewRunning || previewProgress > 0 ? (
                  <ThinkingMeter prompt={PREVIEW_PROMPT} progress={previewProgress} />
                ) : (
                  <div className={styles.previewHint}>
                    <span>THINKING MODE</span>
                    <p>動きを再生すると、段階ごとのメーターを確認できます。</p>
                  </div>
                )}
              </div>
            </div>
            <div className={styles.readerStatus}>
              <span className={styles.readerGlyph} aria-hidden="true">
                {settings.readerMode === "nfc" ? ")))" : "▤"}
              </span>
              <span>
                <b>{settings.readerMode === "nfc" ? "NFC / NDEF" : "RFID / UID"}</b>
                <small>{settings.readerMode === "nfc" ? "NFC tag preview" : "RFID tag preview"}</small>
              </span>
              <span className={styles.offlineState}>HARDWARE OFF</span>
            </div>
          </div>

          <div className={styles.previewActions}>
            <p>進行率は演出用タイマーです。実際の推論量・トークン数・GPU使用率を示しません。</p>
            <button type="button" onClick={previewThinking} disabled={previewRunning}>
              {previewRunning ? "THINKING…" : "THINKINGをプレビュー"}
            </button>
          </div>
        </section>
      </div>

      <section className={styles.connectorPanel} aria-labelledby="connector-title">
        <div className={styles.panelHeading}>
          <div>
            <span className={styles.kicker}>03 / FUTURE CONNECTORS</span>
            <h2 id="connector-title">GPU・センサー接続スロット</h2>
          </div>
          <span className={styles.offlineBadge}>NOT CONNECTED</span>
        </div>
        <div className={styles.connectorGrid}>
          <article>
            <span className={styles.connectorIcon}>N</span>
            <div><b>NVIDIA / CHESS API</b><small>API未設定 · 秘密鍵は未取得</small></div>
            <strong>OFFLINE</strong>
          </article>
          <article>
            <span className={styles.connectorIcon}>M</span>
            <div><b>META / ANDROID HAND TRACKING</b><small>SDK未接続 · カメラ権限なし</small></div>
            <strong>OFFLINE</strong>
          </article>
        </div>
        <p className={styles.connectorNote}>
          この画面は接続先の見た目と配色を編集するフロントエンド試作です。実API呼び出し、カメラ、NFC/RFIDハードウェアにはアクセスしません。
        </p>
      </section>

      <footer className={styles.footer}>
        <span>SYSTEM PLAGE / SYSTEM_CORE / .fairy-initial-settings.json</span>
        <div>
          <a href="/fairy-console/nfc-demo">RECEIPT / NFC-RFID DEMO</a>
          <a href="/fairy-console">FAIRY CONSOLE</a>
        </div>
      </footer>
    </main>
  );
}
