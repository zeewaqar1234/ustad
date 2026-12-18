import { Router } from 'express'
import {
  buildDailyPlan,
  buildInsight,
  buildMistakesRegister,
  buildReadiness,
  buildStandingAndProgress,
  patternState,
} from './analytics'
import {
  cleanSpaces,
  computeBandPlacement,
  gradeAnswer,
  gradeDiktat,
  gradeGermanWriting,
  gradeShadow,
  scheduleNextDue,
  stripDisfluencies,
  stripPunct,
} from './grader'
import {
  addMistakeErrors,
  GENDER_SYMBOL,
  introduceCardsForItem,
  itemReveal,
  recordActivity,
  recordEvidence,
  recordMistake,
  store,
  todayIso,
  type DrillInstance,
  type HomeworkRecord,
  type SeedPattern,
} from './store'

export const router = Router()

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = (i * 7 + 3) % (i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function buildDrillsForPattern(p: SeedPattern, limit?: number): DrillInstance[] {
  const drills: DrillInstance[] = []
  let idx = 1

  for (const s of p.drills.surgery ?? []) {
    const tokens = shuffle(s.de.split(/\s+/).filter(Boolean))
    drills.push({
      id: `${p.code}:surgery:${idx++}`,
      pattern_code: p.code,
      type: 'surgery',
      instruction: 'Put the words in the right German order.',
      prompt: s.en,
      mode: 'tokens',
      tokens,
      blanks: 0,
      hint: null,
      expected: s.de,
      alt: s.alt ?? [],
    })
  }

  for (const t of p.drills.transform ?? []) {
    drills.push({
      id: `${p.code}:transform:${idx++}`,
      pattern_code: p.code,
      type: 'transform',
      instruction: t.instruction,
      prompt: t.given,
      mode: 'type',
      tokens: [],
      blanks: 0,
      hint: null,
      expected: t.answer,
      alt: t.alt ?? [],
    })
  }

  for (const ts of p.drills.tense_shift ?? []) {
    drills.push({
      id: `${p.code}:tense_shift:${idx++}`,
      pattern_code: p.code,
      type: 'tense_shift',
      instruction: ts.instruction,
      prompt: ts.given,
      mode: 'type',
      tokens: [],
      blanks: 0,
      hint: null,
      expected: ts.answer,
      alt: ts.alt ?? [],
    })
  }

  for (const es of p.drills.error_spot ?? []) {
    drills.push({
      id: `${p.code}:error_spot:${idx++}`,
      pattern_code: p.code,
      type: 'error_spot',
      instruction: 'Find and fix the mistake in this sentence.',
      prompt: es.wrong,
      mode: 'type',
      tokens: [],
      blanks: 0,
      hint: null,
      expected: es.right,
      alt: es.alt ?? [],
      explain: es.note_en,
      tag: es.tag,
    })
  }

  for (const fl of p.drills.fill ?? []) {
    drills.push({
      id: `${p.code}:fill:${idx++}`,
      pattern_code: p.code,
      type: 'fill',
      instruction: 'Fill in each gap.',
      prompt: fl.prompt,
      mode: 'blanks',
      tokens: [],
      blanks: fl.blanks.length,
      hint: null,
      expected: fl.blanks.join(' / '),
      alt: [],
      expected_blanks: fl.blanks,
      explain: fl.note_en,
    })
  }

  if (p.drills.free) {
    drills.push({
      id: `${p.code}:free:${idx++}`,
      pattern_code: p.code,
      type: 'free',
      instruction: p.drills.free.prompt_en,
      prompt: '',
      mode: 'type',
      tokens: [],
      blanks: 0,
      hint: p.drills.free.must_include?.length ? `Include: ${p.drills.free.must_include.join(', ')}` : null,
      expected: '',
      alt: [],
      must_include: p.drills.free.must_include ?? [],
    })
  }

  const sliced = limit && limit > 0 ? drills.slice(0, limit) : drills
  for (const d of sliced) store.activeDrills.set(d.id, d)
  return sliced
}

function getDueCards(block: 'manzil' | 'sabqi') {
  const now = Date.now()
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000
  return store.cards.filter((c) => {
    const isDue = new Date(c.due).getTime() <= now
    const age = now - new Date(c.introduced_at).getTime()
    if (block === 'sabqi') return age <= sevenDaysMs && isDue
    return isDue
  })
}

function generateTutorReply(scenarioCode: string, userText: string, turnCount: number): { de: string; en: string } {
  const sc = store.scenarios.find((x) => x.code === scenarioCode)
  const polite = sc?.address === 'Sie'
  const lower = userText.toLowerCase()

  if (turnCount === 1) {
    if (lower.includes('wochenende') || lower.includes('frei')) {
      return polite
        ? { de: 'Das klingt interessant! Was haben Sie danach gemacht?', en: 'That sounds interesting! What did you do afterwards?' }
        : { de: 'Das klingt gut! Und wie war das Wetter bei dir?', en: 'That sounds good! And how was the weather for you?' }
    }
    if (lower.includes('arbeit') || lower.includes('bericht') || lower.includes('projekt')) {
      return polite
        ? { de: 'Vielen Dank für das Update. Brauchen Sie noch Unterstützung von einem Kollegen?', en: 'Thanks for the update. Do you still need support from a colleague?' }
        : { de: 'Verstehe! Warum dauert das noch etwas länger?', en: 'Got it! Why is that taking a bit longer?' }
    }
    return polite
      ? { de: 'Verstehe, danke. Können Sie mir noch ein bisschen mehr dazu erzählen?', en: 'I see, thank you. Could you tell me a bit more about that?' }
      : { de: 'Interessant! Erzähl mal, warum findest du das so?', en: 'Interesting! Tell me, why do you think so?' }
  }

  if (turnCount === 2) {
    return polite
      ? { de: 'Das ist ein guter Punkt. Was schlagen Sie für nächste Woche vor?', en: 'That is a good point. What do you suggest for next week?' }
      : { de: 'Stimmt, das kenne ich. Und was machst du heute nach der Arbeit?', en: 'True, I know that feeling. And what are you doing today after work?' }
  }

  return polite
    ? { de: 'Alles klar, vielen Dank für das Gespräch! Haben Sie noch eine Frage?', en: 'Alright, thank you very much for the conversation! Do you have another question?' }
    : { de: 'Super, danke dir! Willst du noch etwas fragen oder sollen wir gleich Schluss machen?', en: 'Great, thanks! Do you want to ask anything else or should we wrap up soon?' }
}

// ── Auth ─────────────────────────────────────────────────────────────
router.get('/auth/me', (_req, res) => {
  if (store.loggedOut) {
    res.status(401).json({ detail: 'Not logged in' })
    return
  }
  res.json({ ok: true, user: 'Zee' })
})

router.post('/auth/login', (req, res) => {
  const pw = String(req.body?.password ?? '').trim()
  const expected = process.env.USTAD_PASSWORD?.trim()
  if (!pw) {
    res.status(401).json({ detail: 'Enter your password.' })
    return
  }
  if (expected && pw !== expected) {
    res.status(401).json({ detail: 'Wrong password.' })
    return
  }
  store.loggedOut = false
  res.json({ ok: true })
})

router.post('/auth/logout', (_req, res) => {
  store.loggedOut = true
  res.json({ ok: true })
})

// ── Health ───────────────────────────────────────────────────────────
router.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'Ustad' })
})

