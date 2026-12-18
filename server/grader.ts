export type DiffPart = ['equal' | 'insert' | 'delete', string]

export interface Grade {
  rating: number
  verdict: 'exact' | 'close' | 'wrong'
  expected: string
  notes: string[]
  diff: DiffPart[]
}

export type DiktatKind = 'ok' | 'umlaut' | 'capital' | 'ending' | 'spelling' | 'missing' | 'extra'

export interface DiktatWordResult {
  given: string | null
  expected: string | null
  kind: DiktatKind
}

export interface DiktatResult {
  ref: string
  expected: string
  accuracy: number
  diff: DiffPart[]
  words: DiktatWordResult[]
  counts: Partial<Record<DiktatKind, number>>
}

export interface GradeError {
  span: string
  fix: string
  tag: string
  reason_en: string
  severity: number
  start: number
  end: number
}

export interface WritingGrade {
  source: string
  model: string | null
  score_10: number | null
  original: string
  corrected_text: string
  errors: GradeError[]
  teaching_points: string[]
  needs_review: boolean
  review_notes: { text?: string; rule?: string; message: string; suggestions?: string[] }[]
  fallback_reason: string | null
}

export interface ShadowResult {
  reference: string
  heard: string
  words: { word: string; ok: boolean }[]
  matched: number
  total: number
  pct: number
  fluency?: number
}

export function cleanSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

export function stripPunct(s: string): string {
  return cleanSpaces(s.replace(/[.,!?;:„“"‚‘'()[\]–—-]/g, ' '))
}

export function foldUmlauts(s: string): string {
  return s
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/Ä/g, 'A')
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/ß/g, 'ss')
}

export function foldAeOeUe(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  const curr = new Array<number>(b.length + 1)
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j]
  }
  return prev[b.length]
}

/** Word-level LCS diff returning tuples matching frontend <Diff />. */
export function diffTokens(given: string, expected: string): DiffPart[] {
  const a = cleanSpaces(given).split(' ').filter(Boolean)
  const b = cleanSpaces(expected).split(' ').filter(Boolean)
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const raw: DiffPart[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push(['equal', a[i]])
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push(['delete', a[i]])
      i++
    } else {
      raw.push(['insert', b[j]])
      j++
    }
  }
  while (i < m) raw.push(['delete', a[i++]])
  while (j < n) raw.push(['insert', b[j++]])

  const merged: DiffPart[] = []
  for (const [op, tok] of raw) {
    const last = merged[merged.length - 1]
    if (last && last[0] === op) {
      last[1] = `${last[1]} ${tok}`
    } else {
      merged.push([op, merged.length > 0 ? ` ${tok}` : tok])
    }
  }
  return merged
}

/** Grade a typed German answer against expected + accepted alternatives. */
export function gradeAnswer(givenRaw: string, expectedRaw: string, alts: string[] = []): Grade {
  const given = cleanSpaces(givenRaw)
  const candidates = [expectedRaw, ...alts].map(cleanSpaces).filter(Boolean)
  const expected = candidates[0] ?? ''

  if (!given) {
    return {
      rating: 1,
      verdict: 'wrong',
      expected,
      notes: [],
      diff: diffTokens('', expected),
    }
  }

  for (const cand of candidates) {
    if (given === cand || stripPunct(given) === stripPunct(cand)) {
      return {
        rating: 3,
        verdict: 'exact',
        expected: cand,
        notes: [],
        diff: [['equal', cand]],
      }
    }
  }

  // Pick closest candidate
  let best = expected
  let bestDist = Infinity
  for (const cand of candidates) {
    const d = levenshtein(stripPunct(given).toLowerCase(), stripPunct(cand).toLowerCase())
    if (d < bestDist) {
      bestDist = d
      best = cand
    }
  }

  const gClean = stripPunct(given)
  const eClean = stripPunct(best)
  const notes: string[] = []

  if (gClean.toLowerCase() === eClean.toLowerCase()) {
    notes.push('Check capital letters (nouns and sentence starts are capitalised in German).')
    return { rating: 2, verdict: 'close', expected: best, notes, diff: diffTokens(given, best) }
  }

  if (
    foldUmlauts(gClean).toLowerCase() === foldUmlauts(eClean).toLowerCase() ||
    foldAeOeUe(gClean) === foldAeOeUe(eClean)
  ) {
    notes.push('Check umlauts (ä, ö, ü) or ß.')
    return { rating: 2, verdict: 'close', expected: best, notes, diff: diffTokens(given, best) }
  }

  const maxClose = eClean.length >= 12 ? 2 : 1
  if (bestDist <= maxClose && eClean.length >= 4) {
    notes.push('Small spelling slip.')
    return { rating: 2, verdict: 'close', expected: best, notes, diff: diffTokens(given, best) }
  }

  return {
    rating: 1,
    verdict: 'wrong',
    expected: best,
    notes,
    diff: diffTokens(given, best),
  }
}

