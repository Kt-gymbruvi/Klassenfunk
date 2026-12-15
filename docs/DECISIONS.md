# Entscheidungen – Klassenfunk

Neue Entscheidungen oben anfügen: Datum, Entscheidung, Grund, verworfene Alternativen.

## 2026-12-12 – Rückweg zur Lehrraum-Tafel
- Nur die Klassenkennung kommt über die Adresse (`frei` oder 8–64 Hex-Zeichen), die Adresse der Tafel baut der Klassenfunk selbst. Zurück = Tab schließen, sonst Tafel im selben Tab. „‹ Tafel“ ersetzt in diesem Fall „🏠 Homepage“ (Ausnahme von der Regel „jede Ansicht hat 🏠 Homepage“, nur wenn aus der Tafel gestartet).

## 2026-11-08 – Info-Folie: Text und Medium je eine Hälfte
- Auf Wunsch der Lehrkraft immer zwei gleich große Spalten (CSS-Grid `minmax(0,1fr)` ×2), Bild mit `object-contain` eingepasst, nie beschnitten. Ohne Text füllt das Medium die ganze Breite.
- Verworfen: Flexbox mit `flex-1` – das Innenabstand-Polster des Textfelds machte die Spalten ungleich breit.

## 2026-11-08 – Eigener Speicher-Bucket `klassenfunk-medien`
- Nicht der Quizzo-Bucket: Quizzos `raeumeMedienAuf()` löscht im Ordner der Lehrkraft alles, was in keiner Quizfrage vorkommt – Klassenfunk-Bilder wären verloren.
- Aufräumen nur für Bilder älter als 24 h, damit offene Editoren und laufende Sitzungen (max. 6 h) nicht kaputtgehen.
- Medien nur am Beamer; YouTube über youtube-nocookie (Cookies erst beim Abspielen, nur Lehrkraft-Gerät). `kf_zustand` liefert das Medium zwar mit, das Handy zeigt es aber nicht an.

## 2026-11-08 – Homepage-Knopf in jeder Ansicht
- Als Element im Kopfbereich bzw. absolut oben links je Seite (`ZurHomepage`), nicht als global fixiertes Element – das hätte Logo, Steuerung oder Reaktionsleiste überdeckt.

## 2026-11-07 – Eigene App statt Teil von Quizzo
- Wunsch der Lehrkraft: Mentimeter-ähnliche Abstimmungen als eigene Anwendung mit eigenem Namen, Design (Petrol/Koralle) und Editor.
- Gleiche Supabase-Datenbank und Konten wie Quizzo; alle Tabellen/Funktionen mit Präfix `kf_`, damit nichts mit Quizzo kollidiert.
- Code wird nicht geteilt, sondern Muster übernommen (Einpassen, Test-Attrappe, PGlite-Nachbau) – die Repos bleiben unabhängig.

## Datenschutz-Architektur
- Schüler geben **keinen Namen** ein, nur die PIN; Teilnehmer = Kennung + Token. Kein Tabellenzugriff, nur security-definer-Funktionen (`kf_beitreten`, `kf_zustand`, `kf_antworten`, `kf_frage_stellen`, `kf_frage_stimmen`).
- Folien werden beim Start als Schnappschuss in die Sitzung kopiert; Sitzungsdaten werden beim Beenden bzw. nach 6 h (`kf_aufraeumen()`) gelöscht.
- **Reaktionen und Barometer nur über Realtime-Broadcast** (`klassenfunk-<sitzung>`), nie in der Datenbank – flüchtige Stimmungen brauchen keine Speicherung.

## Technik
- Stack und Hosting wie Quizzo (Vite/React/TS/Tailwind, GitHub Pages per Actions, HashRouter), damit dieselben Werkzeuge und Tests funktionieren.
- Handy fragt den Zustand alle 2 s ab und reagiert zusätzlich auf „aktualisieren“-Broadcasts der Lehrkraft; Polling bleibt als Rückfallebene, falls Realtime ausfällt.
- Kein Scrollen in der Sitzung: `<Einpassen>` verkleinert gleichmäßig; Medien liegen absolut positioniert in einem `flex-1`-Bereich, damit ihre Bildgröße nicht die ganze Folie verkleinert.

## Wortwolke und Ton
- **Wortwolke:** Die Frage steht in der Mitte, die Wörter schweben darum herum und bleiben leicht in Bewegung (`src/wortwolke.tsx`, identisch zu Quizzo; Layout rein rechnerisch, Animation per CSS, aus bei „Bewegung reduzieren“). Solange noch keine Wörter da sind, bleibt die Frage als Überschrift stehen.
- **Ton nur am Beamer:** Lounge-Schleife (E-Piano, Swing, Besen – `src/klang/lounge.ts`) läuft in der Wartephase und solange abgestimmt wird, nicht auf Info-Folien (dort kann ein Video laufen). Dezente Effekte: Glöckchen bei neuer Antwort, Folienwechsel, Abstimmung auf/zu. Erzeugt mit der Web-Audio-API (`src/klang/motor.ts`, gleiche Datei wie in Quizzo), keine Audiodateien. 🔊/🔇-Schalter, Wahl im localStorage.

## 2026-12-08 – Vorlagen als Code-Daten
- Vorlagen liegen in `src/lib/vorlagen.ts`, nicht in der Datenbank: keine Migration, keine RLS-Fragen, versioniert mit dem Code. „Aus Vorlage“ nutzt denselben Speicherweg wie „Kopieren“ (`kf_praesentation_speichern` mit `p_id = null`); danach ist es eine ganz normale Präsentation der Lehrkraft.
- Tests prüfen jede Vorlage gegen `pruefePraesentation` und gegen `kf_folie_gueltig` (PGlite).
- Folien haben kein Notizfeld – Lösungen von Umfragen stehen daher nicht in der Vorlage (Umfragen kennen ohnehin kein „richtig“).

## 2026-12-15 – Präsentationen als Datei (`.klassenfunk.json`)
- Wunsch der Lehrkraft: Präsentationen sollen sich (z. B. von Claude bei der Unterrichtsplanung) als Datei erzeugen und einlesen lassen. Aufbau bewusst wie das Quizzo-Format (`format`, `version`, `titel`, Liste; Inhalt flach in der Folie), damit eine Anleitung für beide reicht. Der Fließtext der Info-Folie heißt `infotext`, weil `text` schon die Überschrift ist.
- Großzügig beim Lesen (Standardwerte des Editors, Namen wie „Umfrage“, verschachteltes `inhalt`), streng beim Prüfen: alle Grenzen von `kf_folie_gueltig` werden vorher geprüft und je Folie gemeldet. Unbekannte Folientypen werden abgelehnt, nicht stillschweigend umgedeutet.
- Fach/Jahrgang/Thema stehen optional in der Datei; nur bekannte Kennungen werden übernommen. Medien-`pfad` bleibt erhalten (so zählt ein eigenes Bild beim Aufräumen weiter als benutzt).

## 2026-12-13 – Ordnung nach Fach › Jahrgang › Thema
- Wunsch der Lehrkraft: Präsentationen ordnen wie die Lernangebote. Spalten `fach`, `stufen` (mehrere Jahrgänge), `thema` (freier Text ≤ 60) an `kf_praesentationen` (kf_003); Kennungen wie `lernangebote` und Quizzo (Migration 025). Thema frei statt fester Liste, damit Sport und andere Fächer eigene Themen haben.
- Logik in `src/lib/ordnung.ts` – bewusst eine Kopie der Quizzo-Datei (Repos teilen keinen Code).
