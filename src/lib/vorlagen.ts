// Vorlagen für Ein- und Ausstiegstickets. Reine Daten im Code, keine Datenbank:
// „Aus Vorlage“ legt über den normalen Speicherweg eine eigene Kopie an.
// Platzhalter stehen in [eckigen Klammern] und werden von der Lehrkraft ersetzt.
import type { Folie } from './folien.ts'

export type Vorlage = {
  id: string
  gruppe: 'Einstieg' | 'Ausstieg'
  name: string
  zweck: string
  dauer: string
  folien: Folie[]
}

const SICHER = { links: 'gar nicht', rechts: 'sicher' }
const ZUSTIMMUNG = { links: 'stimme nicht zu', rechts: 'stimme voll zu' }
const ABCD = ['[Antwort A]', '[Antwort B]', '[Antwort C]', '[Antwort D]']

export const VORLAGEN: Vorlage[] = [
  {
    id: 'e1',
    gruppe: 'Einstieg',
    name: 'Vorwissen sammeln',
    zweck: 'zu Beginn eines Themas',
    dauer: '2–3 Min.',
    folien: [
      { typ: 'wortwolke', text: 'Woran denkst du bei „[Thema]“?', inhalt: { woerter: 3 } },
      { typ: 'fragen', text: 'Was möchtest du über [Thema] wissen?', inhalt: {} },
    ],
  },
  {
    id: 'e2',
    gruppe: 'Einstieg',
    name: 'Diagnose',
    zweck: 'Fehlvorstellung vor dem Unterricht aufdecken',
    dauer: '2 Min.',
    folien: [
      { typ: 'auswahl', text: '[Frage zum neuen Thema]', inhalt: { optionen: [...ABCD], mehrfach: false } },
      { typ: 'skala', text: 'Wie sicher bist du dir?', inhalt: { aussagen: ['Ich bin mir bei meiner Antwort sicher.'], ...ZUSTIMMUNG } },
    ],
  },
  {
    id: 'e3',
    gruppe: 'Einstieg',
    name: 'Rückblick',
    zweck: 'Abruf zur letzten Stunde',
    dauer: '2–3 Min.',
    folien: [
      { typ: 'offen', text: 'Erkläre in einem Satz: [Kernfrage der letzten Stunde]', inhalt: { max_zeichen: 140, mehrfach: false } },
      { typ: 'auswahl', text: '[Frage zur letzten Stunde]', inhalt: { optionen: [...ABCD], mehrfach: false } },
    ],
  },
  {
    id: 'a1',
    gruppe: 'Ausstieg',
    name: 'Mitnehmen & Fragen',
    zweck: 'Was ist hängen geblieben, was ist offen?',
    dauer: '3 Min.',
    folien: [
      { typ: 'wortwolke', text: 'Die drei wichtigsten Begriffe von heute?', inhalt: { woerter: 3 } },
      { typ: 'fragen', text: 'Was ist für dich noch unklar? Stimme mit 👍 für Fragen, die du auch hast.', inhalt: {} },
    ],
  },
  {
    id: 'a2',
    gruppe: 'Ausstieg',
    name: 'Ich-kann-Check',
    zweck: 'Stundenziele selbst einschätzen',
    dauer: '2 Min.',
    folien: [
      { typ: 'skala', text: 'Wie sicher kannst du das?', inhalt: { aussagen: ['Ich kann [Ziel 1].', 'Ich kann [Ziel 2].', 'Ich kann [Ziel 3].'], ...SICHER } },
      { typ: 'offen', text: 'Was hat dir heute beim Verstehen am meisten geholfen?', inhalt: { max_zeichen: 140, mehrfach: false } },
    ],
  },
  {
    id: 'a3',
    gruppe: 'Ausstieg',
    name: 'Hinge-Frage',
    zweck: 'Verständnis der Kernidee prüfen',
    dauer: '2–3 Min.',
    folien: [
      { typ: 'auswahl', text: '[Frage zur Kernidee]', inhalt: { optionen: [...ABCD], mehrfach: false } },
      { typ: 'skala', text: 'Wie sicher bist du dir?', inhalt: { aussagen: ['Ich bin mir bei meiner Antwort sicher.'], ...ZUSTIMMUNG } },
    ],
  },
  {
    id: 'a4',
    gruppe: 'Ausstieg',
    name: 'Sport: Wie war die Stunde?',
    zweck: 'Rückblick nach praktischen Stunden',
    dauer: '1–2 Min.',
    folien: [
      {
        typ: 'skala',
        text: 'Wie war die Stunde für dich?',
        inhalt: {
          aussagen: ['Die Stunde war für mich körperlich anstrengend.', 'Ich bin bei [Fertigkeit] heute besser geworden.', 'Ich wusste immer, was ich üben soll.'],
          ...ZUSTIMMUNG,
        },
      },
      { typ: 'fragen', text: 'Was sollen wir nächste Stunde wiederholen?', inhalt: {} },
    ],
  },
]

/** Eigene, tiefe Kopie der Folien – die Vorlage selbst bleibt unverändert. */
export const folienAusVorlage = (v: Vorlage): Folie[] => JSON.parse(JSON.stringify(v.folien)) as Folie[]
export const titelAusVorlage = (v: Vorlage) => `${v.name} – bitte anpassen`

const PLATZHALTER = /\[[^\]\n]+\]/

/** Enthält eine Präsentation noch [Platzhalter]? (Titel, Folientexte, Antworten, Aussagen, Begriffe) */
export function hatPlatzhalter(titel: string, folien: Folie[]): boolean {
  const texte = [titel, ...folien.flatMap((f) => [f.text, ...Object.values(f.inhalt).flatMap((w) => (typeof w === 'string' ? [w] : Array.isArray(w) ? w.filter((x) => typeof x === 'string') : []))])]
  return texte.some((t) => PLATZHALTER.test(t))
}
