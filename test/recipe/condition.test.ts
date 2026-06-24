/* eslint-disable no-template-curly-in-string */
import {expect} from 'chai'

import {evaluateCondition} from '../../src/recipe/condition.js'

describe('recipe condition', () => {
  const context = {
    blocked: false,
    count: 3,
    done: true,
    labels: ['urgent', 'backend'],
    status: 'Open',
  }

  it('evaluates equality and inequality', () => {
    expect(evaluateCondition('${status} == Open', context)).to.be.true
    expect(evaluateCondition('${status} != Done', context)).to.be.true
    expect(evaluateCondition('${status} == Done', context)).to.be.false
  })

  it('evaluates numeric comparisons', () => {
    expect(evaluateCondition('${count} > 0', context)).to.be.true
    expect(evaluateCondition('${count} >= 3', context)).to.be.true
    expect(evaluateCondition('${count} < 3', context)).to.be.false
    expect(evaluateCondition('${count} <= 2', context)).to.be.false
  })

  it('evaluates contains and matches', () => {
    expect(evaluateCondition('${labels} contains urgent', context)).to.be.true
    expect(evaluateCondition('${labels} contains missing', context)).to.be.false
    expect(evaluateCondition('${status} matches ^Op', context)).to.be.true
  })

  it('evaluates truthiness and negation', () => {
    expect(evaluateCondition('${done}', context)).to.be.true
    expect(evaluateCondition('!${blocked}', context)).to.be.true
    expect(evaluateCondition('!${done}', context)).to.be.false
  })

  it('evaluates && and ||', () => {
    expect(evaluateCondition('${done} && !${blocked}', context)).to.be.true
    expect(evaluateCondition('${done} && ${blocked}', context)).to.be.false
    expect(evaluateCondition('${blocked} || ${count} > 0', context)).to.be.true
  })

  it('treats false-valued booleans as falsy', () => {
    expect(evaluateCondition('${blocked}', context)).to.be.false
  })
})
