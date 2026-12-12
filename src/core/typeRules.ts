import type { Project, Token, TokenType, TypeRule } from './types'

export type TypeResolution =
  | { type: TokenType; source: 'override' }
  | { type: TokenType; source: 'rule'; ruleIds: string[] }
  | { type: undefined; source: 'conflict'; ruleIds: string[]; candidates: TokenType[] }
  | { type: undefined; source: 'none' }

function ruleMatches(rule: TypeRule, token: Token): boolean {
  if (rule.when.length === 0) return false
  return rule.when.every((c) => {
    const cell = token.cells[c.columnId]
    return cell !== undefined && 'wordId' in cell && cell.wordId === c.wordId
  })
}

/**
 * The whole row determines the type. Every rule whose conditions all match is
 * a candidate; the one matching the most cells wins. If the top candidates
 * disagree, the row has a conflict. An override always wins.
 */
export function resolveType(project: Project, token: Token): TypeResolution {
  if (token.typeOverride) return { type: token.typeOverride, source: 'override' }

  let best: TypeRule[] = []
  let bestScore = 0
  for (const rule of project.typeRules) {
    if (!ruleMatches(rule, token)) continue
    const score = rule.when.length
    if (score > bestScore) {
      best = [rule]
      bestScore = score
    } else if (score === bestScore) {
      best.push(rule)
    }
  }

  if (best.length === 0) return { type: undefined, source: 'none' }
  const candidates = [...new Set(best.map((r) => r.type))]
  const ruleIds = best.map((r) => r.id)
  if (candidates.length > 1) return { type: undefined, source: 'conflict', ruleIds, candidates }
  return { type: candidates[0]!, source: 'rule', ruleIds }
}
