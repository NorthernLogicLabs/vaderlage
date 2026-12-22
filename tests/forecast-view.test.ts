import { stockholmDays, stockholmTime, windFrom } from "../lib/forecast-view";
import { test } from "node:test";
import assert from "node:assert/strict";
import { hour, temperatureWindow, type Step } from "../lib/forecast-view";

function sample(time: number, temperature: number | null): Step {
  return {
    time: new Date(time).toISOString(),
    intervalParametersStartTime: new Date(time - hour).toISOString(),
    data: { air_temperature: temperature },
  };
}

test("AC-15 includes now and excludes the 24-hour boundary through both clock changes", (): void => {
  for (const date of ["2026-03-28T22:00Z", "2026-10-24T21:00Z"]) {
    const now = Date.parse(date);
    const points = Array.from({ length: 51 }, (_, i) =>
      sample(now + ((i - 1) * hour) / 2, i),
    );
    const result = temperatureWindow(points, now);
    assert.equal(result.length, 48);
    assert.equal(result[0].time, now);
    assert.equal(result.at(-1)?.time, now + 23.5 * hour);
  }
});
test("AC-15 preserves zero, frost and gaps including missing timestamps", (): void => {
  const result = temperatureWindow(
    [
      sample(0, -2),
      sample(hour, 0),
      sample(2 * hour, 9999),
      sample(3 * hour, null),
      sample(6 * hour, 2),
    ],
    0,
  );
  assert.deepEqual(
    result.map((p) => p.temperature),
    [-2, 0, null, null, null, 2],
  );
  assert.equal(result.at(-1)?.time, 6 * hour);
  assert.deepEqual(temperatureWindow([], 0), []);
  assert.equal(temperatureWindow([sample(0, 0)], 0).length, 1);
});

test("AC-17 localises wind from the source bearing and keeps north at zero", (): void => {
  assert.equal(windFrom(0, "sv"), "N · 0°");
  assert.equal(windFrom(270, "en"), "W · 270°");
  assert.equal(windFrom(270, "sv"), "V · 270°");
  assert.equal(windFrom(45, "sv"), "NO · 45°");
  assert.equal(windFrom(360, "en"), "N · 360°");
  for (const missing of [null, undefined, 9999, -1, 361])
    assert.equal(windFrom(missing, "en"), "—");
});
test("AC-17 groups at local midnight and distinguishes repeated 02:00 readings", (): void => {
  const start = Date.parse("2026-10-24T21:00Z");
  const steps = [0, 1, 3, 4].map((n) => sample(start + n * hour, 2));
  const groups = stockholmDays(steps);
  assert.deepEqual([...groups.keys()], ["2026-10-24", "2026-10-25"]);
  assert.deepEqual([...groups.values()].flat(), steps);
  assert.equal(stockholmTime(steps[1].time), "00:00");
  assert.equal(stockholmTime(steps[2].time), "02:00 GMT+2");
  assert.equal(stockholmTime(steps[3].time), "02:00 GMT+1");
});
