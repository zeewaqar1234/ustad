import { PLACEMENT_BANDS, PLACEMENT_PASS } from './grader'
import { todayIso, type Store } from './store'

const DAYS_30_MS = 30 * 24 * 60 * 60 * 1000
const DAYS_14_MS = 14 * 24 * 60 * 60 * 1000

export function patternState(s: Store, code: string): 'new' | 'shaky' | 'ok' | 'solid' {
  const prog = s.patternProgress.get(code)
  if (!prog) return 'new'
  if (prog.events.length === 0) return prog.done || prog.known ? 'ok' : 'new'
  const recent = prog.events.slice(-20)
  const acc = recent.filter((e) => e.ok).length / recent.length
  if (acc < 0.6) return 'shaky'
  const lastTs = new Date(recent[recent.length - 1].ts).getTime()
  if (acc > 0.85 && Date.now() - lastTs >= DAYS_14_MS) return 'solid'
  return 'ok'
}

export function buildMistakesRegister(s: Store) {
  const now = Date.now()
  const byTagMap = new Map<string, { count: number; errors30: number; correct30: number; origs30: Set<string> }>()

  for (const m of s.mistakes) {
    const entry = byTagMap.get(m.tag) ?? { count: 0, errors30: 0, correct30: 0, origs30: new Set<string>() }
    entry.count += m.count
    if (now - new Date(m.last_ts).getTime() <= DAYS_30_MS) {
      entry.errors30 += m.count
      entry.origs30.add(m.orig.trim())
    }
    byTagMap.set(m.tag, entry)
  }

  for (const ev of s.evidence) {
    if (!ev.tag) continue
    if (now - new Date(ev.ts).getTime() > DAYS_30_MS) continue
    const entry = byTagMap.get(ev.tag) ?? { count: 0, errors30: 0, correct30: 0, origs30: new Set<string>() }
    if (ev.ok) entry.correct30 += 1
    byTagMap.set(ev.tag, entry)
  }

  const recurringTags = new Set<string>()
  const by_tag = [...byTagMap.entries()]
    .map(([tag, v]) => {
      const recurring = v.errors30 >= 3 && v.origs30.size >= 2
      if (recurring) recurringTags.add(tag)
      const total = v.errors30 + v.correct30
      return {
        tag,
        count: v.count,
        errors_30d: v.errors30,
        correct_30d: v.correct30,
        rate: total >= 5 ? v.errors30 / total : null,
        recurring,
      }
    })
    .sort((a, b) => b.count - a.count)

  const top_tags = by_tag
    .filter((t) => t.errors_30d > 0)
    .map((t) => {
      const matchedPattern = s.patterns.find((p) => p.tags.includes(t.tag))
      return {
        tag: t.tag,
        errors: t.errors_30d,
        correct: t.correct_30d,
        rate: t.rate,
        recurring: t.recurring,
        pattern: matchedPattern?.code ?? null,
      }
    })
    .sort((a, b) => b.errors - a.errors)

  const rows = s.mistakes.map((m) => ({
    ...m,
    recurring: recurringTags.has(m.tag),
  }))

  const top10 = [...rows].sort((a, b) => b.count - a.count).slice(0, 10)
  const total = s.mistakes.reduce((sum, m) => sum + m.count, 0)

  return { total, by_tag, top_tags, top10, rows }
}

