"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import demoTimeline from "../../../unity/Assets/Resources/sig2-nfc-demo.json";
import {
  LAND_SETTINGS_EVENT,
  readLandSettings,
  type ReaderMode,
} from "../land/land-settings";
import styles from "./nfc-demo.module.css";

type DemoStage = "ready" | "tap" | "receipt" | "verify" | "audio-slot" | "complete";
type ApiStatus = "idle" | "pending" | "verified" | "failed";
type TimelineEventName = (typeof demoTimeline.events)[number]["type"];

type DemoFlow = {
  demo_only: boolean;
  signature_algorithm: string;
  receipt: { id: string; iat: number };
  receipt_signature: string;
  receipt_verified: boolean;
  audio_slot: { id: string; aud: string; scope: string; handle: string };
  audio_slot_signature: string;
  audio_slot_verified: boolean;
};

const STAGES: DemoStage[] = ["ready", "tap", "receipt", "verify", "audio-slot", "complete"];
const EVENT_STAGE: Partial<Record<TimelineEventName, DemoStage>> = {
  receipt_opened: "receipt",
  server_verify: "verify",
  audio_slot: "audio-slot",
  complete: "complete",
};

const STAGE_COPY: Record<DemoStage, string> = {
  ready: "デモを開始すると、タグ読取からレシート確認までを再生します。",
  tap: "タグを読み取る場面を表示しています。",
  receipt: "ローカルAPIから署名付きデモレシートを取得します。実在のSig2レシートではありません。",
  verify: "ローカルAPIに署名検証を要求しています。",
  "audio-slot": "音声APIスロットの設計欄を表示。API鍵も音声データも送信しません。",
  complete: "15秒のデモが完了しました。実NFC・音声API連携は未実装です。",
};

