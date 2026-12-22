import catalogue from "../fixtures/warning-areas.json";
import { translated, type Language, type WarningArea } from "./weather";

export interface WarningRegion {
  id: number;
  sv?: string;
  en?: string;
}

// Use official IDs, not translated labels, to keep selections across languages.
// Merge unfamiliar source IDs so a catalogue update cannot hide a new district.
export function warningRegions(
  warnings: WarningArea[],
  lang: Language,
): WarningRegion[] {
  const regions = new Map<number, WarningRegion>(
    catalogue.map((r) => [r.id, r]),
  );
  for (const warning of warnings) {
    for (const region of warning.regions) {
      if (!regions.has(region.id)) regions.set(region.id, region);
    }
  }
  return [...regions.values()].sort((a, b) =>
    translated(a, lang).text.localeCompare(translated(b, lang).text, lang),
  );
}
