"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import F1DataPanel, { type F1ReplayData, type F1ReplayDriver } from "./F1DataPanel";
import styles from "./f1-field-test.module.css";

type TeamId = "gemGreen" | "chartUi";
type RunState = "ready" | "running" | "finished";
type PointerControl = "left" | "right" | "throttle" | "brake";

type DriverResult = {
  name: string;
  team: TeamId;
  seconds: number;
  points: number;
};

type RaceOutcome = {
  run: number;
  lapSeconds: number;
  score: number;
  offTrackCount: number;
  sectors: (number | null)[];
  drivers: DriverResult[];
  teamPoints: Record<TeamId, number>;
  completedAt: string;
};

type InputState = {
  throttle: boolean;
  brake: boolean;
  steer: number;
};

type Simulation = {
  speedKph: number;
  distanceM: number;
  elapsedSeconds: number;
  lateralM: number;
  lateralVelocity: number;
  offTrack: boolean;
  offTrackCount: number;
  sectorTimes: (number | null)[];
  running: boolean;
};

type Telemetry = Simulation & {
  progress: number;
  controls: InputState;
};

type AiTimes = {
  teammate: number;
  rivalOne: number;
  rivalTwo: number;
};

type RunConfig = {
  run: number;
  team: TeamId;
  aiTimes: AiTimes;
};

