import type { CSSProperties } from "react";
import initialSettingsConfig from "../System Plage/System_Core/.fairy-initial-settings.json";

export const LAND_SETTINGS_KEY = "fairy-land-settings";
export const LAND_SETTINGS_EVENT = "fairy-land-settings-change";
export const THINKING_BASE_DURATION_MS = 2400;

export const FAIRY_THEMES = [
  { id: "ruby", name: "RUBY", label: "赤いフェアリー" },
  { id: "mint", name: "MINT", label: "ミント" },
  { id: "violet", name: "VIOLET", label: "バイオレット" },
  { id: "amber", name: "AMBER", label: "アンバー" },
] as const;

export type FairyTheme = (typeof FAIRY_THEMES)[number]["id"];
export type ReaderMode = "nfc" | "rfid";

export type LandSettings = {
  theme: FairyTheme;
  readerMode: ReaderMode;
  motionRate: number;
};

type ThemeStyle = CSSProperties & {
  "--fairy-accent": string;
  "--fairy-accent-soft": string;
  "--fairy-accent-border": string;
  "--fairy-accent-glow": string;
};

const THEME_STYLES: Record<FairyTheme, ThemeStyle> = {
  ruby: {
    "--fairy-accent": "#ff657b",
    "--fairy-accent-soft": "rgba(255, 74, 103, 0.16)",
    "--fairy-accent-border": "rgba(255, 110, 132, 0.58)",
    "--fairy-accent-glow": "rgba(255, 70, 105, 0.24)",
  },
  mint: {
    "--fairy-accent": "#72f2d0",
    "--fairy-accent-soft": "rgba(77, 212, 178, 0.15)",
    "--fairy-accent-border": "rgba(114, 242, 208, 0.5)",
    "--fairy-accent-glow": "rgba(77, 212, 178, 0.22)",
  },
  violet: {
    "--fairy-accent": "#c5a1ff",
    "--fairy-accent-soft": "rgba(166, 115, 255, 0.16)",
    "--fairy-accent-border": "rgba(197, 161, 255, 0.54)",
    "--fairy-accent-glow": "rgba(166, 115, 255, 0.23)",
  },
  amber: {
    "--fairy-accent": "#f4c56f",
    "--fairy-accent-soft": "rgba(221, 159, 61, 0.16)",
    "--fairy-accent-border": "rgba(244, 197, 111, 0.56)",
    "--fairy-accent-glow": "rgba(221, 159, 61, 0.23)",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFairyTheme(value: unknown): value is FairyTheme {
  return FAIRY_THEMES.some((theme) => theme.id === value);
}

function isReaderMode(value: unknown): value is ReaderMode {
  return value === "nfc" || value === "rfid";
}

function isMotionRate(value: unknown): value is number {
  return typeof value === "number" && value >= 0.6 && value <= 1.6;
}

function getInitialLandSettings(value: unknown): LandSettings {
  if (
    !isRecord(value) ||
    !isFairyTheme(value.theme) ||
    !isReaderMode(value.readerMode) ||
    !isMotionRate(value.motionRate)
  ) {
    throw new Error("System Plage initial Land settings are invalid.");
  }

  return {
    theme: value.theme,
    readerMode: value.readerMode,
    motionRate: value.motionRate,
  };
}

export const DEFAULT_LAND_SETTINGS = getInitialLandSettings(initialSettingsConfig);

export function getThemeStyle(theme: FairyTheme): ThemeStyle {
  return THEME_STYLES[theme];
}

export function readLandSettings(): {
  settings: LandSettings;
  warning: string | null;
} {
  let serialized: string | null;
  try {
    serialized = window.localStorage.getItem(LAND_SETTINGS_KEY);
  } catch {
    return {
      settings: DEFAULT_LAND_SETTINGS,
      warning: "ブラウザー保存領域を読めません。初期設定を表示しています。",
    };
  }

  if (!serialized) return { settings: DEFAULT_LAND_SETTINGS, warning: null };

  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    return {
      settings: DEFAULT_LAND_SETTINGS,
      warning: "保存済み設定を読み取れません。初期設定を表示しています。",
    };
  }

  if (
    !isRecord(value) ||
    !isFairyTheme(value.theme) ||
    !isReaderMode(value.readerMode) ||
    !isMotionRate(value.motionRate)
  ) {
    return {
      settings: DEFAULT_LAND_SETTINGS,
      warning: "保存済み設定の形式が不正です。初期設定を表示しています。",
    };
  }

  return {
    settings: {
      theme: value.theme,
      readerMode: value.readerMode,
      motionRate: value.motionRate,
    },
    warning: null,
  };
}

export function saveLandSettings(settings: LandSettings) {
  window.localStorage.setItem(LAND_SETTINGS_KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event(LAND_SETTINGS_EVENT));
}
