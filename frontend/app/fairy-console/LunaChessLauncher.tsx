"use client";

import { useState } from "react";
import styles from "./console.module.css";

type Props = {
  compact?: boolean;
};

const CHESS_ROUTE = "/fairy-console/eternal-chess";

export default function LunaChessLauncher({ compact = false }: Props) {
  const [popupBlocked, setPopupBlocked] = useState(false);

  function openChessWindow() {
    const popup = window.open(
      CHESS_ROUTE,
      "fairy-luna-eternal-chess",
      "popup=yes,width=1120,height=820,resizable=yes,scrollbars=yes",
    );

    if (!popup) {
      setPopupBlocked(true);
      return;
    }

    popup.opener = null;
    popup.blur();
    window.focus();
  }

  return (
    <span className={styles.chessLauncher}>
      <button
        type="button"
        className={compact ? styles.chessLaunchCompact : styles.chessLaunch}
        onClick={openChessWindow}
        aria-label="Open the Fairy and LUNA slow chess screensaver in a separate window"
      >
        {compact ? (
          <>
            <span aria-hidden="true">♘</span>
            <small>LUNA</small>
          </>
        ) : (
          <>
            ♘ FAIRY × LUNA <span aria-hidden="true">↗</span>
          </>
        )}
      </button>
      {popupBlocked && (
        <span className={styles.popupFallback} role="status">
          Popup blocked.{" "}
          <a href={CHESS_ROUTE} target="_blank" rel="noopener noreferrer">
            Open in a tab
          </a>
        </span>
      )}
    </span>
  );
}
