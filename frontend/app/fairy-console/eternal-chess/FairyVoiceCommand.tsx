"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./voice-command.module.css";

type WeatherReport = {
  source: string;
  location: {
    name: string;
    country: string;
    timezone: string;
  };
  current: {
    observedAt: string;
    temperatureC: number;
    feelsLikeC: number;
    humidityPercent: number;
    precipitationMm: number;
    windKph: number;
    description: string;
  };
  today: {
    highC: number;
    lowC: number;
    precipitationChancePercent: number;
  };
};

type RecognitionAlternativeLike = { transcript: string };
type RecognitionResultLike = ArrayLike<RecognitionAlternativeLike>;
type RecognitionEventLike = Event & {
  results: ArrayLike<RecognitionResultLike>;
};
type RecognitionErrorLike = Event & { error: string };

interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type BrowserSpeechWindow = Window & {
  SpeechRecognition?: new () => BrowserRecognition;
  webkitSpeechRecognition?: new () => BrowserRecognition;
};

type Props = {
  onPause: () => void;
  onResume: () => void;
  onNextMove: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isWeatherReport(value: unknown): value is WeatherReport {
  if (
    !isRecord(value) ||
    !isRecord(value.location) ||
    !isRecord(value.current) ||
    !isRecord(value.today)
  ) {
    return false;
  }
  return (
    typeof value.source === "string" &&
    typeof value.location.name === "string" &&
    typeof value.location.country === "string" &&
    typeof value.location.timezone === "string" &&
    typeof value.current.observedAt === "string" &&
    typeof value.current.temperatureC === "number" &&
    typeof value.current.feelsLikeC === "number" &&
    typeof value.current.humidityPercent === "number" &&
    typeof value.current.precipitationMm === "number" &&
    typeof value.current.windKph === "number" &&
    typeof value.current.description === "string" &&
    typeof value.today.highC === "number" &&
    typeof value.today.lowC === "number" &&
    typeof value.today.precipitationChancePercent === "number"
  );
}

function commandError(value: unknown): string | null {
  return isRecord(value) && typeof value.error === "string" ? value.error : null;
}

function weatherCity(command: string): string {
  const city = command
    .replace(/weather(?:\s+(?:news|report|forecast))?/gi, " ")
    .replace(/天気予報|天気|ウェザー/gi, " ")
    .replace(/\b(?:in|for|at|please|the|what|is)\b/gi, " ")
    .replace(/[,.!?。！？]/g, " ")
    .trim();
  return city || "Tokyo";
}

function weatherSpeech(report: WeatherReport): string {
  const country = report.location.country ? `、${report.location.country}` : "";
  return (
    `${report.location.name}${country}の天気です。現在は${report.current.description}、` +
    `${report.current.temperatureC}度、体感${report.current.feelsLikeC}度。` +
    `本日の予想最高気温は${report.today.highC}度、最低気温は${report.today.lowC}度、` +
    `降水確率は最大${report.today.precipitationChancePercent}パーセントです。` +
    `風速は時速${report.current.windKph}キロです。`
  );
}

export default function FairyVoiceCommand({
  onPause,
  onResume,
  onNextMove,
}: Props) {
  const [command, setCommand] = useState("");
  const [message, setMessage] = useState("天気 / pause / resume / next move を入力できます。");
  const [report, setReport] = useState<WeatherReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<BrowserRecognition | null>(null);

  useEffect(() => {
    const speechWindow = window as BrowserSpeechWindow;
    setRecognitionSupported(
      Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition),
    );
    setSpeechSupported(
      typeof window.speechSynthesis !== "undefined" &&
        typeof window.SpeechSynthesisUtterance !== "undefined",
    );
    return () => {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  function speak(text: string) {
    if (!speechSupported) {
      setMessage("このブラウザーでは音声読み上げを利用できません。");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ja-JP";
    window.speechSynthesis.speak(utterance);
  }

  async function runCommand(rawCommand: string, fromVoice = false) {
    const value = rawCommand.trim();
    if (!value) {
      setMessage("コマンドを入力してください。");
      return;
    }

    if (/weather|天気|ウェザー/i.test(value)) {
      const city = weatherCity(value);
      setBusy(true);
      setReport(null);
      setMessage(`${city}の天気を取得しています…`);
      try {
        const response = await fetch(
          `/api/fairy/weather-report?city=${encodeURIComponent(city)}`,
        );
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(commandError(payload) ?? `Weather request failed (${response.status}).`);
        }
        if (!isWeatherReport(payload)) {
          throw new Error("Weather API returned an invalid report.");
        }

        setReport(payload);
        const summary = weatherSpeech(payload);
        setMessage(`${summary}（${payload.source} / ${payload.current.observedAt}）`);
        if (fromVoice) speak(summary);
      } catch (error) {
        setMessage(
          error instanceof Error
            ? `天気レポートを取得できませんでした: ${error.message}`
            : "天気レポートを取得できませんでした。",
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (/\b(pause|stop)\b|一時停止|止めて/i.test(value)) {
      onPause();
      setMessage("チェスを一時停止しました。");
      return;
    }
    if (/\b(resume|continue)\b|再開/i.test(value)) {
      onResume();
      setMessage("低速チェスを再開しました。");
      return;
    }
    if (/\b(next|step|move)\b|次の手|一手進/i.test(value)) {
      onNextMove();
      setMessage("ローカルチェスを一手進めました。");
      return;
    }
    if (/\b(speak|read|say)\b|読み上げ/i.test(value) && report) {
      speak(weatherSpeech(report));
      setMessage("天気レポートを読み上げています。");
      return;
    }

    setMessage("コマンド: weather news [city] / pause / resume / next move / speak report");
  }

  function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runCommand(command);
  }

  function toggleListening() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const speechWindow = window as BrowserSpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setMessage("音声認識に未対応です。テキストコマンドをご利用ください。");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "ja-JP";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (!transcript) {
        setMessage("音声を認識できませんでした。もう一度お試しください。");
        return;
      }
      setCommand(transcript);
      void runCommand(transcript, true);
    };
    recognition.onerror = (event) => {
      setMessage(`音声認識エラー: ${event.error}`);
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
      setMessage("Listening… 音声認識はこのボタンを押した時だけ有効です。");
    } catch (error) {
      recognitionRef.current = null;
      setListening(false);
      setMessage(
        error instanceof Error
          ? `マイクを開始できませんでした: ${error.message}`
          : "マイクを開始できませんでした。",
      );
    }
  }

  return (
    <section className={styles.voicePanel} aria-labelledby="voice-engine-title">
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>FAIRY / VOICE COMMAND ENGINE</span>
          <h2 id="voice-engine-title">Weather news & chess commands</h2>
        </div>
        <span className={busy ? styles.loadingBadge : styles.readyBadge}>
          {busy ? "FETCHING" : "READY"}
        </span>
      </div>
      <form className={styles.commandForm} onSubmit={submitCommand}>
        <label className={styles.srOnly} htmlFor="fairy-voice-command">
          Voice command or weather city
        </label>
        <input
          id="fairy-voice-command"
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder="weather news Tokyo / 天気 東京"
          maxLength={120}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !command.trim()}>
          RUN
        </button>
      </form>
      <div className={styles.voiceButtons}>
        <button
          type="button"
          className={listening ? styles.listeningButton : styles.voiceButton}
          onClick={toggleListening}
          disabled={!recognitionSupported || busy}
          aria-pressed={listening}
        >
          {listening ? "STOP MIC" : "🎙 VOICE COMMAND"}
        </button>
        <button
          type="button"
          className={styles.voiceButton}
          onClick={() => report && speak(weatherSpeech(report))}
          disabled={!report || !speechSupported}
        >
          READ WEATHER
        </button>
      </div>
      <p className={styles.permissionNote}>
        {recognitionSupported
          ? "マイクはボタン操作時のみ使用します。音声認識はブラウザーの提供元で処理される場合があります。"
          : "このブラウザーは音声認識に未対応です。テキストコマンドは利用できます。"}
      </p>
      <p className={styles.commandMessage} role="status" aria-live="polite">
        {message}
      </p>
      {report && (
        <div className={styles.weatherReport} aria-label="Weather report">
          <div className={styles.weatherTopline}>
            <b>{report.location.name}{report.location.country && ` · ${report.location.country}`}</b>
            <span>{report.current.description}</span>
          </div>
          <div className={styles.weatherMetrics}>
            <span>CURRENT <b>{report.current.temperatureC}°C</b></span>
            <span>FEELS <b>{report.current.feelsLikeC}°C</b></span>
            <span>HIGH / LOW <b>{report.today.highC}° / {report.today.lowC}°</b></span>
            <span>RAIN CHANCE <b>{report.today.precipitationChancePercent}%</b></span>
            <span>WIND <b>{report.current.windKph} km/h</b></span>
            <span>HUMIDITY <b>{report.current.humidityPercent}%</b></span>
          </div>
          <small>
            {report.source} · {report.location.timezone} · {report.current.observedAt}
          </small>
        </div>
      )}
    </section>
  );
}
