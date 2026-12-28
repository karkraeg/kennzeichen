# Data licence

The files in `data/` and `docs/` are derived from the dataset

> **Verwaltungsgebiete 1:250 000 (VG250), Stand 01.01.2026**
> © GeoBasis-DE / BKG (2026)
> https://gdz.bkg.bund.de/index.php/default/verwaltungsgebiete-1-250-000-stand-01-01-vg250-01-01.html

published by the Bundesamt für Kartographie und Geodäsie (BKG) under the
**Datenlizenz Deutschland – Namensnennung – Version 2.0** (dl-de/by-2-0),
https://www.govdata.de/dl-de/by-2-0.

The derived files are distributed under the same licence.

## Changes made to the source data

- Geometries simplified (weighted Visvalingam via mapshaper), re-projected from ETRS89/UTM32N to WGS84,
  and projected to SVG paths (Mercator).
- Small, remote polygon parts removed from the per-Kreis silhouettes (`silhouetten.json` only).
- Derived from the VG250 layers: neighbourhood between Kreise, position on the national border, sea coast,
  number of Gemeinden, land area, centroids and a unique display label.

## Attribution when you use the data

Show this wherever the data is visible (map footer, chart source line, imprint):

> Kreisgrenzen: © GeoBasis-DE / BKG (2026), dl-de/by-2-0, verändert

The same text is in `data/meta.json` (`attribution`, `licence`, `licenceUrl`, `changes`) for use in code.
The BKG does not endorse this package or any use of it.
