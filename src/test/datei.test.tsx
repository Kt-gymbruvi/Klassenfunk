import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import BEISPIEL from '../../beispiele/alle-folientypen.klassenfunk.json?raw'
import { DATEI_FORMAT, dateiName, exportierePraesentation, importierePraesentation } from '../lib/datei.ts'
import type { Folie } from '../lib/folien.ts'
import { abfrage, eingeloggteSession, fakeSupabase, setzeFakeZurueck } from './fakeSupabase.ts'

const datei = (d: unknown) => JSON.stringify(d)
const mit = (folien: unknown[], mehr: Record<string, unknown> = {}) => datei({ format: DATEI_FORMAT, version: 1, titel: 'Test', folien, ...mehr })

describe('Dateiformat: Import', () => {
  it('liest das Beispiel mit allen Folientypen fehlerfrei', () => {
    const e = importierePraesentation(BEISPIEL)
    expect(e.fehler).toEqual([])
    expect(e.titel).toBe('Beispiel: alle Folientypen')
    expect(e.folien.map((f) => f.typ)).toEqual(['info', 'wortwolke', 'auswahl', 'offen', 'skala', 'rangfolge', 'punkte', 'raster', 'fragen'])
    expect(e.folien[0]).toEqual({
      typ: 'info',
      text: 'Heute: Enzyme',
      inhalt: { text: 'Warum wird Brot im Mund süß, wenn man lange kaut?' },
    })
    expect(e.ordnung).toEqual({ fach: 'bio', stufen: ['8'], thema: 'Enzyme' })
  })

  it('Export und Import ergeben dieselbe Präsentation', () => {
    const { titel, folien, ordnung } = importierePraesentation(BEISPIEL)
    const zurueck = importierePraesentation(JSON.stringify(exportierePraesentation(titel, folien, ordnung!)))
    expect(zurueck.folien).toEqual(folien)
    expect(zurueck.ordnung).toEqual(ordnung)
    expect(zurueck.fehler).toEqual([])
  })

  it('ergänzt fehlende Einstellungen wie der Editor und versteht Namen aus dem Editor', () => {
    const e = importierePraesentation(
      mit([
        { typ: 'Umfrage', text: 'Frage?', antworten: ['ja', 'nein'] },
        { typ: 'wortwolke', text: 'Begriffe?' },
        { typ: 'Offene Frage', text: 'Warum?' },
        { typ: 'skala', text: 'Sicher?', aussagen: ['Ich kann es.'] },
        { typ: '100 Punkte', text: 'Was zuerst?', optionen: ['A', 'B'] },
        { typ: 'raster', text: 'Einordnen', elemente: ['X'] },
        { typ: 'Fragen der Klasse', text: 'Unklar?' },
        { typ: 'info', text: 'Überschrift', inhalt: { text: 'aus „inhalt“' } },
        { typ: 'info', text: 'Film', infotext: '', medium: { art: 'youtube', url: 'https://www.youtube.com/watch?v=abcdefghijk', start: '20' } },
        { typ: 'info', text: 'Bild', infotext: 'Zelle', medium: { art: 'bild', url: 'https://upload.wikimedia.org/zelle.png' } },
      ]),
    )
    expect(e.fehler).toEqual([])
    expect(e.folien).toEqual<Folie[]>([
      { typ: 'auswahl', text: 'Frage?', inhalt: { optionen: ['ja', 'nein'], mehrfach: false } },
      { typ: 'wortwolke', text: 'Begriffe?', inhalt: { woerter: 2 } },
      { typ: 'offen', text: 'Warum?', inhalt: { max_zeichen: 140, mehrfach: false } },
      { typ: 'skala', text: 'Sicher?', inhalt: { aussagen: ['Ich kann es.'], links: 'stimme nicht zu', rechts: 'stimme voll zu' } },
      { typ: 'punkte', text: 'Was zuerst?', inhalt: { optionen: ['A', 'B'] } },
      { typ: 'raster', text: 'Einordnen', inhalt: { elemente: ['X'], x: ['wenig Aufwand', 'viel Aufwand'], y: ['wenig Nutzen', 'viel Nutzen'] } },
      { typ: 'fragen', text: 'Unklar?', inhalt: {} },
      { typ: 'info', text: 'Überschrift', inhalt: { text: 'aus „inhalt“' } },
      { typ: 'info', text: 'Film', inhalt: { text: '', medium: { art: 'youtube', id: 'abcdefghijk', start: 20 } } },
      { typ: 'info', text: 'Bild', inhalt: { text: 'Zelle', medium: { art: 'bild', url: 'https://upload.wikimedia.org/zelle.png' } } },
    ])
  })

  it('meldet Fehler je Folie verständlich (statt eines Serverfehlers)', () => {
    const lang = 'x'.repeat(121)
    const e = importierePraesentation(
      mit([
        { typ: 'auswahl', text: 'Frage', optionen: ['nur eine'] },
        { typ: 'auswahl', text: 'Frage', optionen: [lang, 'b'] },
        { typ: 'wortwolke', text: '', woerter: 5 },
        { typ: 'offen', text: 'x', max_zeichen: 1000 },
        { typ: 'info', text: 'x', medium: { art: 'bild', url: 'http://unsicher.de/a.png' } },
      ]),
    )
    expect(e.fehler).toEqual([
      'Folie 3: „woerter“ muss 1, 2 oder 3 sein.',
      'Folie 4: „max_zeichen“ muss zwischen 20 und 280 liegen.',
      'Folie 5: Das Medium ist ungültig (Bild mit https-Adresse oder YouTube-Link).',
      'Folie 1: Mindestens 2 Antwortmöglichkeiten.',
      'Folie 3: Bitte eine Frage bzw. Überschrift eintragen.',
      'Folie 2: Antwort 1 ist zu lang (höchstens 120 Zeichen).',
    ])
  })

  it('unbekannter Folientyp nennt die erlaubten Typen', () => {
    const e = importierePraesentation(mit([{ typ: 'quiz', text: 'x' }]))
    expect(e.fehler[0]).toMatch(/^Folie 1: unbekannter Folientyp „quiz“\. Erlaubt: wortwolke, auswahl, offen, skala, rangfolge, punkte, raster, fragen, info\.$/)
  })

  it('lehnt fremde und kaputte Dateien mit klarer Meldung ab', () => {
    expect(() => importierePraesentation('kein json')).toThrow('kein JSON')
    expect(() => importierePraesentation(datei({ titel: 'x' }))).toThrow('es fehlt die Liste „folien“')
    expect(() => importierePraesentation(datei({ format: 'quizzo-quiz', fragen: [] }))).toThrow('Quizzo-Datei')
    expect(() => importierePraesentation(mit([], { version: 2 }))).toThrow('neueren Klassenfunk-Fassung')
    expect(() => importierePraesentation(mit(Array(101).fill({ typ: 'fragen', text: 'x' })))).toThrow('höchstens 100')
  })

  it('Titel aus dem Dateinamen, wenn er fehlt; Fach und Jahrgang auch als Namen', () => {
    const e = importierePraesentation(datei({ folien: [{ typ: 'fragen', text: 'x' }], fach: 'Biologie', stufen: ['Klasse 7', '12', 'unbekannt'] }), 'Mein Einstieg')
    expect(e.titel).toBe('Mein Einstieg')
    expect(e.ordnung).toEqual({ fach: 'bio', stufen: ['7', 'sek2'], thema: null })
    expect(e.fehler).toEqual([])
  })

  it('Dateiname aus dem Titel', () => {
    expect(dateiName('Einstieg: Enzyme / Kl. 8')).toBe('Einstieg-Enzyme-Kl-8.klassenfunk.json')
    expect(dateiName('???')).toBe('praesentation.klassenfunk.json')
  })
})

