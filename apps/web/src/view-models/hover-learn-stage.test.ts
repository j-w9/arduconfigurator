import { describe, expect, it } from 'vitest'
import type { ConfiguratorSnapshot } from '@arduconfig/ardupilot-core'

import {
  ACC_ZBIAS_LEARN_INHIBIT_ACRO,
  ACC_ZBIAS_LEARN_SAVE,
  ACC_ZBIAS_LEARN_USE,
  MOT_THST_HOVER_DEFAULT,
  deriveHoverLearnState,
  zbiasLearnValue
} from './hover-learn-stage'

function snapshot(
  values: Record<string, number>,
  vehicle?: { armed: boolean; flightMode: string }
): ConfiguratorSnapshot {
  return {
    parameters: Object.entries(values).map(([id, value]) => ({ id, value })),
    vehicle
  } as unknown as ConfiguratorSnapshot
}

/** A fork board that supports the sequence but has flown nothing. */
const FRESH = { ACC_ZBIAS_LEARN: 0, MOT_HOVER_LEARN: 2, MOT_THST_HOVER: MOT_THST_HOVER_DEFAULT }

describe('deriveHoverLearnState', () => {
  it('reads a learned hover throttle as flight 1 done', () => {
    expect(deriveHoverLearnState(snapshot({ ...FRESH, MOT_THST_HOVER: 0.42 })).stage).toBe(
      'flight-1-review'
    )
  })

  // SAVE (1) and USE (2) are independent bits, not a progression: 3 is the
  // learning flight (learn AND apply), 2 is finished (apply, stop learning).
  it('arming the Z-bias moves it to flight 2, whether or not the correction is applied', () => {
    for (const armed of [1, 3]) {
      expect(
        deriveHoverLearnState(snapshot({ ...FRESH, MOT_THST_HOVER: 0.42, ACC_ZBIAS_LEARN: armed })).stage,
        `ACC_ZBIAS_LEARN=${armed}`
      ).toBe('flight-2')
    }
  })

  it('is only complete when it is applying and no longer learning', () => {
    const at = (zbias: number): string =>
      deriveHoverLearnState(
        snapshot({ ...FRESH, MOT_THST_HOVER: 0.42, ACC_ZBIAS_LEARN: zbias, INS_ACC_VRFB_Z: 0.08 })
      ).stage

    // 3 = still learning, so a learned bias is a flight to review, not a finish.
    expect(at(3)).toBe('flight-2-review')
    // 2 = applying, learning off. Done.
    expect(at(2)).toBe('complete')
  })

  it('a learned bias asks whether flight 2 was any good', () => {
    expect(
      deriveHoverLearnState(
        snapshot({ ...FRESH, MOT_THST_HOVER: 0.42, ACC_ZBIAS_LEARN: 1, INS_ACC_VRFB_Z: 0.08 })
      ).stage
    ).toBe('flight-2-review')
  })

  // The card no longer rewrites MOT_THST_HOVER to its default, so a vehicle
  // whose bias was cleared lands on flight 2 holding its measured number.
  it('bit 3 alone (INHIBIT_ACRO) does not count as zbias learning armed', () => {
    const state = deriveHoverLearnState(
      snapshot({ ...FRESH, MOT_THST_HOVER: 0.42, ACC_ZBIAS_LEARN: ACC_ZBIAS_LEARN_INHIBIT_ACRO })
    )
    expect(state.stage).toBe('flight-1-review')
  })

  it('bit 3 with SAVE arms zbias learning and advances to flight 2', () => {
    const state = deriveHoverLearnState(
      snapshot({
        ...FRESH,
        MOT_THST_HOVER: 0.42,
        ACC_ZBIAS_LEARN: ACC_ZBIAS_LEARN_INHIBIT_ACRO | ACC_ZBIAS_LEARN_SAVE | ACC_ZBIAS_LEARN_USE
      })
    )
    expect(state.stage).toBe('flight-2')
  })

  it('a cleared Z-bias returns to the flight 1 review, keeping the measured hover throttle', () => {
    const state = deriveHoverLearnState(
      snapshot({ ...FRESH, MOT_THST_HOVER: 0.118, ACC_ZBIAS_LEARN: 0 })
    )
    expect(state.stage).toBe('flight-1-review')
    expect(state.hoverThrottle).toBe(0.118)
  })

  it('reads an untouched hover throttle as flight 1 still to fly', () => {
    expect(deriveHoverLearnState(snapshot(FRESH)).stage).toBe('flight-1')
  })

  // The old behaviour sent the operator up for a flight on the strength of a
  // parameter it had never seen: an absent MOT_THST_HOVER equals the default
  // under `=== undefined ? ... : value !== default` arithmetic.
  it('does not claim flight 1 is unflown when MOT_THST_HOVER was never reported', () => {
    const state = deriveHoverLearnState(snapshot({ ACC_ZBIAS_LEARN: 0, MOT_HOVER_LEARN: 2 }))
    expect(state.stage).toBe('unknown')
    expect(state.hoverThrottle).toBeUndefined()
  })

  it('still reports flight 2 for a vehicle past flight 1 with no hover throttle reported', () => {
    expect(deriveHoverLearnState(snapshot({ ACC_ZBIAS_LEARN: 1 })).stage).toBe('flight-2')
  })

  it('flags a mode that can learn no hover throttle, but only in the air', () => {
    const flying = (mode: string): string | undefined =>
      deriveHoverLearnState(snapshot(FRESH, { armed: true, flightMode: mode })).blindMode

    expect(flying('Stabilize')).toBe('Stabilize')
    expect(flying('Acro')).toBe('Acro')
    expect(flying('Drift')).toBe('Drift')
    expect(flying('AltHold')).toBeUndefined()
    expect(flying('Loiter')).toBeUndefined()

    // Disarmed, the selected mode says nothing — every bench copter sits in
    // whatever the switch happens to select.
    expect(
      deriveHoverLearnState(snapshot(FRESH, { armed: false, flightMode: 'Stabilize' })).blindMode
    ).toBeUndefined()
    expect(deriveHoverLearnState(snapshot(FRESH)).blindMode).toBeUndefined()
  })

  it('hides itself on firmware without the fork Z-bias parameter', () => {
    expect(deriveHoverLearnState(snapshot({ MOT_THST_HOVER: 0.42 })).supported).toBe(false)
  })

  // VALT_POS_EXPO sits inside `#if MODE_VALT_ENABLED`, so reporting it at all
  // is the detection. Naming VALT to an operator whose firmware has no such
  // mode sends them looking for a switch position that does not exist.
  it('only claims VALT when the firmware reports a VALT parameter', () => {
    expect(deriveHoverLearnState(snapshot(FRESH)).valtSupported).toBe(false)
    expect(deriveHoverLearnState(snapshot({ ...FRESH, VALT_POS_EXPO: 0 })).valtSupported).toBe(true)
  })
})

