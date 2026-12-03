import assert from 'node:assert/strict'
import test from 'node:test'

import {
  arduroverMockParameters,
  ardusubMockParameters
} from '../packages/protocol-mavlink/dist/mock-scenario.js'

// FLTMODE_CH / FLTMODE1-6 are shared by Copter AND Sub (ArduSub/Parameters.cpp).
// Rover uses MODE_CH / MODE1-6 instead, so these must not appear in its mock.
const COPTER_SUB_MODE_PARAMS = [
  'FLTMODE_CH',
  'FLTMODE1',
  'FLTMODE2',
  'FLTMODE3',
  'FLTMODE4',
  'FLTMODE5',
  'FLTMODE6'
]

test('demo-rover mock does not leak Copter/Sub mode params', () => {
  for (const key of COPTER_SUB_MODE_PARAMS) {
    assert.equal(key in arduroverMockParameters, false, `${key} must not be in the Rover mock`)
  }
  assert.equal(arduroverMockParameters.MODE_CH, 8)
  assert.equal(arduroverMockParameters.MODE1, 0)
  assert.ok('COMPASS_USE' in arduroverMockParameters, 'neutral base param retained')
})

test('demo-sub mock has its own mode params and no Rover-only ones', () => {
  assert.ok('FLTMODE_CH' in ardusubMockParameters, 'Sub uses FLTMODE_CH')
  assert.equal('MODE_CH' in ardusubMockParameters, false, 'MODE_CH is Rover-only')
  assert.equal(ardusubMockParameters.FRAME_CONFIG, 1)
  assert.ok('COMPASS_USE' in ardusubMockParameters, 'neutral base param retained')
})
