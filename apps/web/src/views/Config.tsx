import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import type { ParameterState } from '@arduconfig/ardupilot-core'
import { Panel, StatusBadge, buttonStyle } from '@arduconfig/ui-kit'

import { ImuMaskField } from './ImuMaskField'
import { InfoDot } from './InfoDot'
import { ParamInfoBubble } from './ParamInfoBubble'
import {
  ScopedField,
  ScopedSelectField,
  ScopedBitmaskField,
  ScopedCheckboxField,
  optionLabelsFitChips,
  type ScopedFieldDraftMap
} from './ScopedField'

// BF-style "Configuration" catch-all surface. Mission Planner and BF
// both collect a grab-bag of baseline knobs here: board orientation,
// arming behavior, identity, beeper, statistics. None of these warrant
// their own tab on their own, but together they're the "everything
// else" surface operators expect after the main workflow tabs.
//
// Editable fields surface through the shared scoped editors so they
// pick up the staged-red + "was X" treatment automatically. Statistics
// stays read-only — those are lifetime counters reported by the FC,
// not configuration knobs the operator can change.

export interface ConfigSectionField {
  /** Parameter id to read from the snapshot. */
  paramId: string
  /** Short label for read-only rows + the missing-row placeholder.
   *  Editable fields prefer the catalog label when available. */
  label: string
  /** Optional unit suffix for read-only display values. */
  unit?: string
  /** Decimal places for read-only float values. Editable fields go
   *  through the shared float formatter from param-metadata. */
  digits?: number
  /**
   * Keep this field in the same grid cell as its neighbours carrying the same
   * group id, stacked vertically.
   *
   * The card flows one field per cell, left to right, so two fields that only
   * make sense together (RSSI source and the channel it reads) could land in
   * different columns with something tall between them — the channel ended up
   * under the protocol list, four columns away from the source. Consecutive
   * fields sharing a group render as one cell instead.
   */
  group?: string
  /**
   * A purpose-built editor in place of the generic metadata dispatch:
   * `checkbox` renders a 0/1 enum as one box captioned with `label` (Active
   * IMU); `imu-mask` renders a per-IMU bitmask as one small box per IMU
   * (INS_FAST_SAMPLE).
   */
  editor?: 'checkbox' | 'imu-mask'
  /** Force an enum's editor: a dropdown even when its options would fit as chips. */
  layout?: 'select' | 'chips'
  /**
   * Named values computed from other params, in place of the metadata's own
   * (FSTRATE_DIV offered as the PID loop rates the gyro rate allows). The
   * editor also takes `label` as its caption.
   */
  options?: ReadonlyArray<{ value: number; label: string; description?: string }>
  /** Hide this field unless the predicate returns true. Receives a lookup that
   *  returns the EFFECTIVE value of any param (draft if staged, else synced). */
  showWhen?: (effectiveValue: (paramId: string) => number | undefined) => boolean
}

/** Config category ids — the top tab groups. */
export type ConfigCategoryId =
  | 'airframe'
  | 'initial-tune'
  | 'calibration'
  | 'sensors'
  // Peripheral groups. These render on the dedicated Peripherals tab rather
  // than under Config — same section/category machinery, a second ConfigView
  // instance fed the peripheral half of the section list.
  | 'gps'
  | 'compass'
  | 'gimbal'
  | 'flow-lidar'
  | 'alerts'
  | 'relays'
  | 'external-vision'
  | 'rc'
  | 'flight-modes'
  | 'arming'
  | 'power'
  | 'system'

export interface ConfigCategory {
  id: ConfigCategoryId
  label: string
}

