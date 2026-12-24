import semver from 'semver'

export function releaseInfo(releaseTag, prerelease = false) {
  const version = releaseTag.replace(/^v/, '')
  // npm strips build metadata. Reject ambiguous tags before packaging.
  if (semver.valid(version) !== version) {
    throw new Error('Use a version tag such as v1.0.2 or v1.0.3-beta.1')
  }
  return {
    version,
    tag: prerelease || semver.prerelease(version) ? 'next' : 'latest',
  }
}

export function nextPatch(current) {
  const { version } = releaseInfo(current)
  if (semver.prerelease(version))
    throw new Error('Expected a stable npm version')
  return 'v' + semver.inc(version, 'patch')
}
