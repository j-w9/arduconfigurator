import type { ReactElement } from 'react'

export interface PidResponseCurveProps {
  p: number
  i: number
  d: number
  ff: number
  /** Label shown above the curve. */
  label: string
  /** Width/height of the SVG viewport. */
  width?: number
  height?: number
}

export function PidResponseCurve({
  p,
  i,
  d,
  ff,
  label,
  width = 320,
  height = 160
}: PidResponseCurveProps): ReactElement {
  const dt = 0.002
  const steps = 1000
  const tMax = steps * dt

  // Normalise gains so the curve shows the CHARACTER of the tune
  // (overshoot, droop, damping speed) not the absolute magnitude.
  // A pure-P tune droops, adding I removes the droop but can ring,
  // D damps ringing, and FF snaps the initial response.
  const scale = Math.max(0.001, Math.abs(p) + Math.abs(i) * 0.5 + Math.abs(ff))
  const np = p / scale
  const ni = i / scale
  const nd = d / scale
  const nff = ff / scale

  let output = 0
  let integral = 0
  let prevError = 0
  let velocity = 0

  const points: Array<{ t: number; y: number }> = []

  for (let n = 0; n < steps; n += 1) {
    const t = n * dt
    const error = 1 - output
    integral += error * dt
    const derivative = n === 0 ? 0 : (error - prevError) / dt
    prevError = error

    // PID output drives acceleration of a second-order plant
    // (mass-spring-damper with natural damping), giving realistic
    // overshoot/ringing from I and visible damping from D.
    const pidOut = nff * 1 + np * error + ni * integral + nd * derivative
    const springForce = pidOut - output
    const damping = 0.35 * velocity
    velocity += (springForce - damping) * dt * 25
    output += velocity * dt * 25

    points.push({ t, y: Math.max(-0.5, Math.min(2, output)) })
  }

  const yMin = Math.min(0, ...points.map((pt) => pt.y))
  const yMax = Math.max(1.1, ...points.map((pt) => pt.y))
  const yRange = yMax - yMin

  const pad = { top: 24, right: 12, bottom: 24, left: 36 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom

  const toX = (t: number) => pad.left + (t / tMax) * plotW
  const toY = (y: number) => pad.top + plotH - ((y - yMin) / yRange) * plotH

  const pathD = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${toX(pt.t).toFixed(1)},${toY(pt.y).toFixed(1)}`)
    .join(' ')

  // Target line at y=1
  const targetY = toY(1)

  return (
    <div className="pid-response-curve" data-testid="pid-response-curve">
      <span className="pid-response-curve__label">{label}</span>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className="pid-response-curve__svg"
        aria-label={label}
      >
        {/* Grid area background */}
        <rect x={pad.left} y={pad.top} width={plotW} height={plotH} className="pid-response-curve__bg" />

        {/* Target reference line */}
        <line
          x1={pad.left}
          y1={targetY}
          x2={pad.left + plotW}
          y2={targetY}
          className="pid-response-curve__target"
        />
        <text x={pad.left - 4} y={targetY} className="pid-response-curve__axis-label" textAnchor="end" dominantBaseline="middle">
          1
        </text>

        {/* Zero line */}
        <text x={pad.left - 4} y={toY(0)} className="pid-response-curve__axis-label" textAnchor="end" dominantBaseline="middle">
          0
        </text>

        {/* Time axis labels */}
        <text x={toX(0)} y={height - 4} className="pid-response-curve__axis-label" textAnchor="middle">
          0s
        </text>
        <text x={toX(tMax)} y={height - 4} className="pid-response-curve__axis-label" textAnchor="middle">
          {tMax.toFixed(0)}s
        </text>

        {/* Step input (dashed) */}
        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(0)}
          y2={targetY}
          className="pid-response-curve__step"
        />

        {/* Response curve */}
        <path d={pathD} className="pid-response-curve__line" />
      </svg>
    </div>
  )
}
