import { NextResponse } from "next/server";

type GeocodedPlace = {
  name: string;
  country?: string;
  country_code?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

type WeatherPayload = {
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    precipitation: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  daily: {
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
  timezone?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isGeocodedPlace(value: unknown): value is GeocodedPlace {
  if (!isRecord(value)) return false;
  return (
    typeof value.name === "string" &&
    typeof value.latitude === "number" &&
    typeof value.longitude === "number" &&
    (value.country === undefined || typeof value.country === "string") &&
    (value.country_code === undefined || typeof value.country_code === "string") &&
    (value.timezone === undefined || typeof value.timezone === "string")
  );
}

function isWeatherPayload(value: unknown): value is WeatherPayload {
  if (!isRecord(value) || !isRecord(value.current) || !isRecord(value.daily)) {
    return false;
  }

  const current = value.current;
  const daily = value.daily;
  return (
    typeof current.time === "string" &&
    typeof current.temperature_2m === "number" &&
    typeof current.relative_humidity_2m === "number" &&
    typeof current.apparent_temperature === "number" &&
    typeof current.precipitation === "number" &&
    typeof current.weather_code === "number" &&
    typeof current.wind_speed_10m === "number" &&
    Array.isArray(daily.temperature_2m_max) &&
    typeof daily.temperature_2m_max[0] === "number" &&
    Array.isArray(daily.temperature_2m_min) &&
    typeof daily.temperature_2m_min[0] === "number" &&
    Array.isArray(daily.precipitation_probability_max) &&
    typeof daily.precipitation_probability_max[0] === "number" &&
    (value.timezone === undefined || typeof value.timezone === "string")
  );
}

function weatherDescription(code: number): string {
  if (code === 0) return "快晴";
  if (code <= 3) return "晴れまたは曇り";
  if (code === 45 || code === 48) return "霧";
  if (code <= 57) return "霧雨";
  if (code <= 67) return "雨";
  if (code <= 77) return "雪";
  if (code <= 82) return "にわか雨";
  if (code <= 86) return "にわか雪";
  if (code >= 95) return "雷雨";
  return "変わりやすい天気";
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    next: { revalidate: 900 },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Weather provider returned HTTP ${response.status}.`);
  }
  return response.json();
}

export async function GET(request: Request) {
  const requestedCity = new URL(request.url).searchParams.get("city")?.trim() ?? "Tokyo";
  if (!requestedCity || requestedCity.length > 80) {
    return NextResponse.json(
      { error: "City must contain between 1 and 80 characters." },
      { status: 400 },
    );
  }

  const geocodingUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geocodingUrl.search = new URLSearchParams({
    name: requestedCity,
    count: "1",
    language: "ja",
    format: "json",
  }).toString();

  try {
    const geocodingData = await fetchJson(geocodingUrl.toString());
    if (
      !isRecord(geocodingData) ||
      (geocodingData.results !== undefined && !Array.isArray(geocodingData.results))
    ) {
      return NextResponse.json(
        { error: "Geocoding provider returned an invalid response." },
        { status: 502 },
      );
    }

    const results = Array.isArray(geocodingData.results)
      ? geocodingData.results
      : [];
    const place = results.find(isGeocodedPlace);
    if (!place) {
      return NextResponse.json(
        { error: `No matching city was found for "${requestedCity}".` },
        { status: 404 },
      );
    }

    const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
    weatherUrl.search = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
      daily:
        "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      forecast_days: "1",
      timezone: "auto",
    }).toString();

    const weatherData = await fetchJson(weatherUrl.toString());
    if (!isWeatherPayload(weatherData)) {
      return NextResponse.json(
        { error: "Weather provider returned an invalid forecast." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      source: "Open-Meteo",
      location: {
        name: place.name,
        country: place.country ?? place.country_code ?? "",
        timezone: weatherData.timezone ?? place.timezone ?? "local",
      },
      current: {
        observedAt: weatherData.current.time,
        temperatureC: weatherData.current.temperature_2m,
        feelsLikeC: weatherData.current.apparent_temperature,
        humidityPercent: weatherData.current.relative_humidity_2m,
        precipitationMm: weatherData.current.precipitation,
        windKph: weatherData.current.wind_speed_10m,
        description: weatherDescription(weatherData.current.weather_code),
      },
      today: {
        highC: weatherData.daily.temperature_2m_max[0],
        lowC: weatherData.daily.temperature_2m_min[0],
        precipitationChancePercent:
          weatherData.daily.precipitation_probability_max[0],
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Weather provider request failed.";
    return NextResponse.json(
      { error: `Weather report unavailable: ${message}` },
      { status: 502 },
    );
  }
}