// ── Daily & Plan ─────────────────────────────────────────────────────
router.get('/api/daily', (_req, res) => {
  const manzilDue = getDueCards('manzil').length
  const sabqiLeft = getDueCards('sabqi').length
  const unit = store.units[store.sabaqUnitIndex] ?? null
  const manzilDone = manzilDue === 0 || store.manzilReviewedToday >= 30
  const sabqiDone = store.cards.length > 0 && sabqiLeft === 0
  const totalSec = Object.values(store.activitySeconds).reduce((a, b) => a + b, 0)
  const studyDay = manzilDone && (store.sabaqDoneToday || sabqiDone || store.evidence.length > 0)

  res.json({
    date: todayIso(),
    makeup: false,
    manzil: { done: manzilDone, due: manzilDue, cap: 30 },
    sabqi: { done: sabqiDone, left: sabqiLeft },
    sabaq: {
      done: store.sabaqDoneToday,
      locked: null,
      unit: unit
        ? { title: unit.title, scenario: unit.scenario, deck: unit.deck, items: unit.itemIds.length }
        : null,
    },
    study_day: studyDay,
    minutes: Math.round(totalSec / 60),
    streak: {
      current: studyDay ? 1 : 0,
      freezes_left: 2,
      attendance_week: studyDay ? 1 : 0,
      studied_week: studyDay ? 1 : 0,
      days_in_week_so_far: ((new Date().getDay() + 6) % 7) + 1,
    },
    cards_introduced: store.cards.length,
  })
})

router.get('/api/plan', (_req, res) => {
  res.json(buildDailyPlan(store))
})

router.get('/api/plans', (_req, res) => {
  const plan = buildDailyPlan(store)
  const reg = buildMistakesRegister(store)
  res.json({
    plans: [
      {
        ...plan,
        data: {
          window_days: 30,
          makeup: false,
          rule: 'Deterministic daily plan from last 30 days of errors and pattern mastery',
          tags: reg.by_tag.slice(0, 6).map((t) => {
            const opp = t.errors_30d + t.correct_30d
            return {
              tag: t.tag,
              errors: t.errors_30d,
              correct: t.correct_30d,
              opportunities: opp,
              rate: (t.errors_30d + 1) / (opp + 2),
            }
          }),
          shaky_patterns: [],
          weak_words: store.cards.filter((c) => c.lapses >= 2).length,
        },
      },
    ],
  })
})

// ── Sabaq (New Lesson) ───────────────────────────────────────────────
router.get('/api/sabaq', (_req, res) => {
  const unit = store.units[store.sabaqUnitIndex]
  if (!unit) {
    res.json({ locked: 'All built-in units are complete.', lesson_id: 0, title: '', scenario: '', status: 'done', items: [] })
    return
  }
  const unitItems = unit.itemIds
    .map((id) => store.items.find((it) => it.id === id)!)
    .filter((it) => it && it.status === 'ok')

  res.json({
    lesson_id: unit.order,
    title: unit.title,
    scenario: unit.scenario,
    status: unitItems.every((it) => store.sabaqDoneIds.has(it.id)) ? 'done' : 'open',
    items: unitItems.map((it) => ({
      item_id: it.id,
      prompt: it.en,
      hint: it.gender ? `noun (${it.symbol})` : null,
      done: store.sabaqDoneIds.has(it.id),
      reveal: store.sabaqDoneIds.has(it.id) ? itemReveal(it) : null,
    })),
  })
})

router.post('/api/sabaq/attempt', (req, res) => {
  const itemId = Number(req.body?.item_id)
  const answer = String(req.body?.answer ?? '')
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const item = store.items.find((it) => it.id === itemId)
  if (!item) {
    res.status(404).json({ detail: 'Item not found' })
    return
  }

  const grade = gradeAnswer(answer, item.de, item.alt)
  store.sabaqDoneIds.add(item.id)
  introduceCardsForItem(store, item)
  recordEvidence(store, 'vocab', 'sabaq', grade.rating >= 3, undefined, elapsedMs)

  const unit = store.units[store.sabaqUnitIndex]
  const unitItems = unit
    ? unit.itemIds.map((id) => store.items.find((it) => it.id === id)!).filter((it) => it && it.status === 'ok')
    : []
  const lessonDone = unitItems.length > 0 && unitItems.every((it) => store.sabaqDoneIds.has(it.id))
  if (lessonDone) {
    store.sabaqDoneToday = true
  }

  res.json({ grade, item: itemReveal(item), lesson_done: lessonDone })
})

