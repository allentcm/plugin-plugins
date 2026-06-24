/**
 * Thin wrapper around child_process for running shell commands inside recipes.
 */
import {exec as cpExec} from 'node:child_process'
import {promisify} from 'node:util'

const execAsync = promisify(cpExec)

export type ShellResult = {
  stderr: string
  stdout: string
}

/** Runs a shell command and resolves with its captured stdout/stderr. */
export async function execShell(command: string, cwd: string = process.cwd()): Promise<ShellResult> {
  const {stderr, stdout} = await execAsync(command, {cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 * 50})
  return {stderr, stdout}
}
