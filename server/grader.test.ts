import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeBandPlacement,
  gradeAnswer,
  gradeDiktat,
  gradeGermanWriting,
  gradeShadow,
  scheduleNextDue,
  stripDisfluencies,
} from './grader'

test('gradeAnswer handles exact, alt, umlaut, case, and wrong answers', () => {
  const exact = gradeAnswer('Guten Morgen!', 'Guten Morgen.')
  assert.equal(exact.verdict, 'exact')
  assert.equal(exact.rating, 3)

  const alt = gradeAnswer('Ich habe gestern gearbeitet', 'Gestern habe ich gearbeitet', ['Ich habe gestern gearbeitet'])
  assert.equal(alt.verdict, 'exact')

  const umlaut = gradeAnswer('Das Buero ist gross', 'Das Büro ist groß')
  assert.equal(umlaut.verdict, 'close')
  assert.equal(umlaut.rating, 2)

  const caps = gradeAnswer('heute arbeite ich im büro', 'Heute arbeite ich im Büro')
  assert.equal(caps.verdict, 'close')
  assert.equal(caps.rating, 2)

  const wrong = gradeAnswer('Ich gehe schlafen', 'Der Zug fährt ab')
  assert.equal(wrong.verdict, 'wrong')
  assert.equal(wrong.rating, 1)
})

test('gradeDiktat classifies umlaut, capital, missing, and extra words', () => {
  const res = gradeDiktat('r1', 'heute arbeite ich im Buero', 'Heute arbeite ich im Büro')
  assert.equal(res.counts.capital, 1)
  assert.equal(res.counts.umlaut, 1)
  assert.equal(res.counts.ok, 3)
  assert.equal(res.accuracy, 60)

  const exact = gradeDiktat('r2', 'Heute arbeite ich im Büro.', 'Heute arbeite ich im Büro.')
  assert.equal(exact.accuracy, 100)
  assert.ok(exact.words.every((w) => w.kind === 'ok'))
})

test('stripDisfluencies and gradeShadow respect stammer-friendly rules', () => {
  assert.equal(stripDisfluencies('Äh ich ich habe ähm gearbeitet'), 'ich habe gearbeitet')

  const noFluency = gradeShadow('Ähm gestern gestern habe ich gearbeitet', 'Gestern habe ich gearbeitet.', false, 5000)
  assert.equal(noFluency.pct, 100)
  assert.equal(noFluency.fluency, undefined)

  const withFluency = gradeShadow('Gestern habe ich gearbeitet', 'Gestern habe ich gearbeitet.', true, 3000)
  assert.equal(withFluency.pct, 100)
  assert.ok(typeof withFluency.fluency === 'number' && withFluency.fluency > 0)
})

test('gradeGermanWriting detects V2, weil verb-final, haben/sein, and noun capitalisation', () => {
  const g1 = gradeGermanWriting('Heute ich arbeite im büro, weil ich habe Zeit.')
  const tags = new Set(g1.errors.map((e) => e.tag))
  assert.ok(tags.has('V2_POSITION'))
  assert.ok(tags.has('VERB_FINAL'))
  assert.ok(tags.has('CAPITALISATION'))
  assert.ok(g1.corrected_text.includes('Heute arbeite ich'))
  assert.ok(g1.corrected_text.includes('Büro'))

  const g2 = gradeGermanWriting('Ich habe gestern nach Hause gegangen.')
  assert.ok(g2.errors.some((e) => e.tag === 'AUX_HABEN_SEIN'))
  assert.ok(g2.corrected_text.includes('Ich bin gestern'))
})

test('computeBandPlacement applies 70% pass rule sequentially across bands', () => {
  const placed = computeBandPlacement([
    { band: 'A2', ok: true },
    { band: 'A2', ok: true },
    { band: 'A2', ok: true },
    { band: 'B1.1', ok: true },
    { band: 'B1.1', ok: false },
    { band: 'B1.1', ok: false },
  ])
  assert.equal(placed.level_band, 'B1.1')
  assert.equal(placed.by_band['A2'].correct, 3)
  assert.equal(placed.by_band['B1.1'].correct, 1)
})

test('scheduleNextDue increases interval on Good and resets on Again', () => {
  const now = new Date('2026-12-17T12:00:00.000Z')
  const good = scheduleNextDue({ stability: 1, difficulty: 5, reps: 0, lapses: 0 }, 3, now)
  assert.equal(good.reps, 1)
  assert.equal(good.lapses, 0)
  assert.ok(new Date(good.due).getTime() > now.getTime() + 2 * 86_400_000)

  const again = scheduleNextDue({ stability: 5, difficulty: 5, reps: 3, lapses: 0 }, 1, now)
  assert.equal(again.lapses, 1)
  assert.ok(again.stability < 5)
})
