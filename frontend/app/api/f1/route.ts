import { NextResponse } from "next/server";

const OPENF1_API = "https://api.openf1.org/v1";
const MIN_YEAR = 2023;

type JsonRecord = Record<string, unknown>;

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
  isCancelled: boolean;
};

class OpenF1Error extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asNullableNumberOrString(value: unknown): number | string | null {
  if (typeof value === "string") return value;
  return asNumber(value);
}

function parseRecords(value: unknown, endpoint: string): JsonRecord[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`OpenF1 returned an invalid ${endpoint} response.`);
  }
  return value;
}

function parseSession(value: JsonRecord): F1Session | null {
  const sessionKey = asNumber(value.session_key);
  const year = asNumber(value.year);
  if (sessionKey === null || year === null) return null;

  return {
    sessionKey,
    year,
    sessionName: asString(value.session_name),
    sessionType: asString(value.session_type),
    circuit: asString(value.circuit_short_name),
    country: asString(value.country_name),
    location: asString(value.location),
    dateStart: asString(value.date_start),
    dateEnd: asString(value.date_end),
    isCancelled: value.is_cancelled === true,
  };
}

function getOpenF1Headers(includeLiveToken: boolean): HeadersInit {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = includeLiveToken ? process.env.OPENF1_API_KEY : undefined;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchOpenF1(
  path: string,
  includeLiveToken = false,
  revalidateSeconds?: number,
): Promise<unknown> {
  const init: RequestInit & { next?: { revalidate: number } } = {
    headers: getOpenF1Headers(includeLiveToken),
  };
  if (revalidateSeconds) init.next = { revalidate: revalidateSeconds };
  else {
    init.cache = "no-store";
    init.signal = AbortSignal.timeout(10_000);
  }

  const response = await fetch(`${OPENF1_API}${path}`, init);

  if (!response.ok) {
    throw new OpenF1Error(`OpenF1 API returned HTTP ${response.status}.`, response.status);
  }

  return response.json();
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The F1 data provider request failed.";
}

function errorResponse(error: unknown) {
  const status = error instanceof OpenF1Error && error.status === 404 ? 404 : 502;
  return NextResponse.json({ error: getErrorMessage(error) }, { status });
}

async function getSessions(year: number) {
  const rows = parseRecords(
    await fetchOpenF1(`/sessions?year=${year}&session_name=Race`, false, 3600),
    "sessions",
  );
  const sessions = rows
    .map(parseSession)
    .filter((session): session is F1Session => session !== null)
    .sort((left, right) => left.dateStart.localeCompare(right.dateStart));

  return NextResponse.json({
    source: "OpenF1 API",
    sourceUrl: `https://api.openf1.org/v1/sessions?year=${year}&session_name=Race`,
    sessions,
  });
}

async function getArchive(sessionKey: number) {
  const [sessionRows, resultValue, driverValue] = await Promise.all([
    fetchOpenF1(`/sessions?session_key=${sessionKey}`, false, 86_400),
    fetchOpenF1(`/session_result?session_key=${sessionKey}`, false, 86_400),
    fetchOpenF1(`/drivers?session_key=${sessionKey}`, false, 86_400),
  ]);
  const sessionRowsParsed = parseRecords(sessionRows, "sessions");
  const session = sessionRowsParsed.map(parseSession).find((row) => row !== null);
  if (!session) {
    return NextResponse.json({ error: "No F1 session exists for that session key." }, { status: 404 });
  }

  const resultRows = parseRecords(resultValue, "session_result");
  const driverRows = parseRecords(driverValue, "drivers");
  const drivers = new Map<number, JsonRecord>();
  for (const driver of driverRows) {
    const number = asNumber(driver.driver_number);
    if (number !== null) drivers.set(number, driver);
  }

  const results = resultRows
    .map((result) => {
      const driverNumber = asNumber(result.driver_number);
      if (driverNumber === null) return null;
      const driver = drivers.get(driverNumber);
      if (!driver) return null;

      return {
        position: asNumber(result.position) ?? 0,
        driverNumber,
        name: asString(driver.full_name),
        acronym: asString(driver.name_acronym),
        team: asString(driver.team_name),
        teamColor: asString(driver.team_colour),
        laps: asNumber(result.number_of_laps) ?? 0,
        duration: asNumber(result.duration),
        gapToLeader: asNullableNumberOrString(result.gap_to_leader),
        points: asNumber(result.points) ?? 0,
        dnf: result.dnf === true,
        dns: result.dns === true,
        dsq: result.dsq === true,
      };
    })
    .filter((result): result is NonNullable<typeof result> => result !== null)
    .sort((left, right) => {
      const leftPosition = left.position > 0 ? left.position : Number.MAX_SAFE_INTEGER;
      const rightPosition = right.position > 0 ? right.position : Number.MAX_SAFE_INTEGER;
      return leftPosition - rightPosition;
    });

  return NextResponse.json({
    schemaVersion: "sig2.f1-archive/1",
    source: "OpenF1 API",
    sourceUrl: `https://api.openf1.org/v1/session_result?session_key=${sessionKey}`,
    session,
    results,
  });
}

async function getReplay(sessionKey: number, driverNumbers: number[]) {
  const drivers = await Promise.all(
    driverNumbers.map(async (driverNumber) => {
      const query = new URLSearchParams({
        session_key: String(sessionKey),
        driver_number: String(driverNumber),
      });
      const rows = parseRecords(
        await fetchOpenF1(`/laps?${query.toString()}`, false, 86_400),
        "laps",
      );
      const laps = rows
        .map((lap) => ({
          lapNumber: asNumber(lap.lap_number) ?? 0,
          dateStart: asString(lap.date_start),
          duration: asNumber(lap.lap_duration),
        }))
        .filter(
          (lap) =>
            lap.lapNumber > 0 &&
            !Number.isNaN(Date.parse(lap.dateStart)),
        )
        .sort((left, right) => left.lapNumber - right.lapNumber);

      return { driverNumber, laps };
    }),
  );

  return NextResponse.json({
    source: "OpenF1 API",
    sourceUrl: `https://api.openf1.org/v1/laps?session_key=${sessionKey}`,
    sessionKey,
    drivers,
  });
}

async function getLiveTiming() {
  const sessionRows = parseRecords(
    await fetchOpenF1("/sessions?session_key=latest", true),
    "latest session",
  );
  const session = sessionRows.map(parseSession).find((row) => row !== null);
  if (!session) {
    return NextResponse.json({ error: "OpenF1 has not returned a latest session." }, { status: 502 });
  }

  const now = Date.now();
  const isLive =
    !session.isCancelled &&
    Date.parse(session.dateStart) <= now &&
    now < Date.parse(session.dateEnd);
  const checkedAt = new Date(now).toISOString();

  if (!isLive) {
    return NextResponse.json({
      source: "OpenF1 API",
      status: "offline",
      checkedAt,
      session,
      standings: [],
      message: "There is no active F1 session right now. The latest session is shown for context.",
    });
  }

  if (!process.env.OPENF1_API_KEY) {
    return NextResponse.json({
      source: "OpenF1 API",
      status: "auth_required",
      checkedAt,
      session,
      standings: [],
      message: "Live telemetry requires an OpenF1 subscription. Set OPENF1_API_KEY on the server.",
    });
  }

  const since = new Date(now - 90_000).toISOString();
  const intervalQuery = new URLSearchParams({
    session_key: String(session.sessionKey),
    "date>=": since,
  });
  const [intervalValue, driverValue] = await Promise.all([
    fetchOpenF1(`/intervals?${intervalQuery.toString()}`, true),
    fetchOpenF1(`/drivers?session_key=${session.sessionKey}`, true),
  ]);
  const intervals = parseRecords(intervalValue, "intervals");
  const driverRows = parseRecords(driverValue, "drivers");
  const drivers = new Map<number, JsonRecord>();
  for (const driver of driverRows) {
    const number = asNumber(driver.driver_number);
    if (number !== null) drivers.set(number, driver);
  }

  const latestByDriver = new Map<number, JsonRecord>();
  for (const interval of intervals) {
    const number = asNumber(interval.driver_number);
    if (number === null) continue;
    const previous = latestByDriver.get(number);
    if (!previous || asString(interval.date) > asString(previous.date)) {
      latestByDriver.set(number, interval);
    }
  }

  const standings = [...latestByDriver.entries()]
    .map(([driverNumber, interval]) => {
      const driver = drivers.get(driverNumber);
      if (!driver) return null;
      return {
        driverNumber,
        name: asString(driver.full_name),
        acronym: asString(driver.name_acronym),
        team: asString(driver.team_name),
        teamColor: asString(driver.team_colour),
        gapToLeader: asNullableNumberOrString(interval.gap_to_leader),
        interval: asNullableNumberOrString(interval.interval),
        updatedAt: asString(interval.date),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((left, right) => {
      if (typeof left.gapToLeader === "number" && typeof right.gapToLeader === "number") {
        return left.gapToLeader - right.gapToLeader;
      }
      if (typeof left.gapToLeader === "number") return -1;
      if (typeof right.gapToLeader === "number") return 1;
      return left.acronym.localeCompare(right.acronym);
    })
    .map((row, index) => ({ ...row, position: index + 1 }));

  return NextResponse.json({
    source: "OpenF1 API",
    status: "live",
    checkedAt,
    session,
    standings,
    message: "Live order is derived from each driver's most recent reported gap to the leader.",
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");

  try {
    if (mode === "sessions") {
      const year = Number(searchParams.get("year"));
      const currentYear = new Date().getUTCFullYear();
      if (!Number.isInteger(year) || year < MIN_YEAR || year > currentYear) {
        return NextResponse.json(
          { error: `year must be between ${MIN_YEAR} and ${currentYear}.` },
          { status: 400 },
        );
      }
      return await getSessions(year);
    }

    if (mode === "archive") {
      const sessionKey = Number(searchParams.get("sessionKey"));
      if (!Number.isSafeInteger(sessionKey) || sessionKey <= 0) {
        return NextResponse.json({ error: "sessionKey must be a positive integer." }, { status: 400 });
      }
      return await getArchive(sessionKey);
    }

    if (mode === "replay") {
      const sessionKey = Number(searchParams.get("sessionKey"));
      const driverNumbers = (searchParams.get("drivers") ?? "")
        .split(",")
        .map(Number);
      if (!Number.isSafeInteger(sessionKey) || sessionKey <= 0) {
        return NextResponse.json({ error: "sessionKey must be a positive integer." }, { status: 400 });
      }
      if (
        driverNumbers.length !== 2 ||
        driverNumbers.some((number) => !Number.isInteger(number) || number < 1 || number > 99) ||
        new Set(driverNumbers).size !== 2
      ) {
        return NextResponse.json(
          { error: "drivers must contain two distinct driver numbers." },
          { status: 400 },
        );
      }
      return await getReplay(sessionKey, driverNumbers);
    }

    if (mode === "live") return await getLiveTiming();

    return NextResponse.json(
      { error: "mode must be one of: sessions, archive, replay, live." },
      { status: 400 },
    );
  } catch (error) {
    if (
      mode === "live" &&
      error instanceof OpenF1Error &&
      (error.status === 401 || error.status === 403)
    ) {
      return NextResponse.json({
        source: "OpenF1 API",
        status: "auth_required",
        checkedAt: new Date().toISOString(),
        standings: [],
        message: "OpenF1 rejected the live API token. Check the server-only OPENF1_API_KEY setting.",
      });
    }
    return errorResponse(error);
  }
}
