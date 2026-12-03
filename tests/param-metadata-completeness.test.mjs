import assert from 'node:assert/strict'
import test from 'node:test'

import {
  arducopterMetadata,
  arduplaneMetadata,
  arduroverMetadata,
  ardusubMetadata
} from '../packages/param-metadata/dist/index.js'

// When a label constant is undefined (e.g. the source file references a
// variable that was dropped during a merge), enumOptions() returns undefined
// and notes arrays reference undefined.  This surfaces at runtime as
// "ReferenceError: <CONST> is not defined" in the built bundle.
// This test catches that class of bug at build time.

const VEHICLES = [
  { name: 'ArduCopter', metadata: arducopterMetadata },
  { name: 'ArduPlane', metadata: arduplaneMetadata },
  { name: 'ArduRover', metadata: arduroverMetadata },
  { name: 'ArduSub', metadata: ardusubMetadata }
]

for (const { name, metadata } of VEHICLES) {
  const params = metadata.parameters

  test(`${name} params with options have a defined, non-empty options array`, () => {
    const broken = []
    for (const [key, def] of Object.entries(params)) {
      // Skip params that intentionally have no options (options key absent)
      if (!('options' in def)) continue
      if (!Array.isArray(def.options) || def.options.length === 0) {
        broken.push(key)
      }
    }
    assert.deepStrictEqual(
      broken,
      [],
      `${name}: these params declare options but the array is missing or empty — ` +
        'a label constant may be undefined: ' +
        broken.join(', ')
    )
  })

  test(`${name} params with notes have a defined, non-empty notes array`, () => {
    const broken = []
    for (const [key, def] of Object.entries(params)) {
      if (!('notes' in def)) continue
      if (!Array.isArray(def.notes) || def.notes.length === 0) {
        broken.push(key)
      } else if (def.notes.some((n) => typeof n !== 'string' || n.length === 0)) {
        broken.push(key)
      }
    }
    assert.deepStrictEqual(
      broken,
      [],
      `${name}: these params declare notes but the array is missing or has empty entries: ` +
        broken.join(', ')
    )
  })

  test(`${name} every options entry has a label string`, () => {
    const broken = []
    for (const [key, def] of Object.entries(params)) {
      if (!Array.isArray(def.options)) continue
      for (const opt of def.options) {
        if (typeof opt.label !== 'string' || opt.label.length === 0) {
          broken.push(`${key}[value=${opt.value}]`)
        }
      }
    }
    assert.deepStrictEqual(
      broken,
      [],
      `${name}: these option entries have missing or empty labels: ` +
        broken.join(', ')
    )
  })
}