export function buildDailyPlan(s: Store) {
  const today = todayIso()
  const reg = buildMistakesRegister(s)
  const labels = s.official.planner.labels
  const families = s.official.planner.families
  const speakingGoals = s.official.planner.speaking_goals

  const familyOf = (tag: string): string => {
    for (const [fam, tags] of Object.entries(families)) {
      if (tags.includes(tag)) return fam
    }
    return 'Other'
  }

  const focus = reg.by_tag
    .filter((t) => {
      const opp = t.errors_30d + t.correct_30d
      const smoothed = (t.errors_30d + 1) / (opp + 2)
      return opp >= 5 && smoothed >= 0.25
    })
    .slice(0, 2)
    .map((t) => {
      const bySkill: Record<string, { errors: number; correct: number }> = {}
      const samples: { skill: string; orig: string; fix: string }[] = []
      for (const m of s.mistakes.filter((x) => x.tag === t.tag).slice(0, 3)) {
        const sk = m.source === 'homework' || m.source === 'tagebuch' ? 'writing' : m.source === 'voice' ? 'speaking' : 'grammar'
        bySkill[sk] = bySkill[sk] ?? { errors: 0, correct: 0 }
        bySkill[sk].errors += m.count
        samples.push({ skill: sk, orig: m.orig, fix: m.fix })
      }
      const pMatch = s.patterns.find((p) => p.tags.includes(t.tag))
      const pProg = pMatch ? s.patternProgress.get(pMatch.code) : undefined
      const opp = t.errors_30d + t.correct_30d
      return {
        tag: t.tag,
        label: labels[t.tag] ?? t.tag.toLowerCase().replaceAll('_', ' '),
        family: familyOf(t.tag),
        rate: (t.errors_30d + 1) / (opp + 2),
        errors: t.errors_30d,
        correct: t.correct_30d,
        opportunities: opp,
        by_skill: bySkill,
        samples,
        taught_pattern: pMatch && (pProg?.done || pProg?.known) ? pMatch.code : null,
        untaught_pattern: pMatch && !(pProg?.done || pProg?.known) ? pMatch.code : null,
      }
    })

  const nextPattern = s.patterns.find((p) => {
    const pr = s.patternProgress.get(p.code)
    return p.status === 'ok' && !pr?.done && !pr?.known
  }) ?? null

  const pulledCode = focus.find((f) => f.untaught_pattern)?.untaught_pattern ?? null
  const chosenPattern = pulledCode ? s.patterns.find((p) => p.code === pulledCode) ?? nextPattern : nextPattern

  const sabqiDrills = focus
    .filter((f) => f.taught_pattern)
    .map((f) => {
      const pat = s.patterns.find((p) => p.code === f.taught_pattern)!
      return {
        pattern_code: pat.code,
        title: pat.title,
        n: 5,
        reteach: true,
        reason: `Repeated errors in ${f.label}`,
      }
    })

  const currentUnit = s.units[s.sabaqUnitIndex] ?? null
  const primaryFocus = focus[0]
  const why = primaryFocus
    ? `Focus on ${primaryFocus.label} (${primaryFocus.errors} errors in 30 days).`
    : 'Standard order: revision first, then the next lesson and pattern.'

  return {
    date: today,
    why,
    focus,
    review_pattern: null,
    new_unit: {
      makeup: false,
      sabaq: currentUnit ? { unit_order: currentUnit.order, title: currentUnit.title, scenario: currentUnit.scenario } : null,
      pattern: chosenPattern
        ? {
            code: chosenPattern.code,
            title: chosenPattern.title,
            pulled_forward: Boolean(pulledCode && chosenPattern.code === pulledCode),
            for_tag: pulledCode ? primaryFocus?.tag ?? null : null,
          }
        : null,
    },
    sabqi_drills: sabqiDrills,
    mazmoon: {
      must_use: chosenPattern ? [{ kind: 'pattern', code: chosenPattern.code, label: chosenPattern.title }] : [],
      note: chosenPattern ? `Try using ${chosenPattern.title} in today's writing.` : 'Write clearly using the patterns you know.',
    },
    reading: primaryFocus
      ? {
          topic: 'work',
          tag: primaryFocus.tag,
          label: primaryFocus.label,
          min_uses: 3,
          density: [93, 99] as [number, number],
          checkable: true,
        }
      : null,
    diktat: {
      picks: s.diktatSentences.slice(0, 2).map((d) => ({ ref: d.ref, de: d.say, tag: primaryFocus?.tag ?? 'SPELLING' })),
      essay_correction: null,
    },
    speaking_goal: primaryFocus && speakingGoals[primaryFocus.tag]
      ? { tag: primaryFocus.tag, text: speakingGoals[primaryFocus.tag] }
      : null,
    use_task: chosenPattern
      ? {
          pattern_code: chosenPattern.code,
          kind: 'free',
          text: chosenPattern.drills.free?.prompt_en ?? `Write one sentence using ${chosenPattern.title}.`,
        }
      : null,
    blocks: {
      sabqi: sabqiDrills[0] ? `Fix ${sabqiDrills[0].title}` : null,
      diktat: primaryFocus ? primaryFocus.label : null,
      speaking: primaryFocus ? `Watch for ${primaryFocus.label}` : null,
      reading: primaryFocus ? `Notice ${primaryFocus.label}` : null,
      sabaq: currentUnit ? currentUnit.title : null,
    },
  }
}

