"use client";
import Link from "next/link";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Cloud,
  MapPin,
  Wind,
  Droplets,
  RefreshCw,
  TriangleAlert,
  Map as MapIcon,
  ChevronDown,
} from "lucide-react";
import {
  contains,
  coordinates,
  futureSteps,
  LatestRequest,
  measurement,
  translated,
  type Envelope,
  type Forecast,
  type Language,
  type WarningArea,
} from "../lib/weather";
import { stockholmDays, stockholmTime, windFrom } from "../lib/forecast-view";
import PlaceSearch, { useLocalities } from "./place-search";
import { presets, type Place } from "../lib/localities";
import TemperatureChart from "./temperature-chart";
import styles from "./weather.module.css";
import { warningRegions } from "../lib/warning-regions";
const MapView = lazy(() => import("./weather-map"));
interface Feed<T> {
  result: Envelope<T> | null;
  error: boolean;
  loading: boolean;
  key: string;
}
function useFeed<T>(url: string, refresh: number, interval: number): Feed<T> {
  const [state, setState] = useState<Feed<T>>({
    result: null,
    error: false,
    loading: true,
    key: url,
  });
  const latest = useRef(new LatestRequest());
  useEffect(() => {
    let controller: AbortController | null = null;
    let active = true;
    const requests = latest.current;
    const load = async (): Promise<void> => {
      controller?.abort();
      controller = new AbortController();
      const id = requests.next();
      setState((old) => ({
        result: old.key === url ? old.result : null,
        error: false,
        loading: true,
        key: url,
      }));
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("source");
        const data = (await response.json()) as Envelope<T>;
        if (active && requests.isCurrent(id))
          setState({ result: data, error: false, loading: false, key: url });
      } catch {
        if (active && requests.isCurrent(id))
          setState((old) => ({ ...old, error: true, loading: false }));
      }
    };
    void load();
    const timer = setInterval((): void => {
      if (document.visibilityState === "visible") void load();
    }, interval);
    return (): void => {
      active = false;
      requests.next();
      controller?.abort();
      clearInterval(timer);
    };
  }, [url, refresh, interval]);
  // Never render data from the previous URL while the next effect is pending.
  return state.key === url
    ? state
    : { result: null, error: false, loading: true, key: url };
}
export default function WeatherApp(): React.JSX.Element {
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [lang, setLang] = useState<Language>("sv");
  const sv = lang === "sv";
  const t = (swedish: string, english: string): string =>
    sv ? swedish : english;
  const catalogue = useLocalities();
  const [place, setPlace] = useState<Place>(presets[0]);

  const [latitude, setLatitude] = useState("59.3293");
  const [longitude, setLongitude] = useState("18.0686");
  const [inputError, setInputError] = useState(false);
  const [demo, setDemo] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [showMap, setShowMap] = useState(false);
  const [tab, setTab] = useState<"forecast" | "warnings">("forecast");
  const [level, setLevel] = useState("ALL");
  const [region, setRegion] = useState("");
  const [extended, setExtended] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const initial = setTimeout((): void => {
      try {
        const saved = localStorage.getItem("weather-language");
        if (saved === "sv" || saved === "en") setLang(saved);
      } catch {
        /* Preferences are optional. */
      }
      setPreferencesReady(true);
    }, 0);
    const timer = setInterval((): void => setClock(Date.now()), 30000);
    return (): void => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      if (preferencesReady) localStorage.setItem("weather-language", lang);
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [lang, preferencesReady]);
  const forecast = useFeed<Forecast>(
    `/api/forecast?lat=${place.lat}&lon=${place.lon}${demo ? "&demo=1" : ""}`,
    refresh,
    900000,
  );
  const warnings = useFeed<WarningArea[]>(
    `/api/warnings${demo ? "?demo=1" : ""}`,
    refresh,
    300000,
  );
  const now = demo ? Date.parse("2026-11-23T17:00:00Z") : clock;
  const available =
    warnings.result?.data.filter(
      (w) => demo || !w.end || Date.parse(w.end) >= now,
    ) ?? [];
  const matching = available.filter(
    (w) => contains(w.geometry, place.lon, place.lat) === true,
  );
  const unknown = available.some((w) => w.geometry === null);
  const forecastAge = forecast.result
    ? clock - Date.parse(forecast.result.retrievedAt)
    : 0;
  const warningAge = warnings.result
    ? clock - Date.parse(warnings.result.retrievedAt)
    : 0;
  const warningUncertain =
    warnings.error ||
    warnings.loading ||
    !warnings.result ||
    warnings.result.stale ||
    (!demo && warningAge >= 300000) ||
    unknown;
  const steps = forecast.result ? futureSteps(forecast.result.data, now) : [];
  const current = steps[0];
  const shownSteps = extended
    ? steps
    : steps.filter((s) => Date.parse(s.time) < now + 48 * 3600000);
  const filtered = available.filter(
    (w) =>
      (level === "ALL" || w.level.code === level) &&
      (!region || w.regions.some((r) => String(r.id) === region)),
  );
  const regions = warningRegions(available, lang);
  const date = (
    value: string | undefined,
    options: Intl.DateTimeFormatOptions = {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ): string =>
    value
      ? new Intl.DateTimeFormat(sv ? "sv-SE" : "en-GB", {
          ...options,
          timeZone: "Europe/Stockholm",
        }).format(new Date(value))
      : "—";
  const intervalTime = (value: string): string =>
    date(value, { day: "numeric", month: "short" }) +
    " " +
    stockholmTime(value);
  const num = (value: number | null | undefined, digits = 1): string =>
    measurement(value) === null
      ? "—"
      : new Intl.NumberFormat(sv ? "sv-SE" : "en-GB", {
          maximumFractionDigits: digits,
        }).format(value as number);
  const choose = (p: Place): void => {
    setPlace(p);
    setLatitude(String(p.lat));
    setLongitude(String(p.lon));

    setInputError(false);
  };
  const selectPoint = (lat: number, lon: number): void => {
    try {
      const point = coordinates(String(lat), String(lon));
      choose({ ...point, name: t("Vald punkt", "Selected point") });
    } catch {
      setInputError(true);
    }
  };
  const sourceText = (feed: Feed<unknown>, age: number, ttl: number): string =>
    feed.loading
      ? t("Hämtar från SMHI…", "Fetching from SMHI…")
      : feed.error
        ? t(
            "Kunde inte uppdatera. Eventuella värden är senast kända.",
            "Refresh failed. Any retained values are last-known.",
          )
        : feed.result?.stale || (!demo && age >= ttl)
          ? t(
              "Senast kända data – aktuell status är inte verifierad.",
              "Last-known data — current status is unverified.",
            )
          : demo
            ? t(
                "Sparat exempel · inte aktuella data",
                "Saved example · not current data",
              )
            : t("Källa: SMHI", "Source: SMHI");
  const text = (value: { sv?: string; en?: string }): React.JSX.Element => {
    const result = translated(value, lang);
    return (
      <span lang={result.language}>
        {result.text}
        {result.fallback && result.text !== "—" && (
          <small className={styles.fallback}>
            {" "}
            ({result.language === "sv" ? "svenska" : "English"})
          </small>
        )}
      </span>
    );
  };
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#main">
        {t("Till innehållet", "Skip to content")}
      </a>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandIcon} aria-hidden="true" />
          <span>
            Väderläge<span className={styles.brandSub}>Northern Logic Labs</span>
          </span>
        </Link>
        <div className={styles.headerRight}>
          <span className={styles.sourceTag}>SMHI OPEN DATA</span>
          <div className={styles.language} aria-label={t("Språk", "Language")}>
            <button
              aria-pressed={sv}
              onClick={(): void => {
                setLang("sv");
              }}
            >
              SV
            </button>
            <button
              aria-pressed={!sv}
              onClick={(): void => {
                setLang("en");
              }}
            >
              EN
            </button>
          </div>
        </div>
      </header>
      <main id="main">
        <div className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>
              {t("SVERIGE · IDAG OCH FRAMÅT", "SWEDEN · TODAY AND AHEAD")}
            </p>
            <h1>
              {t(
                "Vädret, med lite mer perspektiv.",
                "A clearer view of the weather.",
              )}
            </h1>
            <p className={styles.lead}>
              {t(
                "Din lokala prognos och officiella varningar. Samlat på en plats.",
                "Your local forecast and official warnings. All in one place.",
              )}
            </p>
          </div>
          <button
            className={styles.refresh}
            title={t(
              "Kontrollera båda datakällorna igen. Servern kan återanvända varningar i 5 minuter och prognoser i 15 minuter.",
              "Check both feeds again. The server may reuse warnings for 5 minutes and forecasts for 15 minutes.",
            )}
            onClick={(): void => {
              setClock(Date.now());
              setRefresh((n) => n + 1);
            }}
          >
            <RefreshCw size={17} />
            {t("Uppdatera", "Refresh")}
          </button>
        </div>
        <section
          className={styles.locationBar}
          aria-label={t("Välj plats", "Choose location")}
        >
          <MapPin size={21} />
          <PlaceSearch
            {...catalogue}
            selected={place}
            choose={choose}
            lang={lang}
            key={place.lat + "," + place.lon}
          />
          <div className={styles.coordinates}>
            <span>{place.lat.toFixed(4)}° N</span>
            <span>{place.lon.toFixed(4)}° E</span>
          </div>
          <details className={styles.coordinateEntry}>
            <summary>{t("Ange koordinater", "Enter coordinates")}</summary>
            <form
              onSubmit={(e): void => {
                e.preventDefault();
                selectPoint(Number(latitude), Number(longitude));
              }}
            >
              <label>
                {t("Latitud", "Latitude")}
                <input
                  type="number"
                  step="any"
                  required
                  min="55"
                  max="70"
                  value={latitude}
                  onChange={(e): void => setLatitude(e.target.value)}
                />
              </label>
              <label>
                {t("Longitud", "Longitude")}
                <input
                  type="number"
                  step="any"
                  required
                  min="10"
                  max="25"
                  value={longitude}
                  onChange={(e): void => setLongitude(e.target.value)}
                />
              </label>
              <button>{t("Välj punkt", "Select point")}</button>
            </form>
          </details>
        </section>
        {inputError && (
          <p id="location-error" role="alert" className={styles.error}>
            {t(
              "Välj en plats i listan eller koordinater inom 55–70° N och 10–25° E. SMHI avgör om prognos finns för punkten.",
              "Choose a listed place or coordinates within 55–70° N and 10–25° E. SMHI determines forecast availability at the point.",
            )}
          </p>
        )}
        <div className={styles.utility}>
          <nav aria-label={t("Vyer", "Views")}>
            <button
              className={tab === "forecast" ? styles.activeTab : ""}
              aria-pressed={tab === "forecast"}
              onClick={(): void => setTab("forecast")}
            >
              {t("Lokal prognos", "Local forecast")}
            </button>
            <button
              className={tab === "warnings" ? styles.activeTab : ""}
              aria-pressed={tab === "warnings"}
              onClick={(): void => setTab("warnings")}
            >
              {t("Varningar i Sverige", "Warnings in Sweden")}{" "}
              <span>{available.length}</span>
            </button>
          </nav>
          <label className={styles.demoSwitch}>
            <input
              type="checkbox"
              checked={demo}
              onChange={(e): void => setDemo(e.target.checked)}
            />
            {t("Demoläge", "Demo mode")}
          </label>
        </div>
        {demo && (
          <aside className={styles.demoBanner} role="status">
            {t(
              "DEMONSTRATION · Sparad Stockholmsprognos från 23 november 2026 och SMHI:s testvarningar från 2021. Kartval ändrar inte exempelprognosen. Ingen information här är aktuell.",
              "DEMONSTRATION · Saved Stockholm forecast from 23 November 2026 and SMHI test warnings from 2021. Map selections do not change the sample forecast. This information is not current.",
            )}
          </aside>
        )}
        <section
          className={`${styles.warningStrip} ${warningUncertain ? styles.uncertain : ""}`}
          aria-live="polite"
        >
          <TriangleAlert size={23} />
          <div>
            <strong>
              {matching.length
                ? `${matching.length} ${t("varningsområden för vald punkt", "warning areas at the selected point")}`
                : warningUncertain
                  ? t(
                      "Varningsläget är inte fullständigt verifierat",
                      "Warning coverage is not fully verified",
                    )
                  : t(
                      "Inga varningsområden matchar vald punkt",
                      "No warning areas match the selected point",
                    )}
            </strong>
            <p>
              {sourceText(warnings, warningAge, 300000)}
              {warnings.result && (
                <>
                  {" "}
                  · {t("Hämtad", "Retrieved")}{" "}
                  <time dateTime={warnings.result.retrievedAt}>
                    {date(warnings.result.retrievedAt)}
                  </time>
                </>
              )}
              {unknown &&
                ` · ${t("Vissa områden kan inte matchas geografiskt.", "Some areas cannot be matched geographically.")}`}
            </p>
          </div>
          <button onClick={(): void => setTab("warnings")}>
            {t("Se alla varningar", "See all warnings")}
          </button>
        </section>
        {tab === "forecast" ? (
          <>
            <div className={styles.weatherGrid}>
              <section
                className={styles.forecastCard}
                aria-busy={forecast.loading}
              >
                <div className={styles.cardTop}>
                  <div>
                    <p className={styles.eyebrow}>
                      {t("NÄRMASTE PROGNOSTID", "NEXT FORECAST TIME")}
                    </p>
                    <h2>{demo ? "Stockholm · demo" : place.name}</h2>
                  </div>
                  <Cloud className={styles.weatherIcon} size={64} />
                </div>
                <p className={styles.forecastTime}>
                  {current
                    ? date(current.time)
                    : t("Prognos inväntas", "Awaiting forecast")}
                </p>
                <div className={styles.temperature}>
                  {current ? num(current.data.air_temperature) : "—"}
                  <span>°C</span>
                </div>
                <div className={styles.metrics}>
                  <div>
                    <Wind size={20} />
                    <span>{t("Vind", "Wind")}</span>
                    <strong>
                      {current ? num(current.data.wind_speed) : "—"} m/s
                    </strong>
                    <small>
                      {current
                        ? t("Från ", "From ") +
                          windFrom(current.data.wind_from_direction, lang)
                        : ""}
                    </small>
                  </div>
                  <div>
                    <Droplets size={20} />
                    <span>{t("Nederbörd", "Precipitation")}</span>
                    <strong>
                      {current
                        ? num(current.data.precipitation_amount_mean)
                        : "—"}{" "}
                      mm
                    </strong>
                    <small>
                      {t("under källintervallet", "over source interval")}
                    </small>
                  </div>
                </div>
                <p className={styles.sourceState} role="status">
                  {sourceText(forecast, forecastAge, 900000)}
                  {forecast.result && (
                    <>
                      {" "}
                      · {t("Hämtad", "Retrieved")}{" "}
                      <time dateTime={forecast.result.retrievedAt}>
                        {date(forecast.result.retrievedAt)}
                      </time>
                    </>
                  )}
                </p>
                {forecast.result && (
                  <details className={styles.dataDetails}>
                    <summary>
                      {t(
                        "Om prognosens data och tider",
                        "Forecast data and timestamps",
                      )}
                    </summary>
                    <p>
                      {t("Skapad", "Created")}:{" "}
                      {date(forecast.result.data.createdTime)}
                      <br />
                      {t("Modellreferens", "Model reference")}:{" "}
                      {date(forecast.result.data.referenceTime)}
                      <br />
                      {t("Hämtad", "Retrieved")}:{" "}
                      {date(forecast.result.retrievedAt)}
                      <br />
                      {t("Närmaste rutnätspunkt", "Nearest grid point")}:{" "}
                      {forecast.result.data.geometry.coordinates[1].toFixed(4)}°
                      N,{" "}
                      {forecast.result.data.geometry.coordinates[0].toFixed(4)}°
                      E
                    </p>
                    <p>
                      {t(
                        "Prognos, inte observation. Nederbörd avser intervallet som visas i tabellen.",
                        "Forecast, not observation. Precipitation covers the interval shown in the table.",
                      )}
                    </p>
                  </details>
                )}
                {forecast.error && !forecast.result && (
                  <p className={styles.error}>
                    {t(
                      "Prognosen kunde inte hämtas. Försök uppdatera eller välj en annan plats.",
                      "Forecast unavailable. Try refreshing or select another location.",
                    )}
                  </p>
                )}
                {forecast.result && !steps.length && (
                  <p role="status">
                    {t(
                      "Inga kommande prognostider finns i svaret.",
                      "No upcoming forecast times in this response.",
                    )}
                  </p>
                )}
              </section>
              <section className={styles.mapCard}>
                <div className={styles.mapHeading}>
                  <div>
                    <p className={styles.eyebrow}>
                      {t("UTFORSKA SVERIGE", "EXPLORE SWEDEN")}
                    </p>
                    <h2>{t("Välj din utsikt", "Choose your outlook")}</h2>
                  </div>
                  <button
                    onClick={(): void => setShowMap((v) => !v)}
                    aria-expanded={showMap}
                  >
                    <MapIcon size={17} />
                    {showMap
                      ? t("Dölj karta", "Hide map")
                      : t("Visa karta", "Show map")}
                  </button>
                </div>
                {showMap ? (
                  <Suspense
                    fallback={
                      <div className={styles.mapPlaceholder}>
                        {t("Laddar karta…", "Loading map…")}
                      </div>
                    }
                  >
                    <MapView
                      lat={place.lat}
                      lon={place.lon}
                      lang={lang}
                      warnings={available}
                      onSelect={selectPoint}
                    />
                  </Suspense>
                ) : (
                  <div className={styles.mapPlaceholder}>
                    <div className={styles.mapGraphic}>
                      <MapPin size={42} />
                    </div>
                    <h3>
                      {t(
                        "Ett nytt perspektiv, en punkt bort.",
                        "A new perspective, one point away.",
                      )}
                    </h3>
                    <p>
                      {t(
                        "Öppna kartan för att välja en plats och se varningsområden.",
                        "Open the map to choose a location and explore warning areas.",
                      )}
                    </p>
                    <button onClick={(): void => setShowMap(true)}>
                      {t("Öppna kartan", "Open the map")}
                    </button>
                  </div>
                )}
                <p className={styles.mapCaption}>
                  {t(
                    "Klicka eller flytta markören. Platsval fungerar även utan karta. Kartbilder: OpenStreetMap; visat område skickas till kartleverantören.",
                    "Click or move the marker. Location controls also work without the map. Tiles: OpenStreetMap; the viewed area is sent to the tile provider.",
                  )}
                </p>
                <div className={styles.legend}>
                  <span data-level="YELLOW">{t("Gul", "Yellow")}</span>
                  <span data-level="ORANGE">{t("Orange", "Orange")}</span>
                  <span data-level="RED">{t("Röd", "Red")}</span>
                  <span data-level="MESSAGE">{t("Meddelande", "Message")}</span>
                </div>
              </section>
            </div>
            {forecast.result && (
              <TemperatureChart
                steps={steps}
                now={now}
                language={lang}
                demo={demo}
              />
            )}
            <section className={styles.tableSection}>
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>
                    {t("PLANERA DINA DAGAR", "PLAN YOUR DAYS")}
                  </p>
                  <h2>
                    {extended
                      ? t("Hela prognosen", "Full forecast")
                      : t("De närmaste 48 timmarna", "The next 48 hours")}
                  </h2>
                </div>
                <button onClick={(): void => setExtended((v) => !v)}>
                  {extended
                    ? t("Visa 48 timmar", "Show 48 hours")
                    : t("Visa hela prognosen", "Show full forecast")}
                  <ChevronDown size={16} />
                </button>
              </div>
              <p className={styles.tableNote}>
                {t(
                  "Tider i Europe/Stockholm. Längre fram blir tidsstegen glesare. Saknade värden visas som —.",
                  "Times in Europe/Stockholm. Intervals become wider further ahead. Missing values are shown as —.",
                )}
              </p>
              <div
                className={styles.tableScroll}
                role="region"
                aria-label={t(
                  "Rullbar prognostabell",
                  "Scrollable forecast table",
                )}
                tabIndex={0}
              >
                <table>
                  <caption className={styles.srOnly}>
                    {t(
                      "Prognosvärden med nederbördsintervall",
                      "Forecast values with precipitation intervals",
                    )}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("Giltig tid", "Valid time")}</th>
                      <th scope="col">°C</th>
                      <th scope="col">{t("Vind", "Wind")} m/s</th>
                      <th scope="col">{t("Vind från", "Wind from")}</th>
                      <th scope="col">{t("Nederbörd", "Precipitation")} mm</th>
                      <th scope="col">
                        {t("Nederbördsintervall", "Precipitation interval")}
                      </th>
                    </tr>
                  </thead>
                  {Array.from(stockholmDays(shownSteps), ([day, rows]) => (
                    <tbody key={day}>
                      <tr>
                        <th className={styles.day} scope="rowgroup" colSpan={6}>
                          {date(rows[0].time, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                        </th>
                      </tr>
                      {rows.map((s) => (
                        <tr key={s.time}>
                          <th scope="row">{stockholmTime(s.time)}</th>
                          <td className={styles.tempCell}>
                            {num(s.data.air_temperature)}
                          </td>
                          <td>{num(s.data.wind_speed)}</td>
                          <td>{windFrom(s.data.wind_from_direction, lang)}</td>
                          <td>{num(s.data.precipitation_amount_mean)}</td>
                          <td>
                            {intervalTime(s.intervalParametersStartTime)} –{" "}
                            {intervalTime(s.time)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
                {!shownSteps.length && (
                  <p className={styles.empty}>
                    {forecast.loading
                      ? t("Hämtar prognos…", "Loading forecast…")
                      : t("Ingen prognos att visa.", "No forecast to display.")}
                  </p>
                )}
              </div>
            </section>
          </>
        ) : (
          <section className={styles.warningSection}>
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>
                  {t(
                    "OFFICIELL INFORMATION FRÅN SMHI",
                    "OFFICIAL INFORMATION FROM SMHI",
                  )}
                </p>
                <h2>
                  {t("Varningar och meddelanden", "Warnings and messages")}
                </h2>
              </div>
              <span>
                {filtered.length} {t("områden", "areas")}
              </span>
            </div>
            <div className={styles.filters}>
              <label>
                {t("Nivå", "Level")}
                <select
                  value={level}
                  onChange={(e): void => setLevel(e.target.value)}
                >
                  <option value="ALL">{t("Alla nivåer", "All levels")}</option>
                  {["YELLOW", "ORANGE", "RED", "MESSAGE"].map((l) => (
                    <option key={l} value={l}>
                      {l === "YELLOW"
                        ? t("Gul", "Yellow")
                        : l === "RED"
                          ? t("Röd", "Red")
                          : l === "MESSAGE"
                            ? t("Meddelande", "Message")
                            : "Orange"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("Område", "Area")}
                <select
                  value={region}
                  onChange={(e): void => setRegion(e.target.value)}
                >
                  <option value="">{t("Hela Sverige", "All of Sweden")}</option>
                  {regions.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      {translated(r, lang).text}
                    </option>
                  ))}
                </select>
              </label>
              <button
                onClick={(): void => {
                  setLevel("ALL");
                  setRegion("");
                }}
              >
                {t("Rensa filter", "Clear filters")}
              </button>
            </div>
            <p role="status" className={styles.sourceState}>
              {sourceText(warnings, warningAge, 300000)}
            </p>
            {filtered.map((w) => (
              <article className={styles.warningItem} key={w.key}>
                <div className={styles.warningItemTop}>
                  <span className={styles.level} data-level={w.level.code}>
                    {text(w.level)}
                  </span>
                  <span>
                    {contains(w.geometry, place.lon, place.lat) === true
                      ? t("Vald punkt", "Selected point")
                      : w.geometry === null
                        ? t(
                            "Platsmatchning saknas",
                            "Location matching unavailable",
                          )
                        : ""}
                  </span>
                </div>
                <h3>{text(w.event)}</h3>
                <p>{text(w.name)}</p>
                <p className={styles.validity}>
                  {t("Gäller", "Valid")}: {date(w.start)} –{" "}
                  {w.end
                    ? date(w.end)
                    : t("Sluttid saknas", "No end time supplied")}
                </p>
                <details>
                  <summary>
                    {t("Läs hela meddelandet", "Read full message")}
                  </summary>
                  <p>
                    {t("Publicerad", "Published")}: {date(w.published)}
                  </p>
                  {w.descriptions.map((d, index) => (
                    <section key={index}>
                      <h4>{text(d.title)}</h4>
                      <p className={styles.officialText}>{text(d.text)}</p>
                    </section>
                  ))}
                </details>
              </article>
            ))}
            {!filtered.length && (
              <p className={styles.empty}>
                {warnings.loading
                  ? t("Hämtar varningar…", "Loading warnings…")
                  : warnings.error || !warnings.result
                    ? t(
                        "Varningar kan inte visas. Försök uppdatera.",
                        "Warnings cannot be displayed. Try refreshing.",
                      )
                    : warnings.result.stale ||
                        warnings.result.refreshFailed ||
                        (!demo && warningAge >= 300000)
                      ? t(
                          "Varningsläget kan inte bekräftas med aktuella data. Inga varningar matchar filtren i senast hämtade data. Försök uppdatera eller kontrollera SMHI.",
                          "Current warning conditions cannot be confirmed. No warnings match the filters in the last retrieved data. Try refreshing or check SMHI.",
                        )
                      : t(
                          "Inga varningar eller meddelanden i hämtade data matchar valt område och vald nivå.",
                          "No warnings or messages in the retrieved data match the selected area and level.",
                        )}
              </p>
            )}
          </section>
        )}
        <details className={styles.help}>
          <summary>
            {t("Så använder du Väderläge", "How to use Väderläge")}
          </summary>
          <p>
            {t(
              "Välj en plats i listan, ange koordinater eller öppna kartan. Tabellen visar prognoser vid källans tidssteg, inte uppmätta värden. Nederbörd är mängden under det angivna intervallet. Varningsvyn visar SMHI:s originaltext. Saknas översättning visas originalspråket med en etikett.",
              "Choose a listed place, enter coordinates or open the map. The table shows forecasts at source time steps, not measured conditions. Precipitation is the amount over the stated interval. The warnings view preserves SMHI wording. Missing translations show the original language with a label.",
            )}
          </p>
          <p>
            {t(
              "Vid fel kan senast kända data ligga kvar med en tydlig etikett. Det betyder inte att varningsläget är aktuellt. Använd Uppdatera för att försöka igen.",
              "After an error, last-known data may remain with a clear label. This does not confirm current warning conditions. Use Refresh to try again.",
            )}
          </p>
        </details>
      </main>
      <footer className={styles.footer}>
        <div>
          <span className={styles.wordmark} role="img" aria-label="Northern Logic Labs" />
          <strong>Secure by design. Driven by curiosity.</strong>
          <p>
            {t(
              "Version 0.3.1 · Fristående vädertjänst. Inte en officiell SMHI-tjänst.",
              "Version 0.3.1 · Independent weather app. Not an official SMHI service.",
            )}
          </p>
        </div>
        <div>
          <a
            href="https://www.smhi.se/vader/prognoser-och-varningar/varningar-och-meddelanden/varningar"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Officiella varningar hos SMHI", "Official warnings at SMHI")}
            {t(" (ny flik)", " (new tab)")}
          </a>
          <a
            href="https://www.geonames.org/"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t(
              "Orter: GeoNames (bearbetade, ny flik)",
              "Places: GeoNames (adapted, new tab)",
            )}
          </a>
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            CC BY 4.0{t(" (ny flik)", " (new tab)")}
          </a>
          <a
            href="https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Data: SMHI · Användningsvillkor", "Data: SMHI · Terms of use")}
            {t(" (ny flik)", " (new tab)")}
          </a>
        </div>
      </footer>
    </div>
  );
}
