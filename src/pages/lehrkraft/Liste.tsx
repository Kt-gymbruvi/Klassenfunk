import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Knopf, LehrkraftKopf, Meldung } from '../../components.tsx'
import {
  ladePraesentation,
  ladePraesentationen,
  loeschePraesentation,
  ordnePraesentationEin,
  speicherePraesentation,
  starteSitzung,
  type PraesentationKurz,
} from '../../lib/daten.ts'
import { raeumeBilderAuf } from '../../lib/medien.ts'
import { MAX_DATEI, dateiName, exportierePraesentation, importierePraesentation } from '../../lib/datei.ts'
import { fehlerText } from '../../lib/supabase.ts'
import {
  ALLE,
  FAECHER,
  MAX_THEMA,
  OHNE,
  STUFEN,
  faecherIn,
  fachName,
  fachSymbol,
  istLeer,
  ordnungAlsParameter,
  ordnungAusWahl,
  ordnungKurz,
  passt,
  stufeName,
  stufenIn,
  themaBereinigt,
  themenIn,
  wahlTeile,
  type Ordnung,
  type Wahl,
} from '../../lib/ordnung.ts'
import { VORLAGEN, folienAusVorlage, titelAusVorlage, type Vorlage } from '../../lib/vorlagen.ts'

const datum = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })

// Gewählter Ordner (Fach › Jahrgang › Thema) bleibt auf diesem Gerät gemerkt (nur Bequemlichkeit)
const SPEICHER = 'klassenfunk-liste'
const textOderNull = (x: unknown) => (typeof x === 'string' && x.length <= 60 ? x : null)
function gemerkt(): Wahl {
  try {
    const w = JSON.parse(localStorage.getItem(SPEICHER) ?? '{}').wahl ?? {}
    return { fach: textOderNull(w.fach), stufe: textOderNull(w.stufe), thema: textOderNull(w.thema) }
  } catch {
    return ALLE
  }
}
/** eigene, schon deutsche Meldungen direkt zeigen, Server-Fehler übersetzen */
const meldungAus = (e: unknown) => (e instanceof Error && !('code' in e) ? e.message : fehlerText(e))

