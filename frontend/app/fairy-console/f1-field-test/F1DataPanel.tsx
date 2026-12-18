"use client";

import { useCallback, useEffect, useState } from "react";
import bundledArchive from "@/data/f1/2026-abu-dhabi-results.json";
import styles from "./f1-field-test.module.css";

type F1Session = {
  sessionKey: number;
  year: number;
  sessionName: string;
  sessionType: string;
  circuit: string;
  country: string;
  location: string;
  dateStart: string;
  dateEnd: string;
  isCancelled?: boolean;
};

type ArchiveResult = {
  position: number;
  driverNumber: number;
  name: string;
  acronym: string;
  team: string;
  teamColor: string;
  laps: number;
  duration: number | null;
  gapToLeader: number | string | null;
  points: number;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
};

type ArchiveData = {
  schemaVersion: string;
  source: string;
  sourceUrl: string;
  session: F1Session;
  results: ArchiveResult[];
};

export type F1ReplayLap = {
  lapNumber: number;
  dateStart: string;
  duration: number | null;
};

export type F1ReplayDriver = ArchiveResult & {
  lapRecords: F1ReplayLap[];
};

export type F1ReplayData = {
  session: F1Session;
  sourceUrl: string;
  timeOrigin: string;
  durationSeconds: number;
  drivers: [F1ReplayDriver, F1ReplayDriver];
};

type ReplayResponse = {
  sourceUrl: string;
  sessionKey: number;
  drivers: Array<{
    driverNumber: number;
    laps: F1ReplayLap[];
  }>;
};

type SessionsData = {
  sessions: F1Session[];
  error?: string;
};

type LiveStanding = {
  position: number;
  driverNumber: number;
  name: string;
  acronym: string;
  team: string;
  teamColor: string;
  gapToLeader: number | string | null;
  interval: number | string | null;
  updatedAt: string;
};

type LiveData = {
  status: "live" | "offline" | "auth_required";
  checkedAt: string;
  session?: F1Session;
  standings: LiveStanding[];
  message: string;
  error?: string;
};

const bundledData = bundledArchive as ArchiveData;
const CURRENT_YEAR = new Date().getUTCFullYear();
const MIN_YEAR = 2023;

async function requestJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || `F1 data request failed (${response.status}).`);
  }
  return payload;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "DATE UNAVAILABLE"
    : `${date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC`;
}

function formatGap(value: number | string | null): string {
  if (typeof value === "number") return value === 0 ? "LEADER" : `+${value.toFixed(3)}s`;
  return value || "—";
}

function formatRaceTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${remaining.toFixed(3).padStart(6, "0")}`
    : `${minutes}:${remaining.toFixed(3).padStart(6, "0")}`;
}

function statusLabel(result: ArchiveResult): string {
  if (result.dsq) return "DSQ";
  if (result.dns) return "DNS";
  if (result.dnf) return "DNF";
  return result.position > 0 ? `P${result.position}` : "—";
}

function teamColor(value: string): string {
  return /^[\da-f]{6}$/i.test(value) ? `#${value}` : "#65efbb";
}

