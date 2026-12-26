# Check a separate documentation site

Use this action on a push or manual run on the site's `main`. Pin the action
to the same reviewed commit in every job. Check out the site at `github.sha`.
The check needs read access to the site's branch and the platform's public
releases and tags. Keep Pages write permissions in the deploy job only.

Pass `platform-repository` (for example, `example/platform`) and
`platform-packages` (for example, `@example/core @example/ui`) in all four
steps. Both repositories must share an owner. List each dependency once,
separated by a single space, with its owner as the lowercase npm scope.
Omit `workflow`, `dispatch` and monorepo release inputs.

1. **Select before installing.** Use only the two platform inputs. The action
   reads the exact stable versions from the committed root `package.json`
   and the platform commit from `src/data/api-index.json`. The latest stable
   GitHub release tag must point to that commit. Retain outputs `revision`
   and `proof`. Use `revision` for any platform source checks.
2. **Check before upload.** Pass `platform-revision` and `expected` together
   using those outputs. Add `product`, `site` (the HTTPS root from
   `static/CNAME`, including the trailing slash) and `artifact: build`.
   Upload only the returned `artifact`. Expose the verified `proof` and
   `revision` as build job outputs.
3. **Recheck before deploy.** Pass both platform inputs plus the verified
   `platform-revision` and `expected`. Check the site checkout again after
   waiting for Pages. This step requires only Git and Node. Deploy the
   accepted artifact only after success.
4. **Verify delivery.** In a read-only job repeat step 3 with `product` and
   `site`, omitting `artifact`. The public home page must return HTTP 200
   twice without redirects or JavaScript.

The two browser checks use the site's pinned `@playwright/test` and Chromium
installed with `--no-shell`. Both require one visible `a.release` whose first
line is the product and version, such as `Example 1.2.3`, linking directly
to the platform's GitHub release. The public check also uses `@xec-sh/ops`.
If the branch, release or tag changes, review the new source and start a
fresh run on `main`. The action never publishes packages or triggers another
workflow in this mode.
