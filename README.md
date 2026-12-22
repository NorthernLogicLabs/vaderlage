# Väderläge

A Swedish and English weather app for planning the next few days in Sweden. Search by place, enter coordinates or select a point on the map. The app combines SMHI forecasts with official warnings and messages.

## Try it locally

Use Node.js 22.13 or newer and npm. In the repository root run `npm ci`, then `npm run dev -- --host 127.0.0.1`. Open the local URL printed by the server. Stop with Ctrl+C. Live data requires outbound HTTPS access to SMHI. No personal account or weather API key is required for local use.

- Type **Sund** and select a suggestion. **Malmo** finds Malmö. **Sundby, Ekero** narrows the search by municipality. Use arrow keys and Enter or click a match.
- Compare the 24-hour temperature graph with the time-stamped table. Times use Europe/Stockholm. The table shows wind from its source direction and precipitation over the stated interval.
- Filter warnings by area or level. Failed retrieval and last-known data have separate status messages. Check [SMHI](https://www.smhi.se/) for official information.
- Demo mode uses a saved Stockholm forecast from 23 November 2026 and historical warning examples from 2021. These examples do not describe current conditions.

## How it works

The React and TypeScript interface runs on Vinext. Same-origin server routes validate coordinates and SMHI responses using Zod. Forecast data can be reused for 15 minutes and warning data for five minutes. Search runs locally in the browser. Forecast requests contain the selected coordinates. Opening the optional map requests tiles from OpenStreetMap.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` from the repository root. Tests cover missing readings, clock changes, stale data, region selection and location search. This source snapshot is configured for local development. Hosting requires a deployment configuration of your own.

## Sources and acknowledgements

- Forecasts and warnings come from [SMHI Open Data](https://opendata.smhi.se/). See [fixture provenance](fixtures/README.md) and [SMHI terms](https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning).
- Place data adapted from [GeoNames Sweden](https://download.geonames.org/export/dump/SE.zip), retrieved 22 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The catalogue filters populated places, rounds coordinates and joins administrative areas. Coverage and accuracy vary. Regenerate with `python scripts/build-localities.py /path/to/SE.zip` and rerun the tests.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), displayed with Leaflet. Third-party notices are retained with the source.
- Built with AI assistance for implementation, debugging, test design and documentation. Project direction, feature choices and hands-on review were led by the project owner.

## Licence

The original Väderläge code and documentation are available under the [MIT Licence](LICENSE). Copyright (c) 2026 Northern Logic Labs.

Third-party software, map tiles and datasets retain their own licences. Preserve the accompanying notices when redistributing them. The [SMHI conditions](https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning) require attribution and prohibit altering official impact-based warnings and messages. The adapted GeoNames place catalogue is covered by [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
