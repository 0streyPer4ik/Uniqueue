export const attemptTypes = ['subject', 'competence', 'mix', 'teacher', 'competenceGroup', 'course', 'semester', 'competenceSet', 'subjectGroup'] as const
export type AttemptType = typeof attemptTypes[number]
export function isAttemptType(value: unknown): value is AttemptType {
  return typeof value === 'string' && (attemptTypes as readonly string[]).includes(value)
}
export function validAttemptId(type: AttemptType, id: number): boolean {
  if (!Number.isSafeInteger(id) || id > 2147483647) return false
  if (type === 'mix') return id === 0
  if (id <= 0) return false
  if (type === 'course') return id <= 4
  if (type === 'semester') return id <= 8
  if (type === 'competenceGroup') return isCompetenceGroup(id)
  return true
}

// Stable IDs stored in student_attempt.attempt_type_id. Do not renumber.
export enum CompetenceGroup {
  ПК = 1,
  ОПК = 2,
  ОК = 3,
  УК = 4,
}

export function isCompetenceGroup(id: number): id is CompetenceGroup {
  return Number.isInteger(id) && typeof CompetenceGroup[id] === 'string'
}

export function competenceGroupIds(): CompetenceGroup[] {
  return Object.values(CompetenceGroup).filter((value): value is CompetenceGroup => typeof value === 'number')
}

export function competenceGroupName(code: string): string {
  return String(code).trim().toUpperCase().split(/[-–—\s]/)[0] || ''
}