// ── Review (Manzil & Sabqi) ──────────────────────────────────────────
router.get('/api/review/next', (req, res) => {
  const block = req.query.block === 'sabqi' ? 'sabqi' : 'manzil'
  const due = getDueCards(block)
  if (due.length === 0) {
    res.json({ card: null, left: 0 })
    return
  }
  const c = due[0]
  res.json({
    card: {
      card_id: c.id,
      card_type: c.card_type,
      deck: c.deck,
      mode: c.mode,
      prompt: c.prompt,
      hint: c.hint,
      symbol: c.symbol,
      choices: c.choices,
    },
    left: due.length,
  })
})

router.post('/api/review/reveal', (req, res) => {
  const card = store.cards.find((c) => c.id === Number(req.body?.card_id))
  if (!card) {
    res.status(404).json({ detail: 'Card not found' })
    return
  }
  const item = store.items.find((it) => it.id === card.item_id)!
  res.json({ item: itemReveal(item) })
})

router.post('/api/review/answer', (req, res) => {
  const card = store.cards.find((c) => c.id === Number(req.body?.card_id))
  if (!card) {
    res.status(404).json({ detail: 'Card not found' })
    return
  }
  const block = req.body?.block === 'sabqi' ? 'sabqi' : 'manzil'
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const item = store.items.find((it) => it.id === card.item_id)!

  let rating = Number(req.body?.self_rating ?? 0)
  let grade = null
  if (card.mode !== 'reveal') {
    grade = gradeAnswer(String(req.body?.answer ?? ''), card.expected, card.alt)
    rating = grade.rating
  } else {
    rating = Math.max(1, Math.min(4, rating || 3))
  }

  const next = scheduleNextDue(card, rating, new Date())
  card.stability = next.stability
  card.difficulty = next.difficulty
  card.reps = next.reps
  card.lapses = next.lapses
  card.due = next.due

  if (block === 'manzil') store.manzilReviewedToday += 1
  else store.sabqiReviewedToday += 1
  recordEvidence(store, 'vocab', block, rating >= 3, undefined, elapsedMs)

  res.json({
    rating,
    grade,
    item: itemReveal(item),
    next_due: next.due,
  })
})

// ── Grammar Patterns & Drills ────────────────────────────────────────
router.get('/api/patterns', (_req, res) => {
  const current = store.patterns.find((p) => {
    const pr = store.patternProgress.get(p.code)
    return p.status === 'ok' && !pr?.done && !pr?.known
  })?.code ?? null

  res.json({
    current,
    patterns: store.patterns.map((p) => {
      const pr = store.patternProgress.get(p.code)!
      return {
        code: p.code,
        order: p.order,
        group: p.group,
        title: p.title,
        status: p.status,
        done: pr.done,
        known: pr.known,
        best_pct: pr.best_pct,
        rounds: pr.rounds,
        state: patternState(store, p.code),
      }
    }),
  })
})

router.get('/api/patterns/:code', (req, res) => {
  const p = store.patterns.find((x) => x.code === req.params.code)
  if (!p) {
    res.status(404).json({ detail: 'Pattern not found' })
    return
  }
  const pr = store.patternProgress.get(p.code)!
  const drillTypes = Object.entries(p.drills)
    .filter(([, v]) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))
    .map(([k]) => k)

  res.json({
    code: p.code,
    order: p.order,
    group: p.group,
    title: p.title,
    rule_en: p.rule_en,
    slot_diagram: p.slot_diagram,
    examples: p.examples,
    common_error: p.common_error,
    tags: p.tags,
    homework: p.homework,
    status: p.status,
    review_notes: p.review_notes,
    done: pr.done,
    best_pct: pr.best_pct,
    drill_types: drillTypes,
  })
})

router.get('/api/drills/:code', (req, res) => {
  const p = store.patterns.find((x) => x.code === req.params.code)
  if (!p) {
    res.status(404).json({ detail: 'Pattern not found' })
    return
  }
  const limit = req.query.limit ? Number(req.query.limit) : undefined
  const drills = buildDrillsForPattern(p, limit)
  const started = new Date().toISOString()
  store.drillRoundAnswers.set(p.code, { started, answers: [] })

  res.json({
    code: p.code,
    title: p.title,
    started,
    limited: Boolean(limit && limit > 0),
    drills: drills.map((d) => ({
      id: d.id,
      type: d.type,
      instruction: d.instruction,
      prompt: d.prompt,
      mode: d.mode,
      tokens: d.tokens,
      blanks: d.blanks,
      hint: d.hint,
    })),
  })
})

router.post('/api/drills/answer', (req, res) => {
  const drillId = String(req.body?.drill_id ?? '')
  const drill = store.activeDrills.get(drillId)
  if (!drill) {
    res.status(404).json({ detail: 'Drill not found' })
    return
  }
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const roundState = store.drillRoundAnswers.get(drill.pattern_code)
  const prog = store.patternProgress.get(drill.pattern_code)

  if (drill.type === 'free') {
    const answer = String(req.body?.answer ?? '').trim()
    const grade = gradeGermanWriting(answer)
    const missing = (drill.must_include ?? []).filter((w) => !answer.toLowerCase().includes(w.toLowerCase()))
    const correct = missing.length === 0 && grade.errors.length === 0
    roundState?.answers.push(correct)
    prog?.events.push({ ok: correct, ts: new Date().toISOString() })
    addMistakeErrors(store, 'drill', grade.errors, 'grammar')
    recordActivity(store, 'grammar', elapsedMs)
    res.json({ correct, missing, grade })
    return
  }

  if (drill.mode === 'blanks') {
    const givenArr: string[] = Array.isArray(req.body?.answers) ? req.body.answers.map(String) : []
    const expectedArr = drill.expected_blanks ?? []
    const blanks = expectedArr.map((exp, idx) => {
      const g = cleanSpaces(givenArr[idx] ?? '')
      const ok = g.toLowerCase() === exp.toLowerCase()
      return { given: g, expected: exp, ok }
    })
    const correct = blanks.every((b) => b.ok)
    roundState?.answers.push(correct)
    prog?.events.push({ ok: correct, ts: new Date().toISOString() })
    recordEvidence(store, 'grammar', 'drill', correct, drill.tag, elapsedMs)
    res.json({ correct, expected: drill.expected, blanks, explain: drill.explain })
    return
  }

  const answer = String(req.body?.answer ?? '')
  const g = gradeAnswer(answer, drill.expected, drill.alt)
  const correct = g.rating >= 2
  roundState?.answers.push(correct)
  prog?.events.push({ ok: correct, ts: new Date().toISOString() })
  if (!correct && answer.trim()) {
    recordMistake(store, 'drill', answer.trim(), g.expected, drill.tag ?? 'V2_POSITION', drill.explain ?? '')
  }
  recordEvidence(store, 'grammar', 'drill', correct, drill.tag, elapsedMs)

  res.json({
    correct,
    expected: g.expected,
    verdict: g.verdict,
    notes: g.notes,
    diff: g.diff,
    explain: drill.explain,
    tag: drill.tag,
  })
})

