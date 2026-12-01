export const attemptTypes = ['subject', 'competence', 'mix', 'teacher', 'competenceGroup'] as const
export type AttemptType = typeof attemptTypes[number]
export function isAttemptType(value: unknown): value is AttemptType {
  return typeof value === 'string' && (attemptTypes as readonly string[]).includes(value)
}
export function validAttemptId(type: AttemptType, id: number): boolean {
  return Number.isSafeInteger(id) && id <= 2147483647 && (type === 'mix' ? id === 0 : id > 0)
}