export default function NfcReceiptDemo() {
  const [stage, setStage] = useState<DemoStage>("ready");
  const [readerMode, setReaderMode] = useState<ReaderMode>("nfc");
  const [apiStatus, setApiStatus] = useState<ApiStatus>("idle");
  const [apiError, setApiError] = useState<string | null>(null);
  const [flow, setFlow] = useState<DemoFlow | null>(null);
  const timers = useRef<number[]>([]);
  const runId = useRef(0);

  useEffect(() => {
    const syncReaderMode = () => {
      setReaderMode(readLandSettings().settings.readerMode);
    };
    syncReaderMode();
    window.addEventListener("storage", syncReaderMode);
    window.addEventListener(LAND_SETTINGS_EVENT, syncReaderMode);
    return () => {
      runId.current += 1;
      timers.current.forEach(window.clearTimeout);
      window.removeEventListener("storage", syncReaderMode);
      window.removeEventListener(LAND_SETTINGS_EVENT, syncReaderMode);
    };
  }, []);

  async function requestSignedFlow(currentRun: number) {
    try {
      const response = await fetch("/api/nfc-demo/flow", {
        method: "POST",
        cache: "no-store",
      });
      const body = await response.json() as DemoFlow | { error?: string };
      if (!response.ok) {
        const message = "error" in body && body.error
          ? body.error
          : `Local API returned HTTP ${response.status}.`;
        throw new Error(message);
      }
      if (
        !("demo_only" in body) ||
        body.demo_only !== true ||
        body.signature_algorithm !== "Ed25519" ||
        body.receipt_verified !== true ||
        body.audio_slot_verified !== true
      ) {
        throw new Error("The demo API did not verify both Ed25519 records.");
      }
      if (currentRun !== runId.current) return;
      setFlow(body);
      setApiStatus("verified");
      setApiError(null);
    } catch (error) {
      if (currentRun !== runId.current) return;
      setApiStatus("failed");
      setApiError(error instanceof Error ? error.message : "Local signature verification failed.");
    }
  }

  function playDemo() {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    const currentRun = ++runId.current;
    setFlow(null);
    setApiStatus("idle");
    setApiError(null);
    setStage("tap");

    timers.current = demoTimeline.events.flatMap((event) => {
      const nextStage = EVENT_STAGE[event.type];
      if (!nextStage || event.t_ms === 0) return [];
      return [window.setTimeout(() => {
        setStage(nextStage);
        if (nextStage === "verify") {
          setApiStatus("pending");
          void requestSignedFlow(currentRun);
        }
      }, event.t_ms)];
    });
  }

  const stageIndex = STAGES.indexOf(stage);
  const progress = stage === "ready" ? 0 : Math.min(100, Math.round((stageIndex / 5) * 100));
  const currentStageCopy = stage === "tap"
    ? readerMode === "nfc"
      ? "NFCタップの画面演出です。NDEF読取機器には接続していません。"
      : "RFIDタグ読取の画面演出です。UIDは取得せず、リーダーにも接続していません。"
    : stage === "verify"
    ? apiStatus === "verified"
      ? "ローカルAPIがレシートと音声スロットのEd25519署名を検証しました。"
      : apiStatus === "failed"
        ? `署名検証に失敗しました: ${apiError}`
        : STAGE_COPY.verify
    : stage === "audio-slot"
      ? apiStatus === "verified"
        ? `音声APIスロットを検証済み。外部音声APIは未接続です。`
        : apiStatus === "failed"
          ? "署名スロットは発行されていません。ローカルAPIを確認してください。"
          : STAGE_COPY["audio-slot"]
      : stage === "complete" && apiStatus !== "verified"
        ? `画面デモは完了しましたが、署名検証は未完了です${apiError ? `: ${apiError}` : "。"}`
        : STAGE_COPY[stage];
  const receiptState = apiStatus === "verified"
    ? "ED25519 VERIFIED"
    : apiStatus === "failed"
      ? "API ERROR"
      : apiStatus === "pending"
        ? "VERIFYING"
        : "WAITING";

  return (
    <main className={styles.demo}>
      <header className={styles.topbar}>
        <a className={styles.brand} href="/fairy-console">
          <span className={styles.brandGlyph}>✦</span>
          <span>
            <b>FAIRY CO-DRIVER</b>
            <small>SIG2 / {readerMode.toUpperCase()} RECEIPT STUDY</small>
          </span>
        </a>
        <div className={styles.topbarActions}>
          <a className={styles.landLink} href="/fairy-console/land">
            LAND / COLORS
          </a>
          <span className={styles.duration}>
            {demoTimeline.duration_ms / 1000} SEC · LOCAL SIMULATION
          </span>
        </div>
      </header>

      <section className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>TAG TAP → SIG2 RECEIPT → SERVER CHECK</p>
          <h1>タップから検証へ。フェアリーが案内します。</h1>
          <p className={styles.subheading}>
              {readerMode === "nfc"
                ? "NFC / NDEFの読取イメージを、フェアリーの画面で再現します。"
                : "RFID / UIDの読取イメージを、フェアリーの画面で再現します。"}
              {" "}Landエディターで表示モードを切り替えられます。
          </p>
        </div>
        <span className={styles.simBadge}>SIMULATION ONLY</span>
      </section>

      <div className={styles.content}>
        <section className={styles.fairyPanel} aria-label="Fairy co-driver scene">
          <Image
            src="/fairy-console/cockpit-reference.jpeg"
            alt="車内を背景にしたフェアリー・コドライバーの視覚デモ"
            fill
            priority
            unoptimized
            sizes="(max-width: 760px) 100vw, 42vw"
            className={styles.cockpit}
          />
          <div className={styles.imageShade} />
          <div className={styles.fairyOrbit} aria-hidden="true">
            <span>✦</span>
          </div>
          <div className={styles.fairyCaption}>
            <span className={styles.eyebrow}>PAIRING DRIVER / 01</span>
            <strong>Lenia Fairy</strong>
            <p>
              {readerMode === "nfc"
                ? "「NFCタグに近づけてください。」"
                : "「RFIDタグをリーダーに近づけてください。」"}
            </p>
          </div>
          <div className={styles.phoneScene} data-stage={stage}>
            <div className={styles.phone}>
              <span className={styles.phoneSpeaker} />
              <span className={styles.phoneTitle}>ANDROID</span>
              <span className={styles.phoneScreen}>
                {stage === "ready" || stage === "tap"
                  ? `${readerMode.toUpperCase()} TAG`
                  : "RECEIPT"}
              </span>
              <span className={styles.phoneHome} />
            </div>
            <div
              className={styles.nfcTag}
              aria-label={`${readerMode.toUpperCase()} receipt tag preview`}
            >
              <span className={styles.nfcWaves}><i /><i /><i /></span>
              <b>{readerMode.toUpperCase()}</b>
              <small>{readerMode === "nfc" ? "NDEF" : "UID"}</small>
            </div>
          </div>
          <span className={styles.sceneLabel}>VISUAL MOCK · NO DEVICE CONNECTED</span>
        </section>

        <section className={styles.workflow} aria-labelledby="workflow-title">
          <div className={styles.workflowHead}>
            <div>
              <p className={styles.eyebrow}>RECEIPT FLOW</p>
              <h2 id="workflow-title">{readerMode.toUpperCase()}レシート確認</h2>
            </div>
            <span className={styles.flowCounter}>{stage === "ready" ? "READY" : `${progress}%`}</span>
          </div>

          <div className={styles.progressTrack} aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>

          <ol className={styles.steps} aria-label="デモの工程">
            <li data-active={stage === "tap"} data-done={stageIndex > 1}>
              <span className={styles.stepNumber}>01</span>
              <span>              <b>{readerMode === "nfc" ? "NFCタグをタップ" : "RFIDタグを読取"}</b>
              <small>
                {readerMode === "nfc"
                  ? "NDEF URIの視覚モック"
                  : "UID表示の視覚モック・未接続"}
              </small></span>
              <i aria-hidden="true" />
            </li>
            <li data-active={stage === "receipt"} data-done={stageIndex > 2}>
              <span className={styles.stepNumber}>02</span>
              <span><b>Sig2レシートを開く</b><small>デモ用の固定レシート</small></span>
              <i aria-hidden="true" />
            </li>
            <li data-active={stage === "verify"} data-done={stageIndex > 3}>
              <span className={styles.stepNumber}>03</span>
              <span><b>サーバー検証</b><small>UI上の模擬結果</small></span>
              <i aria-hidden="true" />
            </li>
            <li data-active={stage === "audio-slot"} data-done={stageIndex > 4}>
              <span className={styles.stepNumber}>04</span>
              <span><b>音声APIスロット</b><small>将来用の署名設計欄</small></span>
              <i aria-hidden="true" />
            </li>
          </ol>

          <div className={styles.receiptCard} data-stage={stage}>
            <div className={styles.receiptTop}>
              <span className={styles.eyebrow}>SIG2 · SAMPLE RECEIPT</span>
              <span className={styles.receiptState}>{receiptState}</span>
            </div>
            <div className={styles.receiptId}>
              {flow?.receipt.id ?? "SG2-DEMO-WAITING"}
            </div>
            <div className={styles.receiptMeta}>
              <span>発行時刻 <b>{flow ? new Date(flow.receipt.iat * 1000).toISOString() : "未発行"}</b></span>
              <span>検証先 <b>LOCAL ED25519 API</b></span>
            </div>
          </div>

          <div className={styles.signatureCard}>
            <div>
              <p className={styles.eyebrow}>FUTURE AUDIO API SLOT</p>
              <b>署名方式：{flow?.signature_algorithm ?? "Ed25519（ローカルデモ）"}</b>
              <small>
                {flow
                  ? `${flow.audio_slot.id} · ${flow.audio_slot_signature.slice(0, 18)}…`
                  : "API鍵と音声データは送信しません。"}
              </small>
            </div>
            <div className={styles.shaBadge}>
              <b>SHA-72</b>
              <small>研究ラベルのみ<br />署名には未使用</small>
            </div>
          </div>

          <div className={styles.actionRow}>
            <p role="status" aria-live="polite">{currentStageCopy}</p>
            <button type="button" onClick={playDemo}>
              {stage === "ready" ? "15秒デモを再生" : "もう一度再生"}
            </button>
          </div>
        </section>
      </div>

      <footer className={styles.disclaimer}>
        NFC/RFID機器と実Sig2サーバー、音声APIは未接続。API署名は一時鍵のローカル検証デモです。SHA-72は署名に未使用です。
      </footer>
    </main>
  );
}
