import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import type { Folie } from '../lib/folien.ts'
import { gruppiereWoerter } from '../ansicht/Ergebnis.tsx'
import type { Ergebnisse, Zustand } from '../lib/daten.ts'
import { rueckweg, tafelAdresse } from '../lib/tafel.ts'
import { SPEICHER_URL, abfrage, eingeloggteSession, fakeSpeicher, fakeSupabase, setzeFakeZurueck } from './fakeSupabase.ts'

type Args = Record<string, unknown>
const SITZUNG = '33333333-3333-4333-8333-333333333333'
const T = { sitzung_id: SITZUNG, teilnehmer_id: '44444444-4444-4444-8444-444444444444', token: 'geheim' }

const zeige = (pfad: string) =>
  render(
    <MemoryRouter initialEntries={[pfad]}>
      <App />
    </MemoryRouter>,
  )

/** rpc-Attrappe: Funktionsname → Antwort (Funktion bekommt die Argumente) */
function rpcAntworten(antworten: Record<string, unknown | ((args: Record<string, unknown>) => unknown)>) {
  fakeSupabase.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
    if (!(name in antworten)) return { data: null, error: { message: `unerwartet: ${name}` } }
    const a = antworten[name]
    const data = typeof a === 'function' ? (a as (x: Record<string, unknown>) => unknown)(args) : a
    if (data instanceof Error) return { data: null, error: { message: data.message } }
    return { data, error: null }
  })
}
const aufrufe = (name: string) => fakeSupabase.rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1] as Record<string, unknown>)

function zustand(folie: Folie, mehr: Partial<Zustand> = {}): Zustand {
  return { titel: 'Einstieg', folie_nr: 0, anzahl_folien: 3, folie, abstimmung_offen: true, meine: [], fragen: null, ...mehr }
}

