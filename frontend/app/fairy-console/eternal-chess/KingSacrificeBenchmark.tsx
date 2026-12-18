"use client";

import { useEffect, useState } from "react";
import styles from "./king-benchmark.module.css";

type Square = { row: number; column: number };
type AgentResult = {
  name: string;
  policy: string;
  path: Square[];
  elapsedMs: number;
};

const KING_START: Square = { row: 7, column: 0 };
const ROOK_SQUARE: Square = { row: 5, column: 2 };
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const MAX_PLIES = 8;

function sameSquare(left: Square, right: Square) {
  return left.row === right.row && left.column === right.column;
}

function squareName(square: Square) {
  return `${FILES[square.column]}${8 - square.row}`;
}

function isRookThreatened(square: Square) {
  return (
    !sameSquare(square, ROOK_SQUARE) &&
    (square.row === ROOK_SQUARE.row || square.column === ROOK_SQUARE.column)
  );
}

function kingMoves(square: Square): Square[] {
  const moves: Square[] = [];
  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
      if (rowOffset === 0 && columnOffset === 0) continue;
      const next = {
        row: square.row + rowOffset,
        column: square.column + columnOffset,
      };
      if (
        next.row >= 0 &&
        next.row < 8 &&
        next.column >= 0 &&
        next.column < 8 &&
        !sameSquare(next, ROOK_SQUARE)
      ) {
        moves.push(next);
      }
    }
  }
  return moves;
}

function threatenedSquares(): Square[] {
  return Array.from({ length: 64 }, (_, index) => ({
    row: Math.floor(index / 8),
    column: index % 8,
  })).filter(isRookThreatened);
}

function distanceToThreat(square: Square, threats: Square[]) {
  return Math.min(
    ...threats.map(
      (target) =>
        Math.abs(target.row - square.row) +
        Math.abs(target.column - square.column),
    ),
  );
}

function findOptimalPath(): Square[] {
  const queue: Array<{ square: Square; path: Square[] }> = [
    { square: KING_START, path: [KING_START] },
  ];
  const visited = new Set([squareName(KING_START)]);

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    for (const next of kingMoves(current.square)) {
      const path = [...current.path, next];
      if (isRookThreatened(next)) return path;

      const key = squareName(next);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ square: next, path });
    }
  }
  return [];
}

type Policy = "greedy" | "safety" | "one-ply" | "seeded";

function runPolicy(policy: Policy, threats: Square[]): Square[] {
  let position = KING_START;
  let seed = 41;
  const path = [KING_START];
  const visited = new Set([squareName(KING_START)]);

  for (let ply = 0; ply < MAX_PLIES; ply += 1) {
    const legalMoves = kingMoves(position);
    const safeMoves = legalMoves.filter((move) => !isRookThreatened(move));
    if (safeMoves.length === 0) return path;

    let next: Square | undefined;
    if (policy === "greedy") {
      next = [...legalMoves].sort(
        (left, right) =>
          distanceToThreat(left, threats) - distanceToThreat(right, threats),
      )[0];
    } else if (policy === "safety") {
      const unvisited = safeMoves.filter((move) => !visited.has(squareName(move)));
      const candidates = unvisited.length > 0 ? unvisited : safeMoves;
      next = [...candidates].sort(
        (left, right) =>
          distanceToThreat(right, threats) - distanceToThreat(left, threats),
      )[0];
    } else if (policy === "one-ply") {
      next = [...legalMoves].sort((left, right) => {
        const leftScore = isRookThreatened(left)
          ? Number.MAX_SAFE_INTEGER
          : kingMoves(left).filter(isRookThreatened).length;
        const rightScore = isRookThreatened(right)
          ? Number.MAX_SAFE_INTEGER
          : kingMoves(right).filter(isRookThreatened).length;
        return rightScore - leftScore;
      })[0];
    } else {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      next = legalMoves[seed % legalMoves.length];
    }

    if (!next) return path;
    path.push(next);
    if (isRookThreatened(next)) return path;
    position = next;
    visited.add(squareName(position));
  }
  return path;
}