router.post('/api/drills/:code/finish', (req, res) => {
  const code = req.params.code
  const prog = store.patternProgress.get(code)
  if (!prog) {
    res.status(404).json({ detail: 'Pattern not found' })
    return
  }
  const round = store.drillRoundAnswers.get(code)
  const answers = round?.answers ?? []
  const total = Math.max(1, answers.length)
  const right = answers.filter(Boolean).length
  const pct = right / total

  prog.rounds += 1
  prog.best_pct = Math.max(prog.best_pct, pct)
  const wasDone = prog.done
  if (pct >= 0.8) prog.done = true

  res.json({
    pct,
    answered: answers.length,
    total,
    done: prog.done,
    newly_done: !wasDone && prog.done,
  })
})

// ── Recitation (Pahara) ──────────────────────────────────────────────
const STAGE_NAMES: Record<number, string> = { 0: 'Full table', 1: 'Gaps', 2: 'Blank' }

router.get('/api/recitation', (_req, res) => {
  const today = todayIso()
  res.json(
    store.recitationTables.map((t) => {
      const st = store.recitationState.get(t.code)!
      return {
        code: t.code,
        title: t.title,
        group: t.group,
        stage: st.stage,
        passes: st.passes,
        passed_today: st.last_passed_date === today,
      }
    }),
  )
})

router.get('/api/recitation/:code', (req, res) => {
  const t = store.recitationTables.find((x) => x.code === req.params.code)
  if (!t) {
    res.status(404).json({ detail: 'Table not found' })
    return
  }
  const st = store.recitationState.get(t.code)!
  const rows = t.rows.map((row, r) =>
    row.map((cell, c) => {
      if (c === 0) return cell
      if (st.stage === 0) return cell
      if (st.stage === 1) return (r + c) % 2 === 0 ? null : cell
      return null
    }),
  )
  res.json({
    code: t.code,
    title: t.title,
    group: t.group,
    columns: t.columns,
    stage: st.stage,
    stage_name: STAGE_NAMES[st.stage] ?? 'Blank',
    rows,
  })
})

router.post('/api/recitation/:code', (req, res) => {
  const t = store.recitationTables.find((x) => x.code === req.params.code)
  if (!t) {
    res.status(404).json({ detail: 'Table not found' })
    return
  }
  const st = store.recitationState.get(t.code)!
  const submitted: string[][] = Array.isArray(req.body?.rows) ? req.body.rows : []
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)

  let wrong = 0
  const cells = t.rows.map((row, r) =>
    row.map((expected, c) => {
      if (c === 0) return { expected, ok: true, cue: true }
      const given = cleanSpaces(String(submitted[r]?.[c] ?? ''))
      const ok = given.toLowerCase() === expected.toLowerCase()
      if (!ok) wrong += 1
      return { given, expected, ok }
    }),
  )

  const passed = wrong === 0
  const prevStage = st.stage
  if (passed) {
    st.passes += 1
    st.last_passed_date = todayIso()
    if (st.stage < 2) st.stage += 1
  }
  recordEvidence(store, 'grammar', 'recitation', passed, undefined, elapsedMs)

  res.json({
    passed,
    wrong,
    cells,
    stage: prevStage,
    next_stage: st.stage,
    next_from: passed && prevStage < 2 ? 'tomorrow' : 'now',
  })
})

router.post('/api/recitation/:code/voice', (req, res) => {
  const t = store.recitationTables.find((x) => x.code === req.params.code)
  if (!t) {
    res.status(404).json({ detail: 'Table not found' })
    return
  }
  const st = store.recitationState.get(t.code)!
  const heardRows: string[] = Array.isArray(req.body?.rows) ? req.body.rows.map(String) : []
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)

  let wrong = 0
  const cells = t.rows.map((row, r) => {
    const heard = stripDisfluencies(heardRows[r] ?? '').toLowerCase()
    return row.map((expected, c) => {
      if (c === 0) return { expected, ok: true, cue: true }
      const ok = heard.includes(stripPunct(expected).toLowerCase())
      if (!ok) wrong += 1
      return { given: heard, expected, ok }
    })
  })

  const passed = wrong === 0
  const prevStage = st.stage
  if (passed) {
    st.passes += 1
    st.last_passed_date = todayIso()
    if (st.stage < 2) st.stage += 1
  }
  recordEvidence(store, 'grammar', 'recitation', passed, undefined, elapsedMs)

  res.json({
    passed,
    wrong,
    cells,
    stage: prevStage,
    next_stage: st.stage,
    next_from: passed && prevStage < 2 ? 'tomorrow' : 'now',
    heard: heardRows,
  })
})

// ── Homework & Tagebuch ──────────────────────────────────────────────
function getTodayHomeworkPreview(): HomeworkRecord {
  const today = todayIso()
  const existing = store.homeworks.find((h) => h.kind === 'homework' && h.assigned === today)
  if (existing) return existing
  const currentPattern = store.patterns.find((p) => {
    const pr = store.patternProgress.get(p.code)
    return p.status === 'ok' && !pr?.done && !pr?.known
  }) ?? store.patterns[0]
  return {
    id: null as unknown as number,
    kind: 'homework',
    assigned: today,
    prompt: currentPattern.homework,
    submission: null,
    grade: null,
    status: 'open',
    pattern_id: currentPattern.order,
  }
}

