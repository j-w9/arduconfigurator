// 3D picture of the flight controller as it is mounted, from AHRS_ORIENTATION.
//
// A sample quad frame stays fixed (body, arms, props, the camera at the nose)
// and the board sits on it, posed by the orientation. The board is a solid
// slab: the component side carries the forward arrow, the underside carries
// the same arrow in outline, and the front edge is green, so the nose stays
// findable after any flip. A line under the picture says where the arrow
// points and which way the components face.
//
// Axis mapping (body -> CSS): yaw about the board's normal = rotateZ; roll about
// the forward axis = rotateY; pitch about the right axis = rotateX, negated
// (CSS tips the top edge away from the camera; ArduPilot's positive pitch is
// nose up). Composed roll -> pitch -> yaw, written outermost-first in CSS.
// Checked against AP_Math rotate() for every orientation (the view-model test).

import {
  describeBoardOrientation,
  rotateBoardOrientation,
  type BoardOrientationVisual,
  type BoardRotationAxis
} from '../view-models/board-orientation-visual'
import { FlightControllerBottom, FlightControllerTop } from './FlightControllerArt'

export interface BoardOrientationRotateControls {
  /** The AHRS_ORIENTATION value shown. */
  value: number
  options: ReadonlyArray<{ value: number; label: string }>
  /** Stage the value the board was turned to. */
  onChange: (value: number) => void
  disabled?: boolean
}

export type OrientationVehicleType = 'copter' | 'plane' | 'rover' | 'sub'

export interface BoardOrientationDiagramProps {
  visual: BoardOrientationVisual
  testId?: string
  /** When given, arrows on the picture turn the board and pick the matching setting. */
  rotate?: BoardOrientationRotateControls
  /** Which silhouette to draw behind the board. Defaults to 'copter'. */
  vehicleType?: OrientationVehicleType
}

// The arrows on the picture: roll and pitch turn the board 90°, yaw 45°
// (ArduPilot has the 45° yaw mounts). Left-hand buttons turn one way,
// right-hand the other.
const TURNS: Array<{ id: string; axis: BoardRotationAxis; degrees: number; text: string; title: string }> = [
  { id: 'yaw-left', axis: 'yaw', degrees: -45, text: '↺ Yaw 45°', title: 'Turn the board 45°, nose to the left' },
  { id: 'yaw-right', axis: 'yaw', degrees: 45, text: 'Yaw 45° ↻', title: 'Turn the board 45°, nose to the right' },
  { id: 'roll-left', axis: 'roll', degrees: -90, text: '↺ Roll', title: 'Roll the board 90°, left side down' },
  { id: 'roll-right', axis: 'roll', degrees: 90, text: 'Roll ↻', title: 'Roll the board 90°, right side down' },
  { id: 'pitch-down', axis: 'pitch', degrees: -90, text: '▼ Nose', title: 'Pitch the board 90°, nose down' },
  { id: 'pitch-up', axis: 'pitch', degrees: 90, text: 'Nose ▲', title: 'Pitch the board 90°, nose up' }
]

function RotateArrows({ rotate }: { rotate: BoardOrientationRotateControls }) {
  return (
    <>
      {TURNS.map((turn) => {
        const target = rotateBoardOrientation(rotate.value, turn.axis, turn.degrees, rotate.options)
        const unavailable = target === undefined
        return (
          <button
            key={turn.id}
            type="button"
            className={`board-orientation-diagram__turn board-orientation-diagram__turn--${turn.id}`}
            data-testid={`board-orientation-turn-${turn.id}`}
            title={unavailable ? 'ArduPilot has no setting for that mount. Pick one from the list.' : turn.title}
            aria-label={turn.title}
            disabled={rotate.disabled || unavailable}
            onClick={() => {
              if (target !== undefined) rotate.onChange(target)
            }}
          >
            {turn.text}
          </button>
        )
      })}
    </>
  )
}