function classifyWordPair(given: string, expected: string): DiktatKind {
  if (given === expected) return 'ok'
  if (given.toLowerCase() === expected.toLowerCase()) return 'capital'
  if (
    foldUmlauts(given).toLowerCase() === foldUmlauts(expected).toLowerCase() ||
    foldAeOeUe(given) === foldAeOeUe(expected)
  ) {
    return 'umlaut'
  }
  const gl = given.toLowerCase()
  const el = expected.toLowerCase()
  if (gl.length >= 4 && el.length >= 4 && gl.slice(0, -2) === el.slice(0, -2)) {
    return 'ending'
  }
  return 'spelling'
}

/** Word-by-word Diktat scorer classifying umlaut, capital, ending, spelling, missing, extra. */
export function gradeDiktat(ref: string, typed: string, expected: string): DiktatResult {
  const gWords = stripPunct(typed).split(' ').filter(Boolean)
  const eWords = stripPunct(expected).split(' ').filter(Boolean)

  // Needleman-Wunsch alignment for clean word-by-word comparison
  const m = gWords.length
  const n = eWords.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = gWords[i - 1] === eWords[j - 1]
        ? 0
        : foldUmlauts(gWords[i - 1]).toLowerCase() === foldUmlauts(eWords[j - 1]).toLowerCase()
          ? 0.4
          : levenshtein(gWords[i - 1].toLowerCase(), eWords[j - 1].toLowerCase()) <= 2
            ? 0.8
            : 1.5
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + subCost)
    }
  }

  const words: DiktatWordResult[] = []
  let i = m
  let j = n
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const subCost = gWords[i - 1] === eWords[j - 1]
        ? 0
        : foldUmlauts(gWords[i - 1]).toLowerCase() === foldUmlauts(eWords[j - 1]).toLowerCase()
          ? 0.4
          : levenshtein(gWords[i - 1].toLowerCase(), eWords[j - 1].toLowerCase()) <= 2
            ? 0.8
            : 1.5
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
        words.push({
          given: gWords[i - 1],
          expected: eWords[j - 1],
          kind: classifyWordPair(gWords[i - 1], eWords[j - 1]),
        })
        i--
        j--
        continue
      }
    }
    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-6) {
      words.push({ given: gWords[i - 1], expected: null, kind: 'extra' })
      i--
    } else {
      words.push({ given: null, expected: eWords[j - 1], kind: 'missing' })
      j--
    }
  }
  words.reverse()

  const counts: Partial<Record<DiktatKind, number>> = {}
  let okCount = 0
  for (const w of words) {
    counts[w.kind] = (counts[w.kind] ?? 0) + 1
    if (w.kind === 'ok') okCount++
  }
  const accuracy = eWords.length > 0 ? Math.round((okCount / eWords.length) * 1000) / 10 : 0

  return {
    ref,
    expected,
    accuracy,
    diff: diffTokens(typed, expected),
    words,
    counts,
  }
}

const FILLERS = new Set(['äh', 'ähm', 'eh', 'ehm', 'hm', 'hmm', 'uh', 'um'])

/** Strip spoken fillers and stutter repetitions before grading (stammer-friendly). */
export function stripDisfluencies(transcript: string): string {
  const raw = stripPunct(transcript).split(' ').filter(Boolean)
  const out: string[] = []
  for (const w of raw) {
    const low = w.toLowerCase()
    if (FILLERS.has(low)) continue
    if (out.length > 0 && out[out.length - 1].toLowerCase() === low) continue
    out.push(w)
  }
  return out.join(' ')
}

export function gradeShadow(
  transcript: string,
  reference: string,
  showFluency: boolean,
  elapsedMs?: number,
): ShadowResult {
  const heard = stripDisfluencies(transcript)
  const heardTokens = heard.toLowerCase().split(' ').filter(Boolean)
  const refTokens = stripPunct(reference).split(' ').filter(Boolean)
  const used = new Set<number>()

  const words = refTokens.map((w) => {
    const wl = w.toLowerCase()
    const idx = heardTokens.findIndex((h, k) => !used.has(k) && (h === wl || levenshtein(h, wl) <= 1))
    if (idx >= 0) {
      used.add(idx)
      return { word: w, ok: true }
    }
    return { word: w, ok: false }
  })

  const matched = words.filter((w) => w.ok).length
  const total = refTokens.length
  const pct = total > 0 ? Math.round((matched / total) * 100) : 0
  const result: ShadowResult = { reference, heard, words, matched, total, pct }
  if (showFluency && elapsedMs && elapsedMs > 0) {
    const rawCount = stripPunct(transcript).split(' ').filter(Boolean).length
    result.fluency = Math.round((rawCount / (elapsedMs / 60_000)) * 10) / 10
  }
  return result
}