export default function F1DataPanel({
  onReplayReady,
}: {
  onReplayReady: (replay: F1ReplayData | null) => void;
}) {
  const [year, setYear] = useState(bundledData.session.year);
  const [sessions, setSessions] = useState<F1Session[]>([]);
  const [selectedSessionKey, setSelectedSessionKey] = useState(
    bundledData.session.sessionKey,
  );
  const [archive, setArchive] = useState<ArchiveData | null>(bundledData);
  const [archiveSource, setArchiveSource] = useState<"api" | "bundle">("bundle");
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const [sessionsError, setSessionsError] = useState("");
  const [live, setLive] = useState<LiveData | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");
  const [replayPairMode, setReplayPairMode] = useState<"top-two" | "constructor">("top-two");
  const [replayTeam, setReplayTeam] = useState("");
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayError, setReplayError] = useState("");

  const loadArchive = useCallback(async (sessionKey: number) => {
    setSelectedSessionKey(sessionKey);
    setArchiveLoading(true);
    setArchiveError("");
    setReplayError("");
    onReplayReady(null);
    try {
      const data = await requestJson<ArchiveData>(
        `/api/f1?mode=archive&sessionKey=${sessionKey}`,
      );
      setArchive(data);
      setArchiveSource("api");
    } catch (error) {
      setArchive(null);
      setArchiveSource("api");
      setArchiveError(
        error instanceof Error ? error.message : "The archive request failed.",
      );
    } finally {
      setArchiveLoading(false);
    }
  }, [onReplayReady]);

  const loadLive = useCallback(async () => {
    setLiveLoading(true);
    setLiveError("");
    try {
      setLive(await requestJson<LiveData>("/api/f1?mode=live"));
    } catch (error) {
      setLiveError(error instanceof Error ? error.message : "The live status request failed.");
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initializeArchive() {
      try {
        const data = await requestJson<SessionsData>(
          `/api/f1?mode=sessions&year=${bundledData.session.year}`,
        );
        if (!active) return;
        setSessions(data.sessions);
        const matchingSession = data.sessions.find(
          (session) => session.sessionKey === bundledData.session.sessionKey,
        );
        const initialSession =
          matchingSession ?? data.sessions[data.sessions.length - 1];
        if (initialSession) {
          setSelectedSessionKey(initialSession.sessionKey);
          if (initialSession.sessionKey !== bundledData.session.sessionKey) {
            await loadArchive(initialSession.sessionKey);
          }
        }
      } catch (error) {
        if (active) {
          setSessionsError(
            error instanceof Error ? error.message : "The session list request failed.",
          );
        }
      }
    }

    void initializeArchive();
    return () => {
      active = false;
    };
  }, [loadArchive]);

  useEffect(() => {
    void loadLive();
    const timer = window.setInterval(() => void loadLive(), 60_000);
    return () => window.clearInterval(timer);
  }, [loadLive]);

  async function changeYear(nextYear: number) {
    setYear(nextYear);
    setSessions([]);
    setSessionsError("");
    setArchive(null);
    setArchiveError("");
    setArchiveLoading(true);
    try {
      const data = await requestJson<SessionsData>(
        `/api/f1?mode=sessions&year=${nextYear}`,
      );
      setSessions(data.sessions);
      const lastRace = data.sessions[data.sessions.length - 1];
      if (!lastRace) {
        setSelectedSessionKey(0);
        setArchiveError(`No race sessions were returned for ${nextYear}.`);
        return;
      }
      await loadArchive(lastRace.sessionKey);
    } catch (error) {
      setArchiveError(
        error instanceof Error ? error.message : "The session list request failed.",
      );
    } finally {
      setArchiveLoading(false);
    }
  }

  function showBundledDataset() {
    onReplayReady(null);
    setYear(bundledData.session.year);
    setSelectedSessionKey(bundledData.session.sessionKey);
    setArchive(bundledData);
    setArchiveSource("bundle");
    setArchiveError("");
    setReplayError("");
  }

  function downloadDataset() {
    if (!archive) return;
    const objectUrl = URL.createObjectURL(
      new Blob([JSON.stringify(archive, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `sig2-f1-${archive.session.year}-${archive.session.sessionKey}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  const yearOptions = Array.from(
    { length: Math.max(0, CURRENT_YEAR - MIN_YEAR + 1) },
    (_, index) => CURRENT_YEAR - index,
  );
  const replayTeams = [...new Set(archive?.results.map((result) => result.team) ?? [])];
  const activeReplayTeam = replayTeams.includes(replayTeam)
    ? replayTeam
    : replayTeams[0] ?? "";
  const replayPair = replayPairMode === "top-two"
    ? [
        archive?.results.find((result) => result.position === 1),
        archive?.results.find((result) => result.position === 2),
      ].filter((result): result is ArchiveResult => result !== undefined)
    : (archive?.results ?? [])
        .filter((result) => result.team === activeReplayTeam && result.position > 0)
        .sort((left, right) => left.position - right.position)
        .slice(0, 2);

  async function loadReplay() {
    if (!archive || replayPair.length !== 2) return;
    setReplayLoading(true);
    setReplayError("");
    try {
      const driverNumbers = replayPair.map((result) => result.driverNumber);
      const params = new URLSearchParams({
        mode: "replay",
        sessionKey: String(archive.session.sessionKey),
        drivers: driverNumbers.join(","),
      });
      const response = await requestJson<ReplayResponse>(`/api/f1?${params.toString()}`);
      const replayDrivers: [F1ReplayDriver, F1ReplayDriver] = [
        { ...replayPair[0], lapRecords: response.drivers.find((row) => row.driverNumber === driverNumbers[0])?.laps ?? [] },
        { ...replayPair[1], lapRecords: response.drivers.find((row) => row.driverNumber === driverNumbers[1])?.laps ?? [] },
      ];
      const timedLaps = replayDrivers.flatMap((driver) =>
        driver.lapRecords
          .filter((lap) => lap.duration !== null && lap.duration > 0)
          .map((lap) => ({
            start: Date.parse(lap.dateStart),
            end: Date.parse(lap.dateStart) + (lap.duration ?? 0) * 1000,
          }))
          .filter((lap) => Number.isFinite(lap.start) && Number.isFinite(lap.end)),
      );
      if (timedLaps.length === 0 || replayDrivers.some((driver) => driver.lapRecords.length === 0)) {
        throw new Error("OpenF1 has no usable lap timing for both selected drivers.");
      }

      const start = Math.min(...timedLaps.map((lap) => lap.start));
      const end = Math.max(...timedLaps.map((lap) => lap.end));
      onReplayReady({
        session: archive.session,
        sourceUrl: response.sourceUrl,
        timeOrigin: new Date(start).toISOString(),
        durationSeconds: (end - start) / 1000,
        drivers: replayDrivers,
      });
    } catch (error) {
      setReplayError(
        error instanceof Error ? error.message : "The historical lap replay request failed.",
      );
    } finally {
      setReplayLoading(false);
    }
  }

  return (
    <section className={styles.dataSection} aria-label="F1 historical and live data">
      <div className={styles.dataIntro}>
        <div>
          <span className={styles.kicker}>OFFICIAL SESSION DATA / PROVIDER CONNECTOR</span>
          <h2>F1 archive + live timing</h2>
        </div>
        <span className={styles.dataCoverage}>OPENF1 · 2023—PRESENT</span>
      </div>

      <div className={styles.dataGrid}>
        <section className={styles.dataPanel} aria-label="F1 live timing">
          <div className={styles.dataPanelHeader}>
            <div>
              <span className={styles.kicker}>LIVE FEED / 60 SECOND REFRESH</span>
              <h3>Current session</h3>
            </div>
            <span className={live?.status === "live" ? styles.dataLiveBadge : styles.dataStatusBadge}>
              {liveLoading && !live
                ? "CONNECTING"
                : live?.status === "live"
                  ? "LIVE"
                  : live?.status === "auth_required"
                    ? "TOKEN REQUIRED"
                    : liveError
                      ? "API ERROR"
                      : "NO ACTIVE SESSION"}
            </span>
          </div>

          {live?.session && (
            <div className={styles.liveSession}>
              <b>{live.session.circuit} · {live.session.country}</b>
              <span>{formatDate(live.session.dateStart)}</span>
            </div>
          )}

          {liveError ? (
            <p className={styles.dataError} role="alert">{liveError}</p>
          ) : live?.message ? (
            <p className={styles.dataMessage}>{live.message}</p>
          ) : (
            <p className={styles.dataMessage}>
              Waiting for the OpenF1 session status response.
            </p>
          )}

          {live?.status === "live" && live.standings.length > 0 && (
            <div className={styles.dataTableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr><th>POS</th><th>DRIVER / TEAM</th><th>GAP TO LEADER</th><th>INTERVAL</th></tr>
                </thead>
                <tbody>
                  {live.standings.map((standing) => (
                    <tr key={standing.driverNumber}>
                      <td>{String(standing.position).padStart(2, "0")}</td>
                      <td>
                        <span className={styles.driverCell}>
                          <i style={{ backgroundColor: teamColor(standing.teamColor) }} />
                          <b>{standing.acronym}</b>
                          <small>{standing.team}</small>
                        </span>
                      </td>
                      <td>{formatGap(standing.gapToLeader)}</td>
                      <td>{formatGap(standing.interval)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className={styles.dataPanelFooter}>
            <span>{live?.checkedAt ? `CHECKED ${formatDate(live.checkedAt)}` : "LIVE STATUS UNKNOWN"}</span>
            <button type="button" className={styles.dataRefresh} onClick={() => void loadLive()} disabled={liveLoading}>
              {liveLoading ? "CHECKING…" : "REFRESH"}
            </button>
          </div>
        </section>

        <section className={styles.dataPanel} aria-label="Historical F1 race results">
          <div className={styles.dataPanelHeader}>
            <div>
              <span className={styles.kicker}>HISTORICAL CLASSIFICATION / JSON DATASET</span>
              <h3>{archive?.session.circuit ?? "Race archive"}</h3>
            </div>
            <span className={archiveSource === "api" ? styles.dataLiveBadge : styles.dataStatusBadge}>
              {archiveSource === "api" ? "OPENF1 API" : "BUNDLED DATA"}
            </span>
          </div>

          <div className={styles.archiveControls}>
            <label>
              <span>SEASON</span>
              <select
                value={year}
                onChange={(event) => void changeYear(Number(event.target.value))}
                aria-label="F1 season"
              >
                {yearOptions.map((option) => <option value={option} key={option}>{option}</option>)}
              </select>
            </label>
            <label>
              <span>RACE / SESSION KEY</span>
              <select
                value={selectedSessionKey || ""}
                onChange={(event) => void loadArchive(Number(event.target.value))}
                aria-label="F1 race session"
                disabled={sessions.length === 0}
              >
                {sessions.map((session) => (
                  <option value={session.sessionKey} key={session.sessionKey}>
                    {session.dateStart.slice(0, 10)} · {session.circuit} / {session.country}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {sessionsError && <p className={styles.dataError} role="alert">{sessionsError}</p>}
          {archiveError && <p className={styles.dataError} role="alert">{archiveError}</p>}
          {archiveLoading && <p className={styles.dataMessage}>Loading actual session classification…</p>}

          {archive && (
            <>
              <div className={styles.archiveMeta}>
                <span>{archive.session.sessionName} · {archive.session.location}, {archive.session.country}</span>
                <time dateTime={archive.session.dateStart}>{formatDate(archive.session.dateStart)}</time>
              </div>
              <div className={styles.dataTableWrap}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr><th>POS</th><th>DRIVER / TEAM</th><th>GAP / TIME</th><th>LAPS · PTS</th></tr>
                  </thead>
                  <tbody>
                    {archive.results.map((result) => (
                      <tr key={result.driverNumber}>
                        <td>{statusLabel(result)}</td>
                        <td>
                          <span className={styles.driverCell}>
                            <i style={{ backgroundColor: teamColor(result.teamColor) }} />
                            <b>{result.acronym}</b>
                            <small>{result.team}</small>
                          </span>
                        </td>
                        <td>{result.gapToLeader === 0 && result.duration !== null
                          ? formatRaceTime(result.duration)
                          : formatGap(result.gapToLeader)}</td>
                        <td>{result.laps} · {result.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={styles.replaySetup}>
                <div className={styles.replaySetupHeader}>
                  <span className={styles.kicker}>HANDLING RETEST / TIMING REPLAY</span>
                  <small>OPENF1 LAP TIMESTAMPS</small>
                </div>
                <div className={styles.replaySetupControls}>
                  <label>
                    <span>REPLAY PAIR</span>
                    <select
                      value={replayPairMode}
                      onChange={(event) => setReplayPairMode(
                        event.target.value === "constructor" ? "constructor" : "top-two",
                      )}
                      aria-label="Historical replay pair"
                    >
                      <option value="top-two">P1 + P2</option>
                      <option value="constructor">Constructor pair</option>
                    </select>
                  </label>
                  {replayPairMode === "constructor" && (
                    <label>
                      <span>CONSTRUCTOR</span>
                      <select
                        value={activeReplayTeam}
                        onChange={(event) => setReplayTeam(event.target.value)}
                        aria-label="Historical replay constructor"
                        disabled={replayTeams.length === 0}
                      >
                        {replayTeams.map((team) => <option value={team} key={team}>{team}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <p className={styles.replayPairPreview}>
                  {replayPair.length === 2
                    ? replayPair.map((driver) => `P${driver.position} ${driver.acronym} · ${driver.team}`).join("  /  ")
                    : "This classification does not contain two selectable drivers for the chosen pair."}
                </p>
                {replayError && <p className={styles.dataError} role="alert">{replayError}</p>}
                <button
                  type="button"
                  className={styles.replayLoadButton}
                  onClick={() => void loadReplay()}
                  disabled={!archive || replayPair.length !== 2 || replayLoading}
                >
                  {replayLoading ? "LOADING LAP TIMESTAMPS…" : "LOAD PAIR INTO HANDLING RETEST →"}
                </button>
              </div>
              {archive.results.length === 0 && (
                <p className={styles.dataMessage}>No official classification has been published for this session.</p>
              )}
              <div className={styles.dataPanelFooter}>
                <a href={archive.sourceUrl} target="_blank" rel="noreferrer">SOURCE / OPENF1 ↗</a>
                <span className={styles.archiveActions}>
                  <button
                    type="button"
                    className={styles.dataRefresh}
                    onClick={() => void loadArchive(selectedSessionKey)}
                    disabled={archiveLoading || selectedSessionKey <= 0}
                  >
                    {archiveLoading ? "LOADING…" : "REFRESH API"}
                  </button>
                  <button type="button" className={styles.dataRefresh} onClick={downloadDataset}>
                    DOWNLOAD JSON
                  </button>
                </span>
              </div>
            </>
          )}

          {!archive && !archiveLoading && !archiveError && (
            <p className={styles.dataMessage}>Select a completed race to load its classification.</p>
          )}
          <button type="button" className={styles.bundleButton} onClick={showBundledDataset}>
            LOAD BUNDLED DATASET · 2026 ABU DHABI
          </button>
        </section>
      </div>

      <p className={styles.dataDisclaimer}>
        Historical results and lap times use OpenF1; replay maps drivers to a schematic track, not GPS. Live telemetry requires a paid subscription and server-only OPENF1_API_KEY; vehicle control is not enabled.
      </p>
    </section>
  );
}
