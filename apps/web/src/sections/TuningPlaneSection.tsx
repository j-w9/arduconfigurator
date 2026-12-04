import { useState, type ReactElement } from 'react'
import type { ConfiguratorSnapshot, ParameterDraftEntry, ParameterState } from '@arduconfig/ardupilot-core'
import {
  TUNING_PLANE_ATTITUDE_PARAM_IDS,
  TUNING_PLANE_NAV_PARAM_IDS,
  TUNING_PLANE_RATE_GROUPS,
  TUNING_PLANE_TECS_LANDING_PARAM_IDS,
  TUNING_PLANE_TECS_PARAM_IDS,
  TUNING_PLANE_TECS_TAKEOFF_PARAM_IDS,
  TUNING_PLANE_VTOL_ANGLE_PARAM_IDS,
  TUNING_PLANE_VTOL_POSITION_PARAM_IDS,
  TUNING_PLANE_VTOL_RATE_GROUPS,
  TUNING_PLANE_TRANSITION_PARAM_IDS,
  TUNING_PLANE_TAILSITTER_PARAM_IDS
} from '../tuning-params'
import { AUTOTUNE_PLANE_PARAM_IDS, AUTOTUNE_QUADPLANE_PARAM_IDS } from '../autotune-params'
import { readParameterValue, readRoundedParameter, selectParameterById } from '../selectors/parameter-read'
import { ScopedBitmaskField, ScopedField } from '../views/ScopedField'
import { TuningView, type TuningTaskCard, type TuningTaskId } from '../views/Tuning'
import { PidResponseCurve } from '../views/PidResponseCurve'

export interface TuningPlaneSectionProps {
  snapshot: ConfiguratorSnapshot
  editedValues: Record<string, string>
  parameterDraftById: ReadonlyMap<string, ParameterDraftEntry>
  setDraft: (paramId: string, value: string) => void
}

function readDraftOrLive(editedValues: Record<string, string>, snapshot: ConfiguratorSnapshot, paramId: string): number {
  const draft = editedValues[paramId]
  if (draft !== undefined) {
    const n = Number(draft)
    if (Number.isFinite(n)) return n
  }
  return readParameterValue(snapshot, paramId) ?? 0
}

