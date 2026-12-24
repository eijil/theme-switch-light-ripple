import semver from 'semver'

export function releaseInfo(releaseTag, prerelease = false) {
  const version = releaseTag.replace(/^v/, '')
  // npm strips build metadata. Reject ambiguous tags before packaging.
  if (semver.valid(version) !== version) {
    throw new Error('Use a version tag such as v2.0.0 or v2.1.0-beta.1')
  }
  return {
    version,
    tag: prerelease || semver.prerelease(version) ? 'next' : 'latest',
  }
}
