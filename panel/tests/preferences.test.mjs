import test from 'node:test'
import assert from 'node:assert/strict'
import { uiScale, accentColor, palette, signalColor } from '../src/preferences.ts'

test('accepts the scale slider range and falls back for damaged storage', () => {
  for (const n of [75,90,105,115]) assert.equal(uiScale(String(n)),n)
  for (const bad of [null,'','oops','1000','0','83']) assert.equal(uiScale(bad),85)
})

test('uses green for missing or malformed preferences and preserves valid RGB colors', () => {
  for (const value of [null, '', 'red', '#abcdef00', 'var(--signal)', '#xyzxyz']) {
    assert.equal(accentColor(value), palette.Green)
  }
  assert.equal(accentColor('#A1CD00'), '#a1cd00')
})

test('keeps presets unchanged and lifts dark colors for readability', () => {
  for (const value of Object.values(palette)) assert.equal(signalColor(value), value)
  assert.notEqual(signalColor('#000000'), '#000000')
})
