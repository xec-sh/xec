# Xec documentation

Lumen builds the guides, API reference and executable examples for xec.sh. Prism supplies the shared theme. The website manifest and workspace lockfile pin the published packages used locally and on GitHub Pages. [Website dependencies](./package.json)

## Develop

Run these commands from the repository root. The workspace
[registry settings](../README.md#private-packages) provide anonymous
access to Xec, Lumen, Prism and their public dependencies.

```sh
pnpm install --frozen-lockfile
pnpm docs:start
```

Lumen serves the site with live source updates. The terminal prints its local address.

## Verify

```sh
pnpm docs:check
pnpm --dir website typecheck
pnpm --dir website test:translations
pnpm docs:build
pnpm --dir website check:i18n
pnpm --dir website test:examples
pnpm --dir website exec playwright install chromium
pnpm --dir website test:browser
```

The workspace pins a parser fix for the copy of picomatch 4.0.7 used by its own build tools. Lumen carries the fix in its bundled compiler. Recheck both distributions when upgrading the matcher. [Reviewed patch](../patches/picomatch@4.0.7.patch)

Xec runs the production build and its route checks. Lumen compiles Markdown, highlights code, verifies links and builds the Pagefind search index. The route contract verifies the published documentation URLs and their section anchors. Browser tests cover desktop/mobile navigation, all six example tabs, copy feedback, persistent light/dark/system themes, search and the active section indicator.

## Structure

| Path | Responsibility |
| --- | --- |
| `docs/` | Guides, API references and executable examples (`en` default + 15 translated locales under `docs/<locale>/`) |
| `pages/` | Homepage, search and 404 routes (`en` default + 15 translated locales under `pages/<locale>/`) |
| `lumen.config.ts` | Lumen site configuration, 16-locale routing, translation gate and link validation |
| `src/site/` | Xec identity, i18n controls and layouts built from Prism and Lumen components |
| `src/data/examples.json` | The exact copyable TypeScript examples shown on the homepage |
| `src/data/sidebars.json` | Documentation navigation for all 16 locales (`docs` and `<locale>-docs`, mirrored as per-locale chunks in `src/data/sidebars/`) |
| `src/data/route-contract.json` | Published URL and section-anchor contract |
| `scripts/` | Translation gate tests (`test-translations.mjs`) and 16-locale rendered route/hreflang/Pagefind checks (`check-i18n-routes.mjs`) |
| [Xec project tasks](../.xec/config.yaml) | The `docs:build` task compiles the site and checks its routes |
| `tests/` | Browser acceptance checks (including `locale-quality.spec.ts` across all 16 locales) |

The homepage lets readers select and copy real source examples. Static HTML serves each page. The desktop manual uses native links and disclosure controls. Prism restores its reading position before paint, and the links keep keyboard focus as the page becomes interactive. Only the mobile drawer loads the active language’s sidebar chunk. If that chunk fails, the static manual stays available on narrow screens. Lumen islands enable search, mobile navigation and interactive examples.

Prism applies the saved `xec-theme` preference before the first paint. The server and client use the same provider and palettes. Site CSS maps Xec’s layout tokens to the provider’s variables.

## Verifying a second checkout

The shared [setup-pnpm action](../.github/actions/setup-pnpm/action.yml)
reads the current checkout by default. To check examples against a second
repository, set its `working-directory` input to that checkout, for example
`.source/omni`. Run `pnpm install --frozen-lockfile --ignore-scripts` in
the same directory in the next step. Each setup verifies the manager in
that project's lockfile and updates the job's PATH. Finish the site build
first or run setup again at the root before running more site commands.

## Deploy

Pushes to `main` and pull requests build and test the site. Publishing the
latest stable GitHub Release starts a separate [Pages workflow](../.github/workflows/deploy-website.yml)
on `main`. By default it builds the tagged source.

To retry a deployment or publish a documentation change, open **Actions** → **Deploy Website** → **Run workflow**. Select `main` and enter the latest
published stable tag including the leading `v`.

- Leave `include_docs` off to rebuild that release.
- Enable `include_docs` to build the current `main` after its `test.yml`
  push run succeeds. Both `apps/` and `packages/` must match the tag exactly.

A release event can arrive before GitHub lists the new tag as latest.
The dispatcher waits up to 30 seconds between reads in total. If the
previous version persists, the job fails. Check the publication before
retrying. A newer stable release supersedes the event.

Before uploading to Pages, **build** opens the generated home page in
offline Chromium with JavaScript disabled. It checks the visible version
and exact GitHub release link using the same rules as the live check.
If a tagged page fails this check, review the fix on `main` and rerun with
`include_docs` after the required push CI succeeds. Use this option for
`v0.13.10`, whose tagged home page still advertises the previous CLI.

The **verify** job checks the public home page in Chrome with JavaScript
disabled. It waits up to 12 minutes for the release number and its GitHub
link, then checks them again on a second navigation. A successful package
upload alone does not confirm that the new version is visible. If the old
page persists, inspect the deployment and cache before retrying Pages.

If `main` moved during verification, review the new commit and run again.
Keep the package versions and published tag unchanged.

[Project overview](../README.md) · [MIT license](../LICENSE)
