import { GRENZEN, bereinigeFolie, pruefePraesentation } from '../lib/folien.ts'
import { VORLAGEN, folienAusVorlage, hatPlatzhalter, titelAusVorlage } from '../lib/vorlagen.ts'

describe('Vorlagen', () => {
  it('sieben Vorlagen: 3 × Einstieg, 4 × Ausstieg, eindeutige Kennungen', () => {
    expect(new Set(VORLAGEN.map((v) => v.id)).size).toBe(VORLAGEN.length)
    expect(VORLAGEN.filter((v) => v.gruppe === 'Einstieg').map((v) => v.name)).toEqual(['Vorwissen sammeln', 'Diagnose', 'Rückblick'])
    expect(VORLAGEN.filter((v) => v.gruppe === 'Ausstieg').map((v) => v.name)).toEqual(['Mitnehmen & Fragen', 'Ich-kann-Check', 'Hinge-Frage', 'Sport: Wie war die Stunde?'])
  })

  it.each(VORLAGEN.map((v) => [v.name, v] as const))('%s hält alle Grenzen der Folientypen ein', (_, v) => {
    const folien = folienAusVorlage(v)
    expect(pruefePraesentation(titelAusVorlage(v), folien)).toEqual([])
    expect(titelAusVorlage(v).length).toBeLessThanOrEqual(200)
    for (const f of folien) {
      expect(bereinigeFolie(f)).toEqual(f) // nichts wird beim Speichern abgeschnitten oder verändert
      expect(f.text.length).toBeLessThanOrEqual(GRENZEN.text)
      if (f.typ === 'auswahl') {
        expect(f.inhalt.mehrfach).toBe(false)
        f.inhalt.optionen.forEach((o) => expect(o.length).toBeLessThanOrEqual(GRENZEN.option))
      }
      if (f.typ === 'skala') {
        f.inhalt.aussagen.forEach((a) => expect(a.length).toBeLessThanOrEqual(GRENZEN.aussage))
        expect(Math.max(f.inhalt.links.length, f.inhalt.rechts.length)).toBeLessThanOrEqual(GRENZEN.skalaEnde)
      }
      if (f.typ === 'offen') expect(f.inhalt.max_zeichen).toBeGreaterThanOrEqual(20)
    }
  })

  it('Kopie ist unabhängig von der Vorlage', () => {
    const v = VORLAGEN.find((x) => x.id === 'a2')!
    const kopie = folienAusVorlage(v)
    if (kopie[0].typ === 'skala') kopie[0].inhalt.aussagen[0] = 'geändert'
    expect(v.folien[0]).toMatchObject({ inhalt: { aussagen: ['Ich kann [Ziel 1].', 'Ich kann [Ziel 2].', 'Ich kann [Ziel 3].'] } })
  })

  it('erkennt Platzhalter in Texten und Listen', () => {
    expect(hatPlatzhalter('Titel', [{ typ: 'wortwolke', text: 'Woran denkst du bei „[Thema]“?', inhalt: { woerter: 3 } }])).toBe(true)
    expect(hatPlatzhalter('Titel', [{ typ: 'auswahl', text: 'Frage', inhalt: { optionen: ['ja', '[Antwort B]'], mehrfach: false } }])).toBe(true)
    expect(hatPlatzhalter('Titel', [{ typ: 'auswahl', text: 'Frage', inhalt: { optionen: ['ja', 'nein'], mehrfach: false } }])).toBe(false)
    expect(hatPlatzhalter('Titel', [{ typ: 'info', text: 'Hallo', inhalt: { text: '', medium: { art: 'youtube', id: 'abcdefghijk' } } }])).toBe(false)
  })
})
