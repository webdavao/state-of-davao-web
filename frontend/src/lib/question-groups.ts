import type { Lead, Question } from './survey-schema'

export interface QuestionGroup {
  /** Stable key for React, derived from the first question in the group. */
  key: string
  /** The sub-heading that opened this group, if any. */
  lead?: Lead
  questions: Question[]
}

/**
 * Folds a section's questions into the sub-groups its `lead` blocks mark out.
 *
 * A `lead` has always meant "a new sub-topic starts here" — it was just
 * rendered as a heading floating inside one long list, so a thirteen-question
 * step still read as a wall. Turning the same data into real groups is what
 * makes that step scan as three short ones, and it needs no schema change:
 * the boundaries are already written down.
 *
 * Questions before the first lead form an untitled opening group.
 */
export function groupByLead(questions: Question[]): QuestionGroup[] {
  const groups: QuestionGroup[] = []

  for (const question of questions) {
    const startsGroup = Boolean(question.lead) || groups.length === 0
    if (startsGroup) {
      groups.push({ key: question.key, lead: question.lead, questions: [question] })
    } else {
      groups[groups.length - 1].questions.push(question)
    }
  }

  return groups
}