export function buildReadiness(s: Store) {
  const today = todayIso()
  const examObj = s.official[s.goals.target_exam]
  const bands = [...PLACEMENT_BANDS]
  const workingOn = s.levelBand
  const passed = workingOn ? bands.slice(0, Math.max(0, bands.indexOf(workingOn as (typeof PLACEMENT_BANDS)[number]))) : []
  const goalBand = s.goals.target_exam === 'B1' ? 'B1.2' : 'B2'

  const skills = s.official.readiness.skills.map((skill) => {
    const stream = s.official.readiness.streams[skill]
    const evs = s.evidence.filter((e) => e.skill === skill)
    const n = evs.length
    const measured = n > 0
    const placementOnly = measured && evs.every((e) => e.source === 'placement')

    let mean: number | null = null
    let lo: number | null = null
    let hi: number | null = null
    let pm_pts: number | null = null
    let status: 'none' | 'few' | 'below' | 'near' | 'at_or_above' = 'none'
    let status_word = 'Not measured yet'

    if (measured) {
      const okCount = evs.filter((e) => e.ok).length
      const a = 1 + okCount
      const b = 1 + (n - okCount)
      mean = a / (a + b)
      const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)))
      lo = Math.max(0, mean - 1.96 * sd)
      hi = Math.min(1, mean + 1.96 * sd)
      pm_pts = Math.round(1.96 * sd * 100)

      if (n < 10) {
        status = 'few'
        status_word = `${n} ${n === 1 ? 'answer' : 'answers'} so far`
      } else if (mean >= PLACEMENT_PASS) {
        status = 'at_or_above'
        status_word = 'At or above 70%'
      } else if (mean >= PLACEMENT_PASS - 0.1) {
        status = 'near'
        status_word = 'Close to 70%'
      } else {
        status = 'below'
        status_word = 'Below 70%'
      }
    }

    const hours28 = Math.round(((s.activitySeconds[skill] ?? 0) / 3600) * 100) / 100

    return {
      skill,
      label: s.official.readiness.labels[skill] ?? skill,
      measured,
      mean,
      lo,
      hi,
      pm_pts,
      n,
      trend_pts: null,
      status,
      status_word,
      proxy: stream?.proxy ?? null,
      measure: stream?.measure ?? '',
      pace_per_week: hours28,
      hours_28: hours28,
      history: measured && mean !== null && lo !== null && hi !== null ? [{ date: today, mean, lo, hi, n }] : [],
      placement_only: placementOnly,
      forecast: null,
    }
  })

  const practised = skills.filter((sk) => sk.measured && !sk.placement_only)
  const atLine = practised.filter((sk) => sk.status === 'at_or_above').length
  const totalAnswers = skills.reduce((acc, sk) => acc + sk.n, 0)
  const daysLeft = s.goals.target_date
    ? Math.ceil((new Date(`${s.goals.target_date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / (24 * 60 * 60 * 1000))
    : null

  const readyToMoveUp = practised.length >= 4 && atLine === practised.length && workingOn !== 'B2'

  return {
    today,
    goals: { ...s.goals },
    level: {
      label: workingOn,
      plain: workingOn ? `Working on ${workingOn}` : null,
      taken: s.levelTaken,
      working_on: workingOn,
      bands,
      passed,
      goal_band: goalBand,
      goal_reached: false,
      note: 'Placement is the app’s own check, not an official CEFR result.',
    },
    line: { share: PLACEMENT_PASS, source: 'App band pass rule (70%).' },
    target: { exam: examObj.exam, level: examObj.level },
    practice: {
      measured: skills.filter((x) => x.measured).length,
      of: skills.length,
      practised: practised.length,
      at_line: atLine,
      n: totalAnswers,
      since_placement: Boolean(s.levelTaken),
      mean: totalAnswers >= 10 ? s.evidence.filter((e) => e.ok).length / totalAnswers : null,
      lo: null,
      hi: null,
      pm_pts: null,
    },
    move_up: {
      ready: readyToMoveUp,
      text: readyToMoveUp
        ? 'Your recent practice is at 70% or higher across 4+ skills. You can retake the placement test.'
        : 'Keep practising across skills to measure your stage.',
    },
    skills,
    pace: {
      measured: false,
      note: 'Needs at least 7 days with activity to measure weekly pace.',
      days_with_activity: totalAnswers > 0 ? 1 : 0,
    },
    hours_since_placement: null,
    milestone: {
      target_date: s.goals.target_date,
      days_left: daysLeft,
      forecast_date: null,
      needed_per_week: null,
      pace_per_week: null,
      hours_needed: null,
      unclear: skills.filter((sk) => sk.n < 10).map((sk) => sk.label),
      text: s.goals.target_date ? 'Not enough weekly history to forecast a finish date yet.' : null,
      note: null,
    },
    calibration: {
      n: 0,
      note: 'Enter an official Lesen or Hören practice test result in Settings to check app calibration.',
    },
    b2_note: s.goals.target_exam === 'B2' ? 'Most built-in decks and patterns target B1; B2 practice tests can be logged in Settings.' : null,
  }
}

export function buildStandingAndProgress(s: Store) {
  const today = todayIso()
  const level = s.goals.target_exam
  const examObj = s.official[level]
  const activeResults = s.examResults.filter((r) => !r.voided && r.level === level)

  const modules = (['lesen', 'hoeren', 'schreiben', 'sprechen'] as const).map((modKey) => {
    const spec = examObj.modules[modKey]
    const evRows = activeResults
      .filter((r) => r.module === modKey)
      .map((r) => ({
        id: r.id,
        date: r.taken,
        kind: r.kind,
        teil: r.teil,
        points: r.points,
        points_max: r.points_max,
        raw: r.raw,
        raw_max: r.raw_max,
        weight: r.kind === 'practice_teil' ? 0.5 : 1.0,
        weight_today: r.kind === 'practice_teil' ? 0.5 : 1.0,
        note: r.note,
      }))

    const real = evRows.find((e) => e.kind === 'real_exam')
    let state: 'none' | 'estimate' | 'official' = 'none'
    let status: 'none' | 'below' | 'near' | 'at_or_above' = 'none'
    let status_word = 'Not measured yet'
    let low: number | null = null
    let high: number | null = null
    let centre: number | null = null
    let to_pass: number | null = null

    if (real) {
      state = 'official'
      low = real.points
      high = real.points
      centre = real.points
      to_pass = Math.max(0, examObj.pass_points - real.points)
      status = real.points >= examObj.pass_points ? 'at_or_above' : real.points >= examObj.pass_points - 8 ? 'near' : 'below'
      status_word = real.points >= examObj.pass_points ? 'Passed' : 'Below pass'
    } else if (evRows.length > 0) {
      state = 'estimate'
      const scaled = evRows.map((e) => (e.points / e.points_max) * examObj.module_max_points)
      const avg = scaled.reduce((a, b) => a + b, 0) / scaled.length
      centre = Math.round(avg)
      low = Math.max(0, Math.round(avg - 8))
      high = Math.min(100, Math.round(avg + 8))
      to_pass = Math.max(0, examObj.pass_points - centre)
      status = centre >= examObj.pass_points ? 'at_or_above' : centre >= examObj.pass_points - 8 ? 'near' : 'below'
      status_word = centre >= examObj.pass_points ? 'At or above pass' : centre >= examObj.pass_points - 8 ? 'Close to pass' : 'Below pass'
    }

    return {
      module: modKey,
      label: spec.label,
      pass: examObj.pass_points,
      state,
      status,
      status_word,
      low,
      high,
      centre,
      to_pass,
      official: Boolean(real),
      action: state === 'none' ? 'Enter a practice test result in Settings.' : null,
      n: evRows.length,
      evidence: evRows,
      forecast: { state: 'none', text: 'Needs 3+ results over 14+ days for a trend.' },
      verified: spec.verified,
      verify_note: spec.verify_note ?? null,
      measure_minutes: spec.minutes,
      pronunciation_unknown: spec.pronunciation_max ?? null,
    }
  })

  const hoursMap: Record<string, number> = {}
  for (const [k, secs] of Object.entries(s.activitySeconds)) {
    hoursMap[k] = Math.round((secs / 3600) * 100) / 100
  }

  // Build 12 Monday-anchored week slots
  const weeks: { week_start: string; hours: Record<string, number> }[] = []
  const nowDate = new Date(`${today}T12:00:00`)
  const day = (nowDate.getDay() + 6) % 7 // Monday = 0
  const thisMonday = new Date(nowDate.getTime() - day * 86_400_000)
  for (let w = 11; w >= 0; w--) {
    const d = new Date(thisMonday.getTime() - w * 7 * 86_400_000)
    const iso = d.toISOString().slice(0, 10)
    weeks.push({ week_start: iso, hours: w === 0 ? { ...hoursMap } : {} })
  }

  const grammar = s.patterns.map((p) => {
    const pr = s.patternProgress.get(p.code)
    const evs = pr?.events ?? []
    return {
      code: p.code,
      title: p.title,
      state: patternState(s, p.code),
      accuracy: evs.length > 0 ? evs.filter((e) => e.ok).length / evs.length : null,
      events: evs.length,
    }
  })

  const vpEvents = s.evidence.filter(
    (e) =>
      (e.skill === 'writing' || e.skill === 'speaking') &&
      (e.tag === 'VERB_FINAL' || e.tag === 'V2_POSITION') &&
      Date.now() - new Date(e.ts).getTime() <= DAYS_14_MS,
  )

  const officialTaskLists = {
    lesen: examObj.modules.lesen.teile,
    hoeren: examObj.modules.hoeren.teile,
    schreiben: examObj.modules.schreiben.teile,
    sprechen: examObj.modules.sprechen.teile,
  }

  return {
    today,
    exam: examObj.exam,
    level: examObj.level,
    pass_points: examObj.pass_points,
    module_max_points: examObj.module_max_points,
    goals: { ...s.goals },
    modules,
    pace: {
      measured: false,
      days_with_activity: s.evidence.length > 0 ? 1 : 0,
      note: 'Not measured yet (needs 7 active days).',
    },
    needed_pace: null,
    hours: { last_7: hoursMap, last_28: hoursMap },
    cefr: s.official.cefr.levels[level] ?? '',
    cefr_source: s.official.cefr.sources.global_scale ?? '',
    sources: examObj.sources,
    weekly_hours: { weeks },
    grammar,
    error_rate: {
      measured: vpEvents.length >= 20,
      note: vpEvents.length < 20 ? `Not measured yet (${vpEvents.length} of 20 uses in the last 14 days).` : undefined,
      rate_pct: vpEvents.length >= 20 ? (vpEvents.filter((e) => !e.ok).length / vpEvents.length) * 100 : undefined,
      errors: vpEvents.filter((e) => !e.ok).length,
      opportunities: vpEvents.length,
      window_days: 14,
      target_pct: 10,
      tags: ['VERB_FINAL', 'V2_POSITION'],
    },
    tag_weeks: {
      min_uses: 5,
      tags: [],
    },
    wordlist: {
      measured: false,
      note: 'The official Goethe B1 Wortliste file is not loaded in this workspace.',
      list_size_official: 2400,
      list: 'Goethe-Zertifikat B1 Wortliste',
      source_url: s.official.B1.word_list?.source_url ?? '',
    },
    official_task_lists: officialTaskLists,
  }
}

export function buildInsight(s: Store) {
  const rd = buildReadiness(s)
  const reg = buildMistakesRegister(s)
  const practised = rd.skills.filter((sk) => sk.measured)
  const strengths = practised
    .filter((sk) => sk.mean !== null && sk.mean >= 0.7)
    .slice(0, 3)
    .map((sk) => `${sk.label}: ${Math.round((sk.mean ?? 0) * 100)}% right across ${sk.n} answers.`)
  const weaknesses = reg.top_tags
    .slice(0, 3)
    .map((t) => `${s.official.planner.labels[t.tag] ?? t.tag}: ${t.errors} mistakes in the last 30 days.`)
  const nextSteps: string[] = []
  if (!s.levelBand) nextSteps.push('Take the placement test in Settings to set your starting stage.')
  if (!s.sabaqDoneToday) nextSteps.push('Complete today’s Sabaq lesson to add new words and phrases to your review queue.')
  if (weaknesses.length > 0) nextSteps.push('Practise your most repeated grammar tag with a short drill round.')
  if (nextSteps.length === 0) nextSteps.push('Read today’s graded text in Lesen and write your daily entry in Schreiben.')

  return {
    source: 'template' as const,
    summary: practised.length === 0
      ? 'Not enough practice data yet for a detailed breakdown. Start with today’s lesson or the placement test.'
      : `You have logged ${rd.practice.n} answers across ${practised.length} skills. Focus on steady daily practice before moving up.`,
    strengths: strengths.length > 0 ? strengths : ['No skill has enough answers yet to call a strength.'],
    weaknesses: weaknesses.length > 0 ? weaknesses : ['No recurring error pattern detected yet.'],
    next_steps: nextSteps.slice(0, 3),
    cached: false,
  }
}
