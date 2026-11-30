// Motor Setup popout — the Reorder (which output drives each motor number)
// and Direction (per-motor spin + DShot reverse toggles) workbench, with the
// shared props-off / test-area safety acks pinned at the top.
//
// Extracted verbatim from App.tsx as part of the decomposition. Purely
// presentational: all motor-management state (selections, guided-identify
// progress, reorder rows) and the spin/stage/guided handlers are passed in;
// the FC-spinning intent lives in App.tsx. Gated by motorReorderDialogOpen at
// the call site, so this renders unconditionally. Behavior-preserving.

import type { ReactElement, ReactNode } from 'react'
import { InfoDot } from '../views/InfoDot'
import { ParamIdHint } from '../views/ScopedField'

import { buttonStyle } from '@arduconfig/ui-kit'
import type { ConfiguratorSnapshot, ServoOutputAssignment } from '@arduconfig/ardupilot-core'

import { normalizeBitmaskValue } from '../parameter-format'
import { MOTORS_SAFETY_ACK_ID, OUTPUTS_MOTOR_CONFIRM_BUTTON_ID, OUTPUTS_MOTOR_START_BUTTON_ID } from '../setup-flow-helpers'
import { hasBitmaskFlag, toggleBitmaskFlag } from '../selectors/bitmask'
import { readRoundedParameter, selectParameterById } from '../selectors/parameter-read'
import type { MotorPreviewNode } from '../view-models/motor-preview'
import { resolveMotorReverseEligibility } from '../view-models/motor-reverse'
import { PlaneBodySilhouette } from '../views/MotorMixerDiagram'
import { motorOutwardAngleDeg, motorSpinArcPath } from '../views/motor-spin-arc'
import type { MotorReorderRow } from '../hooks/use-motor-reorder'

export interface MotorReorderDialogProps {
  snapshot: ConfiguratorSnapshot
  busyAction: string | undefined
  editedValues: Record<string, string>

  motorDialogTab: 'reorder' | 'direction'
  motorDialogSpinError: string | undefined
  propsRemovedAcknowledged: boolean
  testAreaAcknowledged: boolean

  motorPreviewNodes: MotorPreviewNode[]
  motorPreviewGeometryMode: string
  effectiveMotorOutputs: ServoOutputAssignment[]
  motorReorderRows: MotorReorderRow[]
  motorReorderSelections: Record<string, string>
  motorReorderDuplicateChannels: number[]
  motorReorderCanStage: boolean
  motorReorderChangedCount: number

  guidedReorderActive: boolean
  guidedReorderStep: number
  guidedReorderMapping: Record<string, number>
  /** True while waiting for a motor to spin. The first motor waits for an
   *  explicit Spin click; when auto-spin is on, picking a position stops the
   *  motor that just spun and starts the next one behind that stop's ACK. */
  guidedReorderAwaitingSpin: boolean
  /** When true, picking a position starts the next motor immediately after
   *  stopping the answered one. When false the answered motor is still
   *  stopped — only the follow-up spin waits for a manual click. */
  guidedReorderAutoSpin: boolean
  /** True once an identify sequence finished this dialog session. Gates
   *  the Stage button's primary emphasis and the no-changes note. */
  guidedReorderCompleted: boolean

  onClose: () => void
  onTabChange: (tab: 'reorder' | 'direction') => void
  onPropsRemovedChange: (value: boolean) => void
  onTestAreaChange: (value: boolean) => void
  onSelectionChange: (motorNumber: number, value: string) => void
  onStartGuidedReorder: () => void
  onCancelGuidedReorder: () => void
  onSpinGuidedReorderCurrent: () => void
  onToggleGuidedReorderAutoSpin: (next: boolean) => void
  onPickGuidedReorderPosition: (motorNumber: number) => void
  onStageReorderDrafts: () => void
  /** One-click finish after a guided identify run: stage the reorder AND write
   *  it, without closing the dialog or bouncing the operator to Outputs. */
  onSaveReorder: () => void
  onSpinSingleMotor: (channelNumber: number) => void
  setDraft: (paramId: string, value: string) => void