function QuadFrame() {
  // Drawn in a 200x200 box, nose at the top. Arms on the diagonals.
  const props = [
    { cx: 46, cy: 46, front: true },
    { cx: 154, cy: 46, front: true },
    { cx: 46, cy: 154, front: false },
    { cx: 154, cy: 154, front: false }
  ]
  return (
    <svg className="board-orientation-diagram__frame" viewBox="0 0 200 200" aria-hidden="true">
      {props.map((prop) => (
        <line key={`arm-${prop.cx}-${prop.cy}`} className="board-orientation-diagram__frame-arm" x1="100" y1="100" x2={prop.cx} y2={prop.cy} />
      ))}
      <rect className="board-orientation-diagram__frame-body" x="70" y="62" width="60" height="76" rx="8" />
      {/* The FPV camera sits at the nose. */}
      <rect className="board-orientation-diagram__frame-camera" x="88" y="50" width="24" height="14" rx="3" />
      {props.map((prop) => (
        <g key={`prop-${prop.cx}-${prop.cy}`}>
          <circle
            className={`board-orientation-diagram__frame-prop${prop.front ? ' board-orientation-diagram__frame-prop--front' : ''}`}
            cx={prop.cx}
            cy={prop.cy}
            r="30"
          />
          <circle className="board-orientation-diagram__frame-motor" cx={prop.cx} cy={prop.cy} r="7" />
        </g>
      ))}
      <path className="board-orientation-diagram__frame-nose" d="M100 14 L110 30 L90 30 Z" />
      <text className="board-orientation-diagram__frame-label" x="100" y="8" textAnchor="middle">
        FRONT
      </text>
    </svg>
  )
}

function PlaneFrame() {
  return (
    <svg className="board-orientation-diagram__frame" viewBox="0 0 200 200" aria-hidden="true">
      {/* Fuselage — tapered from nose to tail */}
      <path className="board-orientation-diagram__frame-body"
        d="M92 28 Q88 40 88 60 L88 155 Q88 168 94 170 L106 170 Q112 168 112 155 L112 60 Q112 40 108 28 Z" />
      {/* Main wing — swept leading edge, tapered tips */}
      <path className="board-orientation-diagram__frame-arm"
        d="M88 78 L18 88 Q14 88 14 92 L18 96 L88 92 Z" style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.25))' }} />
      <path className="board-orientation-diagram__frame-arm"
        d="M112 78 L182 88 Q186 88 186 92 L182 96 L112 92 Z" style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.25))' }} />
      {/* Ailerons — trailing-edge control surfaces */}
      <rect className="board-orientation-diagram__frame-prop" x="18" y="93" width="38" height="5" rx="1" opacity="0.5" />
      <rect className="board-orientation-diagram__frame-prop" x="144" y="93" width="38" height="5" rx="1" opacity="0.5" />
      {/* Horizontal tail — swept with elevator surfaces */}
      <path className="board-orientation-diagram__frame-arm"
        d="M94 152 L48 158 Q44 158 44 162 L48 166 L94 160 Z" style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.25))' }} />
      <path className="board-orientation-diagram__frame-arm"
        d="M106 152 L152 158 Q156 158 156 162 L152 166 L106 160 Z" style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.25))' }} />
      {/* Vertical tail / rudder */}
      <path className="board-orientation-diagram__frame-camera"
        d="M97 142 L97 170 L103 170 L103 142 L107 165 L107 170 Q107 172 103 172 L97 172 Q93 172 93 170 L93 165 Z" />
      {/* Canopy */}
      <ellipse className="board-orientation-diagram__frame-camera" cx="100" cy="58" rx="8" ry="14" opacity="0.6" />
      {/* Propeller disc */}
      <ellipse className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="100" cy="24" rx="24" ry="6" />
      <circle className="board-orientation-diagram__frame-motor" cx="100" cy="24" r="5" />
      {/* Spinner / nose cone */}
      <path className="board-orientation-diagram__frame-nose" d="M100 10 L107 22 L93 22 Z" />
      <text className="board-orientation-diagram__frame-label" x="100" y="4" textAnchor="middle">
        FRONT
      </text>
    </svg>
  )
}