export default function Liste() {
  const location = useLocation()
  const navigate = useNavigate()
  const [hinweis, setHinweis] = useState<string | null>((location.state as { hinweis?: string } | null)?.hinweis ?? null)
  const [liste, setListe] = useState<PraesentationKurz[] | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [startet, setStartet] = useState<string | null>(null)
  const [vorlagenOffen, setVorlagenOffen] = useState(false)
  const [legtAn, setLegtAn] = useState(false)
  const [wahl, setWahl] = useState<Wahl>(gemerkt)
  const [einordnen, setEinordnen] = useState<PraesentationKurz | null>(null)
  const [importFehler, setImportFehler] = useState<string[] | null>(null)
  const dateiWahl = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      localStorage.setItem(SPEICHER, JSON.stringify({ wahl }))
    } catch {
      /* egal */
    }
  }, [wahl])

  const laden = useCallback(() => {
    ladePraesentationen()
      .then((l) => {
        setListe(l)
        setFehler(null)
      })
      .catch((e) => setFehler(fehlerText(e)))
  }, [])
  useEffect(laden, [laden])

  const alle = useMemo(() => liste ?? [], [liste])
  const anzahl = (w: Wahl) => alle.filter((p) => passt(p, w)).length
  const sichtbar = alle.filter((p) => passt(p, wahl))
  const ohneFach = alle.filter((p) => !p.fach).length
  const alleThemen = useMemo(() => themenIn(alle), [alle])
  const teile = wahlTeile(wahl)

  // Gemerkte Auswahl passt zu keiner Präsentation mehr: eine Ebene höher
  useEffect(() => {
    if (!liste || (wahl.fach === null && wahl.stufe === null && wahl.thema === null)) return
    if (liste.some((p) => passt(p, wahl))) return
    setWahl(wahl.thema !== null ? { ...wahl, thema: null } : wahl.stufe !== null ? { ...wahl, stufe: null } : ALLE)
  }, [liste, wahl])

  /** Die nächste Ebene unter der Auswahl: Jahrgänge eines Fachs bzw. Themen eines Jahrgangs */
  const kinder = useCallback(
    (w: Wahl): { text: string; wahl: Wahl }[] => {
      const darin = alle.filter((p) => passt(p, w))
      if (w.fach === null) return []
      if (w.stufe === null) {
        const k: { text: string; wahl: Wahl }[] = stufenIn(darin).map((s) => ({ text: stufeName(s), wahl: { ...w, stufe: s } }))
        if (k.length && darin.some((p) => !p.stufen.length)) k.push({ text: 'Ohne Jahrgang', wahl: { ...w, stufe: OHNE } })
        return k
      }
      if (w.thema === null) {
        const k = themenIn(darin).map((t) => ({ text: t, wahl: { ...w, thema: t } }))
        if (k.length && darin.some((p) => !p.thema)) k.push({ text: 'Ohne Thema', wahl: { ...w, thema: OHNE } })
        return k
      }
      return []
    },
    [alle],
  )

  async function starten(p: PraesentationKurz) {
    setStartet(p.id)
    try {
      const s = await starteSitzung(p.id)
      navigate(`/leiten/sitzung/${s.id}`)
    } catch (e) {
      setFehler(fehlerText(e))
      setStartet(null)
    }
  }
  async function kopieren(p: PraesentationKurz) {
    try {
      const v = await ladePraesentation(p.id)
      const neu = await speicherePraesentation(null, `${v.titel} (Kopie)`.slice(0, 200), v.folien)
      if (!istLeer(p) && typeof neu === 'string') await ordnePraesentationEin(neu, p).catch(() => undefined)
      setHinweis(`„${p.titel}“ wurde kopiert.`)
      laden()
    } catch (e) {
      setFehler(fehlerText(e))
    }
  }
  async function ausVorlage(v: Vorlage) {
    setLegtAn(true)
    try {
      const id = await speicherePraesentation(null, titelAusVorlage(v), folienAusVorlage(v))
      // landet im gerade geöffneten Ordner
      const ziel = ordnungAusWahl(wahl)
      if (!istLeer(ziel) && typeof id === 'string') await ordnePraesentationEin(id, ziel).catch(() => undefined)
      navigate(`/leiten/praesentation/${id}`)
    } catch (e) {
      setFehler(fehlerText(e))
      setLegtAn(false)
    }
  }
  async function exportieren(p: PraesentationKurz) {
    try {
      const v = await ladePraesentation(p.id)
      const blob = new Blob([JSON.stringify(exportierePraesentation(v.titel, v.folien, p), null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = dateiName(v.titel)
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setFehler(fehlerText(e))
    }
  }
  async function importieren(e: ChangeEvent<HTMLInputElement>) {
    const datei = e.target.files?.[0]
    e.target.value = ''
    if (!datei) return
    setHinweis(null)
    setFehler(null)
    setImportFehler(null)
    try {
      if (datei.size > MAX_DATEI) throw new Error('Die Datei ist zu groß (höchstens 2 MB).')
      const ergebnis = importierePraesentation(await datei.text(), datei.name.replace(/(\.klassenfunk)?\.json$/i, ''))
      if (ergebnis.fehler.length) {
        setImportFehler([`Die Datei „${datei.name}“ wurde nicht importiert:`, ...ergebnis.fehler])
        return
      }
      const id = await speicherePraesentation(null, ergebnis.titel, ergebnis.folien)
      // Fach/Jahrgang/Thema aus der Datei, sonst der gerade geöffnete Ordner
      const ziel = ergebnis.ordnung ?? ordnungAusWahl(wahl)
      if (!istLeer(ziel) && typeof id === 'string') await ordnePraesentationEin(id, ziel).catch(() => undefined)
      const n = ergebnis.folien.length
      setHinweis(`„${ergebnis.titel}“ wurde importiert (${n} ${n === 1 ? 'Folie' : 'Folien'}).`)
      laden()
    } catch (err) {
      setFehler(meldungAus(err))
    }
  }
  async function loeschen(p: PraesentationKurz) {
    if (!window.confirm(`Präsentation „${p.titel}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.`)) return
    try {
      await loeschePraesentation(p.id)
      void raeumeBilderAuf()
      laden()
    } catch (e) {
      setFehler(fehlerText(e))
    }
  }
  async function einordnenSpeichern(p: PraesentationKurz, o: Ordnung) {
    try {
      const neu = await ordnePraesentationEin(p.id, o)
      setEinordnen(null)
      setFehler(null)
      setHinweis(istLeer(neu) ? `„${p.titel}“ ist jetzt nicht eingeordnet.` : `„${p.titel}“ liegt jetzt in „${ordnungKurz(neu)}“.`)
      laden()
    } catch (e) {
      setEinordnen(null)
      setFehler(meldungAus(e))
    }
  }

  return (
    <main className="flex min-h-dvh flex-col gap-6 px-6 py-5 lg:px-10">
      <LehrkraftKopf />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-4xl font-extrabold">Meine Präsentationen</h2>
        <div className="flex flex-wrap gap-3">
          <Knopf art="leise" onClick={() => setVorlagenOffen((o) => !o)} aria-expanded={vorlagenOffen} className="!px-6 !py-3">
            ⧉ Aus Vorlage
          </Knopf>
          <Knopf art="leise" onClick={() => dateiWahl.current?.click()} className="!px-6 !py-3">
            ⤒ Importieren
          </Knopf>
          <input
            ref={dateiWahl}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={importieren}
            aria-label="Präsentations-Datei importieren"
          />
          <Link
            to={`/leiten/praesentation/neu${ordnungAlsParameter(ordnungAusWahl(wahl))}`}
            className="rounded-2xl bg-funk-koralle px-6 py-3 text-xl font-extrabold text-funk-petrol-dark shadow-[0_5px_0_var(--color-funk-koralle-dark)] active:translate-y-1 active:shadow-none"
          >
            + Neue Präsentation
          </Link>
        </div>
      </div>
      {vorlagenOffen && <Vorlagenwahl waehle={ausVorlage} gesperrt={legtAn} />}
      {hinweis && <Meldung art="erfolg">{hinweis}</Meldung>}
      {fehler && <Meldung art="fehler">{fehler}</Meldung>}
      {importFehler && (
        <div role="alert" className="rounded-xl bg-red-500/20 px-4 py-3 text-lg font-semibold text-red-100 ring-2 ring-red-400/60">
          <p className="font-bold">{importFehler[0]}</p>
          <ul className="mt-1 list-disc pl-6 font-normal">
            {importFehler.slice(1).map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {liste === null && !fehler && <p className="text-2xl text-white/70">Wird geladen …</p>}
      {liste?.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border-3 border-dashed border-white/25 px-6 py-16 text-center">
          <p className="text-3xl font-bold">Noch keine Präsentationen</p>
          <p className="text-xl text-white/70">Lege mit „+ Neue Präsentation“ deine erste an – zum Beispiel eine Wortwolke zum Einstieg – oder importiere eine Präsentations-Datei.</p>
        </div>
      )}
      {liste && liste.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-[15rem_1fr]">
          {/* Ordner Fach › Jahrgang › Thema: am iPad quer als Spalte links, schmaler als Leiste zum Wischen */}
          <nav aria-label="Ordner" className="flex gap-2 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:flex-col lg:overflow-visible">
            <OrdnerKnopf aktiv={wahl.fach === null} onClick={() => setWahl(ALLE)} symbol="📚" name="Alle" anzahl={alle.length} />
            {[...faecherIn(alle), ...(ohneFach && ohneFach < alle.length ? [OHNE] : [])].map((f) => {
              const fw: Wahl = { fach: f, stufe: null, thema: null }
              return (
                <div key={f} className="contents">
                  <OrdnerKnopf
                    aktiv={wahl.fach === f && wahl.stufe === null}
                    onClick={() => setWahl(fw)}
                    symbol={f === OHNE ? '📄' : fachSymbol(f)}
                    name={f === OHNE ? 'Ohne Fach' : fachName(f)}
                    anzahl={anzahl(fw)}
                  />
                  {wahl.fach === f &&
                    kinder(fw).map((s) => (
                      <div key={s.wahl.stufe} className="contents">
                        <OrdnerKnopf
                          aktiv={wahl.stufe === s.wahl.stufe && wahl.thema === null}
                          onClick={() => setWahl(s.wahl)}
                          symbol={wahl.stufe === s.wahl.stufe ? '📂' : '📁'}
                          name={s.text}
                          anzahl={anzahl(s.wahl)}
                          tiefe={1}
                        />
                        {wahl.stufe === s.wahl.stufe &&
                          kinder(s.wahl).map((t) => (
                            <OrdnerKnopf
                              key={t.wahl.thema}
                              aktiv={wahl.thema === t.wahl.thema}
                              onClick={() => setWahl(t.wahl)}
                              symbol="🏷️"
                              name={t.text}
                              anzahl={anzahl(t.wahl)}
                              tiefe={2}
                            />
                          ))}
                      </div>
                    ))}
                </div>
              )
            })}
            {ohneFach === alle.length && (
              <p className="hidden px-2 pt-2 text-base text-white/60 lg:block">Ordne Präsentationen über 🗂️ nach Fach, Jahrgang und Thema.</p>
            )}
          </nav>

          <section className="flex min-w-0 flex-col gap-4" aria-labelledby="ordner-titel">
            <div className="min-w-0">
              {teile.length > 0 && (
                <nav aria-label="Ordnerpfad" className="flex flex-wrap items-center gap-1 text-lg text-white/65">
                  <button onClick={() => setWahl(ALLE)} className="hover:text-funk-koralle hover:underline">
                    Alle
                  </button>
                  {teile.slice(0, -1).map((t) => (
                    <span key={t.text} className="flex items-center gap-1">
                      <span aria-hidden="true">›</span>
                      <button onClick={() => setWahl(t.wahl)} className="hover:text-funk-koralle hover:underline">
                        {t.text}
                      </button>
                    </span>
                  ))}
                </nav>
              )}
              <h3 id="ordner-titel" className="text-3xl font-extrabold break-words">
                {teile.length ? teile[teile.length - 1].text : 'Alle Präsentationen'}
              </h3>
            </div>
            {sichtbar.length === 0 ? (
              <p className="rounded-2xl bg-white/5 px-5 py-8 text-center text-xl text-white/70">Hier liegt noch keine Präsentation.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {sichtbar.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-funk-petrol-light/70 px-5 py-4 ring-1 ring-white/10">
                    <Link to={`/leiten/praesentation/${p.id}`} className="group min-w-56 flex-1">
                      <h4 className="text-2xl font-extrabold leading-tight break-words group-hover:text-funk-koralle">{p.titel}</h4>
                      <p className="mt-1 text-base text-white/65">
                        {p.anzahlFolien} {p.anzahlFolien === 1 ? 'Folie' : 'Folien'} · bearbeitet {datum.format(new Date(p.geaendert_am))}
                        {!istLeer(p) && (
                          <span className="ml-2 inline-block rounded-lg bg-white/10 px-2 py-0.5 text-white/80">
                            {p.fach ? fachSymbol(p.fach) : '📁'} {ordnungKurz(p)}
                          </span>
                        )}
                      </p>
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      <Knopf onClick={() => starten(p)} disabled={!p.anzahlFolien || startet !== null} className="!px-5 !py-3" aria-label={`${p.titel} präsentieren`}>
                        {startet === p.id ? 'Startet …' : '▶ Präsentieren'}
                      </Knopf>
                      <Knopf art="leise" onClick={() => setEinordnen(p)} className="!px-4 !py-3 !text-lg" aria-label={`${p.titel} einordnen`} title="Einordnen">
                        🗂️
                      </Knopf>
                      <Knopf art="leise" onClick={() => kopieren(p)} className="!px-4 !py-3 !text-lg" aria-label={`${p.titel} kopieren`}>
                        ⧉
                      </Knopf>
                      <Knopf art="leise" onClick={() => exportieren(p)} className="!px-4 !py-3 !text-lg" aria-label={`${p.titel} exportieren`} title="Als Datei exportieren">
                        ⤓
                      </Knopf>
                      <Knopf art="leise" onClick={() => loeschen(p)} className="!px-4 !py-3 !text-lg" aria-label={`${p.titel} löschen`}>
                        🗑
                      </Knopf>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {einordnen && (
        <EinordnenDialog eintrag={einordnen} themen={alleThemen} speichern={(o) => einordnenSpeichern(einordnen, o)} abbrechen={() => setEinordnen(null)} />
      )}
    </main>
  )
}

function OrdnerKnopf({
  aktiv,
  onClick,
  symbol,
  name,
  anzahl,
  tiefe = 0,
}: {
  aktiv: boolean
  onClick: () => void
  symbol: ReactNode
  name: string
  anzahl: number
  /** Ebene im Baum (eingerückt) */
  tiefe?: number
}) {
  return (
    <button
      onClick={onClick}
      aria-current={aktiv ? 'true' : undefined}
      style={{ ['--tiefe' as string]: `${tiefe * 1.1}rem` }}
      className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-left text-lg font-bold transition lg:ml-[var(--tiefe)] lg:w-[calc(100%-var(--tiefe))] ${
        aktiv ? 'bg-funk-koralle text-funk-petrol-dark' : 'bg-white/5 text-white/85 hover:bg-white/15'
      }`}
    >
      <span aria-hidden="true">{symbol}</span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className={`rounded-full px-2 text-base tabular-nums ${aktiv ? 'bg-funk-petrol-dark/15' : 'bg-white/10'}`}>{anzahl}</span>
    </button>
  )
}

/** Präsentation einordnen: Fach, Jahrgänge (mehrere möglich) und Thema (frei, mit Vorschlägen) */
function EinordnenDialog({
  eintrag,
  themen,
  speichern,
  abbrechen,
}: {
  eintrag: PraesentationKurz
  themen: string[]
  speichern: (o: Ordnung) => void
  abbrechen: () => void
}) {
  const [fach, setFach] = useState<string | null>(eintrag.fach)
  const [stufen, setStufen] = useState<string[]>(eintrag.stufen)
  const [thema, setThema] = useState(eintrag.thema ?? '')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (!d || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
  }, [])
  const zuLang = (themaBereinigt(thema)?.length ?? 0) > MAX_THEMA
  const wahlKnopf = (aktiv: boolean) =>
    `rounded-2xl px-4 py-2.5 text-lg font-bold transition ${aktiv ? 'bg-funk-koralle text-funk-petrol-dark' : 'bg-white/10 hover:bg-white/20'}`
  return (
    <dialog
      ref={dialog}
      aria-labelledby="einordnen-titel"
      onCancel={(e) => {
        e.preventDefault()
        abbrechen()
      }}
      className="fixed inset-0 z-50 m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100%-2rem))] overflow-y-auto rounded-3xl bg-funk-petrol p-7 text-white shadow-2xl ring-2 ring-funk-koralle/60 backdrop:bg-black/60"
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!zuLang) speichern({ fach, stufen, thema: themaBereinigt(thema) })
        }}
      >
        <div>
          <h2 id="einordnen-titel" className="text-3xl font-extrabold">
            Einordnen
          </h2>
          <p className="mt-1 text-lg text-white/70 break-words">{eintrag.titel}</p>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-lg font-semibold">Fach</legend>
          <div className="flex flex-wrap gap-2">
            {FAECHER.map((f) => (
              <button key={f.id} type="button" aria-pressed={fach === f.id} onClick={() => setFach(f.id)} className={wahlKnopf(fach === f.id)}>
                {f.symbol} {f.name}
              </button>
            ))}
            <button type="button" aria-pressed={fach === null} onClick={() => setFach(null)} className={wahlKnopf(fach === null)}>
              Ohne Fach
            </button>
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-lg font-semibold">Jahrgänge (mehrere möglich)</legend>
          <div className="flex flex-wrap gap-2">
            {STUFEN.map((s) => {
              const an = stufen.includes(s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={an}
                  onClick={() => setStufen((alt) => (an ? alt.filter((x) => x !== s.id) : [...alt, s.id]))}
                  className={wahlKnopf(an)}
                >
                  {s.name}
                </button>
              )
            })}
          </div>
        </fieldset>
        <label className="flex flex-col gap-2 text-lg font-semibold">
          Thema
          <input
            value={thema}
            onChange={(e) => setThema(e.target.value)}
            list="einordnen-themen"
            maxLength={MAX_THEMA + 10}
            placeholder="z. B. Evolution"
            className="rounded-2xl bg-white px-4 py-3 text-lg font-normal text-funk-petrol-dark placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-funk-koralle/60"
          />
          <datalist id="einordnen-themen">
            {themen.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        {zuLang && <p className="text-base text-red-300">Das Thema ist zu lang: höchstens {MAX_THEMA} Zeichen.</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Knopf art="leise" type="button" onClick={abbrechen} className="!text-lg">
            Abbrechen
          </Knopf>
          <Knopf type="submit" disabled={zuLang} className="!text-lg">
            Speichern
          </Knopf>
        </div>
      </form>
    </dialog>
  )
}

function Vorlagenwahl({ waehle, gesperrt }: { waehle: (v: Vorlage) => void; gesperrt: boolean }) {
  return (
    <section aria-label="Vorlagen" className="flex flex-col gap-5 rounded-3xl bg-funk-petrol-light/70 p-5 ring-1 ring-white/10">
      <p className="text-lg text-white/75">Wähle eine Vorlage – du bekommst eine eigene Kopie und ersetzt nur noch die [Platzhalter].</p>
      {(['Einstieg', 'Ausstieg'] as const).map((gruppe) => (
        <div key={gruppe} className="flex flex-col gap-3">
          <h3 className="text-2xl font-extrabold text-funk-koralle">{gruppe}</h3>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {VORLAGEN.filter((v) => v.gruppe === gruppe).map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => waehle(v)}
                  disabled={gesperrt}
                  aria-label={`Vorlage ${v.name} verwenden`}
                  className="flex h-full w-full flex-col gap-1 rounded-2xl bg-funk-petrol-dark/60 px-4 py-3 text-left ring-1 ring-white/15 hover:ring-funk-koralle disabled:opacity-50"
                >
                  <span className="text-xl font-extrabold">{v.name}</span>
                  <span className="text-base text-white/80">{v.zweck}</span>
                  <span className="text-sm text-white/60">
                    {v.dauer} · {v.folien.length} {v.folien.length === 1 ? 'Folie' : 'Folien'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