router.get('/api/homework/today', (_req, res) => {
  res.json(getTodayHomeworkPreview())
})

router.post('/api/homework/today', (_req, res) => {
  const today = todayIso()
  let existing = store.homeworks.find((h) => h.kind === 'homework' && h.assigned === today)
  if (!existing) {
    const preview = getTodayHomeworkPreview()
    existing = { ...preview, id: store.nextIds.homework++ }
    store.homeworks.unshift(existing)
  }
  res.json(existing)
})

router.post('/api/homework/:id/submit', (req, res) => {
  const hw = store.homeworks.find((h) => h.id === Number(req.params.id))
  if (!hw) {
    res.status(404).json({ detail: 'Homework not found' })
    return
  }
  const text = String(req.body?.text ?? '').trim()
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const grade = gradeGermanWriting(text)
  hw.submission = text
  hw.grade = grade
  hw.status = 'graded'
  addMistakeErrors(store, 'homework', grade.errors, 'writing')
  recordActivity(store, 'writing', elapsedMs)
  res.json(hw)
})

router.post('/api/homework/:id/regrade', (req, res) => {
  const hw = store.homeworks.find((h) => h.id === Number(req.params.id))
  if (!hw || !hw.submission) {
    res.status(404).json({ detail: 'Homework not found' })
    return
  }
  hw.grade = gradeGermanWriting(hw.submission)
  hw.status = 'graded'
  res.json(hw)
})

router.post('/api/homework/tagebuch', (req, res) => {
  const text = String(req.body?.text ?? '').trim()
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const grade = gradeGermanWriting(text)
  const rec: HomeworkRecord = {
    id: store.nextIds.homework++,
    kind: 'tagebuch',
    assigned: todayIso(),
    prompt: 'Tagebuch',
    submission: text,
    grade,
    status: 'graded',
    pattern_id: null,
  }
  store.homeworks.unshift(rec)
  addMistakeErrors(store, 'tagebuch', grade.errors, 'writing')
  recordActivity(store, 'writing', elapsedMs)
  res.json(rec)
})

router.get('/api/homework', (_req, res) => {
  res.json(store.homeworks)
})

// ── Mistakes (Ghalti) ────────────────────────────────────────────────
router.get('/api/mistakes', (_req, res) => {
  res.json(buildMistakesRegister(store))
})

// ── Placement ────────────────────────────────────────────────────────
router.get('/api/placement', (_req, res) => {
  res.json({
    items: store.placementItems
      .filter((it) => it.status === 'ok')
      .map((it) => ({
        id: it.id,
        band: it.band,
        mode: it.mode,
        prompt: it.prompt,
        choices: it.choices,
        hint: null,
      })),
    writing: store.placementWriting,
    last_result: store.levelTaken ? { ts: store.levelTaken, level_band: store.levelBand } : null,
  })
})

router.post('/api/placement', (req, res) => {
  const answers: Record<string, string> = req.body?.answers ?? {}
  const writing = String(req.body?.writing ?? '').trim()
  const activeItems = store.placementItems.filter((it) => it.status === 'ok')

  let itemsMarked = 0
  const results = activeItems.map((it) => {
    const given = String(answers[it.id] ?? '').trim()
    const g = gradeAnswer(given, it.answer, it.alt)
    const ok = g.rating >= 2
    recordEvidence(store, it.skill === 'vocab' ? 'vocab' : 'grammar', 'placement', ok)
    if (ok) {
      if (it.pattern) {
        const pr = store.patternProgress.get(it.pattern)
        if (pr) pr.known = true
      }
      for (const mk of it.marks) {
        const match = store.items.find((x) => x.deck === mk.deck && x.de.toLowerCase() === mk.de.toLowerCase())
        if (match && !match.known) {
          match.known = true
          itemsMarked += 1
        }
      }
    }
    return { id: it.id, given, expected: it.answer, ok }
  })

  const { level_band, by_band } = computeBandPlacement(
    results.map((r, i) => ({ band: activeItems[i].band, ok: r.ok })),
  )
  const writingGrade = gradeGermanWriting(writing)
  addMistakeErrors(store, 'placement', writingGrade.errors, 'writing')

  store.levelBand = level_band
  store.levelTaken = todayIso()

  res.json({
    level_band,
    by_band,
    items_marked: itemsMarked,
    writing: writingGrade,
    results,
  })
})

// ── Reading (Lesen) ──────────────────────────────────────────────────
function textSummary(t: (typeof store.texts)[number]) {
  const words = t.sentences.reduce((sum, s) => sum + s.de.split(/\s+/).filter(Boolean).length, 0)
  const knownPct = words > 0 ? Math.max(70, Math.min(99, Math.round(100 - (t.glossary.length / words) * 100))) : 95
  return {
    id: t.id,
    title: t.title,
    topic: t.topic,
    level: t.level,
    kind: t.kind,
    series_episode: t.series_episode,
    words,
    known_pct: knownPct,
    for_date: t.for_date,
    read: t.read,
    score: t.score,
    status: t.status,
  }
}

router.get('/api/texts', (_req, res) => {
  const today = todayIso()
  res.json({
    today: store.texts.filter((t) => t.for_date === today).map(textSummary),
    library: store.texts.filter((t) => t.for_date !== today).map(textSummary),
  })
})

router.post('/api/texts/generate', (_req, res) => {
  const today = todayIso()
  const unassigned = store.texts.filter((t) => t.for_date !== today).slice(0, 2)
  for (const t of unassigned) t.for_date = today
  res.json({ made: unassigned.length })
})

