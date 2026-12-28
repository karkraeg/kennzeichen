// Ergebnis wie beim Abspielen aller Sichtungen in zeitlicher Folge, siehe docs/04-spielregeln.md.
// Alle 20.000 zu sortieren wäre zu teuer: Die Regeln hängen nur an der ersten Sichtung je Kürzel
// und bei „Erfolg je Kürzel“ an der n-ten.
import type { Auswertung, Erfolg, Kreis, Kuerzel, Sichtung, Stammdaten, Stufe } from './typen.ts';
import { stufeVon } from './stufen.ts';

const TAG_MS = 86_400_000;

export type Index = {
  kuerzel: Map<string, Kuerzel>;
  kreise: Map<string, Kreis>;
  /** Kreise je Erfolg der Art `kreise`, nach Erfolg-Id */
  kreisMengen: Map<string, Set<string>>;
  /** Kürzel je Bundesland */
  laender: Map<string, { name: string; anzahl: number }>;
};

const speicher = new WeakMap<Stammdaten, Index>();

/** Baut die Nachschlagetabellen einmal je Stammdaten-Objekt. Die Stammdaten dürfen danach nicht verändert werden. */
export function indexieren(stammdaten: Stammdaten): Index {
  let index = speicher.get(stammdaten);
  if (index) return index;
  index = {
    kuerzel: new Map(stammdaten.kuerzel.map((k) => [k.code, k])),
    kreise: new Map(stammdaten.kreise.map((k) => [k.ags, k])),
    kreisMengen: new Map(),
    laender: new Map()
  };
  for (const { id, regel } of stammdaten.erfolge) {
    if (regel.art !== 'kreise') continue;
    const { merkmal, ags } = regel;
    index.kreisMengen.set(id, new Set(merkmal ? stammdaten.kreise.filter((k) => k[merkmal]).map((k) => k.ags) : ags));
  }
  for (const k of stammdaten.kuerzel) {
    const land = index.laender.get(k.bl);
    if (land) land.anzahl++;
    else index.laender.set(k.bl, { name: k.land, anzahl: 1 });
  }
  speicher.set(stammdaten, index);
  return index;
}

/** Nachbarn aller Kreise, die ein Hauptkürzel mit dem Heimatkreis teilen, ohne diese selbst. */
function nachbarschaft(index: Index, heimat: string): Set<string> {
  const eigene = new Set<string>();
  const start = index.kreise.get(heimat);
  if (!start) return eigene;
  eigene.add(heimat);
  for (const code of start.kuerzel) {
    const k = index.kuerzel.get(code);
    if (k?.haupt) for (const ags of k.kreise) eigene.add(ags);
  }
  const nachbarn = new Set<string>();
  for (const ags of eigene) for (const n of index.kreise.get(ags)?.nachbarn ?? []) if (!eigene.has(n)) nachbarn.add(n);
  return nachbarn;
}

/** Zwischenstand eines Erfolgs. `dazu` nimmt ein erstmals gesehenes Kürzel auf und liefert den neuen Stand. */
type Zaehlwerk = { stand: number; ziel: number; dazu: (k: Kuerzel, tag: string) => void };

function zaehlwerk(erfolg: Erfolg, index: Index, heimat: string): Zaehlwerk {
  const regel = erfolg.regel;
  const werk: Zaehlwerk = { stand: 0, ziel: 'ziel' in regel ? regel.ziel : 0, dazu: () => {} };
  switch (regel.art) {
    case 'anzahl':
      werk.dazu = () => void werk.stand++;
      break;
    case 'neuAmTag': {
      const jeTag = new Map<string, number>();
      werk.dazu = (_, tag) => {
        const n = (jeTag.get(tag) ?? 0) + 1;
        jeTag.set(tag, n);
        werk.stand = Math.max(werk.stand, n);
      };
      break;
    }
    case 'laender': {
      const gesehen = new Set<string>();
      werk.dazu = (k) => void (werk.stand = gesehen.add(k.bl).size);
      break;
    }
    case 'kreise':
    case 'nachbarn': {
      const gesucht = regel.art === 'nachbarn' ? nachbarschaft(index, heimat) : index.kreisMengen.get(erfolg.id)!;
      if (regel.art === 'nachbarn') werk.ziel = gesucht.size;
      const getroffen = new Set<string>();
      werk.dazu = (k) => {
        for (const ags of k.kreise) if (gesucht.has(ags)) getroffen.add(ags);
        werk.stand = getroffen.size;
      };
      break;
    }
    case 'punktwert':
      werk.dazu = (k) => void (k.punkte >= regel.mindestens && werk.stand++);
      break;
    case 'landKomplett': {
      // Angezeigt wird das Land mit dem höchsten Anteil, bei Gleichstand das alphabetisch erste.
      const laender = [...index.laender]
        .filter(([bl]) => !regel.ausser.includes(bl))
        .sort(([, a], [, b]) => a.name.localeCompare(b.name, 'de'))
        .map(([bl, l]) => ({ bl, gesamt: l.anzahl, gesammelt: 0 }));
      let bestes = laender[0];
      werk.ziel = bestes?.gesamt ?? 0;
      werk.dazu = (k) => {
        const i = laender.findIndex((l) => l.bl === k.bl);
        const land = laender[i];
        if (!land || !bestes) return;
        land.gesammelt++;
        // Vergleich der Anteile über Kreuz, ohne Rundungsfehler
        const vorsprung = land.gesammelt * bestes.gesamt - bestes.gesammelt * land.gesamt;
        if (vorsprung > 0 || (vorsprung === 0 && i < laender.indexOf(bestes))) bestes = land;
        werk.stand = bestes.gesammelt;
        werk.ziel = bestes.gesamt;
      };
      break;
    }
    case 'jeKuerzel':
      break;
  }
  return werk;
}

