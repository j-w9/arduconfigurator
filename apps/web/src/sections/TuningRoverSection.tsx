import type { ReactElement } from 'react'
import type { ConfiguratorSnapshot, ParameterDraftEntry, ParameterState } from '@arduconfig/ardupilot-core'
import { StatusBadge, buttonStyle } from '@arduconfig/ui-kit'

import { formatParameterValue } from '../parameter-format'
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
import { readRoundedParameter, selectParameterById } from '../selectors/parameter-read'
import { toneForParameterDraftStatus } from '../tone-helpers'
import { ScopedField } from '../views/ScopedField'
import { DraftReviewBadge } from '../views/DraftReviewBadge'

export interface TuningRoverSectionProps {
  snapshot: ConfiguratorSnapshot
  canApplyDraftParameters: boolean
  busyAction: string | undefined
  editedValues: Record<string, string>
  parameterDraftById: ReadonlyMap<string, ParameterDraftEntry>
  roverTuningDraftEntries: readonly ParameterDraftEntry[]
  roverTuningStagedDrafts: readonly ParameterDraftEntry[]
  roverTuningInvalidDrafts: readonly ParameterDraftEntry[]
  setDraft: (paramId: string, value: string) => void
  handleApplyScopedParameterDrafts: (
    drafts: readonly ParameterDraftEntry[],
    busyKey: string,
    scopeLabel: string
  ) => void | Promise<void>
  handleDiscardScopedParameterDrafts: (paramIds: readonly string[], scopeLabel: string) => void
}

export function TuningRoverSection(props: TuningRoverSectionProps): ReactElement {
  const {
    snapshot,
    canApplyDraftParameters,
    busyAction,
    editedValues,
    parameterDraftById,
    roverTuningDraftEntries,
    roverTuningStagedDrafts,
    roverTuningInvalidDrafts,
    setDraft,
    handleApplyScopedParameterDrafts,
    handleDiscardScopedParameterDrafts
  } = props

  // Resolve a paramId to the live ParameterState, dropping any the controller
  // does not report — mirrors how the Plane / Copter tuning views silently omit
  // params a given firmware build doesn't stream.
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

  // Sailing-only PID surface — gated on SAIL_ENABLE the same way QuadPlane
  // VTOL is gated on Q_ENABLE in TuningPlaneSection. Reads the staged
  // value first so flipping SAIL_ENABLE in the sailing card surfaces the
  // heel-PID card immediately without needing to apply.
  const sailEnableValue =
    Number(editedValues['SAIL_ENABLE'] ?? readRoundedParameter(snapshot, 'SAIL_ENABLE') ?? 0)
  const isSailEnabled = sailEnableValue === 1
  const sailHeelPidParameters = isSailEnabled ? resolve(TUNING_ROVER_SAIL_HEEL_PID_PARAM_IDS) : []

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

  const reviewBadge = <DraftReviewBadge staged={roverTuningStagedDrafts.length} invalid={roverTuningInvalidDrafts.length} />

  return (
    <section className="bf-gui-box" data-testid="tuning-rover-section">
      <div className="bf-gui-box__titlebar">
        <strong>ArduRover Tuning</strong>
        {reviewBadge}
      </div>
      <div className="bf-gui-box__body">

        {steeringParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-steering-group">
            <div className="tuning-axis-card__header">
              <strong>Steering rate controller</strong>
              <span>{steeringParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Steering-rate PID. FF does most of the work; P/I/D correct residual error. AUTOTUNE adjusts these.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {steeringParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {speedParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-speed-group">
            <div className="tuning-axis-card__header">
              <strong>Speed / throttle controller</strong>
              <span>{speedParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Speed PID. Set CRUISE_SPEED and CRUISE_THROTTLE from a real flat-ground run first.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {speedParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {navParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-nav-group">
            <div className="tuning-axis-card__header">
              <strong>Navigation</strong>
              <span>{navParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Auto-mode path following. WP_SPEED = 0 uses CRUISE_SPEED.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {navParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {turnParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-turn-group">
            <div className="tuning-axis-card__header">
              <strong>Cornering &amp; acceleration limits</strong>
              <span>{turnParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Kinematic limits for cornering and acceleration. 0 = no limit.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {turnParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {crashParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-crash-group">
            <div className="tuning-axis-card__header">
              <strong>Crash detection</strong>
              <span>{crashParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Thresholds for detecting a stuck or flipped rover. 0 in any field disables that check.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {crashParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {acroParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-acro-group">
            <div className="tuning-axis-card__header">
              <strong>Acro mode</strong>
              <span>{acroParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Manual rate-command driving.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {acroParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {sailParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-sail-group">
            <div className="tuning-axis-card__header">
              <strong>Sailing trim &amp; limits</strong>
              <span>{sailParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Sailboat trim and operational envelope. SAIL_ENABLE requires a reboot.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {sailParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {isSailEnabled && sailHeelPidParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-sail-heel-pid-group">
            <div className="tuning-axis-card__header">
              <strong>Sail-heel controller (PID)</strong>
              <span>SAIL_ENABLE = 1 · {sailHeelPidParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Heel PID eases the mainsheet to stay below SAIL_HEEL_MAX. Start gains small.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {sailHeelPidParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        {windVaneParameters.length > 0 ? (
          <article className="tuning-axis-card" data-testid="tuning-rover-windvane-group">
            <div className="tuning-axis-card__header">
              <strong>Wind vane</strong>
              <span>{windVaneParameters.length} controls</span>
            </div>
            <p className="bf-note">
              Wind sensor selection, calibration, and filtering. WNDVN_CAL: 1 = direction, 2 = speed. Filter -1 = off.
            </p>
            <div className="tuning-control-grid tuning-control-grid--compact">
              {windVaneParameters.map(renderField)}
            </div>
          </article>
        ) : null}

        <div className="scoped-review-card scoped-review-card--compact" data-testid="tuning-rover-review">
          <div className="switch-exercise-card__header">
            <div>
              <strong>Tuning changes in review</strong>
            </div>
            {reviewBadge}
          </div>

          {roverTuningDraftEntries.length > 0 ? (
            <div className="scoped-draft-list">
              {roverTuningDraftEntries.map((draft) => (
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
              data-testid="apply-rover-tuning-changes-button"
              style={buttonStyle('primary')}
              onClick={() => void handleApplyScopedParameterDrafts(roverTuningDraftEntries, 'rover-tuning:apply', 'Rover tuning')}
              disabled={
                busyAction !== undefined ||
                roverTuningStagedDrafts.length === 0 ||
                roverTuningInvalidDrafts.length > 0 ||
                !canApplyDraftParameters
              }
            >
              {busyAction === 'rover-tuning:apply'
                ? 'Applying…'
                : `Apply Tuning Changes (${roverTuningStagedDrafts.length})`}
            </button>
            <button
              type="button"
              style={buttonStyle()}
              onClick={() => handleDiscardScopedParameterDrafts(roverTuningDraftEntries.map((entry) => entry.id), 'rover tuning')}
              disabled={busyAction !== undefined || roverTuningDraftEntries.length === 0}
            >
              Discard Tuning Changes
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
