import { useState, type ReactElement } from 'react'
import type { ConfiguratorSnapshot, ParameterDraftEntry, ParameterState } from '@arduconfig/ardupilot-core'
import {
  TUNING_ROVER_ACRO_PARAM_IDS,
  TUNING_ROVER_CRASH_PARAM_IDS,
  TUNING_ROVER_NAV_PARAM_IDS,
  TUNING_ROVER_SAIL_HEEL_PID_PARAM_IDS,
  TUNING_ROVER_SAIL_PARAM_IDS,
  TUNING_ROVER_SPEED_PARAM_IDS,
  TUNING_ROVER_STEERING_PARAM_IDS,
  TUNING_ROVER_TURN_PARAM_IDS,
  TUNING_ROVER_WINDVANE_PARAM_IDS
} from '../tuning-params'
import { readParameterValue, readRoundedParameter, selectParameterById } from '../selectors/parameter-read'
import { ScopedField } from '../views/ScopedField'
import { TuningView, type TuningTaskCard, type TuningTaskId } from '../views/Tuning'
import { PidResponseCurve } from '../views/PidResponseCurve'

export interface TuningRoverSectionProps {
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

export function TuningRoverSection(props: TuningRoverSectionProps): ReactElement {
  const {
    snapshot,
    editedValues,
    parameterDraftById,
    setDraft
  } = props

  const [activeTab, setActiveTab] = useState<TuningTaskId>('rover-steering')

  const resolve = (paramIds: readonly string[]): ParameterState[] =>
    paramIds
      .map((id) => selectParameterById(snapshot, id))
      .filter((parameter): parameter is ParameterState => parameter !== undefined)

  const steeringParameters = resolve(TUNING_ROVER_STEERING_PARAM_IDS)
  const speedParameters = resolve(TUNING_ROVER_SPEED_PARAM_IDS)
  const navParameters = resolve(TUNING_ROVER_NAV_PARAM_IDS)
  const turnParameters = resolve(TUNING_ROVER_TURN_PARAM_IDS)
  const crashParameters = resolve(TUNING_ROVER_CRASH_PARAM_IDS)
  const acroParameters = resolve(TUNING_ROVER_ACRO_PARAM_IDS)
  const sailParameters = resolve(TUNING_ROVER_SAIL_PARAM_IDS)
  const windVaneParameters = resolve(TUNING_ROVER_WINDVANE_PARAM_IDS)

  const sailEnableValue =
    Number(editedValues['SAIL_ENABLE'] ?? readRoundedParameter(snapshot, 'SAIL_ENABLE') ?? 0)
  const isSailEnabled = sailEnableValue === 1
  const sailHeelPidParameters = isSailEnabled ? resolve(TUNING_ROVER_SAIL_HEEL_PID_PARAM_IDS) : []

  const hasSailing = sailParameters.length > 0 || windVaneParameters.length > 0

  const renderField = (parameter: ParameterState): ReactElement => (
    <ScopedField
      key={parameter.id}
      parameter={parameter}
      liveValue={parameter.value}
      editedValues={editedValues}
      onChange={(paramId, value) => setDraft(paramId, value)}
      draftStatusById={parameterDraftById}
    />
  )

  // Live PID values for the response curves (read drafts first, fall back to live)
  const rv = (id: string) => readDraftOrLive(editedValues, snapshot, id)

  const steeringP = rv('ATC_STR_RAT_P')
  const steeringI = rv('ATC_STR_RAT_I')
  const steeringD = rv('ATC_STR_RAT_D')
  const steeringFF = rv('ATC_STR_RAT_FF')

  const speedP = rv('ATC_SPEED_P')
  const speedI = rv('ATC_SPEED_I')
  const speedD = rv('ATC_SPEED_D')
  const speedFF = rv('ATC_SPEED_FF')

  const taskCards: TuningTaskCard[] = [
    {
      id: 'rover-steering',
      label: 'Steering',
      value: `${steeringParameters.length}`,
      detail: 'Steering rate PID',
      tone: 'neutral'
    },
    {
      id: 'rover-speed',
      label: 'Speed',
      value: `${speedParameters.length}`,
      detail: 'Speed / throttle PID',
      tone: 'neutral'
    },
    {
      id: 'rover-limits',
      label: 'Limits',
      value: `${turnParameters.length + crashParameters.length + navParameters.length + acroParameters.length}`,
      detail: 'Turn, nav, crash, acro',
      tone: 'neutral'
    },
    ...(hasSailing
      ? [
          {
            id: 'rover-sailing' as const,
            label: 'Sailing',
            value: `${sailParameters.length + sailHeelPidParameters.length + windVaneParameters.length}`,
            detail: isSailEnabled ? 'Sail + wind vane' : 'SAIL_ENABLE = 0',
            tone: 'neutral' as const
          }
        ]
      : [])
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
          {activeTab === 'rover-steering' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-rover-steering-panel">
              <section className="bf-gui-box">
                <div className="bf-gui-box__titlebar">
                  <strong>Steering rate controller</strong>
                </div>
                <div className="bf-gui-box__body">
                  <p className="bf-note">
                    Steering-rate PID. FF does most of the work; P/I/D correct residual error. AUTOTUNE adjusts these.
                  </p>
                  <div className="rover-tuning-pid-layout">
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {steeringParameters.map(renderField)}
                    </div>
                    <PidResponseCurve
                      p={steeringP}
                      i={steeringI}
                      d={steeringD}
                      ff={steeringFF}
                      label="Steering step response"
                    />
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {activeTab === 'rover-speed' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-rover-speed-panel">
              <section className="bf-gui-box">
                <div className="bf-gui-box__titlebar">
                  <strong>Speed / throttle controller</strong>
                </div>
                <div className="bf-gui-box__body">
                  <p className="bf-note">
                    Speed PID. Set CRUISE_SPEED and CRUISE_THROTTLE from a real flat-ground run first.
                  </p>
                  <div className="rover-tuning-pid-layout">
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {speedParameters.map(renderField)}
                    </div>
                    <PidResponseCurve
                      p={speedP}
                      i={speedI}
                      d={speedD}
                      ff={speedFF}
                      label="Speed step response"
                    />
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {activeTab === 'rover-limits' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-rover-limits-panel">
              {turnParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Cornering &amp; acceleration limits</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Kinematic limits for cornering and acceleration. 0 = no limit.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {turnParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {navParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Navigation</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Auto-mode path following. WP_SPEED = 0 uses CRUISE_SPEED.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {navParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {crashParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Crash detection</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Thresholds for detecting a stuck or flipped rover. 0 in any field disables that check.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {crashParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {acroParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Acro mode</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Manual rate-command driving.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {acroParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'rover-sailing' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-rover-sailing-panel">
              {sailParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Sailing trim &amp; limits</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Sailboat trim and operational envelope. SAIL_ENABLE requires a reboot.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {sailParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {isSailEnabled && sailHeelPidParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Sail-heel controller (PID)</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Heel PID eases the mainsheet to stay below SAIL_HEEL_MAX. Start gains small.
                    </p>
                    <div className="rover-tuning-pid-layout">
                      <div className="tuning-control-grid tuning-control-grid--compact">
                        {sailHeelPidParameters.map(renderField)}
                      </div>
                      <PidResponseCurve
                        p={rv('ATC_SAIL_P')}
                        i={rv('ATC_SAIL_I')}
                        d={rv('ATC_SAIL_D')}
                        ff={rv('ATC_SAIL_FF')}
                        label="Heel step response"
                      />
                    </div>
                  </div>
                </section>
              ) : null}

              {windVaneParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Wind vane</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Wind sensor selection, calibration, and filtering.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {windVaneParameters.map(renderField)}
                    </div>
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
