/* eslint-disable no-template-curly-in-string, unicorn/no-thenable */
import {expect} from 'chai'

import {executeRecipe, RecipeRunner} from '../../src/recipe/engine.js'
import {Recipe} from '../../src/recipe/types.js'

/** Records every command invocation so tests can assert on them. */
function fakeRunner(commandResults: Record<string, unknown> = {}): {
  logs: string[]
  ran: Array<{argv: string[]; id: string}>
  runner: RecipeRunner
} {
  const logs: string[] = []
  const ran: Array<{argv: string[]; id: string}> = []
  const runner: RecipeRunner = {
    async exec(command) {
      ran.push({argv: [], id: command})
      return {stderr: '', stdout: commandResults[command] ? String(commandResults[command]) : ''}
    },
    log(message) {
      logs.push(message)
    },
    async runCommand(id, argv) {
      ran.push({argv, id})
      return commandResults[id]
    },
  }
  return {logs, ran, runner}
}

describe('recipe engine', () => {
  it('captures command output and loops with a condition (Jira-style)', async () => {
    const recipe: Recipe = {
      name: 'close-user-tickets',
      steps: [
        {args: ['assignee = ${assignee}'], capture: 'tickets', run: 'jira:search'},
        {
          as: 'ticket',
          forEach: '${tickets.issues}',
          steps: [
            {
              args: ['${ticket.key}', 'Done'],
              if: '${ticket.fields.status.name} != Done',
              run: 'jira:transition',
            },
          ],
        },
      ],
      vars: {assignee: 'jdoe'},
    }

    const {ran, runner} = fakeRunner({
      'jira:search': {
        issues: [
          {fields: {status: {name: 'Open'}}, key: 'ENG-1'},
          {fields: {status: {name: 'Done'}}, key: 'ENG-2'},
          {fields: {status: {name: 'In Progress'}}, key: 'ENG-3'},
        ],
      },
    })

    await executeRecipe(recipe, runner)

    expect(ran[0]).to.deep.equal({argv: ['assignee = jdoe'], id: 'jira:search'})
    // ENG-2 is already Done and must be skipped by the `if` guard.
    const transitions = ran.filter((r) => r.id === 'jira:transition')
    expect(transitions.map((t) => t.argv[0])).to.deep.equal(['ENG-1', 'ENG-3'])
  })

  it('honors override variables', async () => {
    const recipe: Recipe = {
      name: 'greet',
      steps: [{args: ['${name}'], run: 'say'}],
      vars: {name: 'world'},
    }
    const {ran, runner} = fakeRunner()
    await executeRecipe(recipe, runner, {name: 'alice'})
    expect(ran[0].argv).to.deep.equal(['alice'])
  })

  it('runs if/then/else branches', async () => {
    const recipe: Recipe = {
      name: 'branch',
      steps: [
        {set: 'count', value: 0},
        {
          else: [{log: 'empty'}],
          if: '${count} > 0',
          then: [{log: 'has items'}],
        },
      ],
    }
    const {logs, runner} = fakeRunner()
    await executeRecipe(recipe, runner)
    expect(logs).to.deep.equal(['empty'])
  })

  it('does nothing in dry-run mode but still logs the plan', async () => {
    const recipe: Recipe = {name: 'dry', steps: [{args: ['prod'], run: 'deploy'}]}
    const {logs, ran, runner} = fakeRunner()
    runner.dryRun = true
    await executeRecipe(recipe, runner)
    expect(ran).to.be.empty
    expect(logs[0]).to.equal('[dry-run] deploy prod')
  })

  it('performs JSON operations with set and repeat', async () => {
    const recipe: Recipe = {
      name: 'json-ops',
      steps: [
        {set: 'items', value: ['${a}', '${b}']},
        {as: 'i', repeat: 2, steps: [{log: 'i=${i}'}]},
      ],
      vars: {a: 'x', b: 'y'},
    }
    const {logs, runner} = fakeRunner()
    const result = await executeRecipe(recipe, runner)
    expect(result.vars.items).to.deep.equal(['x', 'y'])
    expect(logs).to.deep.equal(['i=0', 'i=1'])
  })

  it('parses captured shell JSON output', async () => {
    const recipe: Recipe = {
      name: 'shell',
      steps: [{capture: 'data', exec: 'gh api', json: true, silent: true}],
    }
    const {runner} = fakeRunner({'gh api': '{"count": 5}'})
    const result = await executeRecipe(recipe, runner)
    expect(result.vars.data).to.deep.equal({count: 5})
  })
})
