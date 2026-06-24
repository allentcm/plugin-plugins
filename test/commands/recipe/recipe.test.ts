import {Config} from '@oclif/core'
import {runCommand} from '@oclif/test'
import {expect} from 'chai'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {Recipe} from '../../../src/recipe/types.js'

describe('recipe commands', () => {
  let config: Config
  let dataDir: string

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'recipe-test-'))
    // The data dir is resolved from this env var when the Config is loaded.
    process.env.MYCLI_DATA_DIR = dataDir
    config = await Config.load(import.meta.url)
  })

  afterEach(async () => {
    delete process.env.MYCLI_DATA_DIR
    await rm(dataDir, {force: true, recursive: true})
  })

  it('says when there are no recipes', async () => {
    const {error, stdout} = await runCommand('recipe', config)
    expect(error).to.be.undefined
    expect(stdout).to.contain('No recipes saved')
  })

  it('creates, lists, shows and removes a recipe', async () => {
    const create = await runCommand('recipe create demo', config)
    expect(create.error).to.be.undefined

    const {result} = await runCommand<Recipe[]>('recipe', config)
    expect(result?.map((r) => r.name)).to.deep.equal(['demo'])

    const show = await runCommand<Recipe>('recipe show demo', config)
    expect(show.result?.name).to.equal('demo')

    const remove = await runCommand('recipe remove demo', config)
    expect(remove.error).to.be.undefined

    const {result: afterRemoval} = await runCommand<Recipe[]>('recipe', config)
    expect(afterRemoval).to.deep.equal([])
  })

  it('runs the starter recipe and returns its final variables', async () => {
    await runCommand('recipe create demo', config)
    const {error, result, stdout} = await runCommand<Record<string, unknown>>('recipe run demo', config)
    expect(error).to.be.undefined
    expect(stdout).to.contain('Hello, world!')
    expect(result?.count).to.equal(2)
  })

  it('previews commands with --dry-run', async () => {
    await runCommand('recipe create demo', config)
    const {stdout} = await runCommand('recipe run demo --dry-run', config)
    expect(stdout).to.contain('Dry run')
  })

  it('overrides variables with --var', async () => {
    await runCommand('recipe create demo', config)
    const {stdout} = await runCommand('recipe run demo --var greeting=team', config)
    expect(stdout).to.contain('Hello, team!')
  })

  it('rejects an invalid recipe on validate', async () => {
    const {error} = await runCommand('recipe validate ./does-not-exist.json', config)
    expect(error).to.not.be.undefined
  })
})
