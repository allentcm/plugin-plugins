/**
 * Variable interpolation and JSON path resolution for recipes.
 *
 * Recipes reference variables with `${...}` placeholders. The expression inside
 * is a JSON path that supports dot access, array indexing, the `length` keyword,
 * quoted keys, and `[*]` wildcard projection over arrays.
 *
 * Examples:
 *   ${assignee}                  -> the value of `assignee`
 *   ${tickets.issues[0].key}     -> first issue key
 *   ${tickets.issues.length}     -> number of issues
 *   ${tickets.issues[*].key}     -> array of every issue key
 *   ${meta["full name"]}         -> value of a key containing a space
 */
import {Context, RecipeValue} from './types.js'

type PathToken = number | string

/** Matches a string that is exactly one `${...}` expression. */
const FULL_EXPRESSION = /^\$\{\s*([^}]+?)\s*\}$/
/** Matches every `${...}` expression embedded in a larger string. */
const EMBEDDED_EXPRESSION = /\$\{\s*([^}]+?)\s*\}/g

/** Splits a path like `a.b[0].c` or `items[*].name` into ordered tokens. */
function tokenize(path: string): PathToken[] {
  const tokens: PathToken[] = []
  let buffer = ''
  const flush = (): void => {
    if (buffer !== '') {
      tokens.push(buffer)
      buffer = ''
    }
  }

  for (let i = 0; i < path.length; i++) {
    const char = path[i]
    if (char === '.') {
      flush()
    } else if (char === '[') {
      flush()
      const end = path.indexOf(']', i)
      if (end === -1) {
        buffer += char
        continue
      }

      const inner = path.slice(i + 1, end).trim()
      if ((inner.startsWith('"') && inner.endsWith('"')) || (inner.startsWith("'") && inner.endsWith("'"))) {
        tokens.push(inner.slice(1, -1))
      } else if (/^\d+$/.test(inner)) {
        tokens.push(Number(inner))
      } else {
        tokens.push(inner)
      }

      i = end
    } else {
      buffer += char
    }
  }

  flush()
  return tokens
}

/** Walks `value` following `tokens`, recursing into `*` as a projection. */
function resolveTokens(value: RecipeValue, tokens: PathToken[]): RecipeValue {
  if (tokens.length === 0) return value
  if (value === null || value === undefined) return undefined

  const [head, ...rest] = tokens

  if (head === '*') {
    if (!Array.isArray(value)) return undefined
    return value.map((item) => resolveTokens(item, rest))
  }

  if (head === 'length' && (Array.isArray(value) || typeof value === 'string')) {
    return resolveTokens(value.length, rest)
  }

  if (Array.isArray(value)) {
    const index = typeof head === 'number' ? head : Number(head)
    return Number.isInteger(index) ? resolveTokens(value[index], rest) : undefined
  }

  if (typeof value === 'object') {
    return resolveTokens((value as Record<string, RecipeValue>)[String(head)], rest)
  }

  return undefined
}

/** Resolves a JSON path expression (the bit inside `${...}`) against the context. */
export function resolvePath(context: Context, path: string): RecipeValue {
  return resolveTokens(context, tokenize(path.trim()))
}

function stringify(value: RecipeValue): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

/**
 * Interpolates `${...}` placeholders in a string.
 *
 * When the entire string is a single expression the raw resolved value is
 * returned (so arrays, numbers and objects survive). Otherwise every embedded
 * expression is stringified in place.
 */
export function interpolate(input: string, context: Context): RecipeValue {
  const full = input.match(FULL_EXPRESSION)
  if (full) return resolvePath(context, full[1])
  return input.replaceAll(EMBEDDED_EXPRESSION, (_match, expr: string) => stringify(resolvePath(context, expr)))
}

/** Recursively interpolates every string contained in a value. */
export function interpolateDeep(value: RecipeValue, context: Context): RecipeValue {
  if (typeof value === 'string') return interpolate(value, context)
  if (Array.isArray(value)) return value.map((item) => interpolateDeep(item, context))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, RecipeValue>).map(([key, val]) => [key, interpolateDeep(val, context)]),
    )
  }

  return value
}

/** Interpolates a value and coerces the result to a single CLI argument string. */
export function toArg(value: RecipeValue, context: Context): string {
  return stringify(typeof value === 'string' ? interpolate(value, context) : interpolateDeep(value, context))
}
