import { describe, expect, it } from 'vitest'
import { canAdvance, isEditable, nextStep, resumeStep, viewAt } from './steps.ts'

const c = (sagittal: number, coronal: number, axial: number) => ({ sagittal, coronal, axial })

describe('steps', () => {
  it('runs side, back, top, then submit', () => {
    expect([0, 1, 2].map((s) => viewAt(s as 0 | 1 | 2))).toEqual(['sagittal', 'coronal', 'axial'])
    expect(nextStep(0)).toBe(1)
    expect(nextStep(1)).toBe(2)
    expect(nextStep(2)).toBeNull()
  })

  it('allows Next only once the current view has paint', () => {
    expect(canAdvance(0, c(0, 0, 0))).toBe(false)
    expect(canAdvance(0, c(5, 0, 0))).toBe(true)
    expect(canAdvance(1, c(5, 0, 0))).toBe(false)
    expect(canAdvance(2, c(5, 5, 1))).toBe(true)
  })

  it('locks earlier views and keeps later ones closed', () => {
    expect(isEditable(1, 'coronal')).toBe(true)
    expect(isEditable(1, 'sagittal')).toBe(false)
    expect(isEditable(1, 'axial')).toBe(false)
  })

  it('resumes at the saved step, never past an unpainted view', () => {
    expect(resumeStep(2, c(3, 4, 0))).toBe(2)
    expect(resumeStep(1, c(3, 0, 0))).toBe(1)
    expect(resumeStep(2, c(3, 0, 0))).toBe(1)
    expect(resumeStep(2, c(0, 4, 0))).toBe(0)
    expect(resumeStep(undefined, c(3, 3, 3))).toBe(0)
    expect(resumeStep(7, c(3, 3, 3))).toBe(0)
  })
})