router.get('/api/texts/gloss', (req, res) => {
  const word = String(req.query.word ?? '').trim()
  const textId = Number(req.query.text_id ?? 0)
  const clean = word.toLowerCase()
  const t = store.texts.find((x) => x.id === textId)
  const fromText = t?.glossary.find((g) => g.word.toLowerCase() === clean || g.lemma.toLowerCase() === clean)
  const fromDeck = store.items.find(
    (it) =>
      it.de.toLowerCase() === clean ||
      it.de.replace(/^(der|die|das)\s+/i, '').toLowerCase() === clean,
  )
  const lemma = fromText?.lemma ?? fromDeck?.de.replace(/^(der|die|das)\s+/i, '') ?? word
  const en = fromText?.en ?? fromDeck?.en ?? null
  const gender = fromText?.gender ?? fromDeck?.gender ?? null
  const plural = fromText?.plural ?? fromDeck?.plural ?? null
  const inSrs = Boolean(fromDeck && store.cards.some((c) => c.item_id === fromDeck.id))

  res.json({
    word,
    lemma,
    en,
    gender,
    gender_guess: null,
    plural,
    item_id: fromDeck?.id ?? null,
    in_srs: inSrs,
    known: Boolean(fromDeck?.known),
  })
})

router.get('/api/texts/:id', (req, res) => {
  const t = store.texts.find((x) => x.id === Number(req.params.id))
  if (!t) {
    res.status(404).json({ detail: 'Text not found' })
    return
  }
  const sum = textSummary(t)
  res.json({
    id: t.id,
    title: t.title,
    topic: t.topic,
    level: t.level,
    kind: t.kind,
    status: t.status,
    review_notes: t.review_notes,
    credit: t.credit,
    licence: t.licence,
    source_url: t.source_url,
    sentences: t.sentences,
    density: {
      known_pct: sum.known_pct,
      words: sum.words,
      unknown: t.glossary.map((g) => g.lemma),
    },
    glossary: t.glossary,
    questions: t.questions.map((q) => ({
      id: q.id,
      kind: q.kind,
      prompt: q.prompt,
      left: q.left,
      options: q.options,
    })),
    result: t.result,
  })
})

router.post('/api/texts/:id/add', (req, res) => {
  const lemma = String(req.body?.lemma ?? req.body?.word ?? '').trim()
  const en = String(req.body?.en ?? '').trim()
  const gender = (req.body?.gender ?? null) as 'm' | 'f' | 'n' | null
  if (!lemma || !en) {
    res.status(400).json({ detail: 'Need both German word and English meaning.' })
    return
  }
  let item = store.items.find((it) => it.de.toLowerCase() === lemma.toLowerCase())
  let added = false
  if (!item) {
    item = {
      id: store.nextIds.item++,
      deck: 'reader',
      unit_order: 0,
      unit_title: 'Reader',
      unit_scenario: 'Added while reading',
      kind: 'word',
      de: gender ? `${gender === 'm' ? 'der' : gender === 'f' ? 'die' : 'das'} ${lemma}` : lemma,
      en,
      alt: [lemma],
      gender,
      symbol: gender ? GENDER_SYMBOL[gender] : null,
      plural: null,
      example_de: null,
      example_en: null,
      status: 'ok',
      review_notes: [],
      known: false,
    }
    store.items.push(item)
    added = true
  }
  const hadCard = store.cards.some((c) => c.item_id === item.id)
  introduceCardsForItem(store, item)
  res.json({ item_id: item.id, added: added || !hadCard })
})

router.post('/api/texts/:id/answers', (req, res) => {
  const t = store.texts.find((x) => x.id === Number(req.params.id))
  if (!t) {
    res.status(404).json({ detail: 'Text not found' })
    return
  }
  const answers: Record<string, number[]> = req.body?.answers ?? {}
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const results = t.questions.map((q) => {
    const given = Array.isArray(answers[q.id]) ? answers[q.id].map(Number) : []
    const correct = given.length === q.answer.length && q.answer.every((val, i) => given[i] === val)
    recordEvidence(store, 'reading', 'reading_q', correct, undefined, Math.round(elapsedMs / Math.max(1, t.questions.length)))
    return { id: q.id, correct, given, answer: q.answer }
  })
  const score = results.length > 0 ? results.filter((r) => r.correct).length / results.length : 1
  t.read = true
  t.score = score
  t.result = { score, results }
  res.json(t.result)
})

router.post('/api/texts/:id/read', (req, res) => {
  const t = store.texts.find((x) => x.id === Number(req.params.id))
  if (!t) {
    res.status(404).json({ detail: 'Text not found' })
    return
  }
  t.read = true
  recordActivity(store, 'reading', Number(req.body?.elapsed_ms ?? 0))
  res.json({ ok: true })
})

// ── Listening (Diktat & Podcast) ─────────────────────────────────────
router.get('/api/dictation/today', (_req, res) => {
  res.json({
    date: store.diktatDate,
    total: store.diktatSentences.length,
    done: store.diktatSentences.filter((s) => s.done).length,
    sentences: store.diktatSentences,
  })
})

router.post('/api/dictation/check', (req, res) => {
  const ref = String(req.body?.ref ?? '')
  const typed = String(req.body?.typed ?? '')
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const target = store.diktatSentences.find((s) => s.ref === ref)
  if (!target) {
    res.status(404).json({ detail: 'Diktat sentence not found' })
    return
  }
  const result = gradeDiktat(ref, typed, target.say)
  target.done = true
  target.result = result
  const allOk = result.words.every((w) => w.kind === 'ok')
  recordEvidence(store, 'listening', 'diktat', allOk, allOk ? undefined : 'SPELLING', elapsedMs)
  if (!allOk && typed.trim()) {
    recordMistake(store, 'diktat', typed.trim(), target.say, 'SPELLING', `${Math.round(result.accuracy)}% of words right`)
  }
  res.json(result)
})

router.get('/api/podcast/status', (_req, res) => {
  res.json({
    piper: false,
    english_voice: false,
    encoder: 'wav',
    latest: null,
  })
})

router.get('/api/podcast/script', (_req, res) => {
  const lines: { kind: 'prompt' | 'answer' | 'pause' | 'title'; text: string }[] = [
    { kind: 'title', text: `Ustad Commute Script · ${todayIso()}` },
  ]
  for (const s of store.diktatSentences.slice(0, 5)) {
    const item = store.items.find((it) => it.de === s.say)
    if (item) {
      lines.push({ kind: 'prompt', text: item.en })
      lines.push({ kind: 'pause', text: '4s' })
      lines.push({ kind: 'answer', text: item.de })
    }
  }
  res.json({ items: lines })
})

