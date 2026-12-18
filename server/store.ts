import fs from 'node:fs'
import path from 'node:path'
import type { DiktatResult, GradeError, WritingGrade } from './grader'

const REPO_ROOT = path.resolve(import.meta.dirname, '..')
const SEED_DIR = path.join(REPO_ROOT, 'data', 'seed')
const OFFICIAL_DIR = path.join(REPO_ROOT, 'data', 'official')

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export interface SeedItemRaw {
  kind: string
  de: string
  en: string
  alt?: string[]
  gender: 'm' | 'f' | 'n' | null
  plural: string | null
  pos?: string
  tags?: string[]
  cefr?: string
  example_de: string | null
  example_en: string | null
  status?: string
  review_notes?: { text?: string; rule?: string; message: string; suggestions?: string[] }[]
}

export interface SeedDeckFile {
  deck: string
  units: {
    unit: number
    title: string
    scenario: string
    items: SeedItemRaw[]
  }[]
}

export interface ItemRecord {
  id: number
  deck: string
  unit_order: number
  unit_title: string
  unit_scenario: string
  kind: string
  de: string
  en: string
  alt: string[]
  gender: 'm' | 'f' | 'n' | null
  symbol: string | null
  plural: string | null
  example_de: string | null
  example_en: string | null
  status: string
  review_notes: { text?: string; rule?: string; message: string; suggestions?: string[] }[]
  known: boolean
}

export interface CardRecord {
  id: number
  item_id: number
  card_type: 'produce' | 'recog' | 'gender' | 'cloze' | 'fix_sentence'
  deck: string
  mode: 'type' | 'reveal' | 'choice'
  prompt: string
  expected: string
  alt: string[]
  hint: string | null
  symbol: string | null
  choices?: string[]
  introduced_at: string
  due: string
  stability: number
  difficulty: number
  reps: number
  lapses: number
}

export interface SeedPattern {
  code: string
  order: number
  group: string
  title: string
  rule_en: string
  slot_diagram: { labels: string[]; rows: string[][] }
  examples: { context: 'work' | 'life' | 'finance_history'; de: string; en: string }[]
  common_error: { wrong: string; right: string; tag: string; note_en: string }
  tags: string[]
  drills: {
    surgery?: { de: string; en: string; alt?: string[] }[]
    transform?: { instruction: string; given: string; answer: string; alt?: string[] }[]
    tense_shift?: { instruction: string; given: string; answer: string; alt?: string[] }[]
    error_spot?: { wrong: string; right: string; tag: string; note_en: string; alt?: string[] }[]
    fill?: { prompt: string; blanks: string[]; note_en?: string }[]
    free?: { prompt_en: string; must_include?: string[] } | null
  }
  homework: string
  status: string
  review_notes: { text?: string; rule?: string; message: string; suggestions?: string[] }[]
}

export interface PatternProgress {
  done: boolean
  known: boolean
  best_pct: number
  rounds: number
  events: { ok: boolean; ts: string }[]
}

export interface DrillInstance {
  id: string
  pattern_code: string
  type: 'surgery' | 'transform' | 'tense_shift' | 'error_spot' | 'fill' | 'free'
  instruction: string
  prompt: string
  mode: 'tokens' | 'type' | 'blanks'
  tokens: string[]
  blanks: number
  hint: string | null
  expected: string
  alt: string[]
  expected_blanks?: string[]
  explain?: string
  tag?: string
  must_include?: string[]
}

export interface SeedRecitationTable {
  code: string
  title: string
  group: string
  columns: string[]
  rows: string[][]
}

export interface RecitationState {
  stage: number
  passes: number
  last_passed_date: string | null
}

export interface SeedPlacementItem {
  id: string
  band: string
  skill: 'grammar' | 'vocab'
  mode: 'choice' | 'type'
  prompt: string
  choices: string[]
  answer: string
  alt: string[]
  pattern: string | null
  marks: { deck: string; de: string }[]
  status: string
  review_notes: { text?: string; rule?: string; message: string; suggestions?: string[] }[]
}

