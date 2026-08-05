import type { Lead, Question } from './survey-schema'

export interface QuestionGroup {
  /** Keyed by its first question, so a group survives a re-render. */
  key: string
  lead?: Lead
  questions: Question[]
}

/**
 * Folds a section's questions into the sub-groups its `lead` blocks mark out.
 * Questions before the first lead form an untitled opening group.
 */
export function groupByLead(questions: Question[]): QuestionGroup[] {
  const groups: QuestionGroup[] = []

  for (const question of questions) {
    if (question.lead || groups.length === 0) {
      groups.push({ key: question.key, lead: question.lead, questions: [question] })
    } else {
      groups[groups.length - 1].questions.push(question)
    }
  }

  return groups
}
