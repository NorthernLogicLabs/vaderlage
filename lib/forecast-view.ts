import { measurement, type Forecast } from "./weather";

export type Step = Forecast["timeSeries"][number];
export const hour = 3600000;
export interface Reading {
  time: number;
  temperature: number | null;
}

export function temperatureWindow(
  steps: readonly Step[],
  now: number,
): Reading[] {
  const end = now + 24 * hour;
  const readings: Reading[] = [];
  for (const step of steps) {
    const time = Date.parse(step.time);
    if (time < now || time >= end) continue;
    const previous = readings.at(-1);
    // Break the line across an absent hourly sample without inventing a value.
    if (previous && time - previous.time > hour)
      readings.push({ time: previous.time + hour, temperature: null });
    readings.push({
      time,
      temperature: measurement(step.data.air_temperature),
    });
  }
  return readings;
}

export function windFrom(
  value: number | null | undefined,
  language: "en" | "sv",
): string {
  const bearing = measurement(value);
  if (bearing === null || bearing < 0 || bearing > 360) return "—";
  const directions =
    language === "sv"
      ? ["N", "NO", "O", "SO", "S", "SV", "V", "NV"]
      : ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return (
    directions[Math.round(bearing / 45) % 8] + " · " + Math.round(bearing) + "°"
  );
}

const stockholmDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const stockholmClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Stockholm",
  hour: "2-digit",
  minute: "2-digit",
});
export function stockholmDays(steps: readonly Step[]): Map<string, Step[]> {
  const days = new Map<string, Step[]>();
  for (const step of steps) {
    const day = stockholmDay.format(Date.parse(step.time));
    const group = days.get(day);
    if (group) group.push(step);
    else days.set(day, [step]);
  }
  return days;
}

export function stockholmTime(time: string): string {
  const ms = Date.parse(time);
  const local = stockholmClock.format(ms);
  if (
    local !== stockholmClock.format(ms - hour) &&
    local !== stockholmClock.format(ms + hour)
  )
    return local;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Stockholm",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "shortOffset",
  }).format(ms);
}