/** Nach `am`, bei Gleichstand nach `id`. */
function reihenfolge(a: Sichtung, b: Sichtung): number {
  return a.am - b.am || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function auswerten(sichtungen: readonly Sichtung[], stammdaten: Stammdaten, heimat: string, jetzt: number): Auswertung {
  const index = indexieren(stammdaten);
  const werke: { id: string; rang: number; offen: boolean; werk: Zaehlwerk }[] = [];
  const jeKuerzel: { id: string; rang: number; ziel: number }[] = [];
  stammdaten.erfolge.forEach((erfolg, rang) => {
    if (erfolg.regel.art === 'jeKuerzel') jeKuerzel.push({ id: erfolg.id, rang, ziel: erfolg.regel.ziel });
    else werke.push({ id: erfolg.id, rang, offen: true, werk: zaehlwerk(erfolg, index, heimat) });
  });

  type Stand = { kuerzel: Kuerzel; erste: Sichtung; tage: Set<string>; alle: Sichtung[] };
  const staende = new Map<string, Stand>();
  for (const s of sichtungen) {
    if (s.geloescht !== 0) continue;
    const stand = staende.get(s.code);
    if (stand) {
      stand.alle.push(s);
      stand.tage.add(s.tag);
      if (reihenfolge(s, stand.erste) < 0) stand.erste = s;
    } else {
      const k = index.kuerzel.get(s.code);
      if (k) staende.set(s.code, { kuerzel: k, erste: s, tage: new Set([s.tag]), alle: [s] });
    }
  }
  const folge = [...staende.values()].sort((a, b) => reihenfolge(a.erste, b.erste));

  const freigeschaltet: { id: string; rang: number; durch: Sichtung }[] = [];
  let punkte = 0;
  // Nur ein neues Kürzel kann die Zwischenstände verändern.
  for (const stand of folge) {
    const { kuerzel: k, erste } = stand;
    // Punktwert für die erste Sichtung, je 1 Punkt für jeden weiteren Tag
    punkte += k.punkte + stand.tage.size - 1;
    for (const w of werke) {
      w.werk.dazu(k, erste.tag);
      if (w.offen && w.werk.ziel > 0 && w.werk.stand >= w.werk.ziel) {
        w.offen = false;
        freigeschaltet.push({ id: w.id, rang: w.rang, durch: erste });
      }
    }
    for (const e of jeKuerzel) {
      if (stand.alle.length < e.ziel) continue;
      stand.alle.sort(reihenfolge);
      freigeschaltet.push({ id: `${e.id}:${k.code}`, rang: e.rang, durch: stand.alle[e.ziel - 1]! });
    }
  }

  const zaehler: Record<string, number> = {};
  const stufen: Record<string, Stufe> = {};
  const neu: string[] = [];
  const kreisZaehler = new Map<string, number>();
  for (const { kuerzel: k, erste, alle } of folge) {
    const n = alle.length;
    zaehler[k.code] = n;
    stufen[k.code] = stufeVon(n);
    if (jetzt - erste.am <= TAG_MS) neu.push(k.code);
    for (const ags of k.kreise) kreisZaehler.set(ags, (kreisZaehler.get(ags) ?? 0) + n);
  }
  const kreisStufen: Record<string, Stufe> = {};
  for (const [ags, n] of kreisZaehler) kreisStufen[ags] = stufeVon(n);

  return {
    zaehler,
    punkte,
    gesammelt: staende.size,
    stufen,
    kreisStufen,
    neu: neu.sort(),
    fortschritt: Object.fromEntries(werke.map((w) => [w.id, { stand: w.werk.stand, ziel: w.werk.ziel }])),
    freigeschaltet: freigeschaltet
      .sort((a, b) => a.durch.am - b.durch.am || a.rang - b.rang || reihenfolge(a.durch, b.durch))
      .map(({ id, durch }) => ({ id, am: durch.am }))
  };
}
