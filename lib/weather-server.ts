import {
  forecastSchema,
  parseWarnings,
  type Forecast,
  type WarningArea,
  type Envelope,
} from "./weather";
import forecastFixture from "../fixtures/forecast.json";
import warningsFixture from "../fixtures/warnings-test.json";
interface Cached {
  raw: unknown;
  retrieved: number;
}
const cache = new Map<string, Cached>();
const inFlight = new Map<string, Promise<unknown>>();
async function download(url: string): Promise<unknown> {
  const existing = inFlight.get(url);
  if (existing) return existing;
  if (inFlight.size >= 8) throw new Error("busy");
  const request = (async (): Promise<unknown> => {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("upstream");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("empty");
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        bytes += part.value.byteLength;
        if (bytes > 2_000_000) throw new Error("oversize");
        chunks.push(part.value);
      }
    } catch (error: unknown) {
      await reader.cancel();
      throw error;
    }
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.length;
    }
    return JSON.parse(new TextDecoder().decode(buffer)) as unknown;
  })();
  inFlight.set(url, request);
  try {
    return await request;
  } finally {
    inFlight.delete(url);
  }
}
async function load<T>(
  url: string,
  ttl: number,
  parse: (value: unknown) => T,
): Promise<Envelope<T>> {
  const old = cache.get(url);
  const now = Date.now();
  if (old && now - old.retrieved < ttl)
    return {
      data: parse(old.raw),
      retrievedAt: new Date(old.retrieved).toISOString(),
      stale: false,
      refreshFailed: false,
      demo: false,
    };
  try {
    const raw = await download(url);
    const data = parse(raw);
    if (cache.size >= 100) {
      const first = cache.keys().next().value;
      if (first) cache.delete(first);
    }
    const retrieved = Date.now();
    cache.set(url, { raw, retrieved });
    return {
      data,
      retrievedAt: new Date(retrieved).toISOString(),
      stale: false,
      refreshFailed: false,
      demo: false,
    };
  } catch {
    if (old && now - old.retrieved < 3600000)
      return {
        data: parse(old.raw),
        retrievedAt: new Date(old.retrieved).toISOString(),
        stale: true,
        refreshFailed: true,
        demo: false,
      };
    throw new Error("Weather source unavailable");
  }
}
export async function getWarnings(
  demo: boolean,
): Promise<Envelope<WarningArea[]>> {
  if (demo)
    return {
      data: parseWarnings(warningsFixture),
      retrievedAt: "2026-11-23T17:00:00Z",
      stale: false,
      refreshFailed: false,
      demo: true,
    };
  return load(
    "https://opendata-download-warnings.smhi.se/ibww/api/version/1/warning.json",
    300000,
    parseWarnings,
  );
}
export async function getForecast(
  lat: number,
  lon: number,
  demo: boolean,
): Promise<Envelope<Forecast>> {
  if (demo)
    return {
      data: forecastSchema.parse(forecastFixture),
      retrievedAt: "2026-11-23T17:00:00Z",
      stale: false,
      refreshFailed: false,
      demo: true,
    };
  return load(
    `https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/${lon}/lat/${lat}/data.json?parameters=air_temperature,wind_speed,wind_from_direction,precipitation_amount_mean,symbol_code`,
    900000,
    (input: unknown): Forecast => forecastSchema.parse(input),
  );
}
export function jsonResponse(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
