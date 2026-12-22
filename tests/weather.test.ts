import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contains,
  coordinates,
  forecastSchema,
  futureSteps,
  geometrySchema,
  LatestRequest,
  measurement,
  parseWarnings,
  translated,
} from "../lib/weather";
import fixture from "../fixtures/forecast.json";
import warnings from "../fixtures/warnings-test.json";
import { GET as forecastRoute } from "../app/api/forecast/route";
import { GET as warningsRoute } from "../app/api/warnings/route";
import { getForecast } from "../lib/weather-server";
import { warningRegions } from "../lib/warning-regions";

test("area selector includes every county without warnings and retains IDs across languages", (): void => {
  const sv = warningRegions([], "sv");
  const en = warningRegions([], "en");
  assert.equal(sv.filter((r) => r.sv?.endsWith(" län")).length, 21);
  assert.equal(sv.find((r) => r.id === 1)?.sv, "Stockholms län");
  assert.equal(en.find((r) => r.id === 1)?.en, "Stockholm County");
  assert.deepEqual(new Set(sv.map((r) => r.id)), new Set(en.map((r) => r.id)));
  assert.ok(sv.some((r) => r.sv === "Bottenviken"));
  assert.ok(sv.some((r) => r.sv === "Vänern"));
});

test("source area IDs survive parsing and unknown districts remain selectable without duplicates", (): void => {
  const parsed = parseWarnings(warnings);
  assert.equal(
    parsed[0].regions[0].id,
    warnings[0].warningAreas[0].affectedAreas[0].id,
  );
  const additions = [
    {
      ...parsed[0],
      regions: [
        { id: 999, sv: "Nytt område" },
        { id: 1, sv: "Stockholms län" },
      ],
    },
  ];
  const options = warningRegions(additions, "en");
  assert.equal(options.filter((r) => r.id === 1).length, 1);
  assert.equal(
    translated(
      options.find((r) => r.id === 999)!,
      "en",
    ).text,
    "Nytt område",
  );
});

