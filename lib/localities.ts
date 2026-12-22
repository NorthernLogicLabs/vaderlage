export interface Place {
  name: string;
  lat: number;
  lon: number;
}
export const presets: Place[] = [
  { name: "Stockholm", lat: 59.3293, lon: 18.0686 },
  { name: "Göteborg", lat: 57.7089, lon: 11.9746 },
  { name: "Malmö", lat: 55.605, lon: 13.0038 },
  { name: "Uppsala", lat: 59.8586, lon: 17.6389 },
  { name: "Linköping", lat: 58.4108, lon: 15.6214 },
  { name: "Jönköping", lat: 57.7826, lon: 14.1618 },
  { name: "Visby", lat: 57.6348, lon: 18.2948 },
  { name: "Umeå", lat: 63.8258, lon: 20.263 },
  { name: "Luleå", lat: 65.5848, lon: 22.1547 },
  { name: "Kiruna", lat: 67.8558, lon: 20.2253 },
];

import { z } from "zod";
import areas from "../fixtures/warning-areas.json";

export interface Locality extends Place {
  key: string;
  municipality: string;
  county: { sv: string; en: string };
  duplicate: boolean;
  areaKey: string;
}

const catalogue = z.object({
  municipalities: z.record(z.string(), z.string()),
  places: z
    .array(
      z.tuple([
        z.string().min(1),
        z.number().min(55).max(70),
        z.number().min(10).max(25),
        z.string(),
        z.number().int(),
      ]),
    )
    .min(1),
});
export function lookupKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
}

export function buildIndex(data: unknown): Locality[] {
  const { municipalities, places } = catalogue.parse(data);
  const counties = new Map(
    areas.filter((a) => a.code === "SWE_COUNTIES").map((a) => [a.id, a]),
  );
  const shortcuts = new Map(presets.map((p) => [p.name, p]));
  const known = new Map<string, Locality>();
  return places.map(([name, lat, lon, code, id]): Locality => {
    const county = counties.get(id);
    if (!county) throw new Error("Missing county");
    const municipality = municipalities[code] ?? "";
    const preset = shortcuts.get(name);
    shortcuts.delete(name);
    const key = lookupKey(name);
    const label = key + "|" + code;
    const previous = known.get(label);
    if (previous) previous.duplicate = true;
    const item = {
      name,
      lat: preset?.lat ?? lat,
      lon: preset?.lon ?? lon,
      key,
      municipality,
      county,
      duplicate: !!previous,
      areaKey: lookupKey(municipality + " " + county.sv + " " + county.en),
    };
    known.set(label, item);
    return item;
  });
}

export function findPlaces(
  index: readonly Locality[],
  query: string,
): Locality[] {
  const [name, area] = lookupKey(query)
    .split(",")
    .map((s) => s.trim());
  const exact: Locality[] = [];
  const prefix: Locality[] = [];
  const literal = query.split(",")[0].trim().toLowerCase();
  for (const item of index) {
    if (!item.key.startsWith(name) || (area && !item.areaKey.includes(area)))
      continue;
    if (item.key === name) exact.push(item);
    else if (prefix.length < 8) prefix.push(item);
  }
  // Prefer the spelling entered, then retain population order within each group.
  exact.sort(
    (a, b) =>
      Number(b.name.toLowerCase() === literal) -
      Number(a.name.toLowerCase() === literal),
  );
  const head = exact.slice(0, 3);
  return [...head, ...prefix.slice(0, 8 - head.length), ...exact.slice(3)];
}
