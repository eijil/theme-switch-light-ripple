import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { nextPatch } from './release.mjs'

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean' },
    'notes-file': { type: 'string' },
    expect: { type: 'string' },
  },
})
const run = (cmd, ...args) =>
  execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const current = run(
  'npm',
  'view',
  'theme-switch-light-ripple@latest',
  'version',
  '--prefer-online',
  '--registry=https://registry.npmjs.org/',
)
const tag = nextPatch(current)
if (values.expect && values.expect !== tag)
  throw new Error(`Expected ${values.expect}, got ${tag}`)
if (values['dry-run']) {
  console.log(tag)
} else {
  const repo = 'eijil/theme-switch-light-ripple'
  const sha = run('gh', 'api', `repos/${repo}/commits/main`, '--jq', '.sha')
  if (sha !== run('git', 'rev-parse', 'HEAD'))
    throw new Error('Local HEAD differs from the published main branch')
  if (run('git', 'ls-remote', '--tags', 'origin', `refs/tags/${tag}`))
    throw new Error(`${tag} already exists`)
  const notes = values['notes-file']
    ? ['--notes-file', values['notes-file']]
    : ['--generate-notes']
  console.log(
    run(
      'gh',
      'release',
      'create',
      tag,
      '--repo',
      repo,
      '--target',
      sha,
      '--title',
      `LightRipple ${tag}`,
      '--fail-on-no-commits',
      ...notes,
    ),
  )
}
