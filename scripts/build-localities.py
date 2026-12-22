"""Build the local search catalogue from GeoNames SE.zip (CC BY 4.0)."""
import json
from pathlib import Path
import sys
from zipfile import ZipFile

app = Path(__file__).resolve().parents[1]
with ZipFile(sys.argv[1]) as archive:
    records = [line.decode("utf8").split("\t") for line in archive.open("SE.txt")]

municipalities = {}
counties = {}
for row in records:
    if row[7] == "ADM2":
        code = row[11]
        municipalities[code] = row[1].replace(" Kommun", " kommun")
        counties[row[10]] = int(code[:2])

if len(municipalities) != 290 or len(counties) != 21:
    raise ValueError("Check administrative coverage before updating")

places = []
seen = set()
for row in sorted(records, key=lambda r: -int(r[14] or 0)):
    if row[7] not in {"PPLC", "PPLA", "PPLA2", "PPLA3", "PPL", "PPLX", "PPLL"}:
        continue
    name = "Göteborg" if row[1] == "Gothenburg" else row[1].strip()
    lat, lon = (round(float(value), 4) for value in row[4:6])
    if not (55 <= lat <= 70 and 10 <= lon <= 25) or (name, lat, lon) in seen:
        continue
    seen.add((name, lat, lon))
    county = counties.get(row[10])
    if not county:
        continue
    code = row[11] if row[11] in municipalities else ""
    places.append([name, lat, lon, code, county])

output = {"municipalities": municipalities, "places": places}
(app / "public" / "localities.json").write_text(
    json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8"
)
print(len(places), "places,", len({p[3] for p in places if p[3]}), "municipalities")
