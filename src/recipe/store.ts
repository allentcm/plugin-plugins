/**
 * Persistence for recipes plus parsing and validation.
 *
 * Recipes live as JSON files under `<dataDir>/recipes/<name>.json`, which makes
 * importing and exporting a simple file copy.
 */
import {Config} from '@oclif/core'
import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {basename, join} from 'node:path'

import {Recipe} from './types.js'

/** Recipe names map directly to file names, so keep them filesystem-safe. */
const VALID_NAME = /^[\w.-]+$/

export function recipesDir(config: Config): string {
  return join(config.dataDir, 'recipes')
}

export function recipePath(config: Config, name: string): string {
  return join(recipesDir(config), `${name}.json`)
}

function assertValidName(name: string): void {
  if (!VALID_NAME.test(name)) {
    throw new Error(`Invalid recipe name "${name}". Use only letters, numbers, dots, dashes and underscores.`)
  }
}

function validateStep(step: unknown, path: string): void {
  if (typeof step !== 'object' || step === null || Array.isArray(step)) {
    throw new TypeError(`${path} must be an object.`)
  }

  const keys = step as Record<string, unknown>
  const isControlFlow = 'forEach' in keys || 'repeat' in keys || 'then' in keys || 'set' in keys || 'log' in keys
  const isCommand = 'run' in keys || 'exec' in keys

  if (!isControlFlow && !isCommand) {
    throw new Error(`${path} must define one of: run, exec, set, log, forEach, repeat, or then.`)
  }

  if ('run' in keys && 'exec' in keys) {
    throw new Error(`${path} cannot define both "run" and "exec".`)
  }

  for (const [key, nested] of [
    ['then', keys.then],
    ['else', keys.else],
    ['steps', keys.steps],
  ] as const) {
    if (nested !== undefined) {
      if (!Array.isArray(nested)) throw new TypeError(`${path}.${key} must be an array of steps.`)
      for (const [index, child] of nested.entries()) validateStep(child, `${path}.${key}[${index}]`)
    }
  }
}

/** Validates an arbitrary object as a recipe, throwing a helpful error otherwise. */
export function validateRecipe(input: unknown): Recipe {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new TypeError('Recipe must be a JSON object.')
  }

  const recipe = input as Partial<Recipe>
  if (typeof recipe.name !== 'string' || recipe.name.trim() === '') {
    throw new Error('Recipe must have a non-empty "name".')
  }

  assertValidName(recipe.name)

  if (!Array.isArray(recipe.steps)) {
    throw new TypeError('Recipe must have a "steps" array.')
  }

  for (const [index, step] of recipe.steps.entries()) validateStep(step, `steps[${index}]`)

  if (
    recipe.vars !== undefined &&
    (typeof recipe.vars !== 'object' || recipe.vars === null || Array.isArray(recipe.vars))
  ) {
    throw new TypeError('Recipe "vars" must be an object.')
  }

  return recipe as Recipe
}

/** Parses recipe JSON and validates it. */
export function parseRecipe(content: string): Recipe {
  let data: unknown
  try {
    data = JSON.parse(content)
  } catch (error) {
    throw new Error(`Recipe is not valid JSON: ${(error as Error).message}`)
  }

  return validateRecipe(data)
}

/** Loads and validates a recipe from an arbitrary file path. */
export async function loadRecipeFile(path: string): Promise<Recipe> {
  return parseRecipe(await readFile(path, 'utf8'))
}

/** Lists every saved recipe, sorted by name. */
export async function listRecipes(config: Config): Promise<Recipe[]> {
  let files: string[]
  try {
    files = await readdir(recipesDir(config))
  } catch {
    return []
  }

  const recipes = await Promise.all(
    files
      .filter((file) => file.endsWith('.json'))
      .map(async (file) => {
        try {
          return await loadRecipeFile(join(recipesDir(config), file))
        } catch {}
      }),
  )

  return recipes.filter((recipe): recipe is Recipe => recipe !== undefined).sort((a, b) => a.name.localeCompare(b.name))
}

export async function recipeExists(config: Config, name: string): Promise<boolean> {
  try {
    await readFile(recipePath(config, name), 'utf8')
    return true
  } catch {
    return false
  }
}

/** Reads a saved recipe by name. */
export async function readRecipe(config: Config, name: string): Promise<Recipe> {
  try {
    return await loadRecipeFile(recipePath(config, name))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`Recipe "${name}" not found. Run "${config.bin} recipe" to list saved recipes.`)
    }

    throw error
  }
}

/** Writes a recipe to the store, returning the file path it was saved to. */
export async function saveRecipe(config: Config, recipe: Recipe): Promise<string> {
  assertValidName(recipe.name)
  await mkdir(recipesDir(config), {recursive: true})
  const path = recipePath(config, recipe.name)
  await writeFile(path, `${JSON.stringify(recipe, null, 2)}\n`)
  return path
}

/** Deletes a saved recipe by name. */
export async function removeRecipe(config: Config, name: string): Promise<void> {
  await rm(recipePath(config, name))
}

/** Resolves a recipe by file path (if one exists there) or by saved name. */
export async function resolveRecipe(config: Config, nameOrPath: string): Promise<Recipe> {
  if (nameOrPath.endsWith('.json')) {
    try {
      return await loadRecipeFile(nameOrPath)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }

  return readRecipe(config, basename(nameOrPath, '.json'))
}