function RoverFrame() {
  return (
    <svg className="board-orientation-diagram__frame" viewBox="0 0 200 200" aria-hidden="true">
      {/* Chassis — tapered front, wider rear */}
      <path className="board-orientation-diagram__frame-body"
        d="M64 52 Q60 52 58 56 L54 150 Q54 158 60 160 L140 160 Q146 158 146 150 L142 56 Q140 52 136 52 Z" />
      {/* Roof rack / electronics tray */}
      <rect className="board-orientation-diagram__frame-camera" x="68" y="62" width="64" height="50" rx="4" opacity="0.5" />
      {/* Front bumper / skid plate */}
      <path className="board-orientation-diagram__frame-arm"
        d="M70 48 L130 48 Q134 48 136 52 L64 52 Q66 48 70 48 Z"
        style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.35))' }} />
      {/* Front axle */}
      <line className="board-orientation-diagram__frame-arm" x1="40" y1="72" x2="160" y2="72" strokeWidth="3" />
      {/* Rear axle */}
      <line className="board-orientation-diagram__frame-arm" x1="40" y1="142" x2="160" y2="142" strokeWidth="3" />
      {/* Front-left wheel — rounded tire */}
      <rect className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        x="30" y="56" width="18" height="32" rx="6" />
      <line className="board-orientation-diagram__frame-motor" x1="39" y1="60" x2="39" y2="84" strokeWidth="1.5" opacity="0.5" />
      {/* Front-right wheel */}
      <rect className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        x="152" y="56" width="18" height="32" rx="6" />
      <line className="board-orientation-diagram__frame-motor" x1="161" y1="60" x2="161" y2="84" strokeWidth="1.5" opacity="0.5" />
      {/* Rear-left wheel — wider rear tires */}
      <rect className="board-orientation-diagram__frame-prop"
        x="28" y="126" width="20" height="34" rx="7" />
      <line className="board-orientation-diagram__frame-motor" x1="38" y1="130" x2="38" y2="156" strokeWidth="1.5" opacity="0.5" />
      {/* Rear-right wheel */}
      <rect className="board-orientation-diagram__frame-prop"
        x="152" y="126" width="20" height="34" rx="7" />
      <line className="board-orientation-diagram__frame-motor" x1="162" y1="130" x2="162" y2="156" strokeWidth="1.5" opacity="0.5" />
      {/* GPS mast */}
      <line className="board-orientation-diagram__frame-arm" x1="100" y1="62" x2="100" y2="40" strokeWidth="2" />
      <circle className="board-orientation-diagram__frame-motor" cx="100" cy="38" r="5" />
      {/* Headlights */}
      <circle className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="74" cy="50" r="4" />
      <circle className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="126" cy="50" r="4" />
      <path className="board-orientation-diagram__frame-nose" d="M100 28 L108 42 L92 42 Z" />
      <text className="board-orientation-diagram__frame-label" x="100" y="22" textAnchor="middle">
        FRONT
      </text>
    </svg>
  )
}

function SubFrame() {
  return (
    <svg className="board-orientation-diagram__frame" viewBox="0 0 200 200" aria-hidden="true">
      {/* Pressure hull — central cylinder (top-down oval) */}
      <ellipse className="board-orientation-diagram__frame-body" cx="100" cy="100" rx="28" ry="60" />
      {/* Buoyancy block on top */}
      <rect className="board-orientation-diagram__frame-camera" x="60" y="34" width="80" height="22" rx="8" opacity="0.4" />
      {/* Frame rails — left and right */}
      <rect className="board-orientation-diagram__frame-arm" x="56" y="52" width="6" height="96" rx="2"
        style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.35))' }} />
      <rect className="board-orientation-diagram__frame-arm" x="138" y="52" width="6" height="96" rx="2"
        style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.35))' }} />
      {/* Frame cross-members */}
      <rect className="board-orientation-diagram__frame-arm" x="56" y="58" width="88" height="4" rx="1"
        style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.25))' }} />
      <rect className="board-orientation-diagram__frame-arm" x="56" y="138" width="88" height="4" rx="1"
        style={{ fill: 'var(--board-frame-arm, rgba(128,128,128,.25))' }} />
      {/* Forward-left vectored thruster */}
      <ellipse className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="40" cy="68" rx="14" ry="10" transform="rotate(-30 40 68)" />
      <circle className="board-orientation-diagram__frame-motor" cx="40" cy="68" r="4" />
      {/* Forward-right vectored thruster */}
      <ellipse className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="160" cy="68" rx="14" ry="10" transform="rotate(30 160 68)" />
      <circle className="board-orientation-diagram__frame-motor" cx="160" cy="68" r="4" />
      {/* Rear-left thruster */}
      <ellipse className="board-orientation-diagram__frame-prop"
        cx="38" cy="142" rx="14" ry="10" transform="rotate(15 38 142)" />
      <circle className="board-orientation-diagram__frame-motor" cx="38" cy="142" r="4" />
      {/* Rear-right thruster */}
      <ellipse className="board-orientation-diagram__frame-prop"
        cx="162" cy="142" rx="14" ry="10" transform="rotate(-15 162 142)" />
      <circle className="board-orientation-diagram__frame-motor" cx="162" cy="142" r="4" />
      {/* Vertical thrusters (top-down: circles) */}
      <circle className="board-orientation-diagram__frame-prop" cx="80" cy="90" r="10" opacity="0.4" />
      <circle className="board-orientation-diagram__frame-motor" cx="80" cy="90" r="3" />
      <circle className="board-orientation-diagram__frame-prop" cx="120" cy="90" r="10" opacity="0.4" />
      <circle className="board-orientation-diagram__frame-motor" cx="120" cy="90" r="3" />
      {/* Front camera dome */}
      <circle className="board-orientation-diagram__frame-camera" cx="100" cy="42" r="8" />
      {/* Front lights */}
      <circle className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="82" cy="44" r="3" />
      <circle className="board-orientation-diagram__frame-prop board-orientation-diagram__frame-prop--front"
        cx="118" cy="44" r="3" />
      <path className="board-orientation-diagram__frame-nose" d="M100 20 L108 34 L92 34 Z" />
      <text className="board-orientation-diagram__frame-label" x="100" y="14" textAnchor="middle">
        FRONT
      </text>
    </svg>
  )
}