describe('zbiasLearnValue', () => {
  const learnAndUse = ACC_ZBIAS_LEARN_SAVE | ACC_ZBIAS_LEARN_USE

  it('sets the sequence bits on a vehicle with none of the others', () => {
    expect(zbiasLearnValue(0, learnAndUse)).toBe('3')
    expect(zbiasLearnValue(undefined, ACC_ZBIAS_LEARN_USE)).toBe('2')
  })

  it('keeps Disable Ground Learning (bit 2) through every step', () => {
    expect(zbiasLearnValue(4, learnAndUse)).toBe('7')
    expect(zbiasLearnValue(7, ACC_ZBIAS_LEARN_USE)).toBe('6')
    expect(zbiasLearnValue(6, 0)).toBe('4')
  })

  it('keeps Inhibit Acro Learning (bit 3) through every step', () => {
    expect(zbiasLearnValue(ACC_ZBIAS_LEARN_INHIBIT_ACRO, learnAndUse)).toBe('11')
    expect(zbiasLearnValue(11, ACC_ZBIAS_LEARN_USE)).toBe('10')
    expect(zbiasLearnValue(10, 0)).toBe('8')
  })

  it('keeps both inhibit bits (2+3) together', () => {
    expect(zbiasLearnValue(12, learnAndUse)).toBe('15')
    expect(zbiasLearnValue(15, ACC_ZBIAS_LEARN_USE)).toBe('14')
    expect(zbiasLearnValue(14, 0)).toBe('12')
  })
})
