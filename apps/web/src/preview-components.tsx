import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

import type { ConfiguratorSnapshot, RcAxisObservation } from '@arduconfig/ardupilot-core'

import { readRoundedParameter } from './selectors/parameter-read'

// The 3D craft preview pulls in three.js (~148 KB gzip). Lazy-load it so three.js
// is kept out of the first-paint bundle and only fetched when a preview first
// mounts (post-connect Setup / Receiver). The local wrapper keeps every call site
// (`<FlightDeckPreview .../>`) unchanged and provides the Suspense boundary plus a
// class-matched placeholder so the async swap-in does not shift layout.
const LazyFlightDeckPreview = lazy(() =>
  import('./flight-deck-preview').then((module) => ({ default: module.FlightDeckPreview }))
)

function FlightDeckPreview(props: ComponentProps<typeof LazyFlightDeckPreview>): ReactElement {
  return (
    <Suspense
      fallback={
        <div
          className={`flight-deck flight-deck--loading${props.compact ? ' flight-deck--compact' : ''}`}
          aria-hidden="true"
        />
      }
    >
      <LazyFlightDeckPreview {...props} />
    </Suspense>
  )
}

export function AttitudePreview({
  snapshot,
  compact = false,
  showReadouts = true,
  frameClassLabel,
  frameTypeLabel,
  captionLabel,
  showHeadingReference,
  extraActions
}: {
  snapshot: ConfiguratorSnapshot
  compact?: boolean
  showReadouts?: boolean
  frameClassLabel?: string
  frameTypeLabel?: string
  /** Empty string hides the caption's source line entirely. */
  captionLabel?: string
  showHeadingReference?: boolean
  /** Extra buttons beside Set Bench Forward. */
  extraActions?: ReactNode
}) {
  return (
    <FlightDeckPreview
      rollDeg={snapshot.liveVerification.attitudeTelemetry.rollDeg}
      pitchDeg={snapshot.liveVerification.attitudeTelemetry.pitchDeg}
      yawDeg={snapshot.liveVerification.attitudeTelemetry.yawDeg}
      quaternion={snapshot.liveVerification.attitudeTelemetry.quaternion}
      flightMode={snapshot.vehicle?.flightMode}
      verified={snapshot.liveVerification.attitudeTelemetry.verified}
      vehicleType={snapshot.vehicle?.vehicle}
      frameClassLabel={frameClassLabel}
      frameTypeLabel={frameTypeLabel}
      quadFrameClass={readRoundedParameter(snapshot, 'Q_FRAME_CLASS')}
      quadFrameType={readRoundedParameter(snapshot, 'Q_FRAME_TYPE')}
      compact={compact}
      showReadouts={showReadouts}
      captionLabel={captionLabel}
      showHeadingReference={showHeadingReference}
      levelView
      extraActions={extraActions}
      testId={compact ? undefined : 'setup-craft-preview'}
    />
  )
}