export function TuningPlaneSection(props: TuningPlaneSectionProps): ReactElement {
  const { snapshot, editedValues, parameterDraftById, setDraft } = props

  const [activeTab, setActiveTab] = useState<TuningTaskId>('plane-rates')

  const resolve = (paramIds: readonly string[]): ParameterState[] =>
    paramIds
      .map((id) => selectParameterById(snapshot, id))
      .filter((parameter): parameter is ParameterState => parameter !== undefined)

  const resolveGroups = (
    groups: readonly { id: string; label: string; paramIds: readonly string[] }[]
  ): Array<{ id: string; label: string; parameters: ParameterState[] }> =>
    groups
      .map((group) => ({ id: group.id, label: group.label, parameters: resolve(group.paramIds) }))
      .filter((group) => group.parameters.length > 0)

  const rateGroups = resolveGroups(TUNING_PLANE_RATE_GROUPS)
  const attitudeParameters = resolve(TUNING_PLANE_ATTITUDE_PARAM_IDS)
  const tecsParameters = resolve(TUNING_PLANE_TECS_PARAM_IDS)
  const tecsLandingParameters = resolve(TUNING_PLANE_TECS_LANDING_PARAM_IDS)
  const tecsTakeoffParameters = resolve(TUNING_PLANE_TECS_TAKEOFF_PARAM_IDS)
  const navParameters = resolve(TUNING_PLANE_NAV_PARAM_IDS)

  // QuadPlane VTOL groups gated on Q_ENABLE
  const qEnableValue =
    Number(editedValues['Q_ENABLE'] ?? readRoundedParameter(snapshot, 'Q_ENABLE') ?? 0)
  const isQuadPlane = qEnableValue === 1
  const vtolRateGroups = isQuadPlane ? resolveGroups(TUNING_PLANE_VTOL_RATE_GROUPS) : []
  const vtolAngleParameters = isQuadPlane ? resolve(TUNING_PLANE_VTOL_ANGLE_PARAM_IDS) : []
  const vtolPositionParameters = isQuadPlane ? resolve(TUNING_PLANE_VTOL_POSITION_PARAM_IDS) : []
  const transitionParameters = isQuadPlane ? resolve(TUNING_PLANE_TRANSITION_PARAM_IDS) : []

  const tiltEnableValue = Number(editedValues['Q_TILT_ENABLE'] ?? readRoundedParameter(snapshot, 'Q_TILT_ENABLE') ?? 0)
  const isTiltrotor = isQuadPlane && tiltEnableValue === 1
  const tiltrotorCoreParameters = isQuadPlane ? resolve(['Q_TILT_ENABLE', 'Q_TILT_MASK', 'Q_TILT_TYPE']) : []
  const tiltrotorDetailParameters = isTiltrotor
    ? resolve([
        'Q_TILT_MAX',
        'Q_TILT_RATE_UP',
        'Q_TILT_RATE_DN',
        'Q_TILT_YAW_ANGLE',
        'Q_TILT_FIX_ANGLE',
        'Q_TILT_FIX_GAIN',
        'Q_TILT_WING_FLAP'
      ])
    : []

  const tailsitFrameClass = Number(editedValues['Q_FRAME_CLASS'] ?? readRoundedParameter(snapshot, 'Q_FRAME_CLASS') ?? 0)
  const tailsitEnableValue = Number(editedValues['Q_TAILSIT_ENABLE'] ?? readRoundedParameter(snapshot, 'Q_TAILSIT_ENABLE') ?? 0)
  const isTailsitter = isQuadPlane && (tailsitFrameClass === 10 || tailsitEnableValue >= 1)
  const tailsitterParameters = isTailsitter ? resolve(TUNING_PLANE_TAILSITTER_PARAM_IDS) : []

  // Autotune params
  const fixedWingAutotuneParameters = resolve(AUTOTUNE_PLANE_PARAM_IDS)
  const quadplaneAutotuneParameters = isQuadPlane ? resolve(AUTOTUNE_QUADPLANE_PARAM_IDS) : []

  const hasVtol = isQuadPlane && (vtolRateGroups.length > 0 || vtolAngleParameters.length > 0 || transitionParameters.length > 0)

  const renderField = (parameter: ParameterState): ReactElement => {
    const common = {
      key: parameter.id,
      parameter,
      liveValue: parameter.value,
      editedValues,
      onChange: (paramId: string, value: string) => setDraft(paramId, value),
      draftStatusById: parameterDraftById
    }
    if (parameter.definition?.bitmask === true) {
      return <ScopedBitmaskField {...common} />
    }
    return <ScopedField {...common} />
  }

  // PID curve values
  const rv = (id: string) => readDraftOrLive(editedValues, snapshot, id)

  const rollP = rv('RLL_RATE_P')
  const rollI = rv('RLL_RATE_I')
  const rollD = rv('RLL_RATE_D')
  const rollFF = rv('RLL_RATE_FF')

  const pitchP = rv('PTCH_RATE_P')
  const pitchI = rv('PTCH_RATE_I')
  const pitchD = rv('PTCH_RATE_D')
  const pitchFF = rv('PTCH_RATE_FF')

  const rateControlCount = rateGroups.reduce((total, group) => total + group.parameters.length, 0) + attitudeParameters.length

  const taskCards: TuningTaskCard[] = [
    {
      id: 'plane-rates',
      label: 'Rate PIDs',
      value: `${rateControlCount}`,
      detail: 'Roll/pitch rate PIDs + attitude limits',
      tone: 'neutral'
    },
    {
      id: 'plane-tecs',
      label: 'TECS',
      value: `${tecsParameters.length + tecsLandingParameters.length + tecsTakeoffParameters.length}`,
      detail: 'Speed/height energy controller',
      tone: 'neutral'
    },
    {
      id: 'plane-nav',
      label: 'Navigation',
      value: `${navParameters.length}`,
      detail: 'L1 path tracking',
      tone: 'neutral'
    },
    ...(hasVtol
      ? [
          {
            id: 'plane-vtol' as const,
            label: 'VTOL',
            value: `Q_ENABLE`,
            detail: 'QuadPlane hover, transition, tiltrotor',
            tone: 'neutral' as const
          }
        ]
      : []),
    {
      id: 'plane-autotune',
      label: 'Autotune',
      value: `${fixedWingAutotuneParameters.length + quadplaneAutotuneParameters.length}`,
      detail: isQuadPlane ? 'Fixed-wing + VTOL autotune' : 'Fixed-wing autotune',
      tone: 'neutral'
    }
  ]

  const activeTask = taskCards.find((task) => task.id === activeTab) ?? taskCards[0]

  return (
    <TuningView
      taskCards={taskCards}
      activeTaskId={activeTab}
      activeTask={activeTask}
      onSelectTask={setActiveTab}
      taskBodySlot={
        <>
          {activeTab === 'plane-rates' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-plane-rates-panel">
              {rateGroups.map((group) => (
                <section key={`plane-rate:${group.id}`} className="bf-gui-box" data-testid={`tuning-plane-rate-${group.id}`}>
                  <div className="bf-gui-box__titlebar">
                    <strong>{group.label}</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Rate PID. FF drives surfaces from demand; P/I/D correct error.
                    </p>
                    <div className="rover-tuning-pid-layout">
                      <div className="tuning-control-grid tuning-control-grid--compact">
                        {group.parameters.map(renderField)}
                      </div>
                      <PidResponseCurve
                        p={group.id === 'roll' ? rollP : pitchP}
                        i={group.id === 'roll' ? rollI : pitchI}
                        d={group.id === 'roll' ? rollD : pitchD}
                        ff={group.id === 'roll' ? rollFF : pitchFF}
                        label={`${group.label} step response`}
                      />
                    </div>
                  </div>
                </section>
              ))}

              {attitudeParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-attitude-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>Attitude controller limits</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Roll/pitch time constants and angle limits.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {attitudeParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'plane-tecs' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-plane-tecs-panel">
              {tecsParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-tecs-cruise">
                  <div className="bf-gui-box__titlebar">
                    <strong>TECS cruise (speed / height)</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      TECS trades throttle and pitch to hold airspeed + altitude. Set climb/sink rates to what the airframe sustains.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {tecsParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {tecsLandingParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-tecs-landing">
                  <div className="bf-gui-box__titlebar">
                    <strong>TECS landing</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Landing-only TECS overrides. -1 or 0 = inherit the cruise value. Test at altitude first.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {tecsLandingParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {tecsTakeoffParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-tecs-takeoff">
                  <div className="bf-gui-box__titlebar">
                    <strong>TECS takeoff</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Takeoff-only TECS integrator. Tune the initial climb without affecting cruise.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {tecsTakeoffParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'plane-nav' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-plane-nav-panel">
              {navParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-nav-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>L1 navigation</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      L1 path tracking. Raise the period if it weaves; raise damping for overshoot.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {navParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'plane-vtol' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-plane-vtol-panel">
              {vtolRateGroups.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-vtol-rate">
                  <div className="bf-gui-box__titlebar">
                    <strong>VTOL rate controllers</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      VTOL-side attitude rate gains for hover, transitions, and Q-modes.
                    </p>
                    {vtolRateGroups.map((group) => {
                      const src = TUNING_PLANE_VTOL_RATE_GROUPS.find((g) => g.id === group.id)
                      return (
                        <div key={`vtol-rate:${group.id}`} className="rover-tuning-pid-layout" style={{ marginBottom: 'var(--space-4)' }}>
                          <div>
                            <strong style={{ display: 'block', marginBottom: 'var(--space-2)', fontSize: 'var(--text-sm)' }}>{group.label}</strong>
                            <div className="tuning-control-grid tuning-control-grid--compact">
                              {group.parameters.map(renderField)}
                            </div>
                          </div>
                          {src ? (
                            <PidResponseCurve
                              p={rv(src.paramIds[0])}
                              i={rv(src.paramIds[1])}
                              d={rv(src.paramIds[2])}
                              ff={0}
                              label={`${group.label} step response`}
                            />
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ) : null}

              {vtolAngleParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-vtol-angle">
                  <div className="bf-gui-box__titlebar">
                    <strong>VTOL angle P</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {vtolAngleParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {vtolPositionParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-vtol-position">
                  <div className="bf-gui-box__titlebar">
                    <strong>VTOL position control</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {vtolPositionParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {transitionParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-plane-transition-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>VTOL transition</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Forward/back transition timing, deceleration, and failure handling.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {transitionParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {isQuadPlane ? (
                <section className="bf-gui-box" data-testid="tuning-plane-tiltrotor-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>Tiltrotor</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Enable tiltrotor and select which motors tilt. Detail controls appear when Q_TILT_ENABLE is on.
                    </p>
                    {tiltrotorCoreParameters.length > 0 ? (
                      <div className="tuning-control-grid tuning-control-grid--compact" data-testid="tuning-plane-tiltrotor-core">
                        {tiltrotorCoreParameters.map(renderField)}
                      </div>
                    ) : null}
                    {isTiltrotor && tiltrotorDetailParameters.length > 0 ? (
                      <>
                        <strong style={{ display: 'block', margin: 'var(--space-3) 0 var(--space-2)', fontSize: 'var(--text-sm)' }}>Tilt geometry &amp; rates</strong>
                        <div className="tuning-control-grid tuning-control-grid--compact" data-testid="tuning-plane-tiltrotor-detail">
                          {tiltrotorDetailParameters.map(renderField)}
                        </div>
                      </>
                    ) : null}
                  </div>
                </section>
              ) : null}

              {isTailsitter ? (
                <section className="bf-gui-box" data-testid="tuning-plane-tailsitter-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>Tailsitter</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Tailsitter transition angles, vectored-thrust gains, and gain scaling.
                    </p>
                    {tailsitterParameters.length > 0 ? (
                      <div className="tuning-control-grid tuning-control-grid--compact" data-testid="tuning-plane-tailsitter-controls">
                        {tailsitterParameters.map(renderField)}
                      </div>
                    ) : null}
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'plane-autotune' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-plane-autotune-panel">
              {fixedWingAutotuneParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="autotune-plane-fixedwing-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>Fixed-wing AutoTune</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      AUTOTUNE_LEVEL sets aggressiveness — 1 is the softest tune, 10 the most aggressive, and 6 is
                      recommended for most planes; 0 keeps the current RMAX / TCONST and tunes only the PID values.
                      AUTOTUNE_OPTIONS can hold the filter (FLTD / FLTT) update bits steady, useful on QuadPlanes with
                      higher INS_GYRO_FILTER values.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {fixedWingAutotuneParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              <section className="bf-gui-box" data-testid="autotune-plane-fixedwing-procedure">
                <div className="bf-gui-box__titlebar">
                  <strong>How to run fixed-wing AutoTune</strong>
                </div>
                <div className="bf-gui-box__body">
                  <p className="bf-note">
                    1. Save a known-good tuning snapshot first and set AUTOTUNE_LEVEL (6 is a safe starting point).
                    <br />
                    2. Set a flight-mode slot to the AUTOTUNE mode, OR assign an RCx_OPTION aux switch to AUTOTUNE.
                    <br />
                    3. Fly the aircraft and make a series of sustained roll and pitch inputs — the autopilot learns the
                    roll / pitch gains while you fly.
                    <br />
                    4. The tuned gains are written when you leave AUTOTUNE mode; switch back to a normal mode once the
                    response feels solid.
                  </p>
                </div>
              </section>

              {isQuadPlane ? (
                <section className="bf-gui-box" data-testid="autotune-plane-vtol-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>QuadPlane VTOL AutoTune (QAUTOTUNE)</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      The QuadPlane VTOL AutoTune (QAUTOTUNE) refines the Q_A_RAT_* hover gains. Q_AUTOTUNE_AXES picks the
                      VTOL axes (Roll / Pitch / Yaw / YawD); AGGR is the bounce-back aggressiveness, MIN_D the lowest D gain
                      it may set, and GMBK the post-tune gain-margin backoff.
                    </p>
                    {quadplaneAutotuneParameters.length > 0 ? (
                      <div className="tuning-control-grid tuning-control-grid--compact">
                        {quadplaneAutotuneParameters.map(renderField)}
                      </div>
                    ) : null}
                    <p className="bf-note">
                      To run QAUTOTUNE: assign an RC aux switch to the QAutoTune function, fly in QHOVER or QLOITER and
                      engage it; keep the switch HIGH and land + disarm to SAVE, or switch out before disarming to discard.
                    </p>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}
        </>
      }
    />
  )
}