export interface SeedScenario {
  code: string
  kind: 'roleplay' | 'free'
  title: string
  level: string
  tutor_role_en: string
  setting_en: string
  goal_en: string
  address: 'du' | 'Sie'
  chunks: { de: string; en: string }[]
  opening_de: string
  status: string
  review_notes: { text?: string; rule?: string; message: string; suggestions?: string[] }[]
}

export interface SeedText {
  id: number
  code: string
  title: string
  topic: string
  level: string
  kind: 'graded' | 'generated' | 'external'
  series_episode: number | null
  sentences: { de: string; en: string }[]
  glossary: { word: string; lemma: string; en: string; gender: 'm' | 'f' | 'n' | null; plural: string | null }[]
  questions: { id: string; kind: 'rf' | 'mc' | 'match'; prompt: string; left: string[]; options: string[]; answer: number[] }[]
  credit: string
  licence: string
  source_url: string | null
  status: 'ok' | 'needs_review'
  review_notes: string[]
  for_date: string | null
  read: boolean
  score: number | null
  result: { score: number; results: { id: string; correct: boolean; given: number[]; answer: number[] }[] } | null
}

export interface HomeworkRecord {
  id: number
  kind: 'homework' | 'tagebuch'
  assigned: string
  prompt: string
  submission: string | null
  grade: WritingGrade | null
  status: string
  pattern_id: number | null
}

export interface MistakeRecord {
  id: number
  ts: string
  last_ts: string
  source: string
  orig: string
  fix: string
  tag: string
  note: string
  count: number
  card_id: number | null
}

export interface VoiceTurnRecord {
  idx: number
  input_mode: 'voice' | 'text' | null
  user: string | null
  reply_de: string | null
  reply_en: string | null
  tutor_status: 'ok' | 'offline'
  needs_review: boolean
}

export interface VoiceSessionRecord {
  id: number
  mode: 'roleplay' | 'free'
  scenario_code: string
  status: 'open' | 'reviewed' | 'lt_only'
  turns: VoiceTurnRecord[]
  review: {
    source: string | null
    lines: {
      turn: number
      said: string
      better: string
      graded: boolean
      errors: { span: string; fix: string; tag: string; reason_en: string; start: number; end: number }[]
      stars: 1 | 2 | 3 | null
      needs_review: boolean
    }[]
    teaching_points: string[]
    summary: { lines: number; graded: number; clean: number; errors: number; stars: number; max_stars: number }
  } | null
}

export interface ExamResultRecord {
  id: number
  taken: string
  level: 'B1' | 'B2'
  module: 'lesen' | 'hoeren' | 'schreiben' | 'sprechen'
  kind: 'practice_full' | 'practice_teil' | 'real_exam'
  teil: number | null
  raw: number | null
  raw_max: number | null
  points: number
  points_max: number
  note: string
  voided: boolean
}

export interface EvidenceEvent {
  ts: string
  skill: 'vocab' | 'grammar' | 'reading' | 'listening' | 'writing' | 'speaking'
  source: string
  ok: boolean
  tag?: string
  elapsed_ms?: number
}

export const GENDER_SYMBOL: Record<'m' | 'f' | 'n', string> = { m: '▲', f: '●', n: '■' }

export interface OfficialExam {
  exam: string
  level: 'B1' | 'B2'
  module_max_points: number
  pass_points: number
  sources: Record<string, string>
  modules: Record<
    'lesen' | 'hoeren' | 'schreiben' | 'sprechen',
    {
      label: string
      minutes: number
      raw_max: number
      raw_to_points_factor?: number
      pronunciation_max?: number
      teile: { n: number; label?: string; items?: number; max: number }[]
      scoring: string
      source_url: string
      verified: boolean
      verify_note?: string
    }
  >
  word_list?: { name: string; size: number; source_url: string } | null
}