function runBenchmark(): { optimal: AgentResult; opponents: AgentResult[] } {
  const threats = threatenedSquares();
  const started = performance.now();
  const optimalPath = findOptimalPath();
  const optimal: AgentResult = {
    name: "FAIRY / EXACT BFS",
    policy: "Shortest safe king route",
    path: optimalPath,
    elapsedMs: performance.now() - started,
  };
  const opponentConfigs: Array<{ name: string; policy: string; id: Policy }> = [
    { name: "MUSE", policy: "Greedy target-distance proxy", id: "greedy" },
    { name: "GEMINI", policy: "Safety-first proxy", id: "safety" },
    { name: "NVIDIA", policy: "One-ply threat-count proxy", id: "one-ply" },
    { name: "GROK", policy: "Seeded legal-move proxy", id: "seeded" },
  ];

  const opponents = opponentConfigs.map((config) => {
    const agentStarted = performance.now();
    const path = runPolicy(config.id, threats);
    return {
      name: config.name,
      policy: config.policy,
      path,
      elapsedMs: performance.now() - agentStarted,
    };
  });
  return { optimal, opponents };
}

function resultLabel(path: Square[]) {
  return isRookThreatened(path[path.length - 1])
    ? `${path.length - 1} PLIES`
    : `NO SACRIFICE / ${MAX_PLIES}-PLY LIMIT`;
}

export default function KingSacrificeBenchmark() {
  const [results, setResults] = useState<ReturnType<typeof runBenchmark> | null>(null);
  const [runNumber, setRunNumber] = useState(0);

  useEffect(() => {
    setResults(runBenchmark());
    setRunNumber(1);
  }, []);

  const pathSquares = new Set(
    results?.optimal.path.map(squareName) ?? [],
  );

  function runAgain() {
    setResults(runBenchmark());
    setRunNumber((current) => current + 1);
  }

  return (
    <section className={styles.benchmark} aria-labelledby="king-benchmark-title">
      <div className={styles.heading}>
        <div>
          <span className={styles.kicker}>KING-SACRIFICE / MICRO-BENCHMARK</span>
          <h2 id="king-benchmark-title">Fairy solves the local puzzle</h2>
        </div>
        <button type="button" onClick={runAgain}>
          RUN {String(runNumber).padStart(2, "0")}
        </button>
      </div>
      <p className={styles.rules}>
        Giveaway-style study only: an 8×8 king may enter a rook-attacked square.
        No check, castling, other pieces, or external models. The goal is the
        shortest safe path to a square where the stationary rook could capture
        the king next turn.
      </p>

      <div className={styles.study}>
        <div className={styles.studyBoard} aria-hidden="true">
          {Array.from({ length: 64 }, (_, index) => {
            const square = { row: Math.floor(index / 8), column: index % 8 };
            const name = squareName(square);
            const classes = [
              styles.studySquare,
              (square.row + square.column) % 2 === 0
                ? styles.studyLight
                : styles.studyDark,
              isRookThreatened(square) ? styles.threatSquare : "",
              pathSquares.has(name) ? styles.optimalPath : "",
            ].filter(Boolean).join(" ");

            return (
              <span className={classes} key={name}>
                {sameSquare(square, KING_START) && "♔"}
                {sameSquare(square, ROOK_SQUARE) && "♜"}
              </span>
            );
          })}
        </div>
        <div className={styles.solution}>
          <span className={styles.kicker}>OPTIMAL ROUTE / SHORTEST PATH</span>
          <b>
            {results?.optimal.path.map(squareName).join(" → ") ?? "SEARCHING…"}
          </b>
          <span>
            {results ? resultLabel(results.optimal.path) : "Local search"}
            {" · "}
            {results ? `${results.optimal.elapsedMs.toFixed(3)} ms` : "—"}
          </span>
        </div>
      </div>

      <div className={styles.agentList} aria-live="polite">
        <div className={styles.agentHeader}>
          <span>LOCAL PLAYER PROXY</span>
          <span>RESULT</span>
        </div>
        {results?.opponents.map((agent) => (
          <div className={styles.agentRow} key={agent.name}>
            <div>
              <b>{agent.name}</b>
              <small>{agent.policy}</small>
            </div>
            <span>
              {resultLabel(agent.path)}
              <small>{agent.elapsedMs.toFixed(3)} ms</small>
            </span>
          </div>
        ))}
      </div>
      <p className={styles.disclaimer}>
        MUSE / Gemini / NVIDIA / Grok are labels for local heuristic stand-ins,
        not live provider runs or Elo claims. The BFS result is optimal only for
        this stated micro-rule puzzle.
      </p>
    </section>
  );
}
