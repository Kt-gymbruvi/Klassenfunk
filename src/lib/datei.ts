// Import und Export von Präsentationen als Datei (Format "klassenfunk-praesentation", Version 1).
// Beschreibung für Menschen und für Claude: docs/DATEIFORMAT.md, Beispiel: beispiele/alle-folientypen.klassenfunk.json.
// Jede Folie: { typ, text, ...Inhalt } – der Inhalt steht direkt in der Folie (wie bei Quizzo).
// Ausnahme Info-Folie: der Fließtext heißt "infotext" (sonst Konflikt mit der Überschrift "text").
// Ein Objekt "inhalt" in der Folie wird ebenfalls gelesen (so, wie die Datenbank es speichert).
import { FOLIENTYPEN, GRENZEN, bereinigeFolie, neuerInhalt, pruefePraesentation, youtubeId, type Folie, type FolienTyp, type Medium } from './folien.ts'
import { FAECHER, MAX_THEMA, STUFEN, themaBereinigt, type Ordnung } from './ordnung.ts'

export const DATEI_FORMAT = 'klassenfunk-praesentation'
export const DATEI_VERSION = 1
export const MAX_FOLIEN = 100
export const MAX_TITEL = 200
export const MAX_DATEI = 2_000_000

type Roh = Record<string, unknown>
const istObjekt = (x: unknown): x is Roh => typeof x === 'object' && x !== null && !Array.isArray(x)
const text = (x: unknown) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '')
const texte = (x: unknown): string[] => (Array.isArray(x) ? x.map(text) : [])
const zahl = (x: unknown, ersatz: number) =>
  typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : ersatz
const wahr = (x: unknown) => x === true || x === 'true' || x === 'ja'
const paar = (x: unknown, ersatz: [string, string]): [string, string] => {
  const t = texte(x)
  return t.length === 2 ? [t[0], t[1]] : ersatz
}