// Tab order across the top of the Config surface. One calm group at a time
// instead of 14 stacked cards.
//
// RC and Arming used to share one "RC & Arming" tab. Field report: they are
// unrelated jobs that happen to both involve the pilot — an operator wiring a
// receiver is not thinking about pre-arm checks, and an operator debugging a
// refused arm is not thinking about RSSI. Splitting them means the RC tab can
// lead with the two knobs that are prerequisites for the radio working at all
// (protocol + options) instead of burying them under someone else's card.
export const CONFIG_CATEGORIES: readonly ConfigCategory[] = [
  // "Airframe" alone undersold it: this tab carries frame class/type and board
  // orientation AND the whole power train -- ESC protocol, DShot rate, BLHeli,
  // motor poles, reverse mask. Someone looking for ESC settings had no reason to
  // open a tab called Airframe.
  { id: 'airframe', label: 'Airframe & Powertrain' },
  // The starting point for a new build (prop size, cells): set once, before
  // the first flight, so it sits with the airframe rather than in Tuning.
  // Copter only; the category shows only when its section exists.
  { id: 'initial-tune', label: 'Initial Tune' },
  { id: 'sensors', label: 'Sensors' },
  // The bench calibrations, right after the sensors they calibrate.
  { id: 'calibration', label: 'Calibration' },
  // Peripherals-tab groups, in the order a build is worked through: the
  // position sources first, then the payloads hanging off them.
  { id: 'gps', label: 'GPS' },
  { id: 'compass', label: 'Compass' },
  { id: 'gimbal', label: 'Camera & Gimbal' },
  { id: 'flow-lidar', label: 'Flow & Lidar' },
  // Notification hardware and switched outputs came from the Servos tab: an LED
  // strip and a relay are things wired to the board, not servo setup.
  { id: 'alerts', label: 'LEDs & Buzzer' },
  { id: 'relays', label: 'Relays' },
  { id: 'external-vision', label: 'External Vision' },
  // Arming checks and arm/disarm behaviour sit with RC: the arm switch is an
  // RC function. Flight modes live on the Receiver tab only.
  { id: 'rc', label: 'RC & Arming' },
  // The battery panel is a card under System: on its own it was a thin tab.
  { id: 'system', label: 'System' }
]

/**
 * Categories folded into another tab. The ids stay, so a section, a search
 * hit or a guided-setup jump that names the old category still lands in the
 * right place.
 */
const CATEGORY_FOLD: Partial<Record<ConfigCategoryId, ConfigCategoryId>> = {
  arming: 'rc',
  power: 'system'
}

function foldCategory(category: ConfigCategoryId | undefined): ConfigCategoryId | undefined {
  return category === undefined ? undefined : CATEGORY_FOLD[category] ?? category
}

export interface ConfigSection {
  id: string
  title: string
  description: string
  fields: readonly ConfigSectionField[]
  /** Which top-tab group this section belongs to. */
  category?: ConfigCategoryId
  /** True = read-only data list (used for STAT_* counters). */
  readOnly?: boolean
  /** True = the section is a placeholder; render a "planned" badge
   *  in place of the field grid. */
  planned?: boolean
  /**
   * Span the full width instead of sitting in one ~360px column.
   *
   * The grid is CSS multicolumn, which is right for cards that are a handful of
   * fields. A section hosting a whole panel (Power) gets squeezed into one
   * narrow column and turns into a tall scroll with the rest of the row empty.
   */
  wide?: boolean
  /**
   * Optional node beside the card title, for a state that needs attention
   * (a low battery, say). The title row carries nothing when all is well.
   */
  badge?: ReactNode
  /**
   * A purpose-built editor for a field, by parameter id, in place of the
   * generic one (the ESC card's motor-only bidirectional-DShot boxes). The
   * field stays in `fields`, so it keeps its place and its apply scope.
   */
  fieldEditors?: Readonly<Record<string, ReactNode>>
  /** Optional node rendered below the field grid — used for one-click
   *  helpers (e.g. the ESC section's "enable bidirectional DShot" button)
   *  and contextual warnings the generic field editors can't express. */
  footer?: ReactNode
}

export interface ConfigViewProps {
  sections: readonly ConfigSection[]
  /** Panel heading. Defaults to the Config tab's own copy — the Peripherals
   *  tab renders the same surface over a different slice of sections. */
  title?: string
  subtitle?: string
  /** DOM id on the wrapper, so two instances never collide. */
  panelId?: string
  /**
   * Open this category, when something outside asks for it.
   *
   * The guided setup routes to a panel that lives inside a category (Power,
   * Flight Modes), and only the ACTIVE category is rendered — so without this
   * the jump lands on whichever category the tab was last on and the panel it
   * wanted is not in the DOM at all.
   */
  requestedCategory?: ConfigCategoryId
  /** Bumped with each request, so asking for the category already requested
   *  (after the operator moved off it) is honoured too. */
  requestedCategoryNonce?: number
  parametersById: ReadonlyMap<string, ParameterState>
  // -------- editable-state plumbing (mirrors the OSD tab) ----------
  editedValues: Record<string, string>
  onEditChange: (paramId: string, value: string) => void
  draftStatusById: ScopedFieldDraftMap
  stagedCount: number
  invalidCount: number
  draftCount: number
  canApply: boolean
  isApplying: boolean
  isBusy: boolean
  onApply: () => void
  onRevert: () => void
}

