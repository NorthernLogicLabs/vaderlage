"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker, LayerGroup } from "leaflet";
import type { Language, WarningArea } from "../lib/weather";
import { translated } from "../lib/weather";
import "leaflet/dist/leaflet.css";

interface Props {
  lat: number;
  lon: number;
  lang: Language;
  warnings: WarningArea[];
  onSelect: (lat: number, lon: number) => void;
}
export default function WeatherMap({
  lat,
  lon,
  lang,
  warnings,
  onSelect,
}: Props): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const layers = useRef<LayerGroup | null>(null);
  const callback = useRef(onSelect);
  useEffect(() => {
    callback.current = onSelect;
  }, [onSelect]);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    let disposed = false;
    void import("leaflet").then((L): void => {
      if (disposed || !host.current) return;
      const instance = L.map(host.current, { scrollWheelZoom: false }).setView(
        [lat, lon],
        5,
      );
      map.current = instance;
      const tiles = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 18,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        },
      ).addTo(instance);
      tiles.on("tileerror", (): void => setTileError(true));
      const pin = L.marker([lat, lon], {
        draggable: true,
        alt: "Selected forecast location",
        icon: L.divIcon({
          className: "location-pin",
          html: '<span aria-hidden="true"></span>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
      }).addTo(instance);
      marker.current = pin;
      pin.on("dragend", (): void => {
        const p = pin.getLatLng();
        callback.current(p.lat, p.lng);
      });
      instance.on("click", (event: L.LeafletMouseEvent): void =>
        callback.current(event.latlng.lat, event.latlng.lng),
      );
      layers.current = L.layerGroup().addTo(instance);
    });
    return (): void => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
      layers.current = null;
    };
    // Initial map creation only. Subsequent location/language/layer changes are separate effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let disposed = false;
    void import("leaflet").then((L): void => {
      if (disposed || !map.current || !layers.current) return;
      marker.current?.setLatLng([lat, lon]);
      if (!map.current.getBounds().contains([lat, lon]))
        map.current.panTo([lat, lon]);
      layers.current.clearLayers();
      for (const warning of warnings)
        if (warning.geometry) {
          const colour =
            warning.level.code === "RED"
              ? "#b42318"
              : warning.level.code === "ORANGE"
                ? "#b45309"
                : warning.level.code === "YELLOW"
                  ? "#a87800"
                  : "#216482";
          const label = document.createElement("span");
          label.textContent = `${translated(warning.level, lang).text}: ${translated(warning.event, lang).text} · ${translated(warning.name, lang).text}`;
          L.geoJSON(warning.geometry, {
            style: { color: colour, weight: 2, fillOpacity: 0.15 },
          })
            .bindPopup(label)
            .addTo(layers.current);
        }
      const controls = host.current?.querySelectorAll<HTMLAnchorElement>(
        ".leaflet-control-zoom a",
      );
      controls?.forEach((element, index): void => {
        element.setAttribute(
          "aria-label",
          index === 0
            ? lang === "sv"
              ? "Zooma in"
              : "Zoom in"
            : lang === "sv"
              ? "Zooma ut"
              : "Zoom out",
        );
      });
      const pinElement = marker.current?.getElement();
      if (pinElement)
        pinElement.setAttribute(
          "aria-label",
          lang === "sv" ? "Vald prognosplats" : "Selected forecast location",
        );
    });
    return (): void => {
      disposed = true;
    };
  }, [lat, lon, lang, warnings]);
  return (
    <div className="map-wrap">
      <div
        ref={host}
        className="map"
        aria-label={
          lang === "sv"
            ? "Karta: välj prognosplats"
            : "Map: choose forecast location"
        }
      />
      {tileError && (
        <p className="map-status" role="status">
          {lang === "sv"
            ? "Bakgrundskartan kunde inte laddas. Platsval och prognos fungerar fortfarande."
            : "Map tiles could not load. Location controls and forecasts still work."}
        </p>
      )}
    </div>
  );
}