describe('Liste: Importieren und Exportieren', () => {
  const zeige = () =>
    render(
      <MemoryRouter initialEntries={['/leiten']}>
        <App />
      </MemoryRouter>,
    )
  const aufrufe = (name: string) => fakeSupabase.rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1] as Record<string, unknown>)

  beforeEach(() => setzeFakeZurueck(eingeloggteSession()))

  it('importiert eine Datei, speichert die Folien und ordnet sie nach Fach/Jahrgang/Thema der Datei ein', async () => {
    const ketten: ReturnType<typeof abfrage>[] = []
    fakeSupabase.from.mockImplementation(() => {
      const k = abfrage({ data: [], error: null })
      ketten.push(k)
      return k
    })
    fakeSupabase.rpc.mockResolvedValue({ data: 'p-neu', error: null })
    zeige()
    const wahl = await screen.findByLabelText('Präsentations-Datei importieren')
    await userEvent.upload(wahl, new File([BEISPIEL], 'enzyme.klassenfunk.json', { type: 'application/json' }))
    expect(await screen.findByText('„Beispiel: alle Folientypen“ wurde importiert (9 Folien).')).toBeInTheDocument()
    const args = aufrufe('kf_praesentation_speichern')[0]
    expect(args.p_id).toBeNull()
    expect(args.p_titel).toBe('Beispiel: alle Folientypen')
    expect((args.p_folien as Folie[]).map((f) => f.typ)).toEqual(['info', 'wortwolke', 'auswahl', 'offen', 'skala', 'rangfolge', 'punkte', 'raster', 'fragen'])
    const update = ketten.find((k) => k.update.mock.calls.length)!
    expect(update.update).toHaveBeenCalledWith({ fach: 'bio', stufen: ['8'], thema: 'Enzyme' })
    expect(update.eq).toHaveBeenCalledWith('id', 'p-neu')
  })

  it('zeigt alle Probleme einer fehlerhaften Datei und speichert nichts', async () => {
    zeige()
    const wahl = await screen.findByLabelText('Präsentations-Datei importieren')
    await userEvent.upload(wahl, new File([mit([{ typ: 'auswahl', text: 'x', optionen: ['a'] }, { typ: 'wortwolke', text: '' }])], 'kaputt.json'))
    const alarm = await screen.findByRole('alert')
    expect(alarm).toHaveTextContent('Die Datei „kaputt.json“ wurde nicht importiert:')
    expect(alarm).toHaveTextContent('Folie 1: Mindestens 2 Antwortmöglichkeiten.')
    expect(alarm).toHaveTextContent('Folie 2: Bitte eine Frage bzw. Überschrift eintragen.')
    expect(aufrufe('kf_praesentation_speichern')).toHaveLength(0)
  })

  it('exportiert eine Präsentation als Datei mit Ordnung', async () => {
    const folien: Folie[] = [{ typ: 'wortwolke', text: 'Begriffe?', inhalt: { woerter: 3 } }]
    let anfrage = 0
    fakeSupabase.from.mockImplementation(() =>
      abfrage(
        ++anfrage === 1
          ? { data: [{ id: 'p1', titel: 'Einstieg Enzyme', geaendert_am: '2026-12-01T10:00:00Z', fach: 'bio', stufen: ['8'], thema: 'Enzyme', kf_folien: [{ count: 1 }] }], error: null }
          : { data: { titel: 'Einstieg Enzyme', kf_folien: folien.map((f, position) => ({ ...f, position })) }, error: null },
      ),
    )
    let inhalt: Blob | null = null
    const erzeuge = vi.fn((b: Blob) => ((inhalt = b), 'blob:x'))
    Object.assign(URL, { createObjectURL: erzeuge, revokeObjectURL: vi.fn() })
    const klick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('Einstieg-Enzyme.klassenfunk.json')
    })
    zeige()
    await userEvent.click(await screen.findByRole('button', { name: 'Einstieg Enzyme exportieren' }))
    await waitFor(() => expect(klick).toHaveBeenCalled())
    const d = JSON.parse(await inhalt!.text())
    expect(d).toEqual({ format: DATEI_FORMAT, version: 1, titel: 'Einstieg Enzyme', fach: 'bio', stufen: ['8'], thema: 'Enzyme', folien: [{ typ: 'wortwolke', text: 'Begriffe?', woerter: 3 }] })
    klick.mockRestore()
  })
})