function formatReadOnlyValue(
  parameter: ParameterState | undefined,
  field: ConfigSectionField
): string {
  if (!parameter) return '—'
  const raw = parameter.value
  if (raw === undefined || !Number.isFinite(raw)) return '—'
  const digits = field.digits ?? (Number.isInteger(raw) ? 0 : 2)
  const text = raw.toFixed(digits)
  return field.unit ? `${text} ${field.unit}` : text
}

// A field carries an unsaved edit when its draft status is staged or invalid.
function fieldHasUnsaved(draftStatusById: ScopedFieldDraftMap, paramId: string): boolean {
  const status = draftStatusById.get(paramId)?.status
  return status === 'staged' || status === 'invalid'
}

export function ConfigView(props: ConfigViewProps) {
  const {
    sections: rawSections,
    title = 'Setup',
    // No default subtitle: the page title is enough under the tab of the
    // same name.
    subtitle,
    panelId = 'setup-panel-config',
    requestedCategory,
    requestedCategoryNonce,
    parametersById,
    editedValues,
    onEditChange,
    draftStatusById,
    stagedCount,
    invalidCount,
    draftCount,
    canApply,
    isApplying,
    isBusy,
    onApply,
    onRevert
  } = props

  const sections = useMemo(
    () => rawSections.map((section) => ({ ...section, category: foldCategory(section.category) })),
    [rawSections]
  )
  // Categories that actually have sections for this vehicle/build — an empty
  // group never gets a tab.
  const presentCategories = useMemo(
    () => CONFIG_CATEGORIES.filter((category) => sections.some((section) => section.category === category.id)),
    [sections]
  )

  const [activeCategory, setActiveCategory] = useState<ConfigCategoryId>(presentCategories[0]?.id ?? 'airframe')
  // A request from outside wins once, and then the operator's own clicks do:
  // this only fires when the requested category CHANGES, so it never fights
  // the tab strip.
  useEffect(() => {
    if (requestedCategory !== undefined) {
      setActiveCategory(foldCategory(requestedCategory) ?? requestedCategory)
    }
  }, [requestedCategory, requestedCategoryNonce])
  // Keep the active tab valid if the section set changes under us.
  const effectiveCategory = presentCategories.some((category) => category.id === activeCategory)
    ? activeCategory
    : presentCategories[0]?.id ?? 'airframe'

  // Which categories hold an unsaved edit, for the tab dot — so a staged change
  // on a tab you're not looking at is never invisible.
  const unsavedByCategory = useMemo(() => {
    const set = new Set<ConfigCategoryId>()
    for (const section of sections) {
      if (!section.category || section.readOnly) continue
      if (section.fields.some((field) => fieldHasUnsaved(draftStatusById, field.paramId))) {
        set.add(section.category)
      }
    }
    return set
  }, [sections, draftStatusById])

  const visibleSections = useMemo(
    () => sections.filter((section) => (section.category ?? 'system') === effectiveCategory),
    [sections, effectiveCategory]
  )

  // A group holding ONE card gets the width instead of a 360px column.
  //
  // The multicolumn grid is right when a tab holds several cards — they pack
  // and short ones tuck under tall ones. With a single card it just made a tall
  // single-file list of fields with most of the screen empty, which is all
  // scrolling and no reason: RC and Arming on Config, and every Peripherals
  // sub-tab, which holds exactly one card by construction.
  const spreadWide = visibleSections.length === 1

  const effectiveValue = useCallback(
    (paramId: string): number | undefined => {
      const draft = editedValues[paramId]
      if (draft !== undefined) return Number(draft)
      return parametersById.get(paramId)?.value
    },
    [editedValues, parametersById]
  )

  // One editable field row (or the "(not reported)" placeholder).
  function renderField(field: ConfigSectionField, fieldEditors?: Readonly<Record<string, ReactNode>>): ReactNode {
    if (field.showWhen && !field.showWhen(effectiveValue)) return null
    const reported = parametersById.get(field.paramId)
    // A parameter the catalog has no entry for (BRD_BOOT_DELAY) titled itself
    // with its raw id and had no "i". The section's own label and unit stand
    // in, so it reads like its neighbours and the "i" still names the id.
    let parameter =
      reported && !reported.definition
        ? {
            ...reported,
            definition: { id: reported.id, label: field.label, description: '', category: 'config', unit: field.unit }
          }
        : reported
    const custom = parameter ? fieldEditors?.[field.paramId] : undefined
    if (custom !== undefined && custom !== null) {
      return (
        <div key={field.paramId} className="config-section__field-row">
          {custom}
        </div>
      )
    }
    if (!parameter) {
      return (
        <div
          key={field.paramId}
          className="config-section__missing-row"
          data-testid={`config-field-missing-${field.paramId}`}
        >
          <span>{field.label}</span>
          {/* Same "i" affordance as a live row rather than a bare id string: the
              parameter is absent from this firmware, so the wiki deep link is
              the only place left to find out what it would have done. */}
          <ParamInfoBubble
            paramId={field.paramId}
            label={field.label}
            testId={`config-field-info-${field.paramId}`}
          />
          <span className="config-section__missing-value">— (not reported)</span>
        </div>
      )
    }
    const options = field.options ?? parameter.definition?.options ?? []
    const hasOptions = options.length > 0
    if (field.options && parameter.definition) {
      parameter = { ...parameter, definition: { ...parameter.definition, label: field.label, options: [...field.options] } }
    }
    const editor =
      field.editor === 'imu-mask' ? (
        <ImuMaskField
          parameter={parameter}
          editedValues={editedValues}
          onChange={onEditChange}
          draftStatusById={draftStatusById}
        />
      ) : field.editor === 'checkbox' ? (
        <ScopedCheckboxField
          parameter={parameter}
          liveValue={parameter.value}
          editedValues={editedValues}
          onChange={onEditChange}
          draftStatusById={draftStatusById}
          testId={`config-checkbox-${parameter.id}`}
          // The card title names the setting; each box is just "IMU 1".
          caption={field.label}
          showTitle={false}
        />
      ) : parameter.definition?.bitmask && hasOptions ? (
        <ScopedBitmaskField
          parameter={parameter}
          liveValue={parameter.value}
          editedValues={editedValues}
          onChange={onEditChange}
          draftStatusById={draftStatusById}
        />
      ) : hasOptions ? (
        <ScopedSelectField
          parameter={parameter}
          liveValue={parameter.value}
          editedValues={editedValues}
          onChange={onEditChange}
          draftStatusById={draftStatusById}
          // Chips only when every option fits on one line; a long-labelled
          // enum is a dropdown rather than a stack of wrapped chips.
          layout={field.layout ?? (optionLabelsFitChips(options) ? 'chips' : 'select')}
        />
      ) : (
        <ScopedField
          parameter={parameter}
          liveValue={parameter.value}
          editedValues={editedValues}
          onChange={onEditChange}
          draftStatusById={draftStatusById}
          stepFallback={field.unit === 'rad' ? 0.001 : 1}
        />
      )
    // No sibling bubble: the Scoped* editor renders its own inline "i" (raw
    // id, description, range) right after the label, and a second dot beside
    // it read as two controls for one field.
    return (
      <div key={field.paramId} className="config-section__field-row">
        {editor}
      </div>
    )
  }

  /** Render fields in order, collapsing a run that shares a `group` into one
   *  cell so they stack together instead of flowing apart. */
  function renderFields(
    fields: readonly ConfigSectionField[],
    fieldEditors?: Readonly<Record<string, ReactNode>>
  ): ReactNode[] {
    const out: ReactNode[] = []
    for (let index = 0; index < fields.length; index += 1) {
      const field = fields[index]
      if (field.group === undefined) {
        out.push(renderField(field, fieldEditors))
        continue
      }
      const run = [field]
      while (index + 1 < fields.length && fields[index + 1].group === field.group) {
        index += 1
        run.push(fields[index])
      }
      out.push(
        <div className="config-section__field-group" key={`group:${field.group}`}>
          {run.map((grouped) => renderField(grouped, fieldEditors))}
        </div>
      )
    }
    return out
  }

  return (
    <div id={panelId}>
      <Panel title={title} subtitle={subtitle}>
        {presentCategories.length > 1 ? (
          <div className="tab-strip config-category-nav" data-testid="config-category-nav" role="tablist">
            {presentCategories.map((category) => {
              const isActive = category.id === effectiveCategory
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`tab-strip__tab${isActive ? ' is-active' : ''}`}
                  data-testid={`config-category-${category.id}`}
                  onClick={() => setActiveCategory(category.id)}
                >
                  <span className="tab-strip__tab-title">{category.label}</span>
                  {unsavedByCategory.has(category.id) ? (
                    <span className="config-category-nav__dot" title="Unsaved changes in this group" aria-label="unsaved changes" />
                  ) : null}
                </button>
              )
            })}
          </div>
        ) : null}

        <div
          className={`config-grid${spreadWide ? ' config-grid--wide' : ''} config-grid--cat-${effectiveCategory}`}
          // The guided Airframe step scrolls here.
          id={effectiveCategory === 'airframe' ? 'setup-panel-airframe' : undefined}
          data-testid="config-section-grid"
        >
          {visibleSections.map((section) => (
            <article
              key={section.id}
              className={`config-section${section.planned ? ' config-section--planned' : ''}${section.readOnly ? ' config-section--readonly' : ''}${section.wide ? ' config-section--wide' : ''} config-section--id-${section.id}`}
              data-testid={`config-section-${section.id}`}
            >
              <header className="config-section__header">
                {/* One line: the title, its "i" (the card's explanation, which
                    used to be prose under it), and a badge only when there is
                    something to flag. */}
                <strong>{section.title}</strong>
                {section.description ? (
                  <InfoDot label={`About ${section.title}`} testId={`config-section-info-${section.id}`} wide>
                    {section.description}
                  </InfoDot>
                ) : null}
                {section.planned ? (
                  <span className="config-section__badge"><StatusBadge tone="warning">planned</StatusBadge></span>
                ) : section.readOnly ? (
                  <span className="config-section__badge"><StatusBadge tone="neutral">read-only</StatusBadge></span>
                ) : section.badge ? (
                  <span className="config-section__badge">{section.badge}</span>
                ) : null}
              </header>

              {section.planned ? null : section.readOnly ? (
                <dl className="config-section__values">
                  {section.fields.map((field) => {
                    const parameter = parametersById.get(field.paramId)
                    return (
                      <div key={field.paramId} className="config-section__value-row">
                        <dt>
                          <span>{field.label}</span>
                          {/* Read-only rows carried the raw id as a bare second
                              line while every editable row beside them offered
                              the "i". Same affordance here, so a read-only
                              value is just as traceable to its parameter. */}
                          <ParamInfoBubble
                            paramId={field.paramId}
                            label={field.label}
                            description={parameter?.definition?.description}
                            testId={`config-field-info-${field.paramId}`}
                          />
                        </dt>
                        <dd>{formatReadOnlyValue(parameter, field)}</dd>
                      </div>
                    )
                  })}
                </dl>
              ) : section.fields.length > 0 ? (
                // Every field in the card's grid. There used to be a per-card
                // "Advanced N" fold here; the operator asked for every field
                // shown, laid out cleanly, rather than a click to reach a few.
                <div className="config-section__editors">{renderFields(section.fields, section.fieldEditors)}</div>
              ) : null}
              {!section.planned && section.footer ? (
                // A card that is all footer (Flight modes, Battery) has no field
                // grid to separate it from, so no rule and no gap above it.
                <div
                  className={`config-section__footer${section.fields.length === 0 ? ' config-section__footer--bare' : ''}`}
                >
                  {section.footer}
                </div>
              ) : null}
            </article>
          ))}
        </div>

        <div className="config-toolbar" data-testid="config-toolbar">
          <div className="config-toolbar__status">
            <span>{stagedCount} staged</span>
            <span>{invalidCount} invalid</span>
          </div>
          <button
            type="button"
            style={buttonStyle('primary')}
            onClick={onApply}
            disabled={isBusy || stagedCount === 0 || invalidCount > 0 || !canApply}
            data-testid="config-apply"
          >
            {isApplying ? 'Applying…' : `Apply ${title} (${stagedCount})`}
          </button>
          <button
            type="button"
            style={buttonStyle()}
            onClick={onRevert}
            disabled={isBusy || draftCount === 0}
            data-testid="config-revert"
          >
            Revert
          </button>
        </div>
      </Panel>
    </div>
  )
}
