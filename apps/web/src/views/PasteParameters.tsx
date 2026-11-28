import { useCallback, useMemo, useState, type ReactElement } from 'react'

import type { ParameterState } from '@arduconfig/ardupilot-core'
import { StatusBadge, buttonStyle } from '@arduconfig/ui-kit'

export interface PasteParametersProps {
  parameters: readonly ParameterState[]
  setDraft: (paramId: string, value: string) => void
}

interface ParsedLine {
  param: string
  value: string
  valid: boolean
  reason?: string
}

function parseLines(text: string, knownParams: ReadonlySet<string>): ParsedLine[] {
  const results: ParsedLine[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) continue

    const sep = line.includes(',') ? ',' : /\s+/
    const parts = line.split(sep).map(s => s.trim()).filter(Boolean)
    if (parts.length < 2) {
      results.push({ param: line, value: '', valid: false, reason: 'need param, value' })
      continue
    }

    const [param, value] = parts
    const num = Number(value)
    if (!Number.isFinite(num)) {
      results.push({ param, value, valid: false, reason: `"${value}" is not a number` })
      continue
    }

    if (!knownParams.has(param)) {
      results.push({ param, value, valid: false, reason: 'unknown parameter' })
      continue
    }

    results.push({ param, value, valid: true })
  }
  return results
}

export function PasteParametersButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }): ReactElement {
  return (
    <button
      type="button"
      style={buttonStyle()}
      onClick={onClick}
      disabled={disabled}
      title="Paste param, value lines to stage multiple parameters at once."
    >
      Paste Params
    </button>
  )
}

export function PasteParametersPanel({ parameters, setDraft, onClose }: PasteParametersProps & { onClose: () => void }): ReactElement {
  const [text, setText] = useState('')

  const knownParams = useMemo(
    () => new Set(parameters.map(p => p.id)),
    [parameters]
  )

  const parsed = useMemo(() => parseLines(text, knownParams), [text, knownParams])
  const validCount = parsed.filter(l => l.valid).length
  const invalidCount = parsed.filter(l => !l.valid).length

  const handleStageAll = useCallback(() => {
    for (const line of parsed) {
      if (line.valid) setDraft(line.param, line.value)
    }
    setText('')
    onClose()
  }, [parsed, setDraft, onClose])

  const handleCancel = useCallback(() => {
    setText('')
    onClose()
  }, [onClose])

  return (
    <div className="paste-params" data-testid="paste-params">
      <textarea
        className="paste-params__input"
        data-testid="paste-params-input"
        rows={6}
        placeholder={'PARAM_NAME, value\nPARAM_NAME, value\n…'}
        value={text}
        onChange={e => setText(e.target.value)}
        spellCheck={false}
        autoFocus
      />
      {parsed.length > 0 ? (
        <div className="paste-params__preview">
          <div className="paste-params__stats">
            <StatusBadge tone={validCount > 0 ? 'success' : 'neutral'}>{validCount} valid</StatusBadge>
            {invalidCount > 0 ? <StatusBadge tone="danger">{invalidCount} invalid</StatusBadge> : null}
          </div>
          {invalidCount > 0 ? (
            <ul className="paste-params__errors">
              {parsed.filter(l => !l.valid).map((l, i) => (
                <li key={i}><code>{l.param}</code> — {l.reason}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="paste-params__actions">
        <button
          type="button"
          style={buttonStyle('primary')}
          disabled={validCount === 0}
          onClick={handleStageAll}
          data-testid="paste-params-stage"
        >
          Stage {validCount} parameter{validCount !== 1 ? 's' : ''}
        </button>
        <button
          type="button"
          style={buttonStyle()}
          onClick={handleCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
