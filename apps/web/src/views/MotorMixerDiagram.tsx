// Read-only schematic motor map (top-down): arms, spin direction, motor number
// and the mapped OUTx per position. Shares the .motor-mixer-preview styling with
// the interactive reorder preview in MotorReorderDialog, but carries none of the
// guided-pick logic — it's a reference diagram (used on the Motors -> Test tab
// beside the throttle sliders).

import type { MotorPreviewNode } from '../view-models/motor-preview'
import { motorOutwardAngleDeg, motorSpinArcPath } from './motor-spin-arc'

export interface MotorMixerDiagramProps {
  nodes: readonly MotorPreviewNode[]
  geometryMode: string
  /** motorNumber -> output label (e.g. "OUT1"); positions without a label read "UNMAPPED". */
  outputLabelByMotor?: Record<number, string>
  /** 'plane' draws a top-down fixed-wing silhouette instead of the default copter body circle. */
  vehicleShape?: 'copter' | 'plane'
  className?: string
  testId?: string
}

export function PlaneBodySilhouette() {
  return (
    <g className="motor-mixer-preview__plane-body">
      {/* Fuselage */}
      <ellipse cx="130" cy="130" rx="10" ry="42" className="motor-mixer-preview__body" />
      {/* Main wing */}
      <rect x="72" y="120" width="116" height="10" rx="3" className="motor-mixer-preview__body" />
      {/* Horizontal stabilizer */}
      <rect x="98" y="166" width="64" height="7" rx="2" className="motor-mixer-preview__body" />
      {/* Vertical fin */}
      <line x1="130" y1="168" x2="130" y2="178" className="motor-mixer-preview__arm" strokeWidth="3" />
    </g>
  )
}

export function MotorMixerDiagram({ nodes, geometryMode, outputLabelByMotor, vehicleShape, className, testId }: MotorMixerDiagramProps) {
  if (nodes.length === 0) {
    return null
  }
  const isPlane = vehicleShape === 'plane'
  return (
    <div className={`motor-mixer-preview${className ? ` ${className}` : ''}`} data-testid={testId}>
      <svg viewBox="0 0 260 260" role="img" aria-label="Schematic motor map">
        <defs>
          <marker id="spinArrowTest" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <path d="M 0 0 L 8 4 L 0 8 z" className="motor-mixer-preview__spin-head" />
          </marker>
        </defs>
        <rect x="0" y="0" width="260" height="260" rx="18" className="motor-mixer-preview__backdrop" />
        <line x1="130" y1="34" x2="130" y2="58" className="motor-mixer-preview__nose-arrow" />
        <polygon points="130,18 122,36 138,36" className="motor-mixer-preview__nose-arrow" />
        {isPlane ? <PlaneBodySilhouette /> : null}
        {nodes.map((node) => {
          const x = 130 + node.x * 82
          const y = 130 + node.y * 82
          const label = outputLabelByMotor?.[node.motorNumber]
          return (
            <g key={`motor-test-preview:${node.motorNumber}`} className={`motor-mixer-preview__node ${label ? 'is-mapped' : 'is-empty'}`}>
              <line x1="130" y1="130" x2={x} y2={y} className="motor-mixer-preview__arm" />
              <circle cx={x} cy={y} r={node.stack ? 29 : 24} className="motor-mixer-preview__ring" />
              {node.stack ? <circle cx={x} cy={y} r={19} className="motor-mixer-preview__stack" /> : null}
              {node.spin ? (
                <path
                  d={motorSpinArcPath(x, y, (node.stack ? 29 : 24) + 13, node.spin, motorOutwardAngleDeg(node.x, node.y))}
                  className="motor-mixer-preview__spin"
                  markerEnd="url(#spinArrowTest)"
                />
              ) : null}
              <text x={x} y={y + 4} textAnchor="middle" className="motor-mixer-preview__motor-number">
                {node.motorNumber}
              </text>
              <text x={x} y={y + (node.stack ? 38 : 34)} textAnchor="middle" className="motor-mixer-preview__channel-label">
                {label ?? 'UNMAPPED'}
              </text>
            </g>
          )
        })}
        {!isPlane ? (
          <>
            <circle cx="130" cy="130" r="26" className="motor-mixer-preview__body" />
            <text x="130" y="136" textAnchor="middle" className="motor-mixer-preview__center-label">
              {geometryMode.toUpperCase()}
            </text>
          </>
        ) : null}
      </svg>
    </div>
  )
}
