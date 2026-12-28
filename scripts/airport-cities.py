"""python scripts/airport-cities.py airports.csv (https://ourairports.com/data/, public domain)."""
import csv
import sys
from pathlib import Path

places = {}
with open(sys.argv[1], encoding="utf-8-sig", newline="") as source:
    for row in csv.DictReader(source):
        if row["type"] not in {"large_airport", "medium_airport", "small_airport", "seaplane_base"}:
            continue
        city = " ".join((row["municipality"].strip() or row["name"]).split())
        country = row["iso_country"]
        key = (country, city.casefold())
        name, codes = places.setdefault(key, (city, set()))
        if row["iata_code"]:
            codes.add(row["iata_code"])
target = Path(__file__).resolve().parents[1] / "src/data/airport-cities.txt"
with target.open("w", encoding="utf-8", newline="\n") as output:
    for (country, _), (name, codes) in sorted(places.items()):
        print(country, name, *sorted(codes), sep="\t", file=output)
