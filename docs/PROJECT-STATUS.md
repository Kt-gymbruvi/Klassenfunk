# Projektstand – Klassenfunk

Stand: 10.11.2026 · live unter https://kt-gymbruvi.github.io/Klassenfunk/ · `main` = `origin/main` (`3d76924`)
Tests: 2 Testdateien, 32 Tests grün (`npm test`); Build grün. SQL `kf_001` und `kf_002` in Produktion ausgeführt (lesend geprüft).

## Etappe H: Präsentationen als Datei importieren/exportieren – 15.12.2026 (Zweig `claude/lucid-davinci-uu6m2g`, nicht veröffentlicht)
- Wunsch der Lehrkraft: Claude soll bei der Unterrichtsplanung Klassenfunk-Präsentationen als Datei liefern können (wie `.quizzo.json`).
- „Meine Präsentationen“: Knopf **⤒ Importieren** (Datei `.klassenfunk.json`, höchstens 2 MB) und **⤓** je Präsentation (Export mit Fach/Jahrgang/Thema). Import ordnet nach Fach/Jahrgang/Thema der Datei ein, sonst in den geöffneten Ordner; fehlerhafte Dateien werden mit Liste aller Probleme abgelehnt, nichts wird gespeichert.
- Neu `src/lib/datei.ts`, `docs/DATEIFORMAT.md`, `beispiele/alle-folientypen.klassenfunk.json`; geändert `Liste.tsx`. Keine Migration (gespeichert wird über `kf_praesentation_speichern`).
- Tests: neue `datei.test.tsx` (11 Tests: Beispiel, Hin und zurück, Standardwerte und Namen aus dem Editor, Fehler je Folie, unbekannter Typ, fremde/kaputte/neuere/zu große Dateien, Titel aus Dateiname, Dateiname; Liste: Import mit Einordnen, fehlerhafte Datei, Export) und 1 SQL-Test (Beispiel und Datei mit allen Höchstwerten bestehen `kf_folie_gueltig`). 75 Tests grün, Build grün. **Nicht geprüft:** im Browser angesehen (Liste braucht Anmeldung), echtes Supabase, Safari/iPad (Dateiwahl).

## Etappe G: Ordner nach Fach › Jahrgang › Thema – 13.12.2026 (veröffentlicht, SQL kf_003 ausgeführt)
- „Meine Präsentationen“ mit Baum links (Fach › Jahrgang › Thema wie die Lernangebote und Quizzo), Brotkrumen, Knopf 🗂️ „Einordnen“ (Fach, mehrere Jahrgänge, Thema frei mit Vorschlägen). Neue Präsentation (Adressparameter), Vorlage und Kopie landen im geöffneten Ordner bzw. behalten die Ordnung. Gewählter Ordner im localStorage (`klassenfunk-liste`).
- Neu `src/lib/ordnung.ts` (eigene Kopie der Quizzo-Datei), Migration **kf_003** (Spalten `fach`, `stufen`, `thema`). Ohne kf_003 lädt die Liste weiter, Einordnen meldet die fehlende Migration.
- Tests: neue `ordnung.test.tsx`, 2 SQL-Tests; 63 Tests grün, Build grün. Im Chromium (1180 × 820, Attrappe statt Server) angesehen. Nicht geprüft: echtes Supabase, Safari/iPad.
- kf_003 laut Lehrkraft am 13.12.2026 ausgeführt. Bestehende Präsentationen stehen danach unter „Alle“ ohne Fach.

## Rückweg zur Lehrraum-Tafel – 12.12.2026 (Zweig `claude/brave-archimedes-lfzqbg`, nicht veröffentlicht)
- Aus der Lehrraum-Tafel gestartet (`?tafel=frei` bzw. `?tafel=<Klassenkennung>`): Die Beamer-Ansicht zeigt **„‹ Tafel“** statt „🏠 Homepage“; der Knopf schließt den Tab (oder öffnet die Tafel im selben Tab). **„Beenden“** führt danach direkt zurück zur Tafel. Ohne den Zusatz unverändert.
- Neu `src/lib/tafel.ts`, `ZurTafel` in `components.tsx`, `Praesentieren.tsx`. Keine Migration.
- Tests: 2 neue in `app.test.tsx`; 55 Tests grün, Build grün. Im Chromium geprüft: Knopf in der Beitreten-Ansicht. Nicht geprüft: Safari auf dem iPad.

## Implementiert (alles veröffentlicht)
- **Startseite** mit „Mitmachen“ und „Präsentieren“; Knopf „🏠 Homepage“ (kt-gymbruvi.github.io) in jeder Ansicht oben links.
- **Lehrkraft:** Anmeldung mit Quizzo-Konto, Passwort ändern; Präsentationen anlegen, bearbeiten, kopieren, löschen.
- **Folientypen:** Wortwolke (1–3 Begriffe), Umfrage (einfach/mehrfach), Offene Frage, Skala 1–5, Rangfolge, 100 Punkte verteilen, 2×2-Raster, Fragen der Klasse (mit 👍, beantwortet/ausblenden), Info-Folie (Text + optional Bild oder YouTube-Video, am Beamer je eine Hälfte).
- **Sitzung am Beamer:** PIN + QR, Abstimmung öffnen/schließen, Ergebnisse zeigen/verbergen, unpassende Antworten ausblenden, Folien vor/zurück, Beenden löscht alles.
- **Handy:** Beitritt nur mit PIN (Teilnahme 6 h im localStorage), Antworten ändern, Reaktionen (Emojis) und Tempo-/Verständnis-Barometer über Realtime-Broadcast (nicht gespeichert). Medien werden auf dem Handy nicht gezeigt.
- **Medien:** Bilder im Bucket `klassenfunk-medien` (auf 1920 px verkleinert, WebP), unbenutzte Bilder > 24 h löscht `raeumeBilderAuf()`.