router.post('/api/podcast/build', (_req, res) => {
  res.status(503).json({ detail: 'Server audio generation (Piper TTS) is not installed in this preview.' })
})

// ── Voice (Sprechen) ─────────────────────────────────────────────────
router.get('/api/voice/scenarios', (_req, res) => {
  res.json(
    store.scenarios
      .filter((sc) => sc.status === 'ok')
      .map((sc) => ({
        code: sc.code,
        kind: sc.kind,
        title: sc.title,
        level: sc.level,
        setting_en: sc.setting_en,
        goal_en: sc.goal_en,
        address: sc.address,
        chunks: sc.chunks,
      })),
  )
})

router.get('/api/voice/settings', (_req, res) => {
  res.json(store.voiceSettings)
})

router.post('/api/voice/settings', (req, res) => {
  if (typeof req.body?.show_fluency === 'boolean') {
    store.voiceSettings.show_fluency = req.body.show_fluency
  }
  res.json(store.voiceSettings)
})

function formatSession(sess: NonNullable<ReturnType<typeof store.voiceSessions.get>>) {
  const sc = store.scenarios.find((x) => x.code === sess.scenario_code)!
  return {
    id: sess.id,
    mode: sess.mode,
    scenario: { code: sc.code, title: sc.title, goal_en: sc.goal_en, chunks: sc.chunks },
    status: sess.status,
    turns: sess.turns,
    review: sess.review,
  }
}

router.post('/api/voice/session', (req, res) => {
  const code = String(req.body?.scenario_code ?? '')
  const sc = store.scenarios.find((x) => x.code === code)
  if (!sc) {
    res.status(404).json({ detail: 'Scenario not found' })
    return
  }
  const id = store.nextIds.session++
  const sess = {
    id,
    mode: sc.kind,
    scenario_code: sc.code,
    status: 'open' as const,
    turns: [
      {
        idx: 0,
        input_mode: null,
        user: null,
        reply_de: sc.opening_de,
        reply_en: sc.setting_en,
        tutor_status: 'ok' as const,
        needs_review: false,
      },
    ],
    review: null,
  }
  store.voiceSessions.set(id, sess)
  res.json(formatSession(sess))
})

router.get('/api/voice/session/:id', (req, res) => {
  const sess = store.voiceSessions.get(Number(req.params.id))
  if (!sess) {
    res.status(404).json({ detail: 'Session not found' })
    return
  }
  res.json(formatSession(sess))
})

router.post('/api/voice/turn', (req, res) => {
  const sess = store.voiceSessions.get(Number(req.body?.session_id))
  if (!sess) {
    res.status(404).json({ detail: 'Session not found' })
    return
  }
  const text = String(req.body?.text ?? '').trim()
  const inputMode = req.body?.input_mode === 'voice' ? 'voice' : 'text'
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  const userTurnsCount = sess.turns.filter((t) => t.user).length + 1
  const reply = generateTutorReply(sess.scenario_code, text, userTurnsCount)

  const turn = {
    idx: sess.turns.length,
    input_mode: inputMode as 'voice' | 'text',
    user: text,
    reply_de: reply.de,
    reply_en: reply.en,
    tutor_status: 'ok' as const,
    needs_review: false,
  }
  sess.turns.push(turn)
  recordActivity(store, 'speaking', elapsedMs)
  res.json(turn)
})

router.post('/api/voice/session/:id/review', (req, res) => {
  const sess = store.voiceSessions.get(Number(req.params.id))
  if (!sess) {
    res.status(404).json({ detail: 'Session not found' })
    return
  }

  const userTurns = sess.turns.filter((t) => t.user)
  const lines = userTurns.map((t) => {
    const cleaned = stripDisfluencies(t.user ?? '')
    const g = gradeGermanWriting(cleaned)
    addMistakeErrors(store, 'voice', g.errors, 'speaking')
    const stars = (g.errors.length === 0 ? 3 : g.errors.length === 1 ? 2 : 1) as 1 | 2 | 3
    return {
      turn: t.idx,
      said: cleaned,
      better: g.corrected_text,
      graded: true,
      errors: g.errors.map((e) => ({
        span: e.span,
        fix: e.fix,
        tag: e.tag,
        reason_en: e.reason_en,
        start: e.start,
        end: e.end,
      })),
      stars,
      needs_review: false,
    }
  })

  const clean = lines.filter((l) => l.errors.length === 0).length
  const totalErrors = lines.reduce((sum, l) => sum + l.errors.length, 0)
  const stars = lines.reduce((sum, l) => sum + (l.stars ?? 0), 0)
  const teachingPoints = [...new Set(lines.flatMap((l) => l.errors.map((e) => e.reason_en)))].slice(0, 3)

  sess.status = 'reviewed'
  sess.review = {
    source: 'local',
    lines,
    teaching_points: teachingPoints,
    summary: {
      lines: lines.length,
      graded: lines.length,
      clean,
      errors: totalErrors,
      stars,
      max_stars: lines.length * 3,
    },
  }
  res.json(formatSession(sess))
})

router.get('/api/voice/shadow', (_req, res) => {
  const introduced = store.items.filter((it) => store.sabaqDoneIds.has(it.id))
  const pool = introduced.length > 0 ? introduced : store.items.filter((it) => it.status === 'ok').slice(0, 5)
  res.json({
    source: introduced.length > 0 ? 'sabaq' : 'recent',
    sentences: pool.slice(0, 6).map((it) => ({
      item_id: it.id,
      de: it.de,
      en: it.en,
    })),
  })
})