  /** Count of staged motor drafts (reorder + reverse mask) this dialog can
   *  write in place, so Apply can be enabled/labelled without closing. */
  motorReorderStagedCount: number
  /** Whether parameter writes are currently allowed (connected, synced,
   *  disarmed). The Apply handler re-checks and surfaces its own notice. */
  canApplyMotorDrafts: boolean
  /** True once an applied change needs a reboot to take effect — emphasises
   *  the Reboot button and shows the inline prompt. */
  rebootRecommended: boolean
  /** Write the staged motor drafts AND reboot the FC afterwards so the new
   *  output map / reverse mask takes effect — one operator action. */
  onApplyAndRebootMotorDrafts: () => void
  /** Render inline (no lightbox backdrop / Close) for embedding directly in the
   *  Motor Setup tab instead of as a popout. */
  inline?: boolean
  /** Rendered under the motor diagram (the Motors tab puts "Want props out?"
   *  here, next to the picture it changes). */
  diagramFooter?: ReactNode
  /** Under the left box on both tabs (the Motors tab's spin thresholds), so
   *  the left column is one block the right column cannot push down. */
  leftFooter?: ReactNode
  /** 'plane' draws a fixed-wing silhouette in the center of the motor diagram. */
  vehicleShape?: 'copter' | 'plane'
}