export interface Store {
  loggedOut: boolean
  goals: { target_exam: 'B1' | 'B2'; target_date: string | null; weekly_hours: number | null }
  voiceSettings: { show_fluency: boolean }
  levelBand: string | null
  levelTaken: string | null
  official: {
    B1: OfficialExam
    B2: OfficialExam
    cefr: { levels: Record<string, string>; sources: Record<string, string> }
    planner: {
      labels: Record<string, string>
      families: Record<string, string[]>
      speaking_goals: Record<string, string>
      focus: { window_days: number; min_opportunities: number; min_rate: number; max_tags: number }
    }
    readiness: {
      skills: ('vocab' | 'grammar' | 'reading' | 'listening' | 'writing' | 'speaking')[]
      labels: Record<string, string>
      streams: Record<string, { sources: Record<string, number>; proxy?: string; measure: string }>
    }
  }
  items: ItemRecord[]
  units: { order: number; deck: string; title: string; scenario: string; itemIds: number[] }[]
  cards: CardRecord[]
  sabaqUnitIndex: number
  sabaqDoneIds: Set<number>
  sabaqDoneToday: boolean
  manzilReviewedToday: number
  sabqiReviewedToday: number
  patterns: SeedPattern[]
  patternProgress: Map<string, PatternProgress>
  activeDrills: Map<string, DrillInstance>
  drillRoundAnswers: Map<string, { started: string; answers: boolean[] }>
  recitationTables: SeedRecitationTable[]
  recitationState: Map<string, RecitationState>
  placementItems: SeedPlacementItem[]
  placementWriting: { prompt_en: string; min_sentences: number }
  scenarios: SeedScenario[]
  texts: SeedText[]
  diktatDate: string
  diktatSentences: { ref: string; say: string; words: number; done: boolean; result: DiktatResult | null }[]
  homeworks: HomeworkRecord[]
  mistakes: MistakeRecord[]
  voiceSessions: Map<number, VoiceSessionRecord>
  examResults: ExamResultRecord[]
  evidence: EvidenceEvent[]
  activitySeconds: Record<string, number>
  nextIds: { item: number; card: number; text: number; homework: number; mistake: number; session: number; examResult: number }
}