const COMMON_NOUNS = [
  'arbeit', 'büro', 'zug', 'bahn', 'tag', 'woche', 'wochenende', 'jahr', 'zeit',
  'geld', 'bank', 'kunde', 'kunden', 'bericht', 'termin', 'besprechung', 'projekt',
  'team', 'kollege', 'kollegin', 'kantine', 'wohnung', 'stadt', 'freund', 'mutter',
  'vater', 'deutsch', 'prüfung', 'fehler', 'satz', 'frage', 'antwort', 'haus',
]

/** Deterministic rule-based German red-pen grader (no external LLM/LT required). */
export function gradeGermanWriting(textRaw: string): WritingGrade {
  const original = textRaw.trim()
  const errors: GradeError[] = []
  let corrected = original

  const pushUnique = (err: GradeError) => {
    if (err.start < 0 || err.end <= err.start) return
    if (errors.some((e) => Math.max(e.start, err.start) < Math.min(e.end, err.end))) return
    errors.push(err)
  }

  // 1. Auxiliary haben + gegangen/gefahren/gekommen/geblieben -> bin/ist/sind
  const auxRe = /\b(ich)\s+habe\s+([^.!?]{0,40}\b(gegangen|gefahren|gekommen|geblieben|geflogen|aufgestanden))\b/gi
  for (const m of original.matchAll(auxRe)) {
    const start = m.index ?? -1
    const span = m[0]
    const fix = span.replace(/\bhabe\b/i, 'bin')
    pushUnique({
      span,
      fix,
      tag: 'AUX_HABEN_SEIN',
      reason_en: 'Verbs of movement or change of state use sein in the Perfekt, not haben.',
      severity: 2,
      start,
      end: start + span.length,
    })
  }

  // 2. V2 inversion after time adverbs: "Heute ich arbeite" -> "Heute arbeite ich"
  const v2Re = /\b(Heute|Morgen|Gestern|Danach|Dann|Später|Montags|Normalerweise)\s+(ich|er|sie|es|wir|man)\s+([a-zäöüß]{2,})\b/g
  for (const m of original.matchAll(v2Re)) {
    const start = m.index ?? -1
    const span = m[0]
    const fix = `${m[1]} ${m[3]} ${m[2]}`
    pushUnique({
      span,
      fix,
      tag: 'V2_POSITION',
      reason_en: 'When a time word comes first, the conjugated verb stays in position 2 before the subject.',
      severity: 2,
      start,
      end: start + span.length,
    })
  }

  // 3. Subordinate clause with weil/dass/obwohl + verb in position 2: "weil ich habe ..."
  const weilRe = /\b(weil|dass|obwohl|wenn)\s+(ich|du|er|sie|es|wir|ihr|man)\s+(habe|bin|ist|sind|kann|muss|will|arbeite|gehe|komme|brauche)\s+([^,.!?]+)/gi
  for (const m of original.matchAll(weilRe)) {
    const start = m.index ?? -1
    const span = m[0]
    const rest = m[4].trim()
    if (rest.split(/\s+/).length >= 1) {
      const fix = `${m[1]} ${m[2]} ${rest} ${m[3]}`
      pushUnique({
        span,
        fix,
        tag: 'VERB_FINAL',
        reason_en: `After "${m[1]}", the conjugated verb goes to the very end of the clause.`,
        severity: 2,
        start,
        end: start + span.length,
      })
    }
  }

  // 4. Lowercase common German nouns
  for (const noun of COMMON_NOUNS) {
    const re = new RegExp(`(?<=^|[\\s„"(])${noun}(?=$|[\\s.,!?;:"')])`, 'g')
    for (const m of original.matchAll(re)) {
      const start = m.index ?? -1
      const span = m[0]
      const fix = span.charAt(0).toUpperCase() + span.slice(1)
      pushUnique({
        span,
        fix,
        tag: 'CAPITALISATION',
        reason_en: 'All German nouns start with a capital letter.',
        severity: 1,
        start,
        end: start + span.length,
      })
    }
  }

  // 5. Lowercase start of sentence
  if (original.length > 0 && /^[a-zäöü]/.test(original)) {
    const word = original.match(/^[a-zäöüß]+/)?.[0] ?? original[0]
    pushUnique({
      span: word,
      fix: word.charAt(0).toUpperCase() + word.slice(1),
      tag: 'CAPITALISATION',
      reason_en: 'Start each sentence with a capital letter.',
      severity: 1,
      start: 0,
      end: word.length,
    })
  }

  errors.sort((a, b) => a.start - b.start)

  // Apply replacements from back to front so offsets stay exact
  for (let idx = errors.length - 1; idx >= 0; idx--) {
    const e = errors[idx]
    corrected = corrected.slice(0, e.start) + e.fix + corrected.slice(e.end)
  }

  const wordCount = original.split(/\s+/).filter(Boolean).length
  const penalty = errors.reduce((sum, e) => sum + (e.severity >= 2 ? 1.5 : 0.7), 0)
  const base = wordCount < 3 ? 6 : 10
  const score = Math.max(2, Math.min(10, Math.round(base - penalty)))

  const teachingPoints: string[] = []
  const seenTags = new Set(errors.map((e) => e.tag))
  if (seenTags.has('VERB_FINAL')) {
    teachingPoints.push('Keep the conjugated verb at the end after weil, dass, wenn and obwohl.')
  }
  if (seenTags.has('V2_POSITION')) {
    teachingPoints.push('Keep the verb in position 2 when a time or place starts the sentence.')
  }
  if (seenTags.has('AUX_HABEN_SEIN')) {
    teachingPoints.push('Use sein (bin/ist/sind) for movement verbs like gehen, fahren and kommen in the Perfekt.')
  }
  if (seenTags.has('CAPITALISATION')) {
    teachingPoints.push('Capitalise every noun and the first word of each sentence.')
  }
  if (teachingPoints.length === 0) {
    teachingPoints.push('No structural errors spotted by the built-in checker. Keep using clear verb-second and verb-final clauses.')
  }

  return {
    source: 'local',
    model: null,
    score_10: score,
    original,
    corrected_text: corrected,
    errors,
    teaching_points: teachingPoints,
    needs_review: false,
    review_notes: [],
    fallback_reason: null,
  }
}

