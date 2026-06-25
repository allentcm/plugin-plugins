/* eslint-disable no-await-in-loop */
/**
 * The recipe execution engine.
 *
 * Steps run sequentially, threading a single mutable variable context through
 * commands, conditions, loops and JSON operations. The engine is decoupled from
 * oclif via the {@link RecipeRunner} interface so it can be unit tested with
 * fakes.
 */
import {evaluateCondition} from './condition.js'
import {ShellResult} from './exec.js'
import {interpolate, interpolateDeep, toArg} from './interpolate.js'
import {
  CommandStep,
  Context,
  ForEachStep,
  IfStep,
  LogStep,
  Recipe,
  RecipeValue,
  RepeatStep,
  SetStep,
  Step,
} from './types.js'

/** Side-effecting capabilities the engine needs, injected by the caller. */
export interface RecipeRunner {
  /** When true, commands are logged but never executed. */
  dryRun?: boolean
  /** Runs an arbitrary shell command and captures its output. */
  exec(command: string): Promise<ShellResult>
  /** Prints a line of output. */
  log(message: string): void
  /** Runs a command in this CLI and returns its result. */
  runCommand(id: string, argv: string[]): Promise<RecipeValue>
}

export interface RunResult {
  /** Number of commands and log steps executed. */
  steps: number
  /** Final variable context after the recipe finished. */
  vars: Context
}

interface RunState {
  steps: number
}

function isForEach(step: Step): step is ForEachStep {
  return 'forEach' in step
}

function isRepeat(step: Step): step is RepeatStep {
  return 'repeat' in step
}

function isIf(step: Step): step is IfStep {
  return 'then' in step
}

function isSet(step: Step): step is SetStep {
  return 'set' in step
}

function isLog(step: Step): step is LogStep {
  return 'log' in step
}

function isCommand(step: Step): step is CommandStep {
  return 'run' in step || 'exec' in step
}

async function executeCommand(
  step: CommandStep,
  context: Context,
  runner: RecipeRunner,
  state: RunState,
): Promise<void> {
  state.steps++

  if (step.run) {
    const id = String(interpolate(step.run, context))
    const argv = (step.args ?? []).map((arg) => toArg(arg, context))
    if (runner.dryRun) {
      runner.log(`[dry-run] ${[id, ...argv].join(' ')}`)
      return
    }

    const result = await runner.runCommand(id, argv)
    if (step.capture) context[step.capture] = result
    return
  }

  if (step.exec) {
    const command = String(interpolate(step.exec, context))
    if (runner.dryRun) {
      runner.log(`[dry-run] $ ${command}`)
      return
    }

    const {stdout} = await runner.exec(command)
    const output = stdout.trim()
    if (!step.silent && output) runner.log(output)
    if (step.capture) context[step.capture] = step.json && output ? JSON.parse(output) : output
  }
}

async function executeStep(step: Step, context: Context, runner: RecipeRunner, state: RunState): Promise<void> {
  // Branch steps evaluate `if` as the branch condition, not as a guard.
  if (isIf(step)) {
    const branch = evaluateCondition(step.if, context) ? step.then : (step.else ?? [])
    await executeSteps(branch, context, runner, state)
    return
  }

  // Every other step type may carry an `if` guard that skips it when false.
  if (typeof step.if === 'string' && !evaluateCondition(step.if, context)) return

  if (isForEach(step)) {
    const resolved = interpolate(step.forEach, context)
    const items = Array.isArray(resolved) ? resolved : []
    const name = step.as ?? 'item'
    for (const [index, item] of items.entries()) {
      context[name] = item
      context[`${name}_index`] = index
      await executeSteps(step.steps, context, runner, state)
    }

    return
  }

  if (isRepeat(step)) {
    const count = Number(typeof step.repeat === 'string' ? interpolate(step.repeat, context) : step.repeat)
    const name = step.as ?? 'i'
    for (let index = 0; index < count; index++) {
      context[name] = index
      await executeSteps(step.steps, context, runner, state)
    }

    return
  }

  if (isSet(step)) {
    context[step.set] = interpolateDeep(step.value, context)
    return
  }

  if (isLog(step)) {
    state.steps++
    runner.log(String(interpolate(step.log, context)))
    return
  }

  if (isCommand(step)) {
    await executeCommand(step, context, runner, state)
    return
  }

  throw new Error(`Unrecognized recipe step: ${JSON.stringify(step)}`)
}

async function executeSteps(steps: Step[], context: Context, runner: RecipeRunner, state: RunState): Promise<void> {
  for (const step of steps) {
    await executeStep(step, context, runner, state)
  }
}

/**
 * Executes a recipe end to end.
 *
 * @param recipe the recipe to run
 * @param runner injected side-effecting capabilities
 * @param overrides variable overrides applied on top of the recipe defaults
 */
export async function executeRecipe(recipe: Recipe, runner: RecipeRunner, overrides: Context = {}): Promise<RunResult> {
  const context: Context = {...recipe.vars, ...overrides}
  const state: RunState = {steps: 0}
  await executeSteps(recipe.steps, context, runner, state)
  return {steps: state.steps, vars: context}
}
