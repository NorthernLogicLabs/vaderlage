import { z } from "zod";
export type Language = "sv" | "en";
const languageText = z.object({
  sv: z.string().optional(),
  en: z.string().optional(),
});
const instant = z.string().datetime({ offset: true });
const position = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
const ring = z
  .array(position)
  .min(4)
  .refine(
    (r) => r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1],
    "Unclosed ring",
  );
export const geometrySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: z.array(ring).min(1) }),
  z.object({
    type: z.literal("MultiPolygon"),
    coordinates: z.array(z.array(ring).min(1)).min(1),
  }),
]);
export type Geometry = z.infer<typeof geometrySchema>;
const value = z.number().finite().nullable().optional();
export const forecastSchema = z.object({
  createdTime: instant,
  referenceTime: instant,
  geometry: z.object({ type: z.literal("Point"), coordinates: position }),
  timeSeries: z
    .array(
      z.object({
        time: instant,
        intervalParametersStartTime: instant,
        data: z.object({
          air_temperature: value,
          wind_speed: value,
          wind_from_direction: value,
          precipitation_amount_mean: value,
          symbol_code: value,
        }),
      }),
    )
    .min(1),
});
export type Forecast = z.infer<typeof forecastSchema>;
const description = z.object({ title: languageText, text: languageText });
export const warningsSchema = z.array(
  z.object({
    id: z.number(),
    event: languageText,
    descriptions: z.array(description).default([]),
    warningAreas: z
      .array(
        z.object({
          id: z.number(),
          areaName: languageText.default({}),
          warningLevel: languageText.extend({ code: z.string() }),
          approximateStart: instant.optional(),
          approximateEnd: instant.optional(),
          published: instant,
          eventDescription: languageText.optional(),
          descriptions: z.array(description),
          affectedAreas: z.array(languageText.extend({ id: z.number() })),
          area: z.unknown().optional(),
        }),
      )
      .min(1),
  }),
);
export interface WarningArea {
  key: string;
  event: z.infer<typeof languageText>;
  name: z.infer<typeof languageText>;
  level: z.infer<typeof languageText> & { code: string };
  start?: string;
  end?: string;
  published: string;
  descriptions: z.infer<typeof description>[];
  regions: (z.infer<typeof languageText> & { id: number })[];
  geometry: Geometry | null;
}
export function parseWarnings(input: unknown): WarningArea[] {
  return warningsSchema.parse(input).flatMap((w) =>
    w.warningAreas.map((a): WarningArea => {
      const feature = z
        .object({ type: z.literal("Feature"), geometry: geometrySchema })
        .safeParse(a.area);
      return {
        key: `${w.id}-${a.id}`,
        event: a.eventDescription ?? w.event,
        name: a.areaName,
        level: a.warningLevel,
        start: a.approximateStart,
        end: a.approximateEnd,
        published: a.published,
        descriptions: [...w.descriptions, ...a.descriptions],
        regions: a.affectedAreas,
        geometry: feature.success ? feature.data.geometry : null,
      };
    }),
  );
}
export function translated(
  text: { sv?: string; en?: string },
  lang: Language,
): { text: string; language: Language; fallback: boolean } {
  const other: Language = lang === "sv" ? "en" : "sv";
  if (text[lang]?.trim())
    return { text: text[lang], language: lang, fallback: false };
  return {
    text: text[other]?.trim() ? text[other] : "—",
    language: other,
    fallback: true,
  };
}
export function measurement(input: number | null | undefined): number | null {
  return input == null || input === 9999 || !Number.isFinite(input)
    ? null
    : input;
}
export function coordinates(
  lat: string | null,
  lon: string | null,
): { lat: number; lon: number } {
  if (!lat?.trim() || !lon?.trim()) throw new Error("coordinates");
  const result = z
    .object({
      lat: z.number().min(55).max(70),
      lon: z.number().min(10).max(25),
    })
    .parse({ lat: Number(lat), lon: Number(lon) });
  return {
    lat: Math.round(result.lat * 10000) / 10000,
    lon: Math.round(result.lon * 10000) / 10000,
  };
}
type Point = [number, number];
function inRing(
  point: Point,
  points: Point[],
): "inside" | "outside" | "boundary" {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (
      Math.abs((x - xi) * (yj - yi) - (y - yi) * (xj - xi)) < 1e-10 &&
      x >= Math.min(xi, xj) &&
      x <= Math.max(xi, xj) &&
      y >= Math.min(yi, yj) &&
      y <= Math.max(yi, yj)
    )
      return "boundary";
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside ? "inside" : "outside";
}
export function contains(
  geometry: Geometry | null,
  lon: number,
  lat: number,
): boolean | null {
  if (!geometry) return null;
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((rings): boolean => {
    const outer = inRing([lon, lat], rings[0]);
    if (outer === "outside") return false;
    if (outer === "boundary") return true;
    for (const hole of rings.slice(1)) {
      const state = inRing([lon, lat], hole);
      if (state === "boundary") return true;
      if (state === "inside") return false;
    }
    return true;
  });
}
export function futureSteps(
  forecast: Forecast,
  now: number,
): Forecast["timeSeries"] {
  return forecast.timeSeries
    .filter((s) => Date.parse(s.time) >= now)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}
export interface Envelope<T> {
  data: T;
  retrievedAt: string;
  stale: boolean;
  demo: boolean;
  refreshFailed: boolean;
}
export class LatestRequest {
  private generation = 0;
  next(): number {
    return ++this.generation;
  }
  isCurrent(id: number): boolean {
    return id === this.generation;
  }
}
