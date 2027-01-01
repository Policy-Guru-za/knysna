"""Rebuild the Knysna station table. Run with Python 3, UTide==0.4.0 and the TICON-4 CSV path."""
import csv
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from utide.harmonics import const, sat, shallow

# M. Hart-Davis, D. Dettmering & F. Seitz, TICON-4 (2025), CC BY 4.0.
# https://doi.org/10.17882/109129  UTide terms in lib/tides/UTIDE-LICENSE.txt.
path = Path(sys.argv[1])
if hashlib.sha256(path.read_bytes()).hexdigest() != 'cea4a8d11cea3d7a5db02d3b75662c32a1459c262c4427b0eb28bb4fca5de366':
    raise ValueError("Source changed. Check station, constituents and units before updating.")
with path.open() as file:
    station = {row["con"]: row for row in csv.DictReader(file)
               if row['tide_gauge_name'] == 'knysna-186a-zaf-uhslc_rq'}

# Use the exact-name intersection. Exclude ambiguous aliases.
indices = [i for i, name in enumerate(const.name) if name in station]
assert len(indices) == 37 and len(station) == 50
indices.sort(key=lambda i: bool(np.isfinite(const.ishallow[i])))
s = np.sin(np.deg2rad(float(station['M2']['lat'])))
ratios = sat.amprat.copy()
ratios[sat.ilatfac == 1] *= 0.36309 * (1 - 5 * s**2) / s
ratios[sat.ilatfac == 2] *= 2.59808 * s
terms = []
for i in indices:
    name = const.name[i]
    row = station[name]
    term = dict(name=name, metres=round(float(row["amp"]) / 100, 8), lag=float(row["pha"]))
    if np.isfinite(const.ishallow[i]):
        start = int(const.ishallow[i]) - 1
        parents = [[indices.index(shallow.iname[j]-1), int(shallow.coef[j])]
                   for j in range(start, start + int(const.nshallow[i]))]
        assert all(index < len(terms) for index, _ in parents)
        term.update(parents=parents)
    else:
        satellites = [[*sat.deldood[j].tolist(), sat.phcorr[j], round(ratios[j], 12)]
                      for j in np.where(sat.iconst == i + 1)[0]]
        term.update(doodson=const.doodson[i].astype(int).tolist(), semi=const.semi[i], satellites=satellites)
    terms.append(json.dumps(term, allow_nan=False, separators=(',', ':')))
(Path(__file__).resolve().parents[1] / 'lib/tides/knysna.json').write_text(
    '[\n  ' + ',\n  '.join(terms) + '\n]\n')