export function MotorReorderDialog({
  snapshot,
  busyAction,
  editedValues,
  motorDialogTab,
  motorDialogSpinError,
  propsRemovedAcknowledged,
  testAreaAcknowledged,
  motorPreviewNodes,
  motorPreviewGeometryMode,
  effectiveMotorOutputs,
  motorReorderRows,
  motorReorderSelections,
  motorReorderDuplicateChannels,
  motorReorderCanStage,
  motorReorderChangedCount,
  guidedReorderActive,
  guidedReorderStep,
  guidedReorderMapping,
  guidedReorderAwaitingSpin,
  guidedReorderAutoSpin,
  guidedReorderCompleted,
  onClose,
  onTabChange,
  onPropsRemovedChange,
  onTestAreaChange,
  onSelectionChange,
  onStartGuidedReorder,
  onCancelGuidedReorder,
  onSpinGuidedReorderCurrent,
  onToggleGuidedReorderAutoSpin,
  onPickGuidedReorderPosition,
  onStageReorderDrafts,
  onSaveReorder,
  onSpinSingleMotor,
  setDraft,
  motorReorderStagedCount,
  canApplyMotorDrafts,
  rebootRecommended,
  onApplyAndRebootMotorDrafts,
  inline = false,
  diagramFooter,
  leftFooter,
  vehicleShape
}: MotorReorderDialogProps): ReactElement {
  const motorTestBusy =
    snapshot.motorTest.status === 'requested' || snapshot.motorTest.status === 'running'
  // While an Apply-and-reboot is in flight (link dropping/reconnecting) or the
  // params are re-syncing afterwards, show a single calm status line instead of
  // the live reorder UI churning through the reload.
  const rebootStatus =
    busyAction === 'reboot-autopilot' || snapshot.connection.kind !== 'connected'
      ? 'Rebooting…'
      : snapshot.parameterStats.status !== 'complete'
        ? 'Params refreshing…'
        : undefined
  const body = (
    <>
        {!inline ? (
          <div className="board-media-lightbox__header">
            <div>
              <strong>Motor Setup</strong>
              <p>Two steps: <strong>1 · Order</strong> — confirm each output drives the right position. <strong>2 · Direction</strong> — confirm each motor spins the right way. Nothing is written until you Apply.</p>
            </div>
            <button type="button" style={buttonStyle()} onClick={onClose}>
              Close
            </button>
          </div>
        ) : null}

        {rebootStatus ? (
          <p className="motor-reorder-status" role="status" data-testid="motor-reorder-status">{rebootStatus}</p>
        ) : (
          <>
        {/* Inline (the Motors tab): the Order/Direction buttons and the safety
         *  ack share one row, ack directly after the buttons. The lightbox
         *  keeps the ack above the strip. */}
        {inline ? (
          <div className="motor-reorder-lightbox__toprow" data-testid="motor-reorder-toprow">
        {/* BF-style tabs: Reorder | Direction. Reorder still spins
         *  motors during guided-identify (the same MOTOR_TEST command
         *  with a 6%/2.5s window); Direction tab gives the operator
         *  per-motor spin buttons plus the SERVO_BLH_RVMASK reverse
         *  toggles for DShot ESCs in one place. */}
        <div
          className="tab-strip motor-reorder-lightbox__tabs"
          role="tablist"
          data-testid="motor-reorder-lightbox-tabs"
          // The guided wizard's "Open Motor Verification" lands here: the
          // order/direction work is the motor verification, and this strip is
          // its first control. (Inline only; the lightbox has its own header.)
          id={inline ? OUTPUTS_MOTOR_START_BUTTON_ID : undefined}
        >
          <button
            type="button"
            role="tab"
            aria-selected={motorDialogTab === 'reorder'}
            className={`tab-strip__tab${motorDialogTab === 'reorder' ? ' is-active' : ''}`}
            onClick={() => onTabChange('reorder')}
            data-testid="motor-reorder-lightbox-tab-reorder"
          >
            1 · Order
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={motorDialogTab === 'direction'}
            className={`tab-strip__tab${motorDialogTab === 'direction' ? ' is-active' : ''}`}
            onClick={() => onTabChange('direction')}
            data-testid="motor-reorder-lightbox-tab-direction"
            // The guided wizard's "Open Confirm Motor Direction" scrolls here.
            // Confirming which way each motor spins is this step, and until now
            // the id it targeted was rendered nowhere.
            id={OUTPUTS_MOTOR_CONFIRM_BUTTON_ID}
          >
            2 · Direction
          </button>
        </div>
        {/* Safety acknowledgments — pinned at the top of the dialog so
         *  the operator can't miss the props-off ack and doesn't have
         *  to leave the popout to set it. Required for both the
         *  Reorder identify and the Direction spin to enable. */}
        <div
          className="motor-reorder-lightbox__acks"
          data-testid="motor-reorder-lightbox-acks"
          id={MOTORS_SAFETY_ACK_ID}
        >
          {/* One combined safety ack — props off AND the craft restrained/clear
           *  — driving both underlying acknowledgments together. */}
          <label
            className={`motor-test-acknowledgments__props-off${propsRemovedAcknowledged && testAreaAcknowledged ? ' is-acknowledged' : ''}`}
            data-testid="motor-reorder-props-off-ack"
          >
            <input
              type="checkbox"
              checked={propsRemovedAcknowledged && testAreaAcknowledged}
              onChange={(event) => {
                onPropsRemovedChange(event.target.checked)
                onTestAreaChange(event.target.checked)
              }}
              disabled={busyAction !== undefined || snapshot.motorTest.status === 'requested' || snapshot.motorTest.status === 'running'}
            />
            <span>Props are off, the vehicle is restrained, and the test area is clear.</span>
          </label>
        </div>
          </div>
        ) : (
          <>
        {/* Safety acknowledgments — pinned at the top of the dialog so
         *  the operator can't miss the props-off ack and doesn't have
         *  to leave the popout to set it. Required for both the
         *  Reorder identify and the Direction spin to enable. */}
        <div
          className="motor-reorder-lightbox__acks"
          data-testid="motor-reorder-lightbox-acks"
          id={MOTORS_SAFETY_ACK_ID}
        >
          {/* One combined safety ack — props off AND the craft restrained/clear
           *  — driving both underlying acknowledgments together. */}
          <label
            className={`motor-test-acknowledgments__props-off${propsRemovedAcknowledged && testAreaAcknowledged ? ' is-acknowledged' : ''}`}
            data-testid="motor-reorder-props-off-ack"
          >
            <input
              type="checkbox"
              checked={propsRemovedAcknowledged && testAreaAcknowledged}
              onChange={(event) => {
                onPropsRemovedChange(event.target.checked)
                onTestAreaChange(event.target.checked)
              }}
              disabled={busyAction !== undefined || snapshot.motorTest.status === 'requested' || snapshot.motorTest.status === 'running'}
            />
            <span>Props are off, the vehicle is restrained, and the test area is clear.</span>
          </label>
        </div>
        {/* BF-style tabs: Reorder | Direction. Reorder still spins
         *  motors during guided-identify (the same MOTOR_TEST command
         *  with a 6%/2.5s window); Direction tab gives the operator
         *  per-motor spin buttons plus the SERVO_BLH_RVMASK reverse
         *  toggles for DShot ESCs in one place. */}
        <div
          className="tab-strip motor-reorder-lightbox__tabs"
          role="tablist"
          data-testid="motor-reorder-lightbox-tabs"
          // The guided wizard's "Open Motor Verification" lands here: the
          // order/direction work is the motor verification, and this strip is
          // its first control. (Inline only; the lightbox has its own header.)
          id={inline ? OUTPUTS_MOTOR_START_BUTTON_ID : undefined}
        >
          <button
            type="button"
            role="tab"
            aria-selected={motorDialogTab === 'reorder'}
            className={`tab-strip__tab${motorDialogTab === 'reorder' ? ' is-active' : ''}`}
            onClick={() => onTabChange('reorder')}
            data-testid="motor-reorder-lightbox-tab-reorder"
          >
            1 · Order
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={motorDialogTab === 'direction'}
            className={`tab-strip__tab${motorDialogTab === 'direction' ? ' is-active' : ''}`}
            onClick={() => onTabChange('direction')}
            data-testid="motor-reorder-lightbox-tab-direction"
            // The guided wizard's "Open Confirm Motor Direction" scrolls here.
            // Confirming which way each motor spins is this step, and until now
            // the id it targeted was rendered nowhere.
            id={OUTPUTS_MOTOR_CONFIRM_BUTTON_ID}
          >
            2 · Direction
          </button>
        </div>
          </>
        )}

        {motorDialogSpinError ? (
          <div className="bf-note bf-note--warning" data-testid="motor-reorder-spin-error">
            <p><strong>Motor test failed.</strong> {motorDialogSpinError}</p>
          </div>
        ) : null}

        {motorDialogTab === 'reorder' ? (
        <div className="motor-reorder-lightbox__grid">
          <section className="bf-gui-box">
            <div className="bf-gui-box__body">
              {motorPreviewNodes.length > 0 ? (
                <div className="motor-mixer-preview motor-mixer-preview--dialog" data-testid="motor-order-diagram">
                  <svg viewBox="0 0 260 260" role="img" aria-label="Schematic reordered motor map preview">
                    <defs>
                      <marker id="spinArrowReorder" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
                        <path d="M 0 0 L 8 4 L 0 8 z" className="motor-mixer-preview__spin-head" />
                      </marker>
                    </defs>
                    <rect x="0" y="0" width="260" height="260" rx="18" className="motor-mixer-preview__backdrop" />
                    <line x1="130" y1="34" x2="130" y2="58" className="motor-mixer-preview__nose-arrow" />
                    <polygon points="130,18 122,36 138,36" className="motor-mixer-preview__nose-arrow" />
                    {vehicleShape === 'plane' ? <PlaneBodySilhouette /> : null}
                    {motorPreviewNodes.map((node) => {
                      const selectedChannelNumber = Number(motorReorderSelections[String(node.motorNumber)] ?? '')
                      const selectedOutput = effectiveMotorOutputs.find((output) => output.channelNumber === selectedChannelNumber)
                      const x = 130 + node.x * 82
                      const y = 130 + node.y * 82
                      // During guided identify each position is clickable
                      // ONCE: a position already claimed by an earlier
                      // output is locked, so a second click can't overwrite
                      // a prior pick and silently drop a motor (safety —
                      // the reorder must stay a clean permutation).
                      const alreadyPicked = guidedReorderActive
                        ? Object.values(guidedReorderMapping).includes(node.motorNumber)
                        : false
                      const pickable = guidedReorderActive && !alreadyPicked

                      return (
                        <g
                          key={`motor-dialog-preview:${node.motorNumber}`}
                          className={`motor-mixer-preview__node ${selectedOutput ? 'is-mapped' : 'is-empty'}${pickable ? ' is-pickable' : ''}${alreadyPicked ? ' is-picked' : ''}`}
                          onClick={pickable ? () => onPickGuidedReorderPosition(node.motorNumber) : undefined}
                          style={pickable ? { cursor: 'pointer' } : undefined}
                          data-testid={pickable ? `motor-reorder-pick-${node.motorNumber}` : undefined}
                        >
                          <line x1="130" y1="130" x2={x} y2={y} className="motor-mixer-preview__arm" />
                          <circle cx={x} cy={y} r={node.stack ? 29 : 24} className="motor-mixer-preview__ring" />
                          {node.stack ? <circle cx={x} cy={y} r={19} className="motor-mixer-preview__stack" /> : null}
                          {node.spin ? (
                            <path
                              d={motorSpinArcPath(x, y, (node.stack ? 29 : 24) + 13, node.spin, motorOutwardAngleDeg(node.x, node.y))}
                              className="motor-mixer-preview__spin"
                              markerEnd="url(#spinArrowReorder)"
                            />
                          ) : null}
                          <text x={x} y={y + 4} textAnchor="middle" className="motor-mixer-preview__motor-number">
                            {node.motorNumber}
                          </text>
                          <text x={x} y={y + (node.stack ? 46 : 42)} textAnchor="middle" className="motor-mixer-preview__channel-label">
                            {selectedOutput ? `OUT${selectedOutput.channelNumber}` : 'UNMAPPED'}
                          </text>
                        </g>
                      )
                    })}
                    {vehicleShape !== 'plane' ? (
                      <>
                        <circle cx="130" cy="130" r="26" className="motor-mixer-preview__body" />
                        <text x="130" y="136" textAnchor="middle" className="motor-mixer-preview__center-label">
                          {motorPreviewGeometryMode.toUpperCase()}
                        </text>
                      </>
                    ) : null}
                  </svg>
                </div>
              ) : (
                <div className="bf-note">
                  <p>No mapped motor outputs are available to reorder yet.</p>
                </div>
              )}
              {diagramFooter}
              {leftFooter}
            </div>
          </section>

          <section className="bf-gui-box">
            <div className="bf-gui-box__body">
              {guidedReorderActive ? (
                <div className="bf-note bf-note--accent" data-testid="motor-reorder-guided-banner">
                  <p>
                    {guidedReorderAwaitingSpin ? (
                      <>
                        <strong>OUT{effectiveMotorOutputs[guidedReorderStep]?.channelNumber ?? '?'}</strong>
                        {' '}({guidedReorderStep + 1} / {effectiveMotorOutputs.length}) —{' '}
                        {guidedReorderAutoSpin && guidedReorderStep > 0
                          ? 'spinning now (or click Spin).'
                          : 'click Spin when ready.'}
                      </>
                    ) : (
                      <>
                        <strong>OUT{effectiveMotorOutputs[guidedReorderStep]?.channelNumber ?? '?'} spun</strong>
                        {' '}({guidedReorderStep + 1} / {effectiveMotorOutputs.length}). Click the position that moved
                        {guidedReorderAutoSpin ? ' — that stops this motor and spins the next one.' : ', or Spin again.'}
                      </>
                    )}
                  </p>
                  <div className="switch-exercise-controls">
                    <button
                      type="button"
                      style={buttonStyle('primary')}
                      onClick={onSpinGuidedReorderCurrent}
                      disabled={busyAction !== undefined || motorTestBusy}
                      data-testid="motor-reorder-guided-spin"
                    >
                      {motorTestBusy
                        ? 'Spinning…'
                        : guidedReorderAwaitingSpin
                          ? guidedReorderAutoSpin && guidedReorderStep > 0
                            ? 'Spin now'
                            : 'Spin'
                          : 'Spin again'}
                    </button>
                    <button
                      type="button"
                      style={buttonStyle()}
                      onClick={onCancelGuidedReorder}
                      data-testid="motor-reorder-guided-cancel"
                    >
                      Cancel identify
                    </button>
                  </div>
                  <label className="motor-reorder-autospin" data-testid="motor-reorder-guided-autospin">
                    <input
                      type="checkbox"
                      checked={guidedReorderAutoSpin}
                      onChange={(event) => onToggleGuidedReorderAutoSpin(event.target.checked)}
                    />
                    <span>Spin the next motor as soon as you pick a position (uncheck to spin every motor by hand)</span>
                  </label>
                </div>
              ) : (
                <div className="switch-exercise-controls" style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    style={buttonStyle('primary')}
                    onClick={onStartGuidedReorder}
                    disabled={
                      effectiveMotorOutputs.length === 0 ||
                      !propsRemovedAcknowledged ||
                      !testAreaAcknowledged ||
                      snapshot.connection.kind !== 'connected' ||
                      busyAction !== undefined
                    }
                    data-testid="motor-reorder-guided-start"
                  >
                    Run motor wizard
                  </button>
                </div>
              )}
              <details className="motor-reorder-manual" data-testid="motor-reorder-manual">
                <summary>Manual output mapping (optional)</summary>
                <p className="motor-reorder-manual__hint">
                  Only if you already know each motor’s output.
                </p>
                <div className="motor-reorder-table">
                <div className="motor-reorder-table__row motor-reorder-table__row--header">
                  <span>Motor</span>
                  <span>Current</span>
                  <span>Target</span>
                </div>
                {motorReorderRows.map((row) => (
                  <label key={`motor-reorder-row:${row.motorNumber}`} className="motor-reorder-table__row">
                    <strong>M{row.motorNumber}</strong>
                    <span>{row.currentOutputLabel}</span>
                    <select
                      value={motorReorderSelections[String(row.motorNumber)] ?? String(row.currentChannelNumber)}
                      onChange={(event) => onSelectionChange(row.motorNumber, event.target.value)}
                    >
                      {effectiveMotorOutputs.map((output) => (
                        <option key={`motor-reorder-option:${row.motorNumber}:${output.channelNumber}`} value={String(output.channelNumber)}>
                          OUT{output.channelNumber} · {output.functionLabel}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              </details>

              {motorReorderDuplicateChannels.length > 0 ? (
                <div className="bf-note bf-note--warning">
                  <p>Each motor must use a unique output. Resolve the duplicate selections on {motorReorderDuplicateChannels.map((channelNumber) => `OUT${channelNumber}`).join(', ')}.</p>
                </div>
              ) : null}

              <p className="bf-note motor-reorder__note">
                Reorder changes output pins, not spin direction.{' '}
                <InfoDot label="About reordering motors" testId="motor-reorder-info" wide>
                  <span className="info-dot-line">This changes which output pin carries each motor function. It does not infer or change ESC spin direction.</span>
                  <span className="info-dot-line">After applying a new order, rerun the guarded direction check and confirm the correct motor spins.</span>
                </InfoDot>
              </p>

              {guidedReorderCompleted && motorReorderChangedCount === 0 ? (
                <div className="bf-note" data-testid="motor-reorder-no-changes">
                  <p>Motor order already matches — no changes needed.</p>
                </div>
              ) : null}

              {/* Identifying the motors is only half the job — the order can be
                * right while a motor still spins backwards. The flow used to
                * end here silently, leaving the operator to notice the
                * Direction tab on their own. Once a run completes, hand them
                * the next step explicitly. Primary only when there is nothing
                * left to save, so it never competes with Save changes. */}
              {guidedReorderCompleted ? (
                <div className="bf-note bf-note--accent" data-testid="motor-reorder-next-step">
                  <p>
                    Order identified.{' '}
                    {motorReorderChangedCount > 0
                      ? 'Save the changes, then check that each motor spins the right way.'
                      : 'Next, check that each motor spins the right way.'}
                  </p>
                  <button
                    type="button"
                    style={buttonStyle(motorReorderChangedCount === 0 ? 'primary' : undefined)}
                    data-testid="motor-reorder-next-direction"
                    onClick={() => onTabChange('direction')}
                  >
                    Next: Check Motor Direction →
                  </button>
                </div>
              ) : null}

              {/* Inline, Cancel and Stage only mean something once a reorder is
                  under way; idle they were two dead buttons. */}
              {!inline || guidedReorderActive || guidedReorderCompleted || motorReorderChangedCount > 0 ? (
              <div className="switch-exercise-controls">
                <button type="button" style={buttonStyle()} onClick={onClose}>
                  Cancel
                </button>
                {/* Primary emphasis only after an identify run has produced
                 *  something to stage — an untested green button read as
                 *  "click me" before any motor had ever spun.
                 *
                 *  After a completed identify run this is a single "Save
                 *  changes" that stages AND writes without closing the dialog.
                 *  Staging used to close the dialog and hand the operator off
                 *  to Outputs to write, which read as two disjoint steps across
                 *  two screens. Outside that finish (manual edits, no identify
                 *  run yet) it stays the plain stage action so the shared
                 *  apply-bar can still batch reorder + reverse-mask into one
                 *  write. */}
                {guidedReorderCompleted && motorReorderChangedCount > 0 ? (
                  <button
                    type="button"
                    style={buttonStyle('primary')}
                    onClick={onSaveReorder}
                    disabled={!motorReorderCanStage || !canApplyMotorDrafts || busyAction !== undefined}
                    data-testid="motor-reorder-save"
                  >
                    {busyAction === 'motor-reorder:apply'
                      ? 'Saving…'
                      : busyAction === 'reboot-autopilot'
                        ? 'Rebooting…'
                        : `Save changes (${motorReorderChangedCount})`}
                  </button>
                ) : (
                  <button
                    type="button"
                    style={buttonStyle()}
                    onClick={onStageReorderDrafts}
                    disabled={!motorReorderCanStage}
                  >
                    {motorReorderChangedCount > 0 ? `Stage Reorder (${motorReorderChangedCount})` : 'Stage Reorder'}
                  </button>
                )}
              </div>
              ) : null}
            </div>
          </section>
        </div>
        ) : null}

        {/* Direction tab — per-motor spin buttons and the
         *  SERVO_BLH_RVMASK reverse toggles, all inside the same
         *  popout. Same safety acks gate spin as the Reorder tab. */}
        {motorDialogTab === 'direction' ? (
        <div className="motor-reorder-lightbox__direction" data-testid="motor-reorder-lightbox-direction">
          <section className="bf-gui-box">
            <div className="bf-gui-box__titlebar">
              <strong>Spin individual motors</strong>
            </div>
            <div className="bf-gui-box__body">
              <p className="bf-note">Click a motor to spin it.</p>
              {motorPreviewNodes.length > 0 ? (
                <div className="motor-mixer-preview motor-mixer-preview--dialog">
                  <svg viewBox="0 0 260 260" role="img" aria-label="Clickable motor map — click a motor to spin it">
                    <defs>
                      <marker id="spinArrowDirection" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
                        <path d="M 0 0 L 8 4 L 0 8 z" className="motor-mixer-preview__spin-head" />
                      </marker>
                    </defs>
                    <rect x="0" y="0" width="260" height="260" rx="18" className="motor-mixer-preview__backdrop" />
                    <line x1="130" y1="34" x2="130" y2="58" className="motor-mixer-preview__nose-arrow" />
                    <polygon points="130,18 122,36 138,36" className="motor-mixer-preview__nose-arrow" />
                    {vehicleShape === 'plane' ? <PlaneBodySilhouette /> : null}
                    {motorPreviewNodes.map((node) => {
                      const output = effectiveMotorOutputs.find(
                        (candidate) => candidate.motorNumber === node.motorNumber
                      )
                      const x = 130 + node.x * 82
                      const y = 130 + node.y * 82
                      const spinnable =
                        output !== undefined &&
                        propsRemovedAcknowledged &&
                        testAreaAcknowledged &&
                        snapshot.connection.kind === 'connected' &&
                        busyAction === undefined &&
                        !motorTestBusy
                      return (
                        <g
                          key={`motor-direction-node:${node.motorNumber}`}
                          className={`motor-mixer-preview__node ${output ? 'is-mapped' : 'is-empty'}${spinnable ? ' is-pickable' : ''}`}
                          onClick={spinnable ? () => onSpinSingleMotor(output.channelNumber) : undefined}
                          style={spinnable ? { cursor: 'pointer' } : undefined}
                          data-testid={`motor-direction-spin-${node.motorNumber}`}
                        >
                          <line x1="130" y1="130" x2={x} y2={y} className="motor-mixer-preview__arm" />
                          <circle cx={x} cy={y} r={node.stack ? 29 : 24} className="motor-mixer-preview__ring" />
                          {node.stack ? <circle cx={x} cy={y} r={19} className="motor-mixer-preview__stack" /> : null}
                          {node.spin ? (
                            <path
                              d={motorSpinArcPath(x, y, (node.stack ? 29 : 24) + 13, node.spin, motorOutwardAngleDeg(node.x, node.y))}
                              className="motor-mixer-preview__spin"
                              markerEnd="url(#spinArrowDirection)"
                            />
                          ) : null}
                          <text x={x} y={y + 4} textAnchor="middle" className="motor-mixer-preview__motor-number">
                            {node.motorNumber}
                          </text>
                          <text x={x} y={y + (node.stack ? 46 : 42)} textAnchor="middle" className="motor-mixer-preview__channel-label">
                            {output ? `OUT${output.channelNumber}` : 'UNMAPPED'}
                          </text>
                        </g>
                      )
                    })}
                    {vehicleShape !== 'plane' ? (
                      <>
                        <circle cx="130" cy="130" r="26" className="motor-mixer-preview__body" />
                        <text x="130" y="136" textAnchor="middle" className="motor-mixer-preview__center-label">
                          {motorPreviewGeometryMode.toUpperCase()}
                        </text>
                      </>
                    ) : null}
                  </svg>
                </div>
              ) : (
                <p className="bf-note">No mapped motor outputs are available to spin yet.</p>
              )}
              {leftFooter}
            </div>
          </section>
          <section className="bf-gui-box">
            <div className="bf-gui-box__titlebar">
              <strong>Reverse direction</strong>
            </div>
            <div className="bf-gui-box__body">
              {(() => {
                const rvmaskParam = selectParameterById(snapshot, 'SERVO_BLH_RVMASK')
                if (!rvmaskParam || effectiveMotorOutputs.length === 0) {
                  return (
                    <p className="bf-note">
                      Reverse toggles require a DShot ESC protocol and SERVO_BLH_RVMASK metadata. Set MOT_PWM_TYPE to a DShot value (4-7) first.
                    </p>
                  )
                }
                const currentMask = normalizeBitmaskValue(editedValues[rvmaskParam.id], rvmaskParam.value)
                const motPwmType = Math.round(
                  Number(editedValues.MOT_PWM_TYPE ?? readRoundedParameter(snapshot, 'MOT_PWM_TYPE') ?? 0)
                )
                const dshotEscParam = selectParameterById(snapshot, 'SERVO_DSHOT_ESC')
                const dshotEscType =
                  editedValues.SERVO_DSHOT_ESC !== undefined
                    ? Math.round(Number(editedValues.SERVO_DSHOT_ESC))
                    : dshotEscParam?.value
                const eligibility = resolveMotorReverseEligibility({ motPwmType, dshotEscType })
                const escOptions = dshotEscParam?.definition?.options ?? []
                return (
                  <div className="motor-reverse-card" data-testid="motor-reorder-direction-reverse">
                    <div className="switch-exercise-card__header">
                      <div>
                        <strong>Reverse motor direction</strong>
                        <p>
                          Flip a motor that spins the wrong way, over DShot.{' '}
                          {eligibility.canReverse ? 'Takes effect on reboot.' : eligibility.blockedReason}
                        </p>
                      </div>
                    </div>
                    {dshotEscParam && eligibility.isDShotProtocol ? (
                      <label
                        className={`motor-reverse-esctype${eligibility.escTypeConfigured ? '' : ' motor-reverse-esctype--warning'}`}
                        data-testid="motor-reorder-direction-esctype"
                      >
                        <span>
                          <span className="scoped-editor-field__title">ESC type</span>
                          <ParamIdHint parameter={dshotEscParam} />
                        </span>
                        <select
                          value={String(dshotEscType ?? 0)}
                          disabled={busyAction !== undefined}
                          onChange={(event) => setDraft('SERVO_DSHOT_ESC', event.target.value)}
                        >
                          {escOptions.map((option) => (
                            <option key={`servo-dshot-esc:${option.value}`} value={String(option.value)}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    <div className="motor-reverse-grid">
                      {effectiveMotorOutputs.map((output) => {
                        const bit = output.channelNumber - 1
                        const reversed = hasBitmaskFlag(currentMask, bit)
                        return (
                          <label
                            key={`motor-reorder-direction-reverse:${output.paramId}`}
                            className="motor-reverse-toggle"
                            data-testid={`motor-reorder-direction-reverse-${output.channelNumber}`}
                          >
                            <input
                              type="checkbox"
                              checked={reversed}
                              disabled={!eligibility.canReverse || busyAction !== undefined}
                              onChange={(event) =>
                                setDraft(rvmaskParam.id, String(toggleBitmaskFlag(currentMask, bit, event.target.checked)))
                              }
                            />
                            <span>
                              M{output.motorNumber ?? '?'} · OUT{output.channelNumber}
                              {reversed ? ' — reversed' : ''}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>
          </section>
        </div>
        ) : null}

        {/* Shared action bar — Apply writes the staged reorder / reverse
         *  drafts to the FC without closing the dialog, and Reboot lets the
         *  operator restart the controller so reboot-sensitive changes (e.g.
         *  reverse mask) take effect, all in one place. */}
        {/* Only once something is staged. An always-on disabled bar with a
         *  "stage something first" hint was a row of chrome for nothing. */}
        {motorReorderStagedCount > 0 || busyAction === 'motor-reorder:apply' || busyAction === 'reboot-autopilot' ? (
        <div className="motor-reorder-lightbox__apply-bar" data-testid="motor-reorder-apply-bar">
          <div className="switch-exercise-controls">
            <button
              type="button"
              style={buttonStyle(motorReorderStagedCount > 0 ? 'primary' : undefined)}
              onClick={onApplyAndRebootMotorDrafts}
              disabled={motorReorderStagedCount === 0 || !canApplyMotorDrafts || busyAction !== undefined}
              data-testid="motor-reorder-apply"
            >
              {busyAction === 'motor-reorder:apply'
                ? 'Writing…'
                : busyAction === 'reboot-autopilot'
                  ? 'Rebooting…'
                  : motorReorderStagedCount > 0
                    ? `Apply and reboot (${motorReorderStagedCount})`
                    : 'Apply and reboot'}
            </button>
          </div>
          {rebootRecommended ? (
            <small className="motor-reorder-lightbox__reboot-note" data-testid="motor-reorder-reboot-note">
              A change you applied needs a reboot to take effect. Reboot the flight controller, then re-check direction.
            </small>
          ) : null}
        </div>
        ) : null}
          </>
        )}
    </>
  )

  if (inline) {
    return <div className="motor-reorder-inline">{body}</div>
  }

  return (
    <div className="board-media-lightbox motor-reorder-lightbox" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="board-media-lightbox__frame motor-reorder-lightbox__frame" onClick={(event) => event.stopPropagation()}>
        {body}
      </div>
    </div>
  )
}