function loadStore(): Store {
  const workDeck = readJson<SeedDeckFile>(path.join(SEED_DIR, 'work.json'))
  const lifeDeck = readJson<SeedDeckFile>(path.join(SEED_DIR, 'life.json'))
  const connectorDeck = readJson<SeedDeckFile>(path.join(SEED_DIR, 'connector.json'))
  const patternsFile = readJson<{ patterns: SeedPattern[] }>(path.join(SEED_DIR, 'patterns.json'))
  const placementFile = readJson<{ items: SeedPlacementItem[]; writing?: { prompt_en: string; min_sentences: number } }>(
    path.join(SEED_DIR, 'placement.json'),
  )
  const recitationFile = readJson<{ tables: SeedRecitationTable[] }>(path.join(SEED_DIR, 'recitation.json'))
  const scenariosFile = readJson<{ scenarios: SeedScenario[] }>(path.join(SEED_DIR, 'scenarios.json'))
  const textsFile = readJson<{ texts: Omit<SeedText, 'id' | 'kind' | 'for_date' | 'read' | 'score' | 'result'>[] }>(
    path.join(SEED_DIR, 'texts.json'),
  )

  const officialB1 = readJson<OfficialExam>(path.join(OFFICIAL_DIR, 'goethe_b1.json'))
  const officialB2 = readJson<OfficialExam>(path.join(OFFICIAL_DIR, 'goethe_b2.json'))
  const cefr = readJson<{ levels: Record<string, string>; sources: Record<string, string> }>(
    path.join(OFFICIAL_DIR, 'cefr.json'),
  )
  const planner = readJson<Store['official']['planner']>(path.join(OFFICIAL_DIR, 'planner_method.json'))
  const readiness = readJson<Store['official']['readiness']>(path.join(OFFICIAL_DIR, 'readiness_method.json'))

  const items: ItemRecord[] = []
  const units: Store['units'] = []
  let itemId = 1
  let unitOrder = 1

  for (const deckFile of [workDeck, lifeDeck, connectorDeck]) {
    for (const u of deckFile.units) {
      const itemIds: number[] = []
      for (const raw of u.items) {
        const id = itemId++
        itemIds.push(id)
        items.push({
          id,
          deck: deckFile.deck,
          unit_order: unitOrder,
          unit_title: u.title,
          unit_scenario: u.scenario,
          kind: raw.kind,
          de: raw.de,
          en: raw.en,
          alt: raw.alt ?? [],
          gender: raw.gender ?? null,
          symbol: raw.gender ? GENDER_SYMBOL[raw.gender] : null,
          plural: raw.plural ?? null,
          example_de: raw.example_de ?? null,
          example_en: raw.example_en ?? null,
          status: raw.status ?? 'ok',
          review_notes: raw.review_notes ?? [],
          known: false,
        })
      }
      units.push({
        order: unitOrder++,
        deck: deckFile.deck,
        title: u.title,
        scenario: u.scenario,
        itemIds,
      })
    }
  }

  const today = todayIso()
  const texts: SeedText[] = textsFile.texts.map((t, idx) => ({
    ...t,
    id: idx + 1,
    kind: 'graded',
    for_date: idx < 2 ? today : null,
    read: false,
    score: null,
    result: null,
    status: (t.status === 'needs_review' ? 'needs_review' : 'ok') as 'ok' | 'needs_review',
    review_notes: Array.isArray(t.review_notes)
      ? t.review_notes.map((n: unknown) => (typeof n === 'string' ? n : String((n as { message?: string }).message ?? '')))
      : [],
  }))

  // Pick 5 crisp German sentences for today's Diktat
  const diktatPool = items.filter((it) => it.status === 'ok' && it.de.split(/\s+/).length >= 4).slice(0, 5)
  const diktatSentences = diktatPool.map((it, idx) => ({
    ref: `diktat-${today}-${idx + 1}`,
    say: it.de,
    words: it.de.split(/\s+/).filter(Boolean).length,
    done: false,
    result: null,
  }))

  const patternProgress = new Map<string, PatternProgress>()
  for (const p of patternsFile.patterns) {
    patternProgress.set(p.code, { done: false, known: false, best_pct: 0, rounds: 0, events: [] })
  }

  const recitationState = new Map<string, RecitationState>()
  for (const t of recitationFile.tables) {
    recitationState.set(t.code, { stage: 0, passes: 0, last_passed_date: null })
  }

  return {
    loggedOut: false,
    goals: { target_exam: 'B1', target_date: null, weekly_hours: null },
    voiceSettings: { show_fluency: false },
    levelBand: null,
    levelTaken: null,
    official: { B1: officialB1, B2: officialB2, cefr, planner, readiness },
    items,
    units,
    cards: [],
    sabaqUnitIndex: 0,
    sabaqDoneIds: new Set<number>(),
    sabaqDoneToday: false,
    manzilReviewedToday: 0,
    sabqiReviewedToday: 0,
    patterns: patternsFile.patterns,
    patternProgress,
    activeDrills: new Map(),
    drillRoundAnswers: new Map(),
    recitationTables: recitationFile.tables,
    recitationState,
    placementItems: placementFile.items,
    placementWriting: placementFile.writing ?? {
      prompt_en: 'Write 4 to 6 sentences in German about your week at work or in Frankfurt.',
      min_sentences: 4,
    },
    scenarios: scenariosFile.scenarios,
    texts,
    diktatDate: today,
    diktatSentences,
    homeworks: [],
    mistakes: [],
    voiceSessions: new Map(),
    examResults: [],
    evidence: [],
    activitySeconds: { vocab: 0, grammar: 0, reading: 0, listening: 0, writing: 0, speaking: 0 },
    nextIds: {
      item: itemId,
      card: 1,
      text: texts.length + 1,
      homework: 1,
      mistake: 1,
      session: 1,
      examResult: 1,
    },
  }
}