## Rückweg zur Tafel auch in der Übersicht – 12.12.2026
- Kam die Lehrkraft aus der Lehrraum-Tafel (`?tafel=` in diesem Tab), zeigt jetzt auch die Kopfzeile der Übersicht und des Editors (`LehrkraftKopf`) „‹ Tafel“ statt „Homepage“ – vorher nur die Beamer-Ansicht. Wer dort landete (z. B. nach „Beenden“ oder über „Klassenfunk öffnen“), kam nicht zurück. Keine Migration.
- Tests: 2 neue in `app.test.tsx`; 57 Tests grün, Build grün. Nicht im Browser und nicht am iPad geprüft.

## Lokal, noch nicht veröffentlicht
- **Wortwolke neu:** Frage in der Mitte, Wörter schweben darum und bleiben in Bewegung (`src/wortwolke.tsx`). Die Wolke füllt den freien Platz (Seitenverhältnis aus der echten Größe, kein Scrollen mehr auf breiten PC-Fenstern) – nur per Test geprüft, **noch nicht im Browser angesehen**.
- **Wortwolke ohne Verluste (lokal):** Wörter werden bei Platzmangel verkleinert statt weggelassen (Raster-Fallback, Startgrößen nach Gesamtbedarf, bis 100 Wörter, Mindestschrift 1 cqw); Knopf „⛶ Vollbild“ in der Beamer-Kopfzeile. Nur per Test geprüft.
- **Emojis ein/aus:** Schalter „😀 Emojis an“ in der Beamer-Kopfzeile (auf dem Gerät gemerkt). Die Einstellung geht per Echtzeit-Nachricht `einstellung` an die Handys (alle 8 s wiederholt, Standard „an“); das Handy blendet dann die Emoji-Leiste aus, der Beamer ignoriert Reaktionen zusätzlich. Tempo/Verständnis bleiben. Echtzeit-Weg nicht gegen die echte Datenbank erprobt.
- **Aus Vorlage (08.12.2026):** Knopf „⧉ Aus Vorlage“ neben „+ Neue Präsentation“; Vorlagen für Ein-/Ausstiegstickets als Daten in `src/lib/vorlagen.ts` (keine DB, keine Migration). Wahl legt über `kf_praesentation_speichern` eine normale Kopie „<Name> – bitte anpassen“ an und öffnet sie im Editor; Editor zeigt einen Hinweis, solange [Platzhalter] vorkommen. 7 Vorlagen (E1–E3, A1–A4). Geprüft per Vitest/PGlite und im Browser (Playwright, Beamer 1366×1024 und Handy 390×844) gegen den PGlite-Nachbau der Datenbank: jede Vorlage angelegt, geöffnet, Sitzung gestartet, im zweiten Browser per PIN alle Folien beantwortet, Sitzung beendet. **Nicht gegen die echte Supabase-Datenbank geprüft** (aus der Entwicklungsumgebung gesperrt); Echtzeit-Kanal dabei nicht aktiv (Handys liefen über die Abfrage alle 2 s).
- **Ton am Beamer:** Lounge-Musik + dezente Effekte (`src/klang/`), 🔊/🔇-Schalter. Nur per Test geprüft, **Klang noch nicht gehört**.

## Struktur
```
src/App.tsx, main.tsx, components.tsx, einpassen.tsx, index.css
src/pages/            Startseite.tsx, Mitmachen.tsx (Handy)
src/pages/lehrkraft/  Anmelden, Liste, Editor, MedienFeld, Praesentieren (Beamer), Passwort
src/ansicht/          Ergebnis.tsx
src/lib/              daten.ts, folien.ts, vorlagen.ts, medien.ts, auth.tsx, supabase.ts, schluessel.ts
src/test/             app.test.tsx (UI), fakeSupabase.ts, sql/ (PGlite)
supabase/             EINRICHTUNG.md, migrations/kf_001_klassenfunk.sql, kf_002_medien.sql
```

## Bekannte Probleme / offen
- Noch keine echte Sitzung mit mehreren Handys gegen die Live-Datenbank erprobt; insbesondere Reaktionen/Barometer (Realtime) nur ohne echte Gegenstelle getestet.
- Bild-Upload in den Produktions-Speicher noch nicht ausprobiert (Bucket existiert).
- Einladungs- und „Passwort vergessen“-Mails führen zu Quizzo (gleiches Konto); eigener SMTP-Server in Supabase fehlt (siehe Quizzo).

## Nächste Schritte (priorisiert)
1. Probelauf im Unterricht: iPad am Beamer, 2–3 Handys, alle Folientypen, Reaktionen, Barometer, Bild/YouTube.
2. Ideen aus `FAHRPLAN.md` (nicht begonnen): Bilder auch auf Abstimmungsfolien, Quiz-Folie mit richtiger Antwort, Ergebnisse als PDF/Bild exportieren, Präsentation per Link teilen.

## Logo
Klassenfunk-Logo eingebaut (`public/logo.png`, `public/logo-symbol.png`, auch Favicon): groß auf weißer Plakette (Dunkelgrün wäre auf Petrol unlesbar), als Zeichen mit Schriftzug (`Marke`) in den Kopfzeilen. Noch nicht veröffentlicht.
