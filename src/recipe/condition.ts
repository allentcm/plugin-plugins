/**
 * Condition evaluation for recipes.
 *
 * Conditions are small boolean expressions used by `if` guards, `if/then/else`
 * branches and loop guards. They support:
 *   - comparisons: ==  !=  >  <  >=  <=  contains  matches
 *   - boolean logic: && and || (left-to-right, no parentheses)
 *   - negation: a leading `!`
 *   - truthiness: a bare operand with no operator
 *
 * Operands may be `${...}` expressions, quoted strings, numbers, true/false/null,
 * or bare words (treated as string literals). Examples:
 *   ${status} != Done
 *   ${tickets.issues.length} > 0
 *   ${labels} contains urgent
 *   ${name} matches ^ENG-
 *   ${done} && !${blocked}
 */
import {interpolate, resolvePath} from './interpolate.js'
import {Context, RecipeValue} from './types.js'

/** Comparison operators, longest first so `>=` wins over `>` while scanning. */
const OPERATORS = ['>=', '<=', '==', '!=', '>', '<', 'contains', 'matches'] as const
type Operator = (typeof OPERATORS)[number]

/** Splits on a separator at the top level, ignoring `${...}` and quoted regions. */
function splitTopLevel(input: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let current = ''

  for (let i = 0; i < input.length; i++) {
    const char = input[i]
    if (quote) {
      current += char
      if (char === quote) quote = ''
      continue
    }

    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }

    if (char === '{' && input[i - 1] === '$') depth++
    else if (char === '}' && depth > 0) depth--

    if (depth === 0 && input.startsWith(separator, i)) {
      parts.push(current)
      current = ''
      i += separator.length - 1
      continue
    }

    current += char
  }

  parts.push(current)
  return parts
}

/** Finds a top-level comparison operator, returning the operands around it. */
function findComparison(term: string): undefined | {left: string; op: Operator; right: string} {
  for (const op of OPERATORS) {
    const parts = splitTopLevel(term, op)
    if (parts.length === 2) {
      // Word operators must be surrounded by whitespace to avoid matching substrings.
      if (/[a-z]/.test(op) && !(parts[0].endsWith(' ') && parts[1].startsWith(' '))) continue
      return {left: parts[0].trim(), op, right: parts[1].trim()}
    }
  }

  return undefined
}

/** Resolves a single operand to a concrete value. */
function resolveOperand(token: string, context: Context): RecipeValue {
  const trimmed = token.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed === 'null') return null
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed)
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1)
  }

  if (trimmed.includes('${')) {
    const full = trimmed.match(/^\$\{\s*([^}]+?)\s*\}$/)
    return full ? resolvePath(context, full[1]) : interpolate(trimmed, context)
  }

  return trimmed
}

function looselyEqual(a: RecipeValue, b: RecipeValue): boolean {
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a ?? null) === (b ?? null)
  }

  if (typeof a === 'object' || typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b)
  }

  return String(a) === String(b)
}

function truthy(value: RecipeValue): boolean {
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'string') return value !== '' && value !== 'false'
  return Boolean(value)
}

function compare(left: RecipeValue, op: Operator, right: RecipeValue): boolean {
  switch (op) {
    case '!=': {
      return !looselyEqual(left, right)
    }

    case '<': {
      return Number(left) < Number(right)
    }

    case '<=': {
      return Number(left) <= Number(right)
    }

    case '==': {
      return looselyEqual(left, right)
    }

    case '>': {
      return Number(left) > Number(right)
    }

    case '>=': {
      return Number(left) >= Number(right)
    }

    case 'contains': {
      if (Array.isArray(left)) return left.some((item) => looselyEqual(item, right))
      return String(left).includes(String(right))
    }

    case 'matches': {
      return new RegExp(String(right)).test(String(left))
    }
  }
}

function evaluateTerm(term: string, context: Context): boolean {
  let expression = term.trim()
  let negate = false
  while (expression.startsWith('!')) {
    negate = !negate
    expression = expression.slice(1).trim()
  }

  const comparison = findComparison(expression)
  const result = comparison
    ? compare(resolveOperand(comparison.left, context), comparison.op, resolveOperand(comparison.right, context))
    : truthy(resolveOperand(expression, context))

  return negate ? !result : result
}

/** Evaluates a full condition expression, honoring `||` then `&&` precedence. */
export function evaluateCondition(expression: string, context: Context): boolean {
  return splitTopLevel(expression, '||').some((orGroup) =>
    splitTopLevel(orGroup, '&&').every((andTerm) => evaluateTerm(andTerm, context)),
  )
}
