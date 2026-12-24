import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseInfo } from './release.mjs'

test('a stable release accepts either tag spelling', () => {
  for (const tag of ['v2.0.0', '2.0.0']) {
    assert.deepEqual(releaseInfo(tag), { version: '2.0.0', tag: 'latest' })
  }
})

test('GitHub and semantic prereleases always use next', () => {
  assert.equal(releaseInfo('v2.0.0', true).tag, 'next')
  assert.deepEqual(releaseInfo('v2.0.0-beta.1'), {
    version: '2.0.0-beta.1',
    tag: 'next',
  })
})

test('rejects missing, ambiguous or invalid versions', () => {
  for (const tag of [
    '',
    'latest',
    'v2',
    'v1.0',
    '2.0.0+build.1',
    '1.2.3\ntag=next',
    'v01.0.0',
  ]) {
    assert.throws(() => releaseInfo(tag))
  }
})
