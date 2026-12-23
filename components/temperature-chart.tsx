import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { hour, temperatureWindow, type Step } from "../lib/forecast-view";
import type { Language } from "../lib/weather";
import styles from "./weather.module.css";

interface Props {
  steps: readonly Step[];
  now: number;
  language: Language;
  demo: boolean;
}

export default function TemperatureChart({
  steps,
  now,
  language,
  demo,
}: Props): React.JSX.Element {
  const sv = language === "sv";
  const locale = sv ? "sv-SE" : "en-GB";
  const readings = temperatureWindow(steps, now);
  const values = readings.flatMap(({ temperature }) =>
    temperature === null ? [] : [temperature],
  );
  const degrees = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: "Europe/Stockholm",
    hour: "2-digit",
    minute: "2-digit",
  });
  const firstHour = Math.ceil(now / hour) * hour;
  const ticks = [0, 6, 12, 18, 23].map((offset) => firstHour + offset * hour);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const lower = values.length ? Math.floor(min) - 1 : 0;
  const stride = values.length
    ? Math.max(1, Math.ceil((Math.ceil(max) + 1 - lower) / 5))
    : 1;
  const levels = Array.from(
    {
      length: values.length
        ? Math.ceil((Math.ceil(max) + 1 - lower) / stride) + 1
        : 2,
    },
    (_, i) => lower + i * stride,
  );
  return (
    <section className={styles.chart} aria-labelledby="temperature-heading">
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.eyebrow}>
            {demo ? "DEMO · 23–24 NOV 2026" : "EUROPE/STOCKHOLM"}
          </p>
          <h2 id="temperature-heading">
            {sv ? "Temperatur · 24 timmar" : "Temperature · 24 hours"}
          </h2>
        </div>
        {values.length > 0 && (
          <p className={styles.range}>
            {values.length === 1
              ? sv
                ? "Ett värde"
                : "One reading"
              : sv
                ? "Lägst"
                : "Low"}{" "}
            <strong>{degrees.format(min)} °C</strong>
            {values.length > 1 && (
              <>
                {" "}
                · {sv ? "Högst" : "High"}{" "}
                <strong>{degrees.format(max)} °C</strong>
              </>
            )}
          </p>
        )}
      </div>
      {values.length === 0 ? (
        <p>
          {sv
            ? "Inga temperaturvärden för perioden."
            : "No temperature readings for this period."}
        </p>
      ) : (
        <>
          <div aria-hidden="true" className={styles.plot}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={readings}
                accessibilityLayer={false}
                margin={{ top: 12, right: 22, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#d7e5ea"
                  strokeDasharray="4 4"
                />
                <XAxis
                  type="number"
                  dataKey="time"
                  domain={[now, now + 24 * hour]}
                  ticks={ticks}
                  tickFormatter={(value: number): string => time.format(value)}
                  tickMargin={8}
                  tickLine={false}
                  axisLine={false}
                  stroke="#425d69"
                  minTickGap={5}
                />
                <YAxis
                  width={47}
                  ticks={levels}
                  domain={[lower, levels[levels.length - 1]]}
                  allowDecimals={false}
                  tickFormatter={(value: number): string =>
                    degrees.format(value) + "°"
                  }
                  axisLine={false}
                  tickLine={false}
                  stroke="#425d69"
                />
                <Line
                  type="linear"
                  dataKey="temperature"
                  connectNulls={false}
                  isAnimationActive={false}
                  stroke="#285d4f"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "white", strokeWidth: 2 }}
                  activeDot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className={styles.chartNote}>
            {sv
              ? "Stockholmstid · Se exakta värden i tabellen nedan."
              : "Stockholm time · See the table below for exact values."}
            {values.length < readings.length &&
              (sv
                ? " Luckor anger saknade värden."
                : " Gaps indicate missing readings.")}
          </p>
        </>
      )}
    </section>
  );
}