test("coordinates reject absent, malformed, non-finite and out-of-scope input", (): void => {
  for (const [lat, lon] of [
    [null, "18"],
    ["", "18"],
    ["NaN", "18"],
    ["59", "Infinity"],
    ["0", "18"],
    ["59", "999"],
  ])
    assert.throws(() => coordinates(lat, lon));
  assert.deepEqual(coordinates("59.329333", "18.068666"), {
    lat: 59.3293,
    lon: 18.0687,
  });
});
test("source missing sentinel does not erase zero or negative temperatures", (): void => {
  for (const v of [9999, null, undefined, NaN])
    assert.equal(measurement(v), null);
  assert.equal(measurement(0), 0);
  assert.equal(measurement(-2.3), -2.3);
});
test("forecast contract accepts official fixture and rejects malformed times and empty data", (): void => {
  assert.ok(forecastSchema.parse(fixture).timeSeries.length > 2);
  assert.throws(() => forecastSchema.parse({ ...fixture, timeSeries: [] }));
  assert.throws(() =>
    forecastSchema.parse({ ...fixture, createdTime: "yesterday" }),
  );
});
test("current/future filtering follows instants across Swedish DST change", (): void => {
  const base = forecastSchema.parse(fixture);
  const forecast = {
    ...base,
    timeSeries: [
      "2026-10-25T00:30:00Z",
      "2026-10-25T01:30:00Z",
      "2026-10-25T02:30:00Z",
    ].map((time) => ({ ...base.timeSeries[0], time })),
  };
  const result = futureSteps(forecast, Date.parse("2026-10-25T01:00:00Z"));
  assert.equal(result.length, 2);
  assert.equal(result[0].time, "2026-10-25T01:30:00Z");
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Stockholm",
    hour: "2-digit",
    minute: "2-digit",
  });
  assert.equal(local.format(new Date(result[0].time)), "02:30");
});
test("empty valid warning response differs from failed/malformed/partial payloads", (): void => {
  assert.deepEqual(parseWarnings([]), []);
  assert.ok(parseWarnings(warnings).length > 0);
  for (const value of [
    null,
    {},
    [{}],
    [{ ...warnings[0], warningAreas: [{}] }],
  ])
    assert.throws(() => parseWarnings(value));
});
test("missing geometry remains unknown while official text remains unchanged", (): void => {
  const input = [
    {
      ...warnings[0],
      warningAreas: [
        {
          ...warnings[0].warningAreas[0],
          area: {
            type: "Feature",
            geometry: { type: "Polygon", coordinates: [] },
          },
        },
      ],
    },
  ];
  const result = parseWarnings(input)[0];
  assert.equal(result.geometry, null);
  assert.equal(contains(result.geometry, 18, 59), null);
  assert.equal(
    result.descriptions[0].text.sv,
    warnings[0].warningAreas[0].descriptions[0].text.sv,
  );
});
test("polygon matching includes boundaries, excludes holes and supports multipolygons", (): void => {
  const polygon = geometrySchema.parse({
    type: "Polygon",
    coordinates: [
      [
        [10, 55],
        [20, 55],
        [20, 65],
        [10, 65],
        [10, 55],
      ],
      [
        [12, 57],
        [14, 57],
        [14, 59],
        [12, 59],
        [12, 57],
      ],
    ],
  });
  assert.equal(contains(polygon, 11, 56), true);
  assert.equal(contains(polygon, 13, 58), false);
  assert.equal(contains(polygon, 10, 60), true);
  assert.equal(contains(polygon, 12, 58), true);
  assert.equal(contains(polygon, 22, 60), false);
  const multi = geometrySchema.parse({
    type: "MultiPolygon",
    coordinates: [polygon.coordinates],
  });
  assert.equal(contains(multi, 11, 56), true);
  assert.throws(() =>
    geometrySchema.parse({
      type: "Polygon",
      coordinates: [
        [
          [1, 1],
          [2, 1],
          [2, 2],
          [1, 2],
        ],
      ],
    }),
  );
});
test("language fallback identifies original language without altering source wording", (): void => {
  assert.deepEqual(translated({ sv: "Original" }, "en"), {
    text: "Original",
    language: "sv",
    fallback: true,
  });
  assert.deepEqual(
    translated({ sv: "Original", en: "Official English" }, "en"),
    { text: "Official English", language: "en", fallback: false },
  );
});
test("latest request identity rejects old successes, errors and cleanup after A-B-A and same-point retries", (): void => {
  const requests = new LatestRequest();
  const first = requests.next();
  const second = requests.next();
  const third = requests.next();
  assert.equal(requests.isCurrent(first), false);
  assert.equal(requests.isCurrent(second), false);
  assert.equal(requests.isCurrent(third), true);
  const retry = requests.next();
  assert.equal(requests.isCurrent(third), false);
  assert.equal(requests.isCurrent(retry), true);
});
test("API denies invalid coordinates before network access and serves explicitly labelled original fixtures", async (): Promise<void> => {
  const denied = await forecastRoute(
    new Request("http://localhost/api/forecast?lat=abc&lon=18"),
  );
  assert.equal(denied.status, 400);
  const response = await forecastRoute(
    new Request("http://localhost/api/forecast?lat=59&lon=18&demo=1"),
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as {
    demo: boolean;
    data: { createdTime: string };
  };
  assert.equal(body.demo, true);
  assert.equal(body.data.createdTime, fixture.createdTime);
  const warn = await warningsRoute(
    new Request("http://localhost/api/warnings?demo=1"),
  );
  assert.equal(warn.status, 200);
  assert.equal(((await warn.json()) as { demo: boolean }).demo, true);
});
test("upstream failure never activates demo; retained cache is explicitly stale and expires", async (): Promise<void> => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let clock = Date.parse("2026-11-23T18:00:00Z");
  try {
    Date.now = (): number => clock;
    globalThis.fetch = async (): Promise<Response> => Response.json(fixture);
    const first = await getForecast(60, 19, false);
    assert.equal(first.demo, false);
    assert.equal(first.stale, false);
    globalThis.fetch = async (): Promise<Response> => {
      throw new Error("offline");
    };
    clock += 16 * 60000;
    const retained = await getForecast(60, 19, false);
    assert.equal(retained.stale, true);
    assert.equal(retained.refreshFailed, true);
    assert.equal(retained.demo, false);
    assert.equal(retained.retrievedAt, first.retrievedAt);
    clock += 60 * 60000;
    await assert.rejects(() => getForecast(60, 19, false));
    await assert.rejects(() => getForecast(61, 19, false));
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
  }
});