/** Auch die Namen aus dem Editor werden als Typ verstanden („Umfrage“, „100 Punkte“ …). */
const TYP_NAMEN: Record<string, FolienTyp> = {
  umfrage: 'auswahl',
  'offene frage': 'offen',
  '100 punkte': 'punkte',
  '2x2-raster': 'raster',
  '2×2-raster': 'raster',
  'fragen der klasse': 'fragen',
  'info-folie': 'info',
  info_folie: 'info',
}
function folienTyp(x: unknown): FolienTyp | null {
  const t = text(x).trim().toLowerCase()
  if (t in FOLIENTYPEN) return t as FolienTyp
  return TYP_NAMEN[t] ?? null
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export function exportierePraesentation(titel: string, folien: Folie[], ordnung?: Ordnung) {
  const o = ordnung && (ordnung.fach || ordnung.stufen.length || ordnung.thema) ? ordnung : null
  return {
    format: DATEI_FORMAT,
    version: DATEI_VERSION,
    titel,
    ...(o?.fach ? { fach: o.fach } : {}),
    ...(o?.stufen.length ? { stufen: o.stufen } : {}),
    ...(o?.thema ? { thema: o.thema } : {}),
    folien: folien.map((f) => {
      if (f.typ === 'info') return { typ: 'info', text: f.text, infotext: f.inhalt.text, ...(f.inhalt.medium ? { medium: f.inhalt.medium } : {}) }
      return { typ: f.typ, text: f.text, ...f.inhalt }
    }),
  }
}

/** Dateiname aus dem Titel, z. B. „Einstieg-Genetik.klassenfunk.json“ */
export function dateiName(titel: string) {
  return (titel.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '-') || 'praesentation') + '.klassenfunk.json'
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

/** Medium der Info-Folie: { art: "bild", url } oder { art: "youtube", id | url, start? } */
function importiereMedium(x: unknown): Medium | null | 'ungueltig' {
  if (x === undefined || x === null) return null
  if (!istObjekt(x)) return 'ungueltig'
  if (x.art === 'youtube') {
    const quelle = text(x.id ?? x.url ?? x.link)
    const id = youtubeId(quelle)
    if (!id) return 'ungueltig'
    const start = x.start === undefined || x.start === null || x.start === '' ? undefined : Math.round(zahl(x.start, NaN))
    if (start !== undefined && !(start >= 0 && start <= 36000)) return 'ungueltig'
    return { art: 'youtube', id, ...(start ? { start } : {}) }
  }
  if (x.art === 'bild') {
    const url = text(x.url).trim()
    if (!/^https:\/\/[^\s"<>]+$/.test(url) || url.length > 1000) return 'ungueltig'
    const pfad = typeof x.pfad === 'string' && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(x.pfad) ? { pfad: x.pfad } : {}
    return { art: 'bild', url, ...pfad }
  }
  return 'ungueltig'
}

/** Liest eine Folie (großzügig: fehlende Einstellungen bekommen die Werte des Editors). */
function importiereFolie(r: Roh, nr: number, fehler: string[]): Folie | null {
  const typ = folienTyp(r.typ)
  if (!typ) {
    fehler.push(`Folie ${nr}: unbekannter Folientyp „${text(r.typ) || '(leer)'}“. Erlaubt: ${Object.keys(FOLIENTYPEN).join(', ')}.`)
    return null
  }
  const q: Roh = istObjekt(r.inhalt) ? { ...r.inhalt, ...r } : r
  const titel = text(q.text)
  const vorgabe = neuerInhalt(typ)
  switch (typ) {
    case 'auswahl':
      return { typ, text: titel, inhalt: { optionen: texte(q.optionen ?? q.antworten), mehrfach: wahr(q.mehrfach) } }
    case 'wortwolke': {
      const w = Math.round(zahl(q.woerter, 2))
      if (![1, 2, 3].includes(w)) fehler.push(`Folie ${nr}: „woerter“ muss 1, 2 oder 3 sein.`)
      return { typ, text: titel, inhalt: { woerter: (w === 1 || w === 3 ? w : 2) as 1 | 2 | 3 } }
    }
    case 'offen': {
      const m = Math.round(zahl(q.max_zeichen, 140))
      if (m < 20 || m > 280) fehler.push(`Folie ${nr}: „max_zeichen“ muss zwischen 20 und 280 liegen.`)
      return { typ, text: titel, inhalt: { max_zeichen: Math.min(280, Math.max(20, m)), mehrfach: wahr(q.mehrfach) } }
    }
    case 'skala': {
      const v = vorgabe as { links: string; rechts: string }
      return { typ, text: titel, inhalt: { aussagen: texte(q.aussagen), links: text(q.links ?? v.links), rechts: text(q.rechts ?? v.rechts) } }
    }
    case 'rangfolge':
      return { typ, text: titel, inhalt: { elemente: texte(q.elemente) } }
    case 'punkte':
      return { typ, text: titel, inhalt: { optionen: texte(q.optionen ?? q.antworten) } }
    case 'raster': {
      const v = vorgabe as { x: [string, string]; y: [string, string] }
      return { typ, text: titel, inhalt: { elemente: texte(q.elemente), x: paar(q.x, v.x), y: paar(q.y, v.y) } }
    }
    case 'fragen':
      return { typ, text: titel, inhalt: {} }
    case 'info': {
      const medium = importiereMedium(q.medium)
      if (medium === 'ungueltig') fehler.push(`Folie ${nr}: Das Medium ist ungültig (Bild mit https-Adresse oder YouTube-Link).`)
      const infotext = text(q.infotext ?? (istObjekt(r.inhalt) ? r.inhalt.text : ''))
      return { typ, text: titel, inhalt: { text: infotext, ...(medium && medium !== 'ungueltig' ? { medium } : {}) } }
    }
  }
}

/** Längen, die die Datenbank prüft (kf_folie_gueltig) – hier mit verständlicher Meldung statt Serverfehler. */
function pruefeLaengen(folien: Folie[]): string[] {
  const p: string[] = []
  const zuLang = (nr: number, liste: string[], max: number, was: string) => {
    liste.forEach((e, i) => {
      if (e.length > max) p.push(`Folie ${nr}: ${was} ${i + 1} ist zu lang (höchstens ${max} Zeichen).`)
    })
  }
  folien.map(bereinigeFolie).forEach((f, i) => {
    const nr = i + 1
    switch (f.typ) {
      case 'auswahl':
        zuLang(nr, f.inhalt.optionen, GRENZEN.option, 'Antwort')
        break
      case 'punkte':
        zuLang(nr, f.inhalt.optionen, GRENZEN.element, 'Möglichkeit')
        break
      case 'rangfolge':
        zuLang(nr, f.inhalt.elemente, GRENZEN.element, 'Begriff')
        break
      case 'skala':
        zuLang(nr, f.inhalt.aussagen, GRENZEN.aussage, 'Aussage')
        zuLang(nr, [f.inhalt.links, f.inhalt.rechts], GRENZEN.skalaEnde, 'Skalenende')
        break
      case 'raster':
        zuLang(nr, f.inhalt.elemente, GRENZEN.rasterElement, 'Begriff')
        zuLang(nr, [...f.inhalt.x, ...f.inhalt.y], GRENZEN.achse, 'Achse')
        break
      case 'info':
        if (f.inhalt.text.length > GRENZEN.info) p.push(`Folie ${nr}: Der Infotext ist zu lang (höchstens ${GRENZEN.info} Zeichen).`)
        break
    }
  })
  return p
}

/** Fach und Jahrgänge aus der Datei – nur bekannte Kennungen; „12“/„13“ werden zu „Klasse 12/13“. */
function importiereOrdnung(d: Roh): Ordnung | null {
  const fachRoh = text(d.fach).trim().toLowerCase()
  const fach = FAECHER.find((f) => f.id === fachRoh || f.name.toLowerCase() === fachRoh)?.id ?? null
  const stufen = [
    ...new Set(
      texte(d.stufen ?? (d.jahrgang !== undefined ? [d.jahrgang] : []))
        .map((s) => s.trim().toLowerCase().replace(/^klasse\s*/, ''))
        .map((s) => (s === '12' || s === '13' || s === '12/13' ? 'sek2' : s))
        .filter((s) => STUFEN.some((x) => x.id === s)),
    ),
  ]
  const t = themaBereinigt(text(d.thema))
  const thema = t && t.length <= MAX_THEMA ? t : null
  return fach || stufen.length || thema ? { fach, stufen, thema } : null
}

export type ImportErgebnis = { titel: string; folien: Folie[]; ordnung: Ordnung | null; fehler: string[] }

/** Liest eine Klassenfunk-Datei. Wirft bei unlesbaren Dateien einen Fehler mit deutscher Meldung. */
export function importierePraesentation(dateiText: string, ersatzTitel = ''): ImportErgebnis {
  let d: unknown
  try {
    d = JSON.parse(dateiText.replace(/^﻿/, ''))
  } catch {
    throw new Error('Die Datei ist keine gültige Klassenfunk-Datei (kein JSON).')
  }
  if (istObjekt(d) && d.format === 'quizzo-quiz') throw new Error('Das ist eine Quizzo-Datei – bitte in Quizzo unter „Meine Quizze“ importieren.')
  if (!istObjekt(d) || !Array.isArray(d.folien)) throw new Error('Die Datei ist keine gültige Klassenfunk-Datei (es fehlt die Liste „folien“).')
  if (typeof d.format === 'string' && d.format !== DATEI_FORMAT) throw new Error(`Unbekanntes Dateiformat „${d.format}“.`)
  if (typeof d.version === 'number' && d.version > DATEI_VERSION) throw new Error('Die Datei stammt aus einer neueren Klassenfunk-Fassung. Bitte die Seite neu laden.')
  if (d.folien.length > MAX_FOLIEN) throw new Error(`Die Datei enthält zu viele Folien (höchstens ${MAX_FOLIEN}).`)

  const titel = (text(d.titel).trim() || ersatzTitel.trim()).replace(/\s+/g, ' ')
  const fehler: string[] = []
  const folien: Folie[] = []
  d.folien.forEach((r, i) => {
    if (!istObjekt(r)) return void fehler.push(`Folie ${i + 1}: ist kein Objekt.`)
    const f = importiereFolie(r, i + 1, fehler)
    if (f) folien.push(f)
  })
  if (titel.length > MAX_TITEL) fehler.push(`Der Titel ist zu lang (höchstens ${MAX_TITEL} Zeichen).`)
  // nur prüfen, wenn alle Folien gelesen wurden – sonst stimmen die Nummern nicht
  if (folien.length === d.folien.length) fehler.push(...pruefePraesentation(titel, folien), ...pruefeLaengen(folien))
  return { titel, folien: folien.map(bereinigeFolie), ordnung: importiereOrdnung(d), fehler }
}
