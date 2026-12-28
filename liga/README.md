# Kart-Liga

Turnier- und Ranglisten-App für Mario Kart 8 Deluxe: ich als Yoshi gegen die 49 übrigen Figuren als COM-Fahrer, bis zu zwölf pro Rennen, mit Streckenabstimmung,
eigener MMR je Spielmodus, COM-Simulation, Saisons und Statistiken.

`../liga.html` ist die fertige App in einer Datei. Sie läuft offline und speichert alles in der IndexedDB des Browsers.
Sicherungen zum Mitnehmen gibt es unter Einstellungen, Daten.

```
npm install
npm test        # Kernlogik
npm run build   # erzeugt ../liga.html
```

## Aufbau

| Ordner | Aufgabe |
|---|---|
| `src/data` | Strecken, Items, Figuren, Lieblingsstrecken (`themes.js`), Standardwerte. Weitere Spiele kommen als Eintrag in `GAMES` dazu. |
| `src/core/mmr.js` | MMR-Berechnung, kennt keine Simulation |
| `src/core/simulate.js` | Renn-Simulation, liefert nur eine Zielreihenfolge |
| `src/core/voting.js` | Stimmen der COMs und Auslosung |
| `src/core/league.js` | leitet den Ligastand aus der Rennfolge ab, prüft Rennen |
| `src/core/ranks.js`, `stats.js` | Ränge, Auswertungen |
| `src/db.js`, `src/store.js` | Speicherung und alle ändernden Aktionen |
| `src/ui` | Oberfläche |

## Datenmodell

`players`, `modes`, `seasons`, `tournaments` und `races` sind eigene Speicher, verknüpft über IDs. Ein Rennen enthält
seine Stimmen und Ergebnisse. MMR-Verläufe werden **nicht** gespeichert, sondern beim Laden aus den Rennen berechnet
(10.000 Rennen in unter einer Sekunde). So kann eine Korrektur nie veraltete Folgewerte hinterlassen.
Eindeutige Indizes auf laufende Nummer und Turnierplatz verhindern doppelte Rennen.

## MMR

- Ein Rennen zählt als direkter Vergleich mit jedem Gegner. Aus den MMR-Abständen folgt der erwartete Platz,
  die Abweichung davon bestimmt die Änderung.
- Die Summe aller Änderungen ist immer null: keine Inflation, und ein Sieg kostet nie MMR.
- **Unsicherheit:** Mit jedem Rennen sinkt das Gewicht (höchstens ±160 im ersten Rennen, später rund ±20 bei Sieg im gleich starken Feld).
  Einzelne Ausreißer verpuffen.
- **Trend:** Zufälliges Auf und Ab hebt sich auf und hält das Gewicht klein. Wer anhaltend besser oder schlechter fährt
  als erwartet, bewegt sich schneller. Es gibt keine Rückführung zum Mittelwert, echte Unterschiede bleiben also sichtbar.

## Geschwindigkeit und Teams

Beides sind Modifikationen je Rennen (`src/core/mods.js`), keine eigenen Spielmodi: Die MMR bleibt eine Rangliste pro Modus.
Jede Modifikation ist fest gewählt oder wird vor jedem Rennen ausgelost. Fest gewählte Teams bleiben ein Turnier lang
zusammen und haben eine eigene Gesamtwertung nach Punkten. In Teamrennen vergleicht die MMR nur mit Gegnern, nicht mit
Teamkollegen. Rennen aus älteren Versionen haben keine Modifikation. In der Simulation streuen schnelle Klassen stärker.

## Simulation

Leistung = MMR-Abstand zum Feld + Form + Streckenkenntnis + Vorliebe + Zufall. Alle COMs haben gleich viele Lieblings-
und ungeliebte Strecken, die Vorlieben sind über den Streckenpool zentriert und die unterschiedliche Streuung ist
symmetrisch. Ein Test prüft, dass dadurch niemand einen Startvorteil hat. Weniger Glücks-Items bedeuten weniger Zufall.
