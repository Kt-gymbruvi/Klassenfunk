import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App.tsx'
import { OHNE, passt, pruefeOrdnung, stufenIn, themenIn } from '../lib/ordnung.ts'
import { abfrage, eingeloggteSession, fakeSupabase, setzeFakeZurueck } from './fakeSupabase.ts'

describe('Ordnung Fach › Jahrgang › Thema', () => {
  it('bereinigt, filtert und listet', () => {
    expect(pruefeOrdnung({ fach: 'bio', stufen: ['sek2', '7', '7'], thema: '  Gen   etik ' })).toEqual({ fach: 'bio', stufen: ['7', 'sek2'], thema: 'Gen etik' })
    expect(() => pruefeOrdnung({ fach: 'bio', stufen: [], thema: 'x'.repeat(61) })).toThrow(/zu lang/)
    const g = { fach: 'bio', stufen: ['10', 'sek2'], thema: 'Genetik' }
    expect(passt(g, { fach: 'bio', stufe: 'sek2', thema: 'genetik' })).toBe(true)
    expect(passt(g, { fach: 'bio', stufe: OHNE, thema: null })).toBe(false)
    expect(stufenIn([g, { fach: null, stufen: ['5'], thema: null }])).toEqual(['5', '10', 'sek2'])
    expect(themenIn([g, { fach: 'bio', stufen: [], thema: 'genetik' }])).toEqual(['Genetik'])
  })
})

const zeige = (pfad: string) =>
  render(
    <MemoryRouter initialEntries={[pfad]}>
      <App />
    </MemoryRouter>,
  )

describe('Meine Präsentationen: Ordner nach Fach › Jahrgang › Thema', () => {
  const p = (id: string, titel: string, fach: string | null, stufen: string[], thema: string | null) => ({
    id,
    titel,
    geaendert_am: `2026-11-0${9 - Number(id.slice(1))}T10:00:00Z`,
    fach,
    stufen,
    thema,
    kf_folien: [{ count: 2 }],
  })
  const liste = [
    p('p1', 'Einstieg Genetik', 'bio', ['10'], 'Genetik'),
    p('p2', 'Mendel-Quiz', 'bio', ['10'], 'Genetik'),
    p('p3', 'Ökosystem See', 'bio', ['7'], null),
    p('p4', 'Aufwärmen', 'sport', [], null),
    p('p5', 'Feedback', null, [], null),
  ]
  let ketten: ReturnType<typeof abfrage>[]
  beforeEach(() => {
    setzeFakeZurueck(eingeloggteSession())
    localStorage.clear()
    ketten = []
    fakeSupabase.from.mockImplementation(() => {
      const k = abfrage({ data: liste, error: null })
      ketten.push(k)
      return k
    })
  })
  const titel = () => screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)

  it('filtert nach Fach, Jahrgang und Thema und merkt sich die Wahl', async () => {
    zeige('/leiten')
    const baum = await screen.findByRole('navigation', { name: 'Ordner' })
    expect(within(baum).getByRole('button', { name: /Alle\s*5/ })).toBeInTheDocument()
    expect(within(baum).getByRole('button', { name: /Ohne Fach\s*1/ })).toBeInTheDocument()
    await userEvent.click(within(baum).getByRole('button', { name: /Biologie\s*3/ }))
    expect(titel()).toEqual(['Einstieg Genetik', 'Mendel-Quiz', 'Ökosystem See'])
    await userEvent.click(within(baum).getByRole('button', { name: /Klasse 10\s*2/ }))
    await userEvent.click(within(baum).getByRole('button', { name: /Genetik\s*2/ }))
    expect(screen.getByRole('heading', { level: 3, name: 'Genetik' })).toBeInTheDocument()
    expect(titel()).toEqual(['Einstieg Genetik', 'Mendel-Quiz'])
    expect(screen.getByRole('link', { name: '+ Neue Präsentation' })).toHaveAttribute('href', '/leiten/praesentation/neu?fach=bio&stufen=10&thema=Genetik')
    expect(JSON.parse(localStorage.getItem('klassenfunk-liste')!).wahl).toEqual({ fach: 'bio', stufe: '10', thema: 'Genetik' })
  })

  it('ordnet eine Präsentation ein', async () => {
    zeige('/leiten')
    await userEvent.click(await screen.findByRole('button', { name: 'Feedback einordnen' }))
    const dialog = screen.getByRole('dialog', { name: 'Einordnen' })
    await userEvent.click(within(dialog).getByRole('button', { name: '🏃 Sport' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Klasse 9' }))
    await userEvent.type(within(dialog).getByLabelText('Thema'), ' Ausdauer ')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Speichern' }))
    const update = ketten.find((k) => k.update.mock.calls.length)!
    expect(update.update).toHaveBeenCalledWith({ fach: 'sport', stufen: ['9'], thema: 'Ausdauer' })
    expect(update.eq).toHaveBeenCalledWith('id', 'p5')
    expect(await screen.findByText('„Feedback“ liegt jetzt in „Sport · Klasse 9 · Ausdauer“.')).toBeInTheDocument()
  })

  it('lädt auch ohne Migration kf_003 und meldet beim Einordnen, was fehlt', async () => {
    let versuch = 0
    fakeSupabase.from.mockImplementation(() => {
      const k =
        ++versuch === 1
          ? abfrage({ data: null, error: { message: 'column kf_praesentationen.fach does not exist' } })
          : abfrage({ data: [{ id: 'p1', titel: 'Alt', geaendert_am: '2026-11-01T10:00:00Z', kf_folien: [{ count: 1 }] }], error: null })
      k.update.mockImplementation(() => abfrage({ data: null, error: { message: "Could not find the 'fach' column" } }))
      return k
    })
    zeige('/leiten')
    await userEvent.click(await screen.findByRole('button', { name: 'Alt einordnen' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Einordnen' })).getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText(/Migration kf_003/)).toBeInTheDocument()
  })
})
