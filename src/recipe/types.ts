/**
 * Type definitions for the recipe system.
 *
 * A recipe is a small, declarative document that chains multiple CLI commands
 * together with basic control flow (conditions and loops) and JSON operations.
 * Recipes are stored as JSON so they can be imported and exported easily.
 */

/** A captured value can be any JSON-serializable value returned by a step. */
export type RecipeValue = unknown

/** The bag of variables that flows through a recipe as it executes. */
export type Context = Record<string, RecipeValue>

/**
 * Runs a CLI command and captures the result.
 *
 * Use `run` to invoke a command in this CLI (the value returned by the command
 * is captured) or `exec` to run an arbitrary shell command (stdout is captured).
 */
export interface CommandStep {
  /** Positional arguments and flags passed to the command. Each is interpolated. */
  args?: RecipeValue[]
  /** Variable name to store the command result under. */
  capture?: string
  /** Shell command to execute. Mutually exclusive with `run`. */
  exec?: string
  /** Guard expression. The step only runs when this evaluates to true. */
  if?: string
  /** When using `exec`, parse stdout as JSON before capturing it. */
  json?: boolean
  /** Command id in this CLI to run, e.g. `plugins:install`. Mutually exclusive with `exec`. */
  run?: string
  /** Suppress printing the command output. */
  silent?: boolean
}

/** Assigns a (possibly computed) value to a variable — a basic JSON operation. */
export interface SetStep {
  if?: string
  /** Variable name to assign. */
  set: string
  /** Value to assign. Strings are interpolated; `${...}` resolves JSON paths. */
  value: RecipeValue
}

/** Prints a message, with `${...}` placeholders interpolated. */
export interface LogStep {
  if?: string
  /** Message to print. */
  log: string
}

/** A branch: run `then` when `if` is true, otherwise run `else`. */
export interface IfStep {
  else?: Step[]
  /** Condition expression, e.g. `${status} != Done`. */
  if: string
  then: Step[]
}

/** Iterates over an array, running nested steps once per element. */
export interface ForEachStep {
  /** Variable name bound to the current element (default `item`). `<as>_index` is also bound. */
  as?: string
  /** Expression resolving to the array to iterate, e.g. `${tickets.issues}`. */
  forEach: string
  if?: string
  steps: Step[]
}

/** Repeats nested steps a fixed number of times. */
export interface RepeatStep {
  /** Variable name bound to the current iteration index (default `i`). */
  as?: string
  if?: string
  /** Number of iterations (or an expression resolving to one). */
  repeat: number | string
  steps: Step[]
}

export type Step = CommandStep | ForEachStep | IfStep | LogStep | RepeatStep | SetStep

/** A complete recipe document. */
export interface Recipe {
  /** Human-readable description of what the recipe does. */
  description?: string
  /** Unique recipe name. Used as the file name in the recipe store. */
  name: string
  /** Ordered list of steps to execute. */
  steps: Step[]
  /** Default variables, overridable at run time with `--var`. */
  vars?: Context
  /** Optional recipe version string. */
  version?: string
}
