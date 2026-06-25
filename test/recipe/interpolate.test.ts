/* eslint-disable no-template-curly-in-string */
import {expect} from 'chai'

import {interpolate, interpolateDeep, resolvePath, toArg} from '../../src/recipe/interpolate.js'

describe('recipe interpolate', () => {
  const context = {
    assignee: 'jdoe',
    meta: {'full name': 'Jane Doe'},
    tickets: {
      issues: [
        {fields: {status: {name: 'Open'}}, key: 'ENG-1'},
        {fields: {status: {name: 'Done'}}, key: 'ENG-2'},
      ],
    },
  }

  describe('resolvePath', () => {
    it('resolves simple keys', () => {
      expect(resolvePath(context, 'assignee')).to.equal('jdoe')
    })

    it('resolves nested keys and array indices', () => {
      expect(resolvePath(context, 'tickets.issues[0].key')).to.equal('ENG-1')
      expect(resolvePath(context, 'tickets.issues[1].fields.status.name')).to.equal('Done')
    })

    it('resolves length', () => {
      expect(resolvePath(context, 'tickets.issues.length')).to.equal(2)
    })

    it('projects across arrays with [*]', () => {
      expect(resolvePath(context, 'tickets.issues[*].key')).to.deep.equal(['ENG-1', 'ENG-2'])
    })

    it('resolves quoted keys', () => {
      expect(resolvePath(context, 'meta["full name"]')).to.equal('Jane Doe')
    })

    it('returns undefined for missing paths', () => {
      expect(resolvePath(context, 'tickets.nope.deep')).to.be.undefined
    })
  })

  describe('interpolate', () => {
    it('returns the raw value for a single full expression', () => {
      expect(interpolate('${tickets.issues}', context)).to.deep.equal(context.tickets.issues)
      expect(interpolate('${tickets.issues.length}', context)).to.equal(2)
    })

    it('stringifies embedded expressions', () => {
      expect(interpolate('Assigned to ${assignee}', context)).to.equal('Assigned to jdoe')
    })

    it('renders empty string for missing values', () => {
      expect(interpolate('x=${missing}', context)).to.equal('x=')
    })
  })

  describe('interpolateDeep', () => {
    it('interpolates strings inside arrays and objects', () => {
      const result = interpolateDeep(['${assignee}', {key: '${tickets.issues[0].key}'}], context)
      expect(result).to.deep.equal(['jdoe', {key: 'ENG-1'}])
    })
  })

  describe('toArg', () => {
    it('coerces non-string values to argument strings', () => {
      expect(toArg('${tickets.issues.length}', context)).to.equal('2')
      expect(toArg('${tickets.issues[0]}', context)).to.equal(JSON.stringify(context.tickets.issues[0]))
    })
  })
})
