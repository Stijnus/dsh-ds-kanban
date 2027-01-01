# Releasing

Releases are tag-driven. Pushing a `v*` tag runs `.github/workflows/release.yml`, which installs pnpm dependencies, runs typecheck/build/tests, packs the tarball, creates the GitHub Release with that tarball, and publishes to npm when the repository variable `NPM_PUBLISH` is `true` (it is set to `true`). `workflow_dispatch` can retry the jobs for an existing version without moving the tag.

The workflow authenticates with npm **trusted publishing** (OIDC): no
`NPM_TOKEN` secret is stored in GitHub. The package must list repository
`Stijnus/dsh-ds-kanban` and workflow `release.yml` as a trusted publisher on npm.

## Cut a release

```bash
# 1. Version and changelog
npm version patch --no-git-tag-version   # or minor / major
#    move the Unreleased entries in CHANGELOG.md under the new version heading

# 2. Commit and tag
release_version="$(node -p "require('./package.json').version")"
git add -A
git commit -m "${release_version}: <summary>"
git tag -a "v${release_version}" -m "${release_version}"

# 3. Push main, then the tag; the tag push is the release gate
git push origin main
git push origin "v${release_version}"
```

The `npm-publish` job checks for an already-published version and skips publication when it exists. GitHub Release creation is tag-only.

## Verify

```bash
npm view dsh-ds-kanban@${release_version} version
npm view "dsh-ds-kanban@${release_version}" dist.attestations
gh run list -R Stijnus/dsh-ds-kanban --workflow release.yml --limit 1
gh release view "v${release_version}" -R Stijnus/dsh-ds-kanban
```

## Market index

`market-index.json` in this repository lists this package. The suite's
canonical format-1 index is
`Stijnus/dsh-composer-predictions/market-index.json`. After npm confirms
the version, update both entries (version, exact publish time, engines):

```bash
npm view dsh-ds-kanban time --json                  # exact publish time
node -p "Math.floor(Date.parse('<ISO>')/1000)"  # Unix seconds for publishTimestamp
```

Commit and push the index changes only after the published version is
visible on npm, as `market: record the <version> publish time`. Discover
compares the index version with the installed copy, so never advertise a
version npm does not serve.

## Credentials

- Pushing `main` and the version tag needs maintainer GitHub credentials
  (the existing `gh` login or git credential helper).
- npm publication needs no local token once trusted publishing is configured;
  the tag workflow publishes via GitHub OIDC with provenance.
- One-time npm trusted-publisher setup requires an interactive npm login with
  account 2FA. Never commit a token.