function VehicleFrame({ vehicleType }: { vehicleType: OrientationVehicleType }) {
  switch (vehicleType) {
    case 'plane': return <PlaneFrame />
    case 'rover': return <RoverFrame />
    case 'sub': return <SubFrame />
    default: return <QuadFrame />
  }
}

export function BoardOrientationDiagram({ visual, testId, rotate, vehicleType = 'copter' }: BoardOrientationDiagramProps) {
  if (visual.kind === 'custom') {
    return (
      <div className="board-orientation-diagram" data-testid={testId}>
        <div className="board-orientation-diagram__stage">
          <div className="board-orientation-diagram__note" data-testid="board-orientation-note">
            <strong>{visual.label}</strong>
            <p>{visual.note}</p>
          </div>
        </div>
        <div className="board-orientation-diagram__caption">{visual.label}</div>
      </div>
    )
  }

  const boardTransform = `rotateZ(${visual.yaw}deg) rotateX(${-visual.pitch}deg) rotateY(${visual.roll}deg)`
  const readout = describeBoardOrientation(visual)

  return (
    <div className="board-orientation-diagram" data-testid={testId}>
      <div className="board-orientation-diagram__stage board-orientation-diagram__stage--3d">
        {rotate ? <RotateArrows rotate={rotate} /> : null}
        <div className="board-orientation-diagram__scene">
          <VehicleFrame vehicleType={vehicleType} />
          <div
            className="board-orientation-diagram__board3d"
            data-testid="board-orientation-3d"
            style={{ transform: boardTransform }}
            role="img"
            aria-label={`Board mounted: ${visual.label}. Arrow points ${readout.arrow}, components face ${readout.componentSide}.`}
          >
            {/* Component side. */}
            <div className="board-orientation-diagram__face board-orientation-diagram__face--top">
              <FlightControllerTop />
            </div>
            {/* Underside: tinted, named, and still showing which way is forward. */}
            <div className="board-orientation-diagram__face board-orientation-diagram__face--bottom" aria-hidden="true">
              <FlightControllerBottom />
            </div>
            <div className="board-orientation-diagram__edge board-orientation-diagram__edge--front" aria-hidden="true" />
            <div className="board-orientation-diagram__edge board-orientation-diagram__edge--back" aria-hidden="true" />
            <div className="board-orientation-diagram__edge board-orientation-diagram__edge--left" aria-hidden="true" />
            <div className="board-orientation-diagram__edge board-orientation-diagram__edge--right" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div className="board-orientation-diagram__caption">{visual.label}</div>
      <div className="board-orientation-diagram__readout" data-testid="board-orientation-readout">
        Arrow points <strong>{readout.arrow}</strong> · components face <strong>{readout.componentSide}</strong>
      </div>
    </div>
  )
}