describe('Editor', () => {
  beforeEach(() => setzeFakeZurueck(eingeloggteSession()))

  it('legt eine Präsentation mit Wortwolke und Umfrage an und speichert bereinigt', async () => {
    const user = userEvent.setup()
    rpcAntworten({ kf_praesentation_speichern: 'p1' })
    zeige('/leiten/praesentation/neu')
    await user.type(await screen.findByPlaceholderText(/Einstieg Evolution/), 'Einstieg Genetik')
    await user.type(screen.getByLabelText('Text Folie 1'), 'Was fällt dir zu DNA ein?')
    await user.click(screen.getByRole('button', { name: /Umfrage/ }))
    await user.type(screen.getByLabelText('Text Folie 2'), 'Wie sicher fühlst du dich?')
    await user.type(screen.getByLabelText('Folie 2 Antwort 1'), 'sehr')
    await user.type(screen.getByLabelText('Folie 2 Antwort 2'), '  gar   nicht ')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(aufrufe('kf_praesentation_speichern')).toHaveLength(1))
    const args = aufrufe('kf_praesentation_speichern')[0]
    expect(args.p_titel).toBe('Einstieg Genetik')
    expect(args.p_folien).toEqual([
      { typ: 'wortwolke', text: 'Was fällt dir zu DNA ein?', inhalt: { woerter: 2 } },
      { typ: 'auswahl', text: 'Wie sicher fühlst du dich?', inhalt: { optionen: ['sehr', 'gar nicht'], mehrfach: false } },
    ])
  })

  it('speichert nicht, solange etwas fehlt', async () => {
    const user = userEvent.setup()
    zeige('/leiten/praesentation/neu')
    await user.click(await screen.findByRole('button', { name: 'Speichern' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(aufrufe('kf_praesentation_speichern')).toHaveLength(0)
  })
})

describe('Liste', () => {
  it('startet eine Sitzung und zeigt PIN und QR-Code am Beamer', async () => {
    setzeFakeZurueck(eingeloggteSession())
    const user = userEvent.setup()
    fakeSupabase.from.mockImplementation(() => abfrage({ data: [{ id: 'p1', titel: 'Einstieg Genetik', geaendert_am: '2026-11-01T10:00:00Z', kf_folien: [{ count: 2 }] }], error: null }))
    const e: Ergebnisse = {
      id: SITZUNG,
      pin: '123456',
      titel: 'Einstieg Genetik',
      folie_nr: 0,
      anzahl_folien: 2,
      folie: { typ: 'wortwolke', text: 'Was fällt dir zu DNA ein?', inhalt: { woerter: 2 } },
      abstimmung_offen: true,
      ergebnisse_sichtbar: true,
      teilnehmer: 0,
      abgestimmt: 0,
      antworten: [],
      fragen: [],
    }
    rpcAntworten({ kf_sitzung_starten: { id: SITZUNG, pin: '123456' }, kf_ergebnisse: e })
    zeige('/leiten')
    await user.click(await screen.findByRole('button', { name: 'Einstieg Genetik präsentieren' }))
    expect(await screen.findByLabelText('PIN')).toHaveTextContent('123456')
    expect(aufrufe('kf_sitzung_starten')[0]).toEqual({ p_praesentation: 'p1' })
  })
})

describe('Aus Vorlage', () => {
  it('zeigt Vorlagen nach Einstieg/Ausstieg, legt eine Kopie an und öffnet sie mit Platzhalter-Hinweis', async () => {
    setzeFakeZurueck(eingeloggteSession())
    const user = userEvent.setup()
    let gespeichert: { titel: string; folien: Folie[] } | null = null
    fakeSupabase.from.mockImplementation(() =>
      abfrage(gespeichert ? { data: { titel: gespeichert.titel, kf_folien: gespeichert.folien.map((f, position) => ({ ...f, position })) }, error: null } : { data: [], error: null }),
    )
    rpcAntworten({
      kf_praesentation_speichern: (a: Args) => {
        gespeichert = { titel: a.p_titel as string, folien: a.p_folien as Folie[] }
        return 'p-neu'
      },
    })
    zeige('/leiten')
    await user.click(await screen.findByRole('button', { name: /Aus Vorlage/ }))
    const wahl = screen.getByRole('region', { name: 'Vorlagen' })
    expect(within(wahl).getByRole('heading', { name: 'Einstieg' })).toBeInTheDocument()
    expect(within(wahl).getByRole('heading', { name: 'Ausstieg' })).toBeInTheDocument()
    const knopf = within(wahl).getByRole('button', { name: 'Vorlage Hinge-Frage verwenden' })
    expect(knopf).toHaveTextContent('Verständnis der Kernidee prüfen')
    expect(knopf).toHaveTextContent('2–3 Min. · 2 Folien')
    await user.click(knopf)

    await waitFor(() => expect(aufrufe('kf_praesentation_speichern')).toHaveLength(1))
    const args = aufrufe('kf_praesentation_speichern')[0]
    expect(args.p_id).toBeNull()
    expect(args.p_titel).toBe('Hinge-Frage – bitte anpassen')
    expect(args.p_folien).toEqual([
      { typ: 'auswahl', text: '[Frage zur Kernidee]', inhalt: { optionen: ['[Antwort A]', '[Antwort B]', '[Antwort C]', '[Antwort D]'], mehrfach: false } },
      { typ: 'skala', text: 'Wie sicher bist du dir?', inhalt: { aussagen: ['Ich bin mir bei meiner Antwort sicher.'], links: 'stimme nicht zu', rechts: 'stimme voll zu' } },
    ])
    // öffnet sich im Editor
    expect(await screen.findByDisplayValue('Hinge-Frage – bitte anpassen')).toBeInTheDocument()
    expect(screen.getByText(/enthält noch Platzhalter/)).toBeInTheDocument()

    // Platzhalter ersetzen → Hinweis verschwindet
    await user.clear(screen.getByLabelText('Text Folie 1'))
    await user.type(screen.getByLabelText('Text Folie 1'), 'Was passiert mit der Masse beim Verbrennen?')
    for (let i = 1; i <= 4; i++) {
      await user.clear(screen.getByLabelText(`Folie 1 Antwort ${i}`))
      await user.type(screen.getByLabelText(`Folie 1 Antwort ${i}`), `Möglichkeit ${i}`)
    }
    expect(screen.queryByText(/enthält noch Platzhalter/)).not.toBeInTheDocument()
  })
})

describe('Präsentieren (Beamer)', () => {
  const basis = (mehr: Partial<Ergebnisse> = {}): Ergebnisse => ({
    id: SITZUNG,
    pin: '123456',
    titel: 'Einstieg',
    folie_nr: 0,
    anzahl_folien: 2,
    folie: { typ: 'wortwolke', text: 'Was fällt dir zu DNA ein?', inhalt: { woerter: 2 } },
    abstimmung_offen: true,
    ergebnisse_sichtbar: true,
    teilnehmer: 3,
    abgestimmt: 2,
    antworten: [
      { id: 1, antwort: 'Erbgut', versteckt: false },
      { id: 2, antwort: 'erbgut', versteckt: false },
      { id: 3, antwort: 'Doppelhelix', versteckt: false },
    ],
    fragen: [],
    ...mehr,
  })
  beforeEach(() => setzeFakeZurueck(eingeloggteSession()))

  it('zeigt die Wortwolke, blendet Wörter aus und schaltet weiter', async () => {
    const user = userEvent.setup()
    let e = basis()
    rpcAntworten({
      kf_ergebnisse: () => e,
      kf_antwort_ausblenden: null,
      kf_sitzung_steuern: (a: Args) => {
        e = { ...e, folie_nr: a.p_folie_nr as number, abstimmung_offen: a.p_offen as boolean, ergebnisse_sichtbar: a.p_sichtbar as boolean }
        return null
      },
    })
    zeige(`/leiten/sitzung/${SITZUNG}`)
    await user.click(await screen.findByRole('button', { name: 'Los geht’s' }))
    const wolke = screen.getByRole('list', { name: 'Wortwolke' })
    expect(within(wolke).getByText('Erbgut')).toBeInTheDocument()
    expect(within(wolke).queryByText('erbgut')).toBeNull() // zusammengefasst
    await user.click(within(wolke).getByText('Erbgut'))
    await waitFor(() => expect(aufrufe('kf_antwort_ausblenden')).toHaveLength(2))
    expect(aufrufe('kf_antwort_ausblenden').map((a) => a.p_antwort)).toEqual([1, 2])

    await user.click(screen.getByRole('button', { name: /Ergebnisse verbergen/ }))
    expect(await screen.findByText('Ergebnisse verborgen')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Abstimmung offen/ }))
    expect(await screen.findByRole('button', { name: /Abstimmung geschlossen/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Weiter →' }))
    await waitFor(() => expect(screen.getByText('Folie 2 / 2', { exact: false })).toBeInTheDocument())
    expect(aufrufe('kf_sitzung_steuern').at(-1)).toEqual({ p_sitzung: SITZUNG, p_folie_nr: 1, p_offen: true, p_sichtbar: false })
  })

  it('Fragen der Klasse: meistgewünschte zuerst, als beantwortet markieren', async () => {
    const user = userEvent.setup()
    rpcAntworten({
      kf_ergebnisse: basis({
        folie: { typ: 'fragen', text: 'Eure Fragen', inhalt: {} },
        antworten: [],
        fragen: [
          { id: 1, text: 'Was ist ein Gen?', versteckt: false, beantwortet: false, stimmen: 1 },
          { id: 2, text: 'Wie lang ist die DNA?', versteckt: false, beantwortet: false, stimmen: 5 },
          { id: 3, text: 'Unpassend', versteckt: true, beantwortet: false, stimmen: 9 },
        ],
      }),
      kf_frage_markieren: null,
    })
    zeige(`/leiten/sitzung/${SITZUNG}`)
    await user.click(await screen.findByRole('button', { name: 'Los geht’s' }))
    const texte = (await screen.findAllByText(/\?$/)).map((x) => x.textContent)
    expect(texte.indexOf('Wie lang ist die DNA?')).toBeLessThan(texte.indexOf('Was ist ein Gen?'))
    expect(screen.queryByText('Unpassend')).toBeNull()
    await user.click(screen.getAllByRole('button', { name: /beantwortet/i })[0])
    await waitFor(() => expect(aufrufe('kf_frage_markieren')[0]).toEqual({ p_frage: 2, p_versteckt: false, p_beantwortet: true }))
  })

  it('aus der Lehrraum-Tafel gestartet: „‹ Tafel“ statt Homepage, schließt den Tab; Beenden führt zurück zur Tafel', async () => {
    const user = userEvent.setup()
    sessionStorage.clear()
    const schliessen = vi.spyOn(window, 'close').mockImplementation(() => undefined)
    const gehe = vi.fn()
    const alt = window.location
    Object.defineProperty(window, 'location', { configurable: true, value: { ...alt, assign: gehe } })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    try {
      rpcAntworten({ kf_ergebnisse: () => basis() })
      zeige(`/leiten/sitzung/${SITZUNG}?tafel=frei`)
      await user.click(await screen.findByRole('button', { name: 'Los geht’s' }))
      await user.click(screen.getByRole('button', { name: 'Zurück zur Tafel' }))
      expect(schliessen).toHaveBeenCalledTimes(1)
      await waitFor(() => expect(gehe).toHaveBeenLastCalledWith('/Lehrraum/#/tafel'))
      expect(screen.queryByRole('link', { name: 'Zur Homepage' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Beenden' }))
      await waitFor(() => expect(schliessen).toHaveBeenCalledTimes(2))
      expect(screen.queryByText('Sitzung beendet. Alle Antworten wurden gelöscht.')).toBeNull()
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: alt })
    }
  })

  it('auch die Übersicht der Präsentationen zeigt „‹ Tafel“, wenn die Lehrkraft aus der Tafel kam (gemerkt für den Tab)', async () => {
    sessionStorage.clear()
    const { unmount } = zeige('/leiten?tafel=abc12345')
    expect(await screen.findByRole('button', { name: 'Zurück zur Tafel' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Zur Homepage' })).toBeNull()
    unmount()
    zeige('/leiten') // gleicher Tab, Adresse ohne Zusatz
    expect(await screen.findByRole('button', { name: 'Zurück zur Tafel' })).toBeInTheDocument()
    sessionStorage.clear()
  })

  it('Übersicht ohne Tafel: „Homepage“ wie bisher', async () => {
    sessionStorage.clear()
    zeige('/leiten')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument()) // Kopfzeile der Übersicht ist da
    expect(screen.getByRole('link', { name: 'Zur Homepage' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Zurück zur Tafel' })).toBeNull()
  })

  it('Rückweg nur aus geprüfter Kennung; ohne Zusatz bleibt „Homepage“', async () => {
    sessionStorage.clear()
    expect(tafelAdresse('abc12345')).toBe('/Lehrraum/#/tafel?klasse=abc12345')
    expect(tafelAdresse('javascript:alert(1)')).toBeNull()
    expect(rueckweg('../x')).toBeNull()
    rpcAntworten({ kf_ergebnisse: () => basis() })
    zeige(`/leiten/sitzung/${SITZUNG}`)
    expect((await screen.findAllByRole('link', { name: 'Zur Homepage' })).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Zurück zur Tafel' })).toBeNull()
  })

  it('Emojis lassen sich am Beamer ein- und ausschalten (und werden gemerkt)', async () => {
    const user = userEvent.setup()
    localStorage.removeItem('klassenfunk-emojis')
    rpcAntworten({ kf_ergebnisse: () => basis() })
    zeige(`/leiten/sitzung/${SITZUNG}`)
    await user.click(await screen.findByRole('button', { name: '😀 Emojis an' }))
    expect(screen.getByRole('button', { name: '🚫 Emojis aus' })).toBeInTheDocument()
    expect(localStorage.getItem('klassenfunk-emojis')).toBe('aus')
    await user.click(screen.getByRole('button', { name: '🚫 Emojis aus' }))
    expect(localStorage.getItem('klassenfunk-emojis')).toBe('an')
  })
})

describe('Mitmachen (Handy)', () => {
  it('tritt mit PIN bei, stimmt ab und kann die Antwort ändern', async () => {
    const user = userEvent.setup()
    let meine: unknown[] = []
    const folie: Folie = { typ: 'auswahl', text: 'Lieblingsorganell?', inhalt: { optionen: ['Zellkern', 'Mitochondrium'], mehrfach: false } }
    rpcAntworten({
      kf_beitreten: T,
      kf_zustand: () => zustand(folie, { meine }),
      kf_antworten: (a: Args) => {
        meine = [a.p_antwort]
        return { ok: true }
      },
    })
    zeige('/mitmachen?pin=123456')
    expect(screen.getByRole('textbox')).toHaveValue('123456')
    await user.click(screen.getByRole('button', { name: 'Los geht’s!' }))
    await user.click(await screen.findByRole('button', { name: 'Mitochondrium' }))
    expect(await screen.findByText('Danke! ✓')).toBeInTheDocument()
    expect(aufrufe('kf_antworten')[0]).toMatchObject({ p_folie_nr: 0, p_antwort: [1], p_token: 'geheim' })
    expect(aufrufe('kf_beitreten')[0]).toEqual({ p_pin: '123456' })
    // Kein Name wird gespeichert, nur Kennung und Token
    expect(JSON.parse(localStorage.getItem('klassenfunk-teilnahme')!)).toMatchObject({ teilnehmer_id: T.teilnehmer_id })

    await user.click(screen.getByRole('button', { name: 'Antwort ändern' }))
    await user.click(screen.getByRole('button', { name: 'Zellkern' }))
    await waitFor(() => expect(aufrufe('kf_antworten').at(-1)).toMatchObject({ p_antwort: [0] }))
  })

  it('zeigt eine Fehlermeldung bei falscher PIN', async () => {
    const user = userEvent.setup()
    rpcAntworten({ kf_beitreten: new Error('KF: Keine Sitzung mit dieser PIN.') })
    zeige('/mitmachen')
    await user.type(screen.getByRole('textbox'), '999999')
    await user.click(screen.getByRole('button', { name: 'Los geht’s!' }))
    expect(await screen.findByText('Keine Sitzung mit dieser PIN.')).toBeInTheDocument()
  })

  it('Wortwolke: mehrere Begriffe nacheinander', async () => {
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    const user = userEvent.setup()
    let meine: unknown[] = []
    rpcAntworten({
      kf_zustand: () => zustand({ typ: 'wortwolke', text: 'DNA?', inhalt: { woerter: 2 } }, { meine }),
      kf_antworten: (a: Args) => {
        meine = [...meine, a.p_antwort]
        return { ok: true }
      },
    })
    zeige('/mitmachen')
    expect(await screen.findByText('Noch 2 Einsendungen')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Antwort'), '  Erbgut {Enter}')
    expect(await screen.findByText('Noch 1 Einsendung')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Antwort'), 'Helix{Enter}')
    expect(await screen.findByText('Danke! ✓')).toBeInTheDocument()
    expect(aufrufe('kf_antworten').map((a) => a.p_antwort)).toEqual(['Erbgut', 'Helix'])
  })

  it('100 Punkte: Senden erst, wenn alles verteilt ist', async () => {
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    const user = userEvent.setup()
    rpcAntworten({ kf_zustand: zustand({ typ: 'punkte', text: 'Wofür Geld?', inhalt: { optionen: ['Sport', 'Musik'] } }), kf_antworten: { ok: true } })
    zeige('/mitmachen')
    const senden = await screen.findByRole('button', { name: 'Senden' })
    expect(senden).toBeDisabled()
    for (let i = 0; i < 7; i++) await user.click(screen.getByRole('button', { name: 'Sport mehr' }))
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Musik mehr' })) // nur noch 30 übrig
    expect(screen.getByText('Alle 100 Punkte verteilt ✓')).toBeInTheDocument()
    await user.click(senden)
    await waitFor(() => expect(aufrufe('kf_antworten')[0]).toMatchObject({ p_antwort: [70, 30] }))
  })

  it('Rangfolge: Reihenfolge mit Pfeilen ändern', async () => {
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    const user = userEvent.setup()
    rpcAntworten({ kf_zustand: zustand({ typ: 'rangfolge', text: 'Was ist wichtig?', inhalt: { elemente: ['A', 'B', 'C'] } }), kf_antworten: { ok: true } })
    zeige('/mitmachen')
    await user.click(await screen.findByRole('button', { name: 'C nach oben' }))
    await user.click(screen.getByRole('button', { name: 'C nach oben' }))
    await user.click(screen.getByRole('button', { name: 'Senden' }))
    await waitFor(() => expect(aufrufe('kf_antworten')[0]).toMatchObject({ p_antwort: [2, 0, 1] }))
  })

  it('Fragen der Klasse: Frage stellen und zustimmen, nicht bei eigener Frage', async () => {
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    const user = userEvent.setup()
    rpcAntworten({
      kf_zustand: zustand(
        { typ: 'fragen', text: 'Eure Fragen', inhalt: {} },
        {
          fragen: [
            { id: 1, text: 'Was ist ein Gen?', beantwortet: false, stimmen: 2, meine_stimme: false, von_mir: false },
            { id: 2, text: 'Meine Frage', beantwortet: false, stimmen: 0, meine_stimme: false, von_mir: true },
          ],
        },
      ),
      kf_frage_stellen: { ok: true },
      kf_frage_stimmen: { gestimmt: true },
    })
    zeige('/mitmachen')
    await user.type(await screen.findByLabelText('Deine Frage'), 'Warum ist DNA doppelt?')
    await user.click(screen.getByRole('button', { name: 'Frage schicken' }))
    await waitFor(() => expect(aufrufe('kf_frage_stellen')[0]).toMatchObject({ p_text: 'Warum ist DNA doppelt?' }))
    await user.click(screen.getByRole('button', { name: 'Möchte ich auch wissen: Was ist ein Gen?' }))
    await waitFor(() => expect(aufrufe('kf_frage_stimmen')[0]).toMatchObject({ p_frage: 1 }))
    expect(screen.getByRole('button', { name: 'Möchte ich auch wissen: Meine Frage' })).toBeDisabled()
  })

  it('geschlossene Abstimmung und beendete Sitzung', async () => {
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    rpcAntworten({ kf_zustand: zustand({ typ: 'offen', text: 'Was denkst du?', inhalt: { max_zeichen: 140, mehrfach: false } }, { abstimmung_offen: false }) })
    const { unmount } = zeige('/mitmachen')
    expect(await screen.findByText(/Abstimmung ist geschlossen/)).toBeInTheDocument()
    unmount()
    // Gemerkte Teilnahme an einer Sitzung, die es nicht mehr gibt → zurück zur PIN-Eingabe
    rpcAntworten({ kf_zustand: null })
    zeige('/mitmachen')
    expect(await screen.findByRole('button', { name: 'Los geht’s!' })).toBeInTheDocument()
  })
})

describe('gruppiereWoerter', () => {
  it('fasst ohne Groß-/Kleinschreibung zusammen, häufigste zuerst', () => {
    const g = gruppiereWoerter([
      { id: 3, antwort: 'Helix', versteckt: false },
      { id: 1, antwort: 'Erbgut', versteckt: false },
      { id: 2, antwort: 'ERBGUT ', versteckt: false },
      { id: 4, antwort: '   ', versteckt: false },
    ])
    expect(g.map((w) => [w.text, w.anzahl])).toEqual([
      ['Erbgut', 2],
      ['Helix', 1],
    ])
    expect(g[0].ids).toEqual([1, 2])
  })
})

describe('Info-Folie mit Bild oder YouTube-Video', () => {
  beforeEach(() => setzeFakeZurueck(eingeloggteSession()))

  it('Editor: YouTube-Link (mit Startzeit) übernehmen und speichern', async () => {
    const user = userEvent.setup()
    rpcAntworten({ kf_praesentation_speichern: 'p1' })
    zeige('/leiten/praesentation/neu')
    await user.type(await screen.findByPlaceholderText(/Einstieg Evolution/), 'Film')
    await user.selectOptions(screen.getByLabelText('Typ Folie 1'), 'info')
    await user.type(screen.getByLabelText('Text Folie 1'), 'Schaut genau hin')
    await user.type(screen.getByLabelText('Folie 1 YouTube-Link'), 'kein Link')
    await user.click(screen.getByRole('button', { name: 'Übernehmen' }))
    expect(await screen.findByText(/kein YouTube-Link/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Folie 1 YouTube-Link'))
    await user.type(screen.getByLabelText('Folie 1 YouTube-Link'), 'https://youtu.be/dQw4w9WgXcQ?t=83')
    await user.click(screen.getByRole('button', { name: 'Übernehmen' }))
    expect(screen.getByLabelText('Folie 1 Startzeit')).toHaveValue('1:23')
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(aufrufe('kf_praesentation_speichern')).toHaveLength(1))
    expect(aufrufe('kf_praesentation_speichern')[0].p_folien).toEqual([
      { typ: 'info', text: 'Schaut genau hin', inhalt: { text: '', medium: { art: 'youtube', id: 'dQw4w9WgXcQ', start: 83 } } },
    ])
  })

  it('Editor: Bild hochladen (eigener Ordner im Klassenfunk-Speicher) und wieder entfernen', async () => {
    const user = userEvent.setup()
    rpcAntworten({ kf_praesentation_speichern: 'p1' })
    zeige('/leiten/praesentation/neu')
    await user.type(await screen.findByPlaceholderText(/Einstieg Evolution/), 'Zelle')
    await user.selectOptions(screen.getByLabelText('Typ Folie 1'), 'info')
    await user.type(screen.getByLabelText('Text Folie 1'), 'Die Zelle')
    await user.upload(screen.getByLabelText('Folie 1 Bild auswählen'), new File(['x'], 'zelle.png', { type: 'image/png' }))
    expect(await screen.findByAltText('Bild auf Folie 1')).toBeInTheDocument()
    expect(fakeSupabase.storage.from).toHaveBeenCalledWith('klassenfunk-medien')
    const pfad = fakeSpeicher.upload.mock.calls[0][0] as string
    expect(pfad).toMatch(/^u1\/[0-9a-f-]{36}\.png$/)
    await user.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(aufrufe('kf_praesentation_speichern')).toHaveLength(1))
    expect((aufrufe('kf_praesentation_speichern')[0].p_folien as Folie[])[0].inhalt).toEqual({ text: '', medium: { art: 'bild', url: SPEICHER_URL + pfad, pfad } })
  })

  it('Editor: falsches Dateiformat wird abgelehnt', async () => {
    const user = userEvent.setup({ applyAccept: false })
    zeige('/leiten/praesentation/neu')
    await user.selectOptions(await screen.findByLabelText('Typ Folie 1'), 'info')
    await user.upload(screen.getByLabelText('Folie 1 Bild auswählen'), new File(['x'], 'text.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText(/Dateiformat geht leider nicht/)).toBeInTheDocument()
    expect(fakeSpeicher.upload).not.toHaveBeenCalled()
  })

  const beamer = (folie: Folie): Ergebnisse => ({
    id: SITZUNG, pin: '123456', titel: 'Einstieg', folie_nr: 0, anzahl_folien: 1, folie,
    abstimmung_offen: true, ergebnisse_sichtbar: true, teilnehmer: 0, abgestimmt: 0, antworten: [], fragen: [],
  })

  it('Beamer zeigt Bild bzw. YouTube-Video (ohne Cookies, mit Startzeit)', async () => {
    const user = userEvent.setup()
    rpcAntworten({ kf_ergebnisse: beamer({ typ: 'info', text: 'Die Zelle', inhalt: { text: 'Beschriftet', medium: { art: 'bild', url: 'https://bild.test/zelle.webp' } } }) })
    const { container, unmount } = zeige(`/leiten/sitzung/${SITZUNG}`)
    await user.click(await screen.findByRole('button', { name: 'Los geht’s' }))
    expect(container.querySelector('img[src="https://bild.test/zelle.webp"]')).not.toBeNull()
    expect(screen.getByText('Beschriftet')).toBeInTheDocument()
    unmount()

    rpcAntworten({ kf_ergebnisse: beamer({ typ: 'info', text: 'Film', inhalt: { text: '', medium: { art: 'youtube', id: 'dQw4w9WgXcQ', start: 83 } } }) })
    zeige(`/leiten/sitzung/${SITZUNG}`)
    await user.click(await screen.findByRole('button', { name: 'Los geht’s' }))
    expect(screen.getByTitle('YouTube-Video')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1&start=83')
  })

  it('Handy zeigt kein Bild und kein Video – nur „Schau nach vorne“', async () => {
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    rpcAntworten({ kf_zustand: zustand({ typ: 'info', text: 'Film', inhalt: { text: '', medium: { art: 'youtube', id: 'dQw4w9WgXcQ' } } }) })
    const { container } = zeige('/mitmachen')
    expect(await screen.findByText('Schau nach vorne!')).toBeInTheDocument()
    expect(container.querySelector('iframe, img:not([src$="logo-symbol.png"])')).toBeNull()
  })
})

describe('Link zur Homepage', () => {
  it('steht in jeder Ansicht', async () => {
    const pruefe = async (pfad: string, session: unknown, warteAuf: RegExp) => {
      setzeFakeZurueck(session)
      rpcAntworten({ kf_zustand: zustand({ typ: 'info', text: 'Hallo', inhalt: { text: '' } }), kf_ergebnisse: null })
      const { unmount } = zeige(pfad)
      await screen.findAllByText(warteAuf)
      expect(screen.getByRole('link', { name: 'Zur Homepage' })).toHaveAttribute('href', 'https://kt-gymbruvi.github.io/')
      unmount()
      localStorage.clear()
    }
    await pruefe('/', null, /Präsentieren/)
    await pruefe('/mitmachen', null, /PIN vom Beamer/)
    await pruefe('/leiten', null, /Anmelden/)
    await pruefe('/leiten', eingeloggteSession(), /Meine Präsentationen|Neue Präsentation/)
    await pruefe('/leiten/praesentation/neu', eingeloggteSession(), /Folie hinzufügen/)
    await pruefe(`/leiten/sitzung/${SITZUNG}`, eingeloggteSession(), /gibt es nicht mehr/)
    localStorage.setItem('klassenfunk-teilnahme', JSON.stringify({ ...T, gemerkt: Date.now() }))
    await pruefe('/mitmachen', null, /Schau nach vorne/)
  })
})
