# Official fixture provenance

Retrieved 23 November 2026 using unauthenticated HTTPS requests. These files retain the original data and timestamps. Data: SMHI. [Terms](https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning).

| File | Source | Use |
| --- | --- | --- |
| forecast.json | https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/geotype/point/lon/18.0686/lat/59.3293/data.json | Saved Stockholm forecast, not live conditions. |
| warnings-test.json | https://opendata-download-warnings.smhi.se/ibww/test/test_2.json | Official historical test warnings. Never current warnings. |
| parameters.json | https://opendata-download-metfcst.smhi.se/api/category/snow1g/version/1/parameter.json | Parameter names, units and missing-value marker. |
| metadata.json | https://opendata-download-warnings.smhi.se/ibww/api/version/1/metadata.json | Metadata discovery links. |
| warning-areas.json | https://opendata-download-warnings.smhi.se/ibww/api/version/1/metadata/area.json | Production area catalogue: only official id/sv/en/code fields retained; geometry omitted. Retrieved 23 November 2026. All 21 counties and 18 sea/lake districts remain selectable without active warnings. Refresh this snapshot when SMHI changes its catalogue; unfamiliar IDs in warning responses are merged into the selector automatically. |

Demo mode uses the two datasets above without redating them; a fixed clock of 2026-11-23T17:00:00Z keeps the forecast demonstration repeatable. Historical test warnings remain dated 2021 and are explicitly identified. The saved forecast remains Stockholm-specific even when the selected map point changes. Production failures never activate demo mode.