export const PLACEMENT_BANDS = ['A2', 'B1.1', 'B1.2', 'B2'] as const
export const PLACEMENT_PASS = 0.7

/** Determine the learner's working band using the 70% pass rule per band. */
export function computeBandPlacement(results: { band: string; ok: boolean }[]): {
  level_band: string | null
  by_band: Record<string, { correct: number; total: number }>
} {
  const byBand: Record<string, { correct: number; total: number }> = {}
  for (const b of PLACEMENT_BANDS) byBand[b] = { correct: 0, total: 0 }
  for (const r of results) {
    if (!byBand[r.band]) byBand[r.band] = { correct: 0, total: 0 }
    byBand[r.band].total += 1
    if (r.ok) byBand[r.band].correct += 1
  }

  let workingOn: string | null = 'A2'
  for (const b of PLACEMENT_BANDS) {
    const stat = byBand[b]
    if (stat.total === 0) continue
    if (stat.correct / stat.total >= PLACEMENT_PASS) {
      const nextIdx = PLACEMENT_BANDS.indexOf(b) + 1
      workingOn = nextIdx < PLACEMENT_BANDS.length ? PLACEMENT_BANDS[nextIdx] : 'B2'
    } else {
      workingOn = b
      break
    }
  }

  return { level_band: workingOn, by_band: byBand }
}

/** Simple deterministic FSRS-like stability and due-date update. */
export function scheduleNextDue(
  state: { stability: number; difficulty: number; reps: number; lapses: number },
  rating: number,
  now: Date,
): { stability: number; difficulty: number; reps: number; lapses: number; due: string } {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  let { stability, difficulty, reps, lapses } = state

  if (rating <= 1) {
    lapses += 1
    stability = Math.max(0.5, stability * 0.4)
    difficulty = clamp(difficulty + 0.8, 1, 10)
    const due = new Date(now.getTime() + 10 * 60_000).toISOString()
    return { stability, difficulty, reps, lapses, due }
  }

  reps += 1
  const mult = rating === 2 ? 1.2 : rating === 3 ? 2.2 : 3.2
  stability = reps === 1 ? (rating === 2 ? 1 : rating === 3 ? 3 : 6) : Math.round(stability * mult * 10) / 10
  difficulty = clamp(difficulty + (3 - rating) * 0.4, 1, 10)
  const days = Math.max(1, Math.round(stability))
  const due = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
  return { stability, difficulty, reps, lapses, due }
}
