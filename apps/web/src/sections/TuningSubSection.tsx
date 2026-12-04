import { useState, type ReactElement } from 'react'
import type { ConfiguratorSnapshot, ParameterDraftEntry, ParameterState } from '@arduconfig/ardupilot-core'
import {
  TUNING_SUB_ACRO_PARAM_IDS,
  TUNING_SUB_ANGLE_PARAM_IDS,
  TUNING_SUB_DEPTH_PARAM_IDS,
  TUNING_SUB_JOYSTICK_PARAM_IDS,
  TUNING_SUB_OUTPUTS_PARAM_IDS,
  TUNING_SUB_PILOT_PARAM_IDS,
  TUNING_SUB_RATE_GROUPS
} from '../tuning-params'
import { readParameterValue, selectParameterById } from '../selectors/parameter-read'
import { ScopedField } from '../views/ScopedField'
import { TuningView, type TuningTaskCard, type TuningTaskId } from '../views/Tuning'
import { PidResponseCurve } from '../views/PidResponseCurve'

export interface TuningSubSectionProps {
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

export function TuningSubSection(props: TuningSubSectionProps): ReactElement {
  const {
    snapshot,
    editedValues,
    parameterDraftById,
    setDraft
  } = props

  const [activeTab, setActiveTab] = useState<TuningTaskId>('sub-attitude')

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

  const rateGroups = resolveGroups(TUNING_SUB_RATE_GROUPS)
  const angleParameters = resolve(TUNING_SUB_ANGLE_PARAM_IDS)
  const depthParameters = resolve(TUNING_SUB_DEPTH_PARAM_IDS)
  const pilotParameters = resolve(TUNING_SUB_PILOT_PARAM_IDS)
  const joystickParameters = resolve(TUNING_SUB_JOYSTICK_PARAM_IDS)
  const acroParameters = resolve(TUNING_SUB_ACRO_PARAM_IDS)
  const outputsParameters = resolve(TUNING_SUB_OUTPUTS_PARAM_IDS)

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

  const rv = (id: string) => readDraftOrLive(editedValues, snapshot, id)

  const rollP = rv('ATC_RAT_RLL_P')
  const rollI = rv('ATC_RAT_RLL_I')
  const rollD = rv('ATC_RAT_RLL_D')
  const rollFF = rv('ATC_RAT_RLL_FF')

  const pitchP = rv('ATC_RAT_PIT_P')
  const pitchI = rv('ATC_RAT_PIT_I')
  const pitchD = rv('ATC_RAT_PIT_D')
  const pitchFF = rv('ATC_RAT_PIT_FF')

  const yawP = rv('ATC_RAT_YAW_P')
  const yawI = rv('ATC_RAT_YAW_I')
  const yawFF = rv('ATC_RAT_YAW_FF')

  const taskCards: TuningTaskCard[] = [
    {
      id: 'sub-attitude',
      label: 'Attitude',
      value: `${rateGroups.reduce((n, g) => n + g.parameters.length, 0) + angleParameters.length}`,
      detail: 'Rate PIDs + angle P',
      tone: 'neutral'
    },
    {
      id: 'sub-depth',
      label: 'Depth',
      value: `${depthParameters.length}`,
      detail: 'Vertical position cascade',
      tone: 'neutral'
    },
    {
      id: 'sub-pilot',
      label: 'Pilot',
      value: `${pilotParameters.length + joystickParameters.length + acroParameters.length}`,
      detail: 'Envelope, joystick, acro',
      tone: 'neutral'
    },
    {
      id: 'sub-outputs',
      label: 'Outputs',
      value: `${outputsParameters.length}`,
      detail: 'Thruster output',
      tone: 'neutral'
    }
  ]

  const activeTask = taskCards.find((task) => task.id === activeTab) ?? taskCards[0]

  const pidCurveForGroup = (groupId: string): ReactElement | null => {
    if (groupId === 'roll') return <PidResponseCurve p={rollP} i={rollI} d={rollD} ff={rollFF} label="Roll step response" />
    if (groupId === 'pitch') return <PidResponseCurve p={pitchP} i={pitchI} d={pitchD} ff={pitchFF} label="Pitch step response" />
    if (groupId === 'yaw') return <PidResponseCurve p={yawP} i={yawI} d={0} ff={yawFF} label="Yaw step response" />
    return null
  }

  return (
    <TuningView
      taskCards={taskCards}
      activeTaskId={activeTab}
      activeTask={activeTask}
      onSelectTask={setActiveTab}
      taskBodySlot={
        <>
          {activeTab === 'sub-attitude' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-sub-attitude-panel">
              {rateGroups.map((group) => (
                <section key={`sub-rate:${group.id}`} className="bf-gui-box" data-testid={`tuning-sub-rate-${group.id}`}>
                  <div className="bf-gui-box__titlebar">
                    <strong>{group.label}</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <div className="rover-tuning-pid-layout">
                      <div className="tuning-control-grid tuning-control-grid--compact">
                        {group.parameters.map(renderField)}
                      </div>
                      {pidCurveForGroup(group.id)}
                    </div>
                  </div>
                </section>
              ))}

              {angleParameters.length > 0 ? (
                <section className="bf-gui-box" data-testid="tuning-sub-angle-group">
                  <div className="bf-gui-box__titlebar">
                    <strong>Attitude angle P</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Angle-to-rate P. Raise for crisper hold; lower if the sub oscillates.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {angleParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'sub-depth' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-sub-depth-panel">
              <section className="bf-gui-box">
                <div className="bf-gui-box__titlebar">
                  <strong>Depth / vertical control</strong>
                </div>
                <div className="bf-gui-box__body">
                  <p className="bf-note">
                    Vertical position/velocity/acceleration cascade for depth-hold and auto modes.
                  </p>
                  <div className="tuning-control-grid tuning-control-grid--compact">
                    {depthParameters.map(renderField)}
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {activeTab === 'sub-pilot' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-sub-pilot-panel">
              {pilotParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Pilot envelope</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Speed and acceleration caps on pilot input. SURFACE_DEPTH + SURFACE_MAX_THR limit thrust near the surface.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {pilotParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}

              {joystickParameters.length > 0 ? (
                <section className="bf-gui-box">
                  <div className="bf-gui-box__titlebar">
                    <strong>Joystick gain ladder</strong>
                  </div>
                  <div className="bf-gui-box__body">
                    <p className="bf-note">
                      Gain steps the pilot ramps with gain-up/down buttons. JS_GAIN_STEPS = 1 locks to JS_GAIN_DEFAULT.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {joystickParameters.map(renderField)}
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
                      Rate-command tuning. ACRO_TRAINER auto-levels when sticks center.
                    </p>
                    <div className="tuning-control-grid tuning-control-grid--compact">
                      {acroParameters.map(renderField)}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}

          {activeTab === 'sub-outputs' ? (
            <div className="tuning-task-panel tuning-task-panel--stack" data-testid="tuning-sub-outputs-panel">
              <section className="bf-gui-box">
                <div className="bf-gui-box__titlebar">
                  <strong>Thruster output</strong>
                </div>
                <div className="bf-gui-box__body">
                  <p className="bf-note">
                    ESC update rate.
                  </p>
                  <div className="tuning-control-grid tuning-control-grid--compact">
                    {outputsParameters.map(renderField)}
                  </div>
                </div>
              </section>
            </div>
          ) : null}

        </>
      }
    />
  )
}
