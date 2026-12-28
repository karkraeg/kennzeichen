// Bremse gegen das Durchprobieren von Kennwörtern, nur im Arbeitsspeicher (docs/08-sicherheit.md).

export class Drossel {
  /** Schlüssel -> Zeitpunkte der Versuche. Die Reihenfolge der Map ist zugleich die der letzten Nutzung. */
  #eintraege = new Map<string, number[]>();
  readonly max: number;
  readonly fensterMs: number;
  readonly obergrenze: number;

  constructor(max = 10, fensterMs = 15 * 60 * 1000, obergrenze = 10_000) {
    this.max = max;
    this.fensterMs = fensterMs;
    this.obergrenze = obergrenze;
  }

  get groesse(): number {
    return this.#eintraege.size;
  }

  /**
   * Bucht einen Versuch für alle Schlüssel und liefert 0. Ist einer ausgeschöpft, wird nichts gebucht und
   * die Wartezeit in Sekunden geliefert. Gebucht wird vor der Kennwortprüfung, sonst kämen beliebig viele
   * gleichzeitige Anfragen durch. Nach Erfolg nimmt `zuruecknehmen` die Buchung wieder heraus.
   */
  versuchen(schluessel: string[], jetzt: number): number {
    let warte = 0;
    for (const s of schluessel) {
      const zeiten = this.#gueltige(s, jetzt);
      if (zeiten.length >= this.max) warte = Math.max(warte, Math.ceil((zeiten[0]! + this.fensterMs - jetzt) / 1000));
    }
    if (warte > 0) return warte;
    for (const s of schluessel) {
      const zeiten = this.#gueltige(s, jetzt);
      zeiten.push(jetzt);
      this.#eintraege.delete(s);
      this.#eintraege.set(s, zeiten);
      if (this.#eintraege.size > this.obergrenze) this.#eintraege.delete(this.#eintraege.keys().next().value!);
    }
    return 0;
  }

  zuruecknehmen(schluessel: string[], jetzt: number): void {
    for (const s of schluessel) {
      const zeiten = this.#eintraege.get(s);
      const i = zeiten?.lastIndexOf(jetzt) ?? -1;
      if (i >= 0) zeiten!.splice(i, 1);
      if (zeiten?.length === 0) this.#eintraege.delete(s);
    }
  }

  #gueltige(schluessel: string, jetzt: number): number[] {
    return (this.#eintraege.get(schluessel) ?? []).filter((z) => z > jetzt - this.fensterMs);
  }
}
