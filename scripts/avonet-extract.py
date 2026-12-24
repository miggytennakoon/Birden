#!/usr/bin/env python3
"""Extract AVONET (Tobias et al. 2022, CC BY 4.0) eBird-taxonomy body mass, tail, bill, leg length + habitat.
Source: https://figshare.com/articles/dataset/16586228  (file "AVONET Supplementary dataset 1.xlsx")
Usage: python3 -I scripts/avonet-extract.py /path/to/avonet.xlsx  > writes scripts/.cache/avonet.json
"""
import json, os, sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1], read_only=True)
ws = wb["AVONET2_eBird"]
rows = ws.iter_rows(values_only=True)
hdr = next(rows); ix = {h: i for i, h in enumerate(hdr)}
out = {}
for r in rows:
    sp = r[ix["Species2"]]
    if not sp: continue
    def num(h):
        try: return round(float(r[ix[h]]), 1)
        except (TypeError, ValueError): return None
    m = num("Mass")
    if m is None: continue
    # v111: t tail, b bill, l leg (mm), so scripts/avonet-match.mjs can work out how long a bird looks.
    out[sp] = {"m": m, "t": num("Tail.Length"), "b": num("Beak.Length_Culmen"), "l": num("Tarsus.Length"), "fam": r[ix["Family2"]], "hab": r[ix["Habitat"]], "life": r[ix["Primary.Lifestyle"]]}
os.makedirs(os.path.join(os.path.dirname(__file__), ".cache"), exist_ok=True)
p = os.path.join(os.path.dirname(__file__), ".cache", "avonet.json")
json.dump(out, open(p, "w"))
print(len(out), "species ->", p)