// Receiver-tab craft that banks/pitches/yaws with the live RC sticks (like
// ArduPilot's radio-calibration view), so the operator can confirm stick
// direction at a glance. Uses each axis' CALIBRATED deflection and honors the
// channel's RCx_REVERSED so the craft moves the way the flight controller
// actually interprets the stick — not just the raw PWM direction.
export function StickCraftPreview({
  observations,
  snapshot,
  verified,
  vehicleType,
  frameClassLabel,
  frameTypeLabel,
  mini = false
}: {
  observations: readonly RcAxisObservation[]
  snapshot: ConfiguratorSnapshot
  verified: boolean
  vehicleType?: string
  frameClassLabel?: string
  frameTypeLabel?: string
  /** Bare tiny quad (no heading tape / HUD / caption) for a small side box. */
  mini?: boolean
}) {
  // Calibrated, reversal-aware stick deflection (-1 .. +1) for an axis: 0 when
  // centred, +/-1 at the calibrated extremes, sign flipped if the channel is
  // reversed (RCx_REVERSED). Falls back to raw 1500+/-500 if uncalibrated.
  const axisNorm = (axisId: string): number => {
    const obs = observations.find((axis) => axis.axisId === axisId)
    if (!obs || obs.pwm === undefined || !Number.isFinite(obs.pwm)) {
      return 0
    }
    // Deflection measured from the calibrated TRIM (centre), not the min/max
    // midpoint — otherwise an off-centre trim makes a centred stick read
    // non-zero, which (for yaw) makes the heading drift/spin at rest. 0 at
    // trim, +/-1 at the calibrated extremes; falls back to 1500us +/-500.
    const { pwm, calibratedTrim, calibratedMin, calibratedMax } = obs
    let value: number
    if (
      calibratedTrim !== undefined &&
      calibratedMin !== undefined &&
      calibratedMax !== undefined &&
      calibratedMax > calibratedMin &&
      calibratedTrim > calibratedMin &&
      calibratedTrim < calibratedMax
    ) {
      value = pwm >= calibratedTrim
        ? (pwm - calibratedTrim) / (calibratedMax - calibratedTrim)
        : (pwm - calibratedTrim) / (calibratedTrim - calibratedMin)
    } else {
      value = (pwm - 1500) / 500
    }
    const reversed = readRoundedParameter(snapshot, `RC${obs.channelNumber}_REVERSED`) === 1
    const oriented = reversed ? -value : value
    // No per-axis flip — the deflection follows ArduPilot's norm_input()
    // convention for every axis. An earlier build inverted pitch here (and in
    // evaluateRcDirection), but a fresh on-FC re-verification (2026-07-12) showed
    // the inversion was wrong: with RC2_REVERSED=0 a pulled-back stick pitches
    // nose-DOWN, and the preview must show that. Both were un-inverted together.
    return Math.max(-1, Math.min(1, oriented))
  }
  const rollNorm = axisNorm('roll')
  const pitchNorm = axisNorm('pitch')
  const yawNorm = axisNorm('yaw')

  // Throttle drives a vertical LIFT (0 = resting/low, 1 = full up), reversal-aware.
  // Throttle rests at an END of travel, so it's measured across the full min..max
  // span rather than from trim like the centred axes.
  const throttleLift = ((): number => {
    const obs = observations.find((axis) => axis.axisId === 'throttle')
    if (!obs || obs.pwm === undefined || !Number.isFinite(obs.pwm)) {
      return 0
    }
    const lo = obs.calibratedMin ?? 1000
    const hi = obs.calibratedMax ?? 2000
    if (hi <= lo) {
      return 0
    }
    const level = Math.max(0, Math.min(1, (obs.pwm - lo) / (hi - lo)))
    const reversed = readRoundedParameter(snapshot, `RC${obs.channelNumber}_REVERSED`) === 1
    return reversed ? 1 - level : level
  })()

  // Rover/Boat: steering stick (roll axis) turns the vehicle, not tilts it.
  // Pitch does nothing, throttle doesn't lift. Sub/Plane/Copter: angle-mode —
  // roll/pitch lean, yaw is a heading rate, throttle lifts.
  const isGroundVehicle = (vehicleType ?? '').toLowerCase().includes('rover')

  // Yaw is a heading rate for all vehicles. For ground vehicles the roll
  // (steering) stick also drives heading instead of a body-axis lean.
  const yawNormRef = useRef(yawNorm)
  yawNormRef.current = yawNorm
  const steerNormRef = useRef(rollNorm)
  steerNormRef.current = rollNorm
  const [yawHeading, setYawHeading] = useState(0)
  useEffect(() => {
    const TICK_MS = 50
    const DEG_PER_SEC = 120
    const id = setInterval(() => {
      const yaw = yawNormRef.current
      const steer = isGroundVehicle ? steerNormRef.current : 0
      const combined = Math.abs(yaw) > Math.abs(steer) ? yaw : steer
      if (Math.abs(combined) <= 0.04) return // deadband: centred stick holds heading
      setYawHeading((heading) => (heading + combined * DEG_PER_SEC * (TICK_MS / 1000) + 360) % 360)
    }, TICK_MS)
    return () => clearInterval(id)
  }, [isGroundVehicle])

  return (
    // display:contents wrapper exposes the live attitude for tests without
    // affecting layout (e.g. asserting a centred yaw holds heading).
    //
    // rollNorm/pitchNorm follow ArduPilot's norm_input() convention for roll
    // (verified against rc_input_to_roll_pitch_rad + its unit test in
    // AP_Math). Pitch is inverted inside axisNorm() — hands-on hardware
    // testing showed this preview and the Endpoints verdict both read
    // pitch backwards despite the source-level convention checking out end
    // to end, so the empirical result wins (see axisNorm's comment).
    <div
      style={{ display: 'contents' }}
      data-testid="receiver-stick-attitude"
      data-yaw-heading={Math.round(yawHeading)}
      data-roll-deg={Math.round(isGroundVehicle ? 0 : rollNorm * 35)}
      data-pitch-deg={Math.round(isGroundVehicle ? 0 : pitchNorm * 35)}
    >
      <FlightDeckPreview
        rollDeg={isGroundVehicle ? 0 : rollNorm * 35}
        pitchDeg={isGroundVehicle ? 0 : pitchNorm * 35}
        yawDeg={yawHeading}
        captionLabel={verified ? '' : 'Waiting on live RC input'}
        flightMode="Stick preview"
        verified={verified}
        vehicleType={vehicleType}
        frameClassLabel={frameClassLabel}
        frameTypeLabel={frameTypeLabel}
        quadFrameClass={readRoundedParameter(snapshot, 'Q_FRAME_CLASS')}
        quadFrameType={readRoundedParameter(snapshot, 'Q_FRAME_TYPE')}
        compact
        showReadouts={false}
        mini={mini}
        liftNorm={isGroundVehicle ? 0.5 : throttleLift}
        testId="receiver-stick-craft"
      />
    </div>
  )
}