router.post('/api/voice/shadow', (req, res) => {
  const transcript = String(req.body?.transcript ?? '')
  const elapsedMs = Number(req.body?.elapsed_ms ?? 0)
  let reference = ''

  if (req.body?.session_id != null && req.body?.turn != null) {
    const sess = store.voiceSessions.get(Number(req.body.session_id))
    const line = sess?.review?.lines.find((l) => l.turn === Number(req.body.turn))
    reference = line?.better ?? ''
  } else if (req.body?.item_id != null) {
    reference = store.items.find((it) => it.id === Number(req.body.item_id))?.de ?? ''
  }

  if (!reference) {
    res.status(404).json({ detail: 'Reference sentence not found' })
    return
  }
  const result = gradeShadow(transcript, reference, store.voiceSettings.show_fluency, elapsedMs)
  recordEvidence(store, 'speaking', 'shadow', result.pct >= 70, undefined, elapsedMs)
  res.json(result)
})

router.post('/api/voice/tts', (_req, res) => {
  res.status(204).end()
})

// ── Standing, Readiness, Goals, Exam Results ─────────────────────────
router.get('/api/readiness', (_req, res) => {
  res.json(buildReadiness(store))
})

router.post('/api/readiness/insight', (_req, res) => {
  res.json(buildInsight(store))
})

router.get('/api/progress', (_req, res) => {
  res.json(buildStandingAndProgress(store))
})

router.get('/api/goals', (_req, res) => {
  res.json(store.goals)
})

router.post('/api/goals', (req, res) => {
  const exam = req.body?.target_exam === 'B2' ? 'B2' : 'B1'
  const targetDate = req.body?.target_date ? String(req.body.target_date) : null
  const weeklyHours = req.body?.weekly_hours != null && req.body.weekly_hours !== '' ? Number(req.body.weekly_hours) : null
  store.goals = { target_exam: exam, target_date: targetDate, weekly_hours: weeklyHours }
  res.json(store.goals)
})

router.get('/api/exam-format', (_req, res) => {
  res.json({ B1: store.official.B1, B2: store.official.B2 })
})

router.get('/api/exam-results', (_req, res) => {
  res.json({ results: store.examResults })
})

router.post('/api/exam-results', (req, res) => {
  const level: 'B1' | 'B2' = req.body?.level === 'B2' ? 'B2' : 'B1'
  const mod = req.body?.module as 'lesen' | 'hoeren' | 'schreiben' | 'sprechen'
  const kind = req.body?.kind as 'practice_full' | 'practice_teil' | 'real_exam'
  const taken = String(req.body?.taken ?? todayIso())
  const note = String(req.body?.note ?? '')
  const spec = store.official[level]?.modules[mod]
  if (!spec) {
    res.status(400).json({ detail: 'Invalid exam module.' })
    return
  }

  let points = 0
  let pointsMax = store.official[level].module_max_points
  let raw: number | null = null
  let rawMax: number | null = null
  let teil: number | null = null

  if (kind === 'real_exam') {
    points = Number(req.body?.points ?? 0)
  } else if (kind === 'practice_teil') {
    teil = Number(req.body?.teil ?? 1)
    const tSpec = spec.teile.find((t) => t.n === teil) ?? spec.teile[0]
    raw = Number(req.body?.raw ?? 0)
    rawMax = tSpec.items ?? tSpec.max
    pointsMax = spec.raw_to_points_factor ? Math.round(rawMax * spec.raw_to_points_factor) : rawMax
    points = spec.raw_to_points_factor ? Math.round(raw * spec.raw_to_points_factor) : raw
  } else {
    const teileObj: Record<string, number> = req.body?.teile ?? {}
    raw = Object.values(teileObj).reduce((a, b) => a + Number(b || 0), 0)
    rawMax = spec.teile.reduce((a, t) => a + (t.items ?? t.max), 0)
    if (spec.raw_to_points_factor) {
      points = Math.min(100, Math.round(raw * spec.raw_to_points_factor))
      pointsMax = 100
    } else {
      points = raw
      pointsMax = rawMax
    }
  }

  const row = {
    id: store.nextIds.examResult++,
    taken,
    level,
    module: mod,
    kind,
    teil,
    raw,
    raw_max: rawMax,
    points,
    points_max: pointsMax,
    note,
    voided: false,
  }
  store.examResults.unshift(row)
  res.json(row)
})

router.post('/api/exam-results/:id/void', (req, res) => {
  const row = store.examResults.find((r) => r.id === Number(req.params.id))
  if (!row) {
    res.status(404).json({ detail: 'Result not found' })
    return
  }
  row.voided = Boolean(req.body?.voided)
  res.json(row)
})

// ── Check Queue (Needs Review) ───────────────────────────────────────
router.get('/api/items/needs-review', (_req, res) => {
  res.json(
    store.items
      .filter((it) => it.status === 'needs_review')
      .map((it) => ({
        id: it.id,
        deck: it.deck,
        de: it.de,
        en: it.en,
        example_de: it.example_de,
        notes: it.review_notes,
      })),
  )
})

router.get('/api/items/needs-review/grammar', (_req, res) => {
  res.json({
    patterns: store.patterns
      .filter((p) => p.status === 'needs_review')
      .map((p) => ({ code: p.code, title: p.title, notes: p.review_notes })),
    placement: store.placementItems
      .filter((it) => it.status === 'needs_review')
      .map((it) => ({ id: it.id, prompt: it.prompt, answer: it.answer, notes: it.review_notes })),
  })
})

router.post('/api/items/:id/approve', (req, res) => {
  const it = store.items.find((x) => x.id === Number(req.params.id))
  if (!it) {
    res.status(404).json({ detail: 'Item not found' })
    return
  }
  it.status = 'ok'
  res.json({ ok: true })
})

router.post('/api/items/patterns/:code/approve', (req, res) => {
  const p = store.patterns.find((x) => x.code === req.params.code)
  if (!p) {
    res.status(404).json({ detail: 'Pattern not found' })
    return
  }
  p.status = 'ok'
  res.json({ ok: true })
})

router.post('/api/items/placement/:id/approve', (req, res) => {
  const it = store.placementItems.find((x) => x.id === req.params.id)
  if (!it) {
    res.status(404).json({ detail: 'Placement item not found' })
    return
  }
  it.status = 'ok'
  res.json({ ok: true })
})
