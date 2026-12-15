# Klassenfunk-Dateiformat (Import/Export)

Präsentationen lassen sich als JSON-Datei mit der Endung `.klassenfunk.json` speichern und einlesen:
„Meine Präsentationen“ → **⤒ Importieren** bzw. **⤓** an einer Präsentation (Exportieren).
Gedacht auch für Präsentationen, die Claude bei der Unterrichtsplanung erzeugt.

```json
{
  "format": "klassenfunk-praesentation",
  "version": 1,
  "titel": "Einstieg Enzyme",
  "fach": "bio",
  "stufen": ["8"],
  "thema": "Enzyme",
  "folien": [ { "typ": "wortwolke", "text": "Woran denkst du bei „Enzym“?", "woerter": 3 } ]
}
```

| Feld | Bedeutung | Pflicht |
|---|---|---|
| `format`, `version` | immer `"klassenfunk-praesentation"` und `1` | empfohlen |
| `titel` | höchstens 200 Zeichen; fehlt er, gilt der Dateiname | ja |
| `fach` | `"bio"`, `"sport"` oder `"sonstige"` (auch „Biologie“, „Sport“) | nein |
| `stufen` | Liste aus `"5"` … `"11"`, `"sek2"` (Klasse 12/13; auch „12“, „13“, „Klasse 7“) | nein |
| `thema` | freier Text, höchstens 60 Zeichen | nein |
| `folien` | 1–100 Folien | ja |

Ohne `fach`, `stufen` und `thema` landet die Präsentation im gerade geöffneten Ordner.

## Folien

Jede Folie hat `typ` und `text` (Frage bzw. Überschrift, 1–300 Zeichen). Die übrigen Felder stehen direkt in der Folie.
Fehlende Einstellungen bekommen die Werte des Editors (in der Tabelle „Standard“).

| Typ | Name im Editor | Felder | Standard |
|---|---|---|---|
| `wortwolke` | Wortwolke | `woerter`: 1, 2 oder 3 Begriffe je Person | 2 |
| `auswahl` | Umfrage | `optionen`: 2–8 Texte (je ≤ 120); `mehrfach`: true/false | `mehrfach: false` |
| `offen` | Offene Frage | `max_zeichen`: 20–280; `mehrfach`: mehrere Antworten je Person | 140, false |
| `skala` | Skala (1–5) | `aussagen`: 1–6 Texte (je ≤ 120); `links`, `rechts`: Beschriftung der Enden (je ≤ 40) | „stimme nicht zu“ / „stimme voll zu“ |
| `rangfolge` | Rangfolge | `elemente`: 2–8 Begriffe (je ≤ 80) | – |
| `punkte` | 100 Punkte | `optionen`: 2–8 Möglichkeiten (je ≤ 80) | – |
| `raster` | 2×2-Raster | `elemente`: 1–6 Begriffe (je ≤ 60); `x`, `y`: je zwei Achsenenden (je ≤ 30) | „wenig/viel Aufwand“, „wenig/viel Nutzen“ |
| `fragen` | Fragen der Klasse | – | – |
| `info` | Info-Folie | `infotext`: bis 1000 Zeichen; optional `medium` | – |

`medium` der Info-Folie (nur am Beamer, nie auf den Handys):
- Bild: `{ "art": "bild", "url": "https://…" }` – nur Bilder mit freier Lizenz (z. B. Wikimedia Commons).
- YouTube: `{ "art": "youtube", "url": "https://youtu.be/…", "start": 15 }` (oder `"id"` statt `"url"`; `start` in Sekunden, optional).

Klassenfunk-Folien haben keine „richtige“ Antwort und keine Punkte – für ein Quiz mit Wertung gibt es Quizzo (`.quizzo.json`).

Beim Import wird jede Folie geprüft; fehlerhafte Dateien werden mit einer Liste der Probleme abgelehnt
(„Folie 3: Mindestens 2 Antwortmöglichkeiten.“). Eine Quizzo-Datei wird erkannt und an Quizzo verwiesen.
Ein vollständiges Beispiel mit allen Folientypen: [`beispiele/alle-folientypen.klassenfunk.json`](../beispiele/alle-folientypen.klassenfunk.json).
