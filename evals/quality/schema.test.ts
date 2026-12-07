import { expect, it } from 'vitest'
import { matches, normalized, nodeMatches } from './schema'
it('normalizes typographic variants but does not conflate distinct programming languages', () => {
  expect(matches('React.js', ['reactjs'])).toBe(true)
  expect(matches('React Native', ['React'])).toBe(false)
  expect(normalized('C++')).not.toBe(normalized('C'))
  expect(normalized('C#')).not.toBe(normalized('C'))
})

it('recognizes persisted aliases without guessing related concepts are synonyms', () => {
  expect(
    nodeMatches({ canonicalName: 'Database Index', aliases: [{ alias: '인덱스' }] }, [
      '인덱스',
      'Index',
    ])
  ).toBe(true)
  expect(nodeMatches({ canonicalName: 'React Native', aliases: [] }, ['React'])).toBe(false)
})
