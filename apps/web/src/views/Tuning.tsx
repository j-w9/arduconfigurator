import type { ReactNode } from 'react'
import { Panel } from '@arduconfig/ui-kit'

export type TuningStatusTone = 'neutral' | 'success' | 'warning' | 'danger'

export type TuningTaskId =
  | 'rates'
  | 'pid-gains'
  // Split off Filters: smoothing is a feel-versus-noise judgement, a notch
  // kills one measured frequency. Different jobs, and the notch's evidence
  // lives in Log Tuning.
  | 'notches'
  | 'filters'
  // The hover throttle flights (learned, or measured from a log).
  | 'hover'
  // SmallFastDrone fork features, when the firmware has any.
  | 'sfd'
  | 'autotune'
  | 'profiles'
  | 'log-tuning'
  | 'filter-review'
  | 'tuning-plan'
  // Plane tabs
  | 'plane-rates'
  | 'plane-tecs'
  | 'plane-nav'
  | 'plane-vtol'
  | 'plane-autotune'
  // Rover tabs
  | 'rover-steering'
  | 'rover-speed'
  | 'rover-limits'
  | 'rover-sailing'
  // Sub tabs
  | 'sub-attitude'
  | 'sub-depth'
  | 'sub-pilot'
  | 'sub-outputs'

export interface TuningTaskCard {
  id: TuningTaskId
  label: string
  value: string
  detail: string
  tone: TuningStatusTone
}

export interface TuningViewProps {
  taskCards: readonly TuningTaskCard[]
  activeTaskId: TuningTaskId
  activeTask: TuningTaskCard
  onSelectTask: (taskId: TuningTaskId) => void
  taskBodySlot: ReactNode
  noticeSlot?: ReactNode
}

export function TuningView(props: TuningViewProps) {
  const { taskCards, activeTaskId, onSelectTask, taskBodySlot, noticeSlot } = props

  return (
    <section className="grid one-up tuning-page">
      <Panel
        title="Tuning"
      >
        <div className="telemetry-stack telemetry-stack--tuning">
          {noticeSlot}

          <div className="tuning-workspace tuning-workspace--full">
            <div className="tuning-workspace__task tuning-task-deck">
              <div className="tab-strip" data-testid="tuning-task-nav">
                {taskCards.map((task) => (
                  <button
                    key={`tuning-task-nav:${task.id}`}
                    type="button"
                    data-testid={`tuning-tab-${task.id}`}
                    className={`tab-strip__tab${task.id === activeTaskId ? ' is-active' : ''}`}
                    onClick={() => onSelectTask(task.id)}
                  >
                    <span className="tab-strip__tab-title">{task.label}</span>
                  </button>
                ))}
              </div>

              {taskBodySlot}
            </div>
          </div>
        </div>
      </Panel>
    </section>
  )
}