export const store: Store = loadStore()

export function recordMistake(
  s: Store,
  source: string,
  orig: string,
  fix: string,
  tag: string,
  note: string,
): MistakeRecord {
  const now = new Date().toISOString()
  const existing = s.mistakes.find((m) => m.orig.trim() === orig.trim() && m.tag === tag)
  if (existing) {
    existing.count += 1
    existing.last_ts = now
    existing.fix = fix
    if (note) existing.note = note
    return existing
  }
  const rec: MistakeRecord = {
    id: s.nextIds.mistake++,
    ts: now,
    last_ts: now,
    source,
    orig,
    fix,
    tag,
    note,
    count: 1,
    card_id: null,
  }
  s.mistakes.unshift(rec)
  return rec
}

export function introduceCardsForItem(s: Store, item: ItemRecord): void {
  if (s.cards.some((c) => c.item_id === item.id)) return
  const now = new Date()
  const nowIso = now.toISOString()
  const dueIso = new Date(now.getTime() + 60_000).toISOString()

  s.cards.push({
    id: s.nextIds.card++,
    item_id: item.id,
    card_type: 'produce',
    deck: item.deck,
    mode: 'type',
    prompt: item.en,
    expected: item.de,
    alt: item.alt,
    hint: item.gender ? `noun (${item.symbol})` : null,
    symbol: item.symbol,
    introduced_at: nowIso,
    due: dueIso,
    stability: 1,
    difficulty: 5,
    reps: 0,
    lapses: 0,
  })

  s.cards.push({
    id: s.nextIds.card++,
    item_id: item.id,
    card_type: 'recog',
    deck: item.deck,
    mode: 'reveal',
    prompt: item.de,
    expected: item.en,
    alt: [],
    hint: null,
    symbol: item.symbol,
    introduced_at: nowIso,
    due: dueIso,
    stability: 1,
    difficulty: 5,
    reps: 0,
    lapses: 0,
  })

  if (item.gender) {
    const article = item.gender === 'm' ? 'der' : item.gender === 'f' ? 'die' : 'das'
    s.cards.push({
      id: s.nextIds.card++,
      item_id: item.id,
      card_type: 'gender',
      deck: item.deck,
      mode: 'choice',
      prompt: item.de.replace(/^(der|die|das)\s+/i, ''),
      expected: article,
      alt: [],
      hint: item.en,
      symbol: item.symbol,
      choices: ['der', 'die', 'das'],
      introduced_at: nowIso,
      due: dueIso,
      stability: 1,
      difficulty: 5,
      reps: 0,
      lapses: 0,
    })
  }
}

export function recordActivity(s: Store, skill: keyof Store['activitySeconds'], elapsedMs?: number): void {
  const clamped = Math.max(0, Math.min(elapsedMs ?? 0, 10 * 60_000))
  s.activitySeconds[skill] = (s.activitySeconds[skill] ?? 0) + clamped / 1000
}

export function recordEvidence(
  s: Store,
  skill: EvidenceEvent['skill'],
  source: string,
  ok: boolean,
  tag?: string,
  elapsedMs?: number,
): void {
  s.evidence.push({ ts: new Date().toISOString(), skill, source, ok, tag, elapsed_ms: elapsedMs })
  recordActivity(s, skill, elapsedMs)
}

export function itemReveal(item: ItemRecord) {
  return {
    item_id: item.id,
    de: item.de,
    en: item.en,
    gender: item.gender,
    symbol: item.symbol,
    plural: item.plural,
    example_de: item.example_de,
    example_en: item.example_en,
    status: item.status,
  }
}

export function addMistakeErrors(
  s: Store,
  source: string,
  errors: GradeError[],
  skill: EvidenceEvent['skill'],
): void {
  if (errors.length === 0) {
    recordEvidence(s, skill, source, true)
    return
  }
  for (const e of errors) {
    recordMistake(s, source, e.span, e.fix, e.tag, e.reason_en)
    recordEvidence(s, skill, source, false, e.tag)
  }
}