const TRACK_LENGTH_M = 1000;
const MAX_SPEED_KPH = 320;
const TRACK_PATH = Array.from({ length: 361 }, (_, index) => {
  const point = trackCenterline(index / 360);
  return `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
}).join(" ") + " Z";
const POINTS_BY_PLACE = [25, 18, 15, 12];
const TEAMS: Record<TeamId, { name: string; color: string; drivers: [string, string] }> = {
  gemGreen: {
    name: "GEM GREEN RACING",
    color: "#52edb7",
    drivers: ["LENIA #07", "GEM #11"],
  },
  chartUi: {
    name: "CHARTUI APEX",
    color: "#63c9f1",
    drivers: ["ORBIT #21", "MILL #24"],
  },
};

function trackCenterline(progress: number) {
  const angle = progress * Math.PI * 2;
  return {
    x: 500 + 355 * Math.cos(angle),
    y: 260 + 165 * Math.sin(angle) + 32 * Math.sin(angle * 3),
  };
}

function trackPosition(progress: number, lateralM: number) {
  const normalized = Math.min(0.999, Math.max(0, progress));
  const angle = normalized * Math.PI * 2;
  const center = trackCenterline(normalized);
  const dx = -355 * Math.sin(angle);
  const dy = 165 * Math.cos(angle) + 96 * Math.cos(angle * 3);
  const length = Math.hypot(dx, dy) || 1;
  return {
    x: center.x - (dy / length) * lateralM * 1.5,
    y: center.y + (dx / length) * lateralM * 1.5,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

function createSimulation(): Simulation {
  return {
    speedKph: 0,
    distanceM: 0,
    elapsedSeconds: 0,
    lateralM: 0,
    lateralVelocity: 0,
    offTrack: false,
    offTrackCount: 0,
    sectorTimes: [null, null, null],
    running: false,
  };
}

function formatTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "--:--.---";
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${remaining.toFixed(3).padStart(6, "0")}`;
}

function createAiTimes(run: number): AiTimes {
  return {
    teammate: 16.4 + ((run * 3) % 4) * 0.42,
    rivalOne: 15.8 + ((run * 5) % 5) * 0.36,
    rivalTwo: 17.1 + ((run * 7) % 4) * 0.31,
  };
}

function createOutcome(
  config: RunConfig,
  lapSeconds: number,
  offTrackCount: number,
  sectors: (number | null)[],
): RaceOutcome {
  const rivalTeam: TeamId = config.team === "gemGreen" ? "chartUi" : "gemGreen";
  const ownDrivers = TEAMS[config.team].drivers;
  const rivalDrivers = TEAMS[rivalTeam].drivers;
  const drivers = [
    { name: ownDrivers[0], team: config.team, seconds: lapSeconds, points: 0 },
    { name: ownDrivers[1], team: config.team, seconds: config.aiTimes.teammate, points: 0 },
    { name: rivalDrivers[0], team: rivalTeam, seconds: config.aiTimes.rivalOne, points: 0 },
    { name: rivalDrivers[1], team: rivalTeam, seconds: config.aiTimes.rivalTwo, points: 0 },
  ]
    .sort((left, right) => left.seconds - right.seconds)
    .map((driver, index) => ({
      ...driver,
      points: POINTS_BY_PLACE[index] ?? 0,
    }));

  const teamPoints: Record<TeamId, number> = { gemGreen: 0, chartUi: 0 };
  for (const driver of drivers) teamPoints[driver.team] += driver.points;

  const fastestAi = Math.min(
    config.aiTimes.teammate,
    config.aiTimes.rivalOne,
    config.aiTimes.rivalTwo,
  );
  const consistencyPenalty =
    sectors.filter((sector) => sector === null).length * 0.025 +
    Math.max(0, lapSeconds - fastestAi) * 0.014;
  const score = Math.max(
    0.05,
    Math.min(0.999, 0.97 - offTrackCount * 0.09 - consistencyPenalty),
  );

  return {
    run: config.run,
    lapSeconds,
    score,
    offTrackCount,
    sectors,
    drivers,
    teamPoints,
    completedAt: new Date().toISOString(),
  };
}

function getReplayLapState(
  driver: F1ReplayDriver,
  timeOrigin: string,
  elapsedSeconds: number,
) {
  const origin = Date.parse(timeOrigin);
  let state = { progress: 0, lapNumber: 0 };

  for (const lap of driver.lapRecords) {
    const start = (Date.parse(lap.dateStart) - origin) / 1000;
    if (lap.duration === null || lap.duration <= 0 || !Number.isFinite(start)) continue;
    if (elapsedSeconds < start) break;

    const fraction = Math.min(1, Math.max(0, (elapsedSeconds - start) / lap.duration));
    state = {
      progress: lap.lapNumber - 1 + fraction,
      lapNumber: lap.lapNumber,
    };
    if (fraction < 1) break;
  }

  return state;
}

function getReplayTeamColor(value: string): string {
  return /^[\da-f]{6}$/i.test(value) ? `#${value}` : "#65efbb";
}

function initialTelemetry(): Telemetry {
  return {
    ...createSimulation(),
    progress: 0,
    controls: { throttle: false, brake: false, steer: 0 },
  };
}

export default function F1FieldTest() {
  const simulationRef = useRef(createSimulation());
  const controlsRef = useRef<InputState>({ throttle: false, brake: false, steer: 0 });
  const keysRef = useRef(new Set<string>());
  const pointerControlsRef = useRef(new Set<PointerControl>());
  const runConfigRef = useRef<RunConfig | null>(null);
  const runNumberRef = useRef(0);
  const [selectedTeam, setSelectedTeam] = useState<TeamId>("gemGreen");
  const [runState, setRunState] = useState<RunState>("ready");
  const [runNumber, setRunNumber] = useState(0);
  const [telemetry, setTelemetry] = useState<Telemetry>(initialTelemetry);
  const [outcome, setOutcome] = useState<RaceOutcome | null>(null);
  const [constructorPoints, setConstructorPoints] = useState<Record<TeamId, number>>({
    gemGreen: 0,
    chartUi: 0,
  });
  const [raceReplay, setRaceReplay] = useState<F1ReplayData | null>(null);
  const [displayMode, setDisplayMode] = useState<"handling" | "replay">("handling");
  const [replaySeconds, setReplaySeconds] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replayRate, setReplayRate] = useState(1);
  const replayTimeRef = useRef(0);

  const syncInputs = useCallback(() => {
    const keys = keysRef.current;
    const pointers = pointerControlsRef.current;
    const left =
      keys.has("a") || keys.has("arrowleft") || pointers.has("left");
    const right =
      keys.has("d") || keys.has("arrowright") || pointers.has("right");
    const nextControls: InputState = {
      throttle: keys.has("w") || keys.has("arrowup") || pointers.has("throttle"),
      brake:
        keys.has("s") ||
        keys.has("arrowdown") ||
        keys.has(" ") ||
        pointers.has("brake"),
      steer: left === right ? 0 : left ? -1 : 1,
    };
    controlsRef.current = nextControls;
    setTelemetry((current) => ({ ...current, controls: nextControls }));
  }, []);

  useEffect(() => {
    const controlKeys = new Set(["w", "a", "s", "d", "arrowup", "arrowleft", "arrowdown", "arrowright", " "]);
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!controlKeys.has(key)) return;
      if (event.target instanceof HTMLElement) {
        if (event.target.closest("input, textarea, select, [contenteditable='true']")) return;
        if (key === " " && event.target.closest("button, a")) return;
      }
      event.preventDefault();
      keysRef.current.add(key);
      syncInputs();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!controlKeys.has(key)) return;
      if (event.target instanceof HTMLElement) {
        if (event.target.closest("input, textarea, select, [contenteditable='true']")) return;
        if (key === " " && event.target.closest("button, a")) return;
      }
      event.preventDefault();
      keysRef.current.delete(key);
      syncInputs();
    };
    const clearInputs = () => {
      keysRef.current.clear();
      pointerControlsRef.current.clear();
      syncInputs();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearInputs);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearInputs);
    };
  }, [syncInputs]);

  useEffect(() => {
    let frameId = 0;
    let lastFrame = performance.now();
    let uiClock = 0;

    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      uiClock += dt;
      const simulation = simulationRef.current;
      const input = controlsRef.current;
      let completed: RaceOutcome | null = null;

      if (simulation.running) {
        const previousDistance = simulation.distanceM;
        simulation.speedKph = Math.max(
          0,
          Math.min(
            MAX_SPEED_KPH,
            simulation.speedKph +
              (input.throttle ? 58 : 0) * dt -
              (input.brake ? 118 : 0) * dt -
              0.32 * dt -
              (simulation.offTrack ? 52 : 0) * dt,
          ),
        );
        simulation.elapsedSeconds += dt;

        const steerAcceleration = input.steer * (simulation.speedKph / MAX_SPEED_KPH) * 15;
        simulation.lateralVelocity =
          (simulation.lateralVelocity + steerAcceleration * dt) * Math.max(0, 1 - 1.65 * dt);
        simulation.lateralM = Math.max(
          -25,
          Math.min(25, simulation.lateralM + simulation.lateralVelocity * dt),
        );

        const wasOffTrack = simulation.offTrack;
        simulation.offTrack = Math.abs(simulation.lateralM) > 18;
        if (simulation.offTrack && !wasOffTrack) simulation.offTrackCount += 1;

        const distanceScale = simulation.offTrack ? 0.7 : 1;
        simulation.distanceM += (simulation.speedKph / 3.6) * dt * distanceScale;

        for (let sector = 1; sector <= 2; sector += 1) {
          const checkpoint = (TRACK_LENGTH_M * sector) / 3;
          if (previousDistance < checkpoint && simulation.distanceM >= checkpoint) {
            const priorSectors = simulation.sectorTimes
              .slice(0, sector - 1)
              .reduce<number>((total, split) => total + (split ?? 0), 0);
            simulation.sectorTimes[sector - 1] = simulation.elapsedSeconds - priorSectors;
          }
        }

        if (simulation.distanceM >= TRACK_LENGTH_M) {
          simulation.distanceM = TRACK_LENGTH_M;
          simulation.sectorTimes[2] =
            simulation.elapsedSeconds -
            simulation.sectorTimes.slice(0, 2).reduce<number>(
              (total, split) => total + (split ?? 0),
              0,
            );
          simulation.running = false;
          const config = runConfigRef.current;
          if (config) {
            completed = createOutcome(
              config,
              simulation.elapsedSeconds,
              simulation.offTrackCount,
              [...simulation.sectorTimes],
            );
          }
        }
      }

      if (uiClock >= 0.1 || completed) {
        uiClock = 0;
        setTelemetry({
          ...simulation,
          progress: Math.min(1, simulation.distanceM / TRACK_LENGTH_M),
          controls: { ...controlsRef.current },
        });
      }

      if (completed) {
        setOutcome(completed);
        setRunState("finished");
        setConstructorPoints((current) => ({
          gemGreen: current.gemGreen + completed.teamPoints.gemGreen,
          chartUi: current.chartUi + completed.teamPoints.chartUi,
        }));
        keysRef.current.clear();
        pointerControlsRef.current.clear();
        controlsRef.current = { throttle: false, brake: false, steer: 0 };
      }

      frameId = window.requestAnimationFrame(animate);
    };

    frameId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    if (!replayPlaying || !raceReplay) return;
    let lastFrame = performance.now();
    let frameId = 0;

    const advance = (now: number) => {
      const elapsed = Math.max(0, (now - lastFrame) / 1000) * replayRate;
      lastFrame = now;
      const next = Math.min(raceReplay.durationSeconds, replayTimeRef.current + elapsed);
      replayTimeRef.current = next;
      setReplaySeconds(next);
      if (next >= raceReplay.durationSeconds) {
        setReplayPlaying(false);
        return;
      }
      frameId = window.requestAnimationFrame(advance);
    };

    frameId = window.requestAnimationFrame(advance);
    return () => window.cancelAnimationFrame(frameId);
  }, [raceReplay, replayPlaying, replayRate]);

  const handleReplayReady = useCallback((replay: F1ReplayData | null) => {
    setRaceReplay(replay);
    setReplayPlaying(false);
    setDisplayMode("handling");
    replayTimeRef.current = 0;
    setReplaySeconds(0);
  }, []);

  function startRetest() {
    if (runState === "running") return;
    const nextRun = runNumberRef.current + 1;
    runNumberRef.current = nextRun;
    setRunNumber(nextRun);
    setOutcome(null);
    simulationRef.current = { ...createSimulation(), running: true };
    runConfigRef.current = {
      run: nextRun,
      team: selectedTeam,
      aiTimes: createAiTimes(nextRun),
    };
    controlsRef.current = { throttle: false, brake: false, steer: 0 };
    keysRef.current.clear();
    pointerControlsRef.current.clear();
    setTelemetry(initialTelemetry());
    setRunState("running");
  }

  function seekReplay(nextSeconds: number) {
    if (!raceReplay) return;
    const next = Math.max(0, Math.min(raceReplay.durationSeconds, nextSeconds));
    replayTimeRef.current = next;
    setReplaySeconds(next);
  }

  function toggleReplay() {
    if (!raceReplay) return;
    if (replayPlaying) {
      setReplayPlaying(false);
      return;
    }
    if (replaySeconds >= raceReplay.durationSeconds) seekReplay(0);
    setReplayPlaying(true);
  }

  function resetChampionship() {
    if (runState === "running") return;
    setConstructorPoints({ gemGreen: 0, chartUi: 0 });
    setOutcome(null);
    setRunNumber(0);
    runNumberRef.current = 0;
    setRunState("ready");
    simulationRef.current = createSimulation();
    setTelemetry(initialTelemetry());
  }

  function chooseTeam(team: TeamId) {
    if (runState === "running") return;
    setSelectedTeam(team);
  }

  function setPointerControl(control: PointerControl, pressed: boolean) {
    if (pressed) pointerControlsRef.current.add(control);
    else pointerControlsRef.current.delete(control);
    syncInputs();
  }

  const team = TEAMS[selectedTeam];
  const carPosition = trackPosition(telemetry.progress, telemetry.lateralM);
  const steerAngle = telemetry.controls.steer * 112;
  const progressPercent = Math.round(telemetry.progress * 100);
  const replayProgressPercent = raceReplay
    ? Math.round((replaySeconds / raceReplay.durationSeconds) * 100)
    : 0;
  const replayDriversState = raceReplay?.drivers.map((driver) => ({
    driver,
    lapState: getReplayLapState(driver, raceReplay.timeOrigin, replaySeconds),
  })) ?? [];
  const opponentTeam: TeamId = selectedTeam === "gemGreen" ? "chartUi" : "gemGreen";
  const isTied = constructorPoints.gemGreen === constructorPoints.chartUi;
  const leaderTeam: TeamId | null = isTied
    ? null
    : constructorPoints.gemGreen > constructorPoints.chartUi
      ? "gemGreen"
      : "chartUi";

  return (
    <main className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true" />
      <header className={styles.topbar}>
        <a className={styles.brand} href="/fairy-console/flightdeck">
          <span className={styles.brandMark}>F1</span>
          <span>
            <b>FIELD TEST // DUAL CONSTRUCTOR</b>
            <small>OPENF1 DATA · LOCAL HANDLING SIMULATOR</small>
          </span>
        </a>
        <span className={styles.demoBadge}><i /> ARCHIVE + LIVE API READY</span>
        <a className={styles.backLink} href="/fairy-console/flightdeck">← Flightdeck</a>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroImage} aria-hidden="true" />
        <div className={styles.heroContent}>
          <p>COASTAL FIELD / 1.0 KM TEST LAP / RUN {String(runNumber).padStart(2, "0")}</p>
          <h1>F1 Dual Constructor Champ</h1>
          <span>Steer the test car, record a lap, and compare both drivers&apos; constructor points.</span>
        </div>
        <div className={styles.heroCoordinates}>
          <span>FIELD COORDINATION</span>
          <b>SECTOR 01 · 02 · 03</b>
          <small>SIM DATA / NO GPS</small>
        </div>
      </section>

      <F1DataPanel onReplayReady={handleReplayReady} />

      <div className={styles.dashboard}>
        <section className={styles.cockpitPanel} aria-label="Car handling simulator">
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.kicker}>COCKPIT / DRIVER INPUT</span>
              <h2>Handling retest</h2>
            </div>
            <span className={displayMode === "replay" ? styles.dataLiveBadge : runState === "running" ? styles.runningBadge : styles.readyBadge}>
              {displayMode === "replay"
                ? replayPlaying ? "ARCHIVE · PLAYING" : "ARCHIVE · PAUSED"
                : runState === "running" ? "LIVE · SIMULATING" : runState === "finished" ? "LAP COMPLETE" : "READY"}
            </span>
          </div>

          <div className={styles.retestModeSwitch} aria-label="Handling retest display mode">
            <button
              type="button"
              className={displayMode === "handling" ? styles.retestModeActive : styles.retestModeButton}
              aria-pressed={displayMode === "handling"}
              onClick={() => {
                setReplayPlaying(false);
                setDisplayMode("handling");
              }}
            >
              HANDLING TEST
            </button>
            <button
              type="button"
              className={displayMode === "replay" ? styles.retestModeActive : styles.retestModeButton}
              aria-pressed={displayMode === "replay"}
              disabled={!raceReplay || runState === "running"}
              onClick={() => setDisplayMode("replay")}
            >
              HISTORICAL REPLAY
            </button>
          </div>

          <div className={styles.cockpitScene}>
            <Image
              src="/fairy-console/f1/cockpit-reference.png"
              alt="Fairy co-driver in a concept-car cockpit, supplied as a visual reference"
              fill
              sizes="(max-width: 760px) 100vw, 65vw"
              className={styles.cockpitImage}
            />
            <div className={styles.sceneScrim} />
            <svg
              className={styles.trackSvg}
              viewBox="0 0 1000 520"
              role="img"
              aria-label={displayMode === "replay"
                ? "Historical lap timestamps shown on a schematic, not geographic, circuit"
                : "Live position on a synthetic 1 kilometre test circuit"}
            >
              <path d={TRACK_PATH} className={styles.trackOuter} />
              <path d={TRACK_PATH} className={styles.trackSurface} />
              <path d={TRACK_PATH} className={styles.trackCenter} />
              {[0, 1, 2].map((sector) => {
                const point = trackCenterline(sector / 3);
                return <circle key={sector} cx={point.x} cy={point.y} r="7" className={styles.sectorDot} />;
              })}
              {displayMode === "replay" && raceReplay
                ? replayDriversState.map(({ driver, lapState }, index) => {
                    const position = trackPosition(lapState.progress % 1, index === 0 ? -9 : 9);
                    const color = getReplayTeamColor(driver.teamColor);
                    return (
                      <g
                        key={driver.driverNumber}
                        transform={`translate(${position.x} ${position.y}) rotate(${position.angle})`}
                      >
                        <rect x="-20" y="-13" width="40" height="26" rx="8" fill={color} className={styles.carBody} />
                        <path d="M-5 -10 L7 -8 L13 0 L7 8 L-5 10 Z" fill="#091318" />
                        <rect x="-14" y="-16" width="11" height="5" rx="2" className={styles.tire} />
                        <rect x="7" y="-16" width="11" height="5" rx="2" className={styles.tire} />
                        <rect x="-14" y="11" width="11" height="5" rx="2" className={styles.tire} />
                        <rect x="7" y="11" width="11" height="5" rx="2" className={styles.tire} />
                        <path d="M17 -13 L23 -16 L23 16 L17 13" fill={color} />
                        <text x="0" y="-19" className={styles.replayCarLabel}>{driver.acronym}</text>
                      </g>
                    );
                  })
                : (
                    <g transform={`translate(${carPosition.x} ${carPosition.y}) rotate(${carPosition.angle + steerAngle * 0.08})`}>
                      <rect x="-20" y="-13" width="40" height="26" rx="8" fill={team.color} className={styles.carBody} />
                      <path d="M-5 -10 L7 -8 L13 0 L7 8 L-5 10 Z" fill="#091318" />
                      <rect x="-14" y="-16" width="11" height="5" rx="2" className={styles.tire} />
                      <rect x="7" y="-16" width="11" height="5" rx="2" className={styles.tire} />
                      <rect x="-14" y="11" width="11" height="5" rx="2" className={styles.tire} />
                      <rect x="7" y="11" width="11" height="5" rx="2" className={styles.tire} />
                      <path d="M17 -13 L23 -16 L23 16 L17 13" fill={team.color} />
                    </g>
                  )}
            </svg>
            <div className={styles.sceneTopline}>
              <span><i className={styles.liveDot} /> {displayMode === "replay" ? "HISTORICAL TIMING / SCHEMATIC" : "TEST CIRCUIT / SYNTHETIC"}</span>
              <span>PROGRESS <b>{displayMode === "replay" ? replayProgressPercent : progressPercent}%</b></span>
            </div>
            <div className={styles.sceneTelemetry}>
              {displayMode === "replay" && raceReplay ? (
                <>
                  <div><small>RACE CLOCK</small><b>{formatTime(replaySeconds)}</b></div>
                  <div><small>PLAYBACK</small><b>{replayRate}×</b></div>
                  <div><small>SESSION</small><b>{raceReplay.session.circuit}</b></div>
                </>
              ) : (
                <>
                  <div><small>SPEED</small><b>{Math.round(telemetry.speedKph)}<i>km/h</i></b></div>
                  <div><small>GEAR</small><b>{Math.min(8, 1 + Math.floor(telemetry.speedKph / 42))}</b></div>
                  <div><small>LAP TIMER</small><b>{formatTime(telemetry.elapsedSeconds || null)}</b></div>
                </>
              )}
            </div>
            {displayMode === "handling" && telemetry.offTrack && <span className={styles.offTrackFlag}>OFF TRACK · GRIP REDUCED</span>}
          </div>

          <div className={styles.telemetryStrip}>
            {displayMode === "replay" && raceReplay
              ? (
                  <>
                    {replayDriversState.map(({ driver, lapState }) => (
                      <div key={driver.driverNumber}>
                        <span>FINISH P{driver.position} · {driver.acronym}</span>
                        <b>LAP {String(lapState.lapNumber).padStart(2, "0")} / {driver.lapRecords.length}</b>
                      </div>
                    ))}
                    <div><span>REPLAY TIME</span><b>{formatTime(replaySeconds)}</b></div>
                    <div><span>TIME SOURCE</span><b>OPENF1 LAP DATA</b></div>
                  </>
                )
              : (
                  <>
                    <div><span>SECTOR 01</span><b>{formatTime(telemetry.sectorTimes[0])}</b></div>
                    <div><span>SECTOR 02</span><b>{formatTime(telemetry.sectorTimes[1])}</b></div>
                    <div><span>SECTOR 03</span><b>{formatTime(telemetry.sectorTimes[2])}</b></div>
                    <div><span>OFF-TRACK</span><b>{telemetry.offTrackCount}</b></div>
                  </>
                )}
          </div>

          {displayMode === "replay" && raceReplay ? (
            <div className={styles.replayControls}>
              <div className={styles.replayLegend}>
                {raceReplay.drivers.map((driver) => {
                  const color = getReplayTeamColor(driver.teamColor);
                  return (
                    <span key={driver.driverNumber} style={{ borderColor: color }}>
                      <i style={{ backgroundColor: color }} />
                      P{driver.position} · {driver.acronym} · {driver.team}
                    </span>
                  );
                })}
              </div>
              <div className={styles.replayTransport}>
                <button type="button" onClick={() => seekReplay(replaySeconds - 10)}>−10 SEC</button>
                <button type="button" className={styles.replayPlayButton} onClick={toggleReplay}>
                  {replayPlaying ? "PAUSE" : replaySeconds >= raceReplay.durationSeconds ? "REPLAY" : "PLAY"}
                </button>
                <button type="button" onClick={() => seekReplay(replaySeconds + 10)}>+10 SEC</button>
                <label>
                  <span>PLAYBACK SPEED</span>
                  <select
                    value={replayRate}
                    onChange={(event) => setReplayRate(Number(event.target.value))}
                    aria-label="Historical replay speed"
                  >
                    <option value={1}>1×</option>
                    <option value={4}>4×</option>
                    <option value={16}>16×</option>
                    <option value={60}>60×</option>
                  </select>
                </label>
              </div>
              <div className={styles.replayTimeline}>
                <span>{formatTime(replaySeconds)}</span>
                <input
                  type="range"
                  min={0}
                  max={raceReplay.durationSeconds}
                  step={0.1}
                  value={replaySeconds}
                  onChange={(event) => seekReplay(Number(event.target.value))}
                  aria-label="Historical replay timeline"
                />
                <span>{formatTime(raceReplay.durationSeconds)}</span>
              </div>
              <p className={styles.replayDisclaimer}>
                Official OpenF1 lap timestamps drive playback. Car positions are mapped to this schematic track; GPS trajectories are not included.
                <a href={raceReplay.sourceUrl} target="_blank" rel="noreferrer">OPENF1 SOURCE ↗</a>
              </p>
            </div>
          ) : (
          <div className={styles.driverControls}>
            <div className={styles.wheelControl}>
              <div className={styles.steeringWheel} style={{ transform: `rotate(${steerAngle}deg)` }} aria-label={`Steering input ${telemetry.controls.steer}`}>
                <span /><i /><b />
              </div>
              <small>STEERING / A · D</small>
              <div className={styles.steerButtons}>
                <button
                  type="button"
                  aria-label="Steer left"
                  aria-pressed={telemetry.controls.steer < 0}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setPointerControl("left", true);
                  }}
                  onPointerUp={() => setPointerControl("left", false)}
                  onPointerCancel={() => setPointerControl("left", false)}
                >◀</button>
                <button
                  type="button"
                  aria-label="Steer right"
                  aria-pressed={telemetry.controls.steer > 0}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setPointerControl("right", true);
                  }}
                  onPointerUp={() => setPointerControl("right", false)}
                  onPointerCancel={() => setPointerControl("right", false)}
                >▶</button>
              </div>
            </div>
            <div className={styles.pedals}>
              <button
                type="button"
                className={styles.throttleButton}
                aria-label="Hold throttle"
                aria-pressed={telemetry.controls.throttle}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setPointerControl("throttle", true);
                }}
                onPointerUp={() => setPointerControl("throttle", false)}
                onPointerCancel={() => setPointerControl("throttle", false)}
              >
                <b>THROTTLE</b><span>W / ↑</span>
              </button>
              <button
                type="button"
                className={styles.brakeButton}
                aria-label="Hold brake"
                aria-pressed={telemetry.controls.brake}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setPointerControl("brake", true);
                }}
                onPointerUp={() => setPointerControl("brake", false)}
                onPointerCancel={() => setPointerControl("brake", false)}
              >
                <b>BRAKE</b><span>S / ↓</span>
              </button>
            </div>
            <div className={styles.runControls}>
              <p>Hold throttle to build speed. Use steering to stay inside the circuit; braking cuts speed quickly.</p>
              <button
                type="button"
                className={styles.startButton}
                onClick={startRetest}
                disabled={runState === "running"}
              >
                {runState === "running" ? "LAP IN PROGRESS…" : runState === "finished" ? "RETEST LAP ↻" : "START RETEST →"}
              </button>
            </div>
          </div>
          )}
          <p className={styles.inputHint}>
            {displayMode === "replay"
              ? `ARCHIVE REPLAY · ${raceReplay?.session.circuit ?? "NO SESSION"} · SELECT A RACE PAIR ABOVE TO LOAD`
              : "KEYBOARD: W / ↑ throttle · S / ↓ brake · A / D steer · touch controls also supported"}
          </p>
        </section>

        <aside className={styles.scoreColumn} aria-label="Constructor and field score panels">
          <section className={styles.scorePanel}>
            <div className={styles.panelHeader}>
              <div><span className={styles.kicker}>HDNA BROWSER / FIELD SCORE</span><h2>Lap quality</h2></div>
              <span className={styles.scoreMode}>SIM</span>
            </div>
            <div className={styles.networkScore}>
              <svg viewBox="0 0 240 200" role="img" aria-label="Synthetic twelve-node lap quality network">
                <circle cx="120" cy="99" r="67" className={styles.networkOrbit} />
                <circle cx="120" cy="99" r="40" className={styles.networkOrbitInner} />
                {Array.from({ length: 12 }, (_, index) => {
                  const angle = (index / 12) * Math.PI * 2 - Math.PI / 2;
                  const x = 120 + 67 * Math.cos(angle);
                  const y = 99 + 67 * Math.sin(angle);
                  const nextAngle = ((index + 1) / 12) * Math.PI * 2 - Math.PI / 2;
                  const nextX = 120 + 67 * Math.cos(nextAngle);
                  const nextY = 99 + 67 * Math.sin(nextAngle);
                  const active = outcome !== null && index < Math.round(outcome.score * 12);
                  return (
                    <g key={index}>
                      <line x1={x} y1={y} x2={nextX} y2={nextY} className={styles.networkLink} />
                      {index % 3 === 0 && <line x1="120" y1="99" x2={x} y2={y} className={styles.networkSpoke} />}
                      <circle cx={x} cy={y} r={active ? 5 : 3.5} className={active ? styles.networkNodeActive : styles.networkNode} />
                    </g>
                  );
                })}
                <text x="120" y="91" className={styles.networkCaption}>FIELD SCORE</text>
                <text x="120" y="113" className={styles.networkValue}>{outcome ? outcome.score.toFixed(3) : "— — —"}</text>
              </svg>
              <div className={styles.networkStats}>
                <span>NODE COUNT <b>12</b></span>
                <span>OFF-TRACK <b>{outcome?.offTrackCount ?? telemetry.offTrackCount}</b></span>
              </div>
            </div>
            <p className={styles.panelDisclaimer}>Calculated from this local lap only; not QPU or official telemetry.</p>
          </section>

          <section className={styles.scorePanel}>
            <div className={styles.panelHeader}>
              <div><span className={styles.kicker}>MILLWATCH / PIT WALL</span><h2>Field coordination</h2></div>
              <span className={styles.scoreMode}>{runState === "running" ? "LIVE" : "READY"}</span>
            </div>
            <div className={styles.millWatch}>
              <svg viewBox="0 0 220 160" role="img" aria-label="Twelve-slot pit wall indicator">
                <circle cx="110" cy="75" r="55" className={styles.millOrbit} />
                {Array.from({ length: 12 }, (_, index) => {
                  const angle = (index / 12) * Math.PI * 2 - Math.PI / 2;
                  const x = 110 + 55 * Math.cos(angle);
                  const y = 75 + 55 * Math.sin(angle);
                  const activated =
                    (index % 3 === 0 && telemetry.controls.throttle) ||
                    (index % 3 === 1 && telemetry.controls.steer !== 0) ||
                    (index % 3 === 2 && telemetry.controls.brake);
                  return <circle key={index} cx={x} cy={y} r="10" className={activated ? styles.gearActive : styles.gearIdle} />;
                })}
                <circle cx="110" cy="75" r="31" className={styles.millCore} />
                <text x="110" y="71" className={styles.millGear}>GEAR</text>
                <text x="110" y="89" className={styles.millGearValue}>{Math.min(8, 1 + Math.floor(telemetry.speedKph / 42))}</text>
              </svg>
              <div className={styles.activeSlots}>
                <span>ACTIVE INPUTS</span>
                <b>{[
                  telemetry.controls.throttle ? "THR" : null,
                  telemetry.controls.steer < 0 ? "LEFT" : telemetry.controls.steer > 0 ? "RIGHT" : null,
                  telemetry.controls.brake ? "BRK" : null,
                ].filter(Boolean).join(" / ") || "NONE"}</b>
              </div>
            </div>
            <div className={styles.fieldRows}>
              <div><span>TRACK MARSHAL</span><b>{telemetry.offTrack ? "YELLOW FLAG" : "GREEN FLAG"}</b></div>
              <div><span>PIT WALL</span><b>{runState === "running" ? "LAP MONITORING" : "AWAITING START"}</b></div>
            </div>
          </section>

          <section className={styles.scorePanel}>
            <div className={styles.panelHeader}>
              <div><span className={styles.kicker}>CONSTRUCTOR STANDINGS</span><h2>Dual team points</h2></div>
              <span className={styles.panelIndex}>RUN {String(runNumber).padStart(2, "0")}</span>
            </div>
            <div className={styles.constructorRows}>
              {(Object.keys(TEAMS) as TeamId[])
                .sort((left, right) => constructorPoints[right] - constructorPoints[left])
                .map((teamId, index) => (
                  <div className={teamId === leaderTeam ? styles.constructorLeader : styles.constructorRow} key={teamId}>
                    <span className={styles.constructorRank}>{String(index + 1).padStart(2, "0")}</span>
                    <span className={styles.teamSwatch} style={{ background: TEAMS[teamId].color }} />
                    <span className={styles.constructorInfo}><b>{TEAMS[teamId].name}</b><small>{TEAMS[teamId].drivers.join(" · ")}</small></span>
                    <strong>{constructorPoints[teamId]}</strong>
                  </div>
                ))}
            </div>
            <div className={styles.teamPicker}>
              <span>PLAYER CAR</span>
              <div>
                {(Object.keys(TEAMS) as TeamId[]).map((teamId) => (
                  <button
                    type="button"
                    key={teamId}
                    className={selectedTeam === teamId ? styles.teamChoiceActive : styles.teamChoice}
                    onClick={() => chooseTeam(teamId)}
                    disabled={runState === "running"}
                  >
                    {TEAMS[teamId].name}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.resultTable}>
              <div className={styles.resultHeader}><span>POS / DRIVER</span><span>LAP</span><span>PTS</span></div>
              {outcome ? outcome.drivers.map((driver, index) => (
                <div className={styles.resultRow} key={`${driver.name}-${driver.team}`}>
                  <span><i>{index + 1}</i><b>{driver.name}</b></span>
                  <time>{formatTime(driver.seconds)}</time>
                  <strong>{driver.points}</strong>
                </div>
              )) : (
                <p className={styles.resultPlaceholder}>Complete one lap to score both constructors.</p>
              )}
            </div>
            <div className={styles.scoreFooter}>
              <span>TEAMMATE: {TEAMS[selectedTeam].drivers[1]}</span>
              <span>RIVAL: {TEAMS[opponentTeam].name}</span>
            </div>
            <button type="button" className={styles.resetButton} onClick={resetChampionship} disabled={runState === "running"}>
              RESET CHAMPIONSHIP
            </button>
          </section>
        </aside>
      </div>

      <footer className={styles.footer}>
        <span>{displayMode === "replay" ? "OPENF1 HISTORICAL REPLAY · SCHEMATIC TRACK · NO GPS" : "LOCAL SIMULATION · FICTIONAL TEAMS · NO VEHICLE OUTPUT"}</span>
        <span>{outcome ? `LAST LAP ${formatTime(outcome.lapSeconds)} · ${new Date(outcome.completedAt).toLocaleTimeString()}` : "NO COMPLETED LAPS"}</span>
      </footer>
    </main>
  );
}
