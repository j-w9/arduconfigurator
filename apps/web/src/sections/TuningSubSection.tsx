import type { ReactElement } from 'react'
import type { ConfiguratorSnapshot, ParameterDraftEntry, ParameterState } from '@arduconfig/ardupilot-core'
import { StatusBadge, buttonStyle } from '@arduconfig/ui-kit'

import { formatParameterValue } from '../parameter-format'
import {
  TUNING_SUB_ACRO_PARAM_IDS,
  TUNING_SUB_ANGLE_PARAM_IDS,
  TUNING_SUB_DEPTH_PARAM_IDS,
  TUNING_SUB_JOYSTICK_PARAM_IDS,
  TUNING_SUB_OUTPUTS_PARAM_IDS,
  TUNING_SUB_PILOT_PARAM_IDS,
  TUNING_SUB_RATE_GROUPS
} from '../tuning-params'
import { selectParameterById } from '../selectors/parameter-read'
import { toneForParameterDraftStatus } from '../tone-helpers'
import { ScopedField } from '../views/ScopedField'
import { DraftReviewBadge } from '../views/DraftReviewBadge'

export interface TuningSubSectionProps {
  snapshot: ConfiguratorSnapshot
  canApplyDraftParameters: boolean
  busyAction: string | undefined
  editedValues: Record<string, string>
  parameterDraftById: ReadonlyMap<string, ParameterDraftEntry>
  subTuningDraftEntries: readonly ParameterDraftEntry[]
  subTuningStagedDrafts: readonly ParameterDraftEntry[]
  subTuningInvalidDrafts: readonly ParameterDraftEntry[]
  setDraft: (paramId: string, value: string) => void
  handleApplyScopedParameterDrafts: (
    drafts: readonly ParameterDraftEntry[],
    busyKey: string,
    scopeLabel: string
  ) => void | Promise<void>
  handleDiscardScopedParameterDrafts: (paramIds: readonly string[], scopeLabel: string) => void
}

