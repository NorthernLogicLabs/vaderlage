import { useEffect, useState } from "react";
import {
  buildIndex,
  findPlaces,
  lookupKey,
  presets,
  type Place,
  type Locality,
} from "../lib/localities";
import type { Language } from "../lib/weather";
import styles from "./weather.module.css";

interface CatalogueState {
  index: Locality[];
  failed: boolean;
}

interface Props extends CatalogueState {
  selected: Place;
  choose: (place: Place) => void;
  lang: Language;
}

export default function PlaceSearch({
  index,
  failed,
  selected,
  choose,
  lang,
}: Props): React.JSX.Element {
  const sv = lang === "sv";
  const [draft, setQuery] = useState<string | null>(null);
  const query = draft ?? selected.name;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [invalid, setInvalid] = useState(false);
  const results = open ? findPlaces(index, query) : [];
  const expanded = open && results.length > 0;
  function close(): void {
    setOpen(false);
    setActive(-1);
  }
  function select(place: Place): void {
    setQuery(null);
    setInvalid(false);
    close();
    choose(place);
  }
  function submit(): void {
    const key = lookupKey(query);
    const matches = findPlaces(index, query);
    const exact = matches.filter(
      (item) => item.key === key.split(",")[0].trim(),
    );
    const shortcut = presets.find((p) => lookupKey(p.name) === key);
    const place =
      results[active] ??
      (draft === null ? selected : shortcut) ??
      (exact.length === 1
        ? exact[0]
        : matches.length === 1
          ? matches[0]
          : undefined);
    if (place) select(place);
    else {
      setInvalid(true);
      setOpen(true);
    }
  }
  return (
    <form
      onSubmit={(event): void => {
        event.preventDefault();
        submit();
      }}
      onBlur={(event): void => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <label htmlFor="place">
        {sv ? "VAR VILL DU SE VÄDRET?" : "WHERE ARE YOU HEADING?"}
      </label>
      <div className={styles.searchRow}>
        <input
          id="place"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls="place-list"
          aria-activedescendant={
            expanded && active >= 0 ? "place-" + active : undefined
          }
          aria-invalid={invalid}
          aria-describedby={invalid ? "place-feedback" : undefined}
          autoComplete="off"
          maxLength={100}
          value={query}
          onFocus={(event): void => {
            event.target.select();
            setOpen(true);
          }}
          onClick={(): void => setOpen(true)}
          onChange={(event): void => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(-1);
            setInvalid(false);
          }}
          onKeyDown={(event): void => {
            if (event.key === "Escape") {
              close();
              setInvalid(false);
              return;
            }
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            setOpen(true);
            const count = findPlaces(index, query).length;
            if (!count) return;
            const next =
              event.key === "ArrowDown"
                ? (active + 1) % count
                : active <= 0
                  ? count - 1
                  : active - 1;
            setActive(next);
            requestAnimationFrame(() =>
              document
                .getElementById("place-" + next)
                ?.scrollIntoView({ block: "nearest" }),
            );
          }}
        />
        <button type="submit">{sv ? "Visa" : "Show"}</button>
        <ul
          id="place-list"
          role="listbox"
          aria-label={sv ? "Orter" : "Places"}
          hidden={!expanded}
          className={styles.suggestions}
        >
          {results.map((item, i) => (
            <li
              key={item.name + ":" + item.lat + ":" + item.lon}
              id={"place-" + i}
              role="option"
              aria-selected={active === i}
              onMouseDown={(e): void => e.preventDefault()}
              onClick={(): void => select(item)}
            >
              <strong>{item.name}</strong>
              <span>
                {item.municipality && item.municipality + " · "}
                {sv ? item.county.sv : item.county.en}
                {(!item.municipality || item.duplicate) &&
                  " · " + item.lat + "° N, " + item.lon + "° E"}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div id="place-feedback" role="status" className={styles.searchFeedback}>
        {failed
          ? sv
            ? "Ortslistan kunde inte laddas. Använd en förvald ort eller kartan."
            : "Place list unavailable. Use a preset or the map."
          : open && !index.length
            ? sv
              ? "Hämtar orter…"
              : "Loading places…"
            : open && !results.length
              ? sv
                ? "Ingen träff. Prova en annan stavning eller kartan."
                : "No matches. Try another spelling or the map."
              : invalid
                ? sv
                  ? "Välj en ort i listan."
                  : "Choose a place from the list."
                : null}
      </div>
    </form>
  );
}

export function useLocalities(): CatalogueState {
  const [index, setIndex] = useState<Locality[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const response = await fetch("/localities.json", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("localities");
        const data: unknown = await response.json();
        if (!controller.signal.aborted) setIndex(buildIndex(data));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return (): void => controller.abort();
  }, []);
  return { index, failed };
}
