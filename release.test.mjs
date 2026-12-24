import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseInfo, nextPatch } from './release.mjs'

test('a stable release accepts either tag spelling', () => {
  for (const tag of ['v1.0.2', '1.0.2']) {
    assert.deepEqual(releaseInfo(tag), { version: '1.0.2', tag: 'latest' })
  }
})

test('GitHub and semantic prereleases always use next', () => {
  assert.equal(releaseInfo('v1.0.2', true).tag, 'next')
  assert.deepEqual(releaseInfo('v1.0.2-beta.1'), {
    version: '1.0.2-beta.1',
    tag: 'next',
  })
})

test('rejects missing, ambiguous or invalid versions', () => {
  for (const tag of [
    '',
    'latest',
    'v2',
    'v1.0',
    '1.0.2+build.1',
    '1.2.3\ntag=next',
    'v01.0.0',
  ]) {
    assert.throws(() => releaseInfo(tag))
  }
})

test('patch releases only advance the last version number', () => {
  assert.equal(nextPatch('1.0.1'), 'v1.0.2')
  assert.equal(nextPatch('1.0.9'), 'v1.0.10')
  assert.throws(() => nextPatch('1.0.2-beta.1'))
})