export function TuningSubSection(props: TuningSubSectionProps): ReactElement {
  const {
    snapshot,
    canApplyDraftParameters,
    busyAction,
    editedValues,
    parameterDraftById,
    subTuningDraftEntries,
    subTuningStagedDrafts,
    subTuningInvalidDrafts,
    setDraft,
    handleApplyScopedParameterDrafts,
    handleDiscardScopedParameterDrafts
  } = props

  // Resolve a paramId to the live ParameterState, dropping any the controller
  // does not report — mirrors how the Plane / Rover / Copter tuning views
  // silently omit params a given firmware build doesn't stream.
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

  const reviewBadge = <DraftReviewBadge staged={subTuningStagedDrafts.length} invalid={subTuningInvalidDrafts.length} />

  return (
    <section className="bf-gui-box" data-testid="tuning-sub-section">
      <div className="bf-gui-box__titlebar">
        <strong>ArduSub Tuning</strong>
        {reviewBadge}
      </div>
      <div className="bf-gui-box__body">

        <article className="tuning-axis-card" data-testid="tuning-sub-rate-group">
          <div className="tuning-axis-card__header">
            <strong>Attitude rate controllers</strong>
            <span>{rateGroups.reduce((total, group) => total + group.parameters.length, 0)} controls</span>
          </div>
          <p className="bf-note">
            Rate PIDs. FF drives output from demand; P/I/D correct error. AUTOTUNE adjusts these. Yaw has no D term.
          </p>
          {rateGroups.length > 0 ? (
            <div className="tuning-axis-grid">
              {rateGroups.map((group) => (
                <article key={`sub-rate:${group.id}`} className="tuning-axis-card" data-testid={`tuning-sub-rate-${group.id}`}>
                  <div className="tuning-axis-card__header">
                    <strong>{group.label}</strong>
                    <span>{group.parameters.length} controls</span>
                  </div>
                  <div className="tuning-control-grid tuning-control-grid--compact">
                    {group.parameters.map(renderField)}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="bf-note">The connected controller is not reporting the rate-controller parameters.</p>
          )}
        </article>

        {angleParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-sub-angle-group">
            <div className="tuning-axis-card__header">
              <strong>Attitude angle P</strong>
              <span>{angleParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Angle-to-rate P. Raise for crisper hold; lower if the sub oscillates.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {angleParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {depthParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-sub-depth-group">
            <div className="tuning-axis-card__header">
              <strong>Depth / vertical control</strong>
              <span>{depthParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Vertical position/velocity/acceleration cascade for depth-hold and auto modes.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {depthParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {pilotParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-sub-pilot-group">
            <div className="tuning-axis-card__header">
              <strong>Pilot envelope</strong>
              <span>{pilotParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Speed and acceleration caps on pilot input. SURFACE_DEPTH + SURFACE_MAX_THR limit thrust near the surface.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {pilotParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {joystickParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-sub-joystick-group">
            <div className="tuning-axis-card__header">
              <strong>Joystick gain ladder</strong>
              <span>{joystickParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Gain steps the pilot ramps with gain-up/down buttons. JS_GAIN_STEPS = 1 locks to JS_GAIN_DEFAULT.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {joystickParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {acroParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-sub-acro-group">
            <div className="tuning-axis-card__header">
              <strong>Acro mode</strong>
              <span>{acroParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Rate-command tuning. ACRO_TRAINER auto-levels when sticks center.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {acroParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {outputsParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-sub-outputs-group">
            <div className="tuning-axis-card__header">
              <strong>Thruster output</strong>
              <span>{outputsParameters.length} controls</span>
            </div>
            <p className="bf-note">
              ESC update rate.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {outputsParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        <div className="scoped-review-card scoped-review-card--compact" data-testid="tuning-sub-review">
          <div className="switch-exercise-card__header">
            <div>
              <strong>Tuning changes in review</strong>
            </div>
            {reviewBadge}
          </div>

          {subTuningDraftEntries.length > 0 ? (
            <div className="scoped-draft-list">
              {subTuningDraftEntries.map((draft) => (
                <article key={draft.id} className={`scoped-draft-item scoped-draft-item--${draft.status}`}>
                  <div className="scoped-draft-item__header">
                    <strong>{draft.id}</strong>
                    <StatusBadge tone={toneForParameterDraftStatus(draft.status)}>{draft.status}</StatusBadge>
                  </div>
                  <p>{draft.label}</p>
                  <small>
                    {draft.status === 'staged'
                      ? `${formatParameterValue(draft.currentValue, draft.definition?.unit)} to ${formatParameterValue(
                          draft.nextValue,
                          draft.definition?.unit
                        )}`
                      : draft.reason ?? 'Draft matches the live controller value.'}
                  </small>
                </article>
              ))}
            </div>
          ) : (
            <p className="success-copy">No tuning changes are staged right now.</p>
          )}

          <div className="switch-exercise-controls">
            <button
              type="button"
              data-testid="apply-sub-tuning-changes-button"
              style={buttonStyle('primary')}
              onClick={() => void handleApplyScopedParameterDrafts(subTuningDraftEntries, 'sub-tuning:apply', 'Sub tuning')}
              disabled={
                busyAction !== undefined ||
                subTuningStagedDrafts.length === 0 ||
                subTuningInvalidDrafts.length > 0 ||
                !canApplyDraftParameters
              }
            >
              {busyAction === 'sub-tuning:apply'
                ? 'Applying…'
                : `Apply Tuning Changes (${subTuningStagedDrafts.length})`}
            </button>
            <button
              type="button"
              style={buttonStyle()}
              onClick={() => handleDiscardScopedParameterDrafts(subTuningDraftEntries.map((entry) => entry.id), 'sub tuning')}
              disabled={busyAction !== undefined || subTuningDraftEntries.length === 0}
            >
              Discard Tuning Changes
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
