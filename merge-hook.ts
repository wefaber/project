import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { MERGE_POLICY } from './baseline.ts'

const HOOK_MARK = '# wefaber:merge-policy'

/** Extract `owner/repo` from a GitHub remote URL (https, ssh or scp-like). */
export function parseGitHubRepo(url: string): string | null {
  const cleaned = url
    .trim()
    .replace(/\.git$/, '')
    .replace(/\/+$/, '')
  const match =
    /^(?:https?:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+)$/.exec(
      cleaned,
    )
  return match?.[1] ?? null
}

/** The pre-push hook that applies the house merge policy before every push to GitHub. */
export function mergePolicyHook(): string {
  const flags = Object.entries(MERGE_POLICY)
    .map(([key, value]) => `-F ${key}=${value}`)
    .join(' ')
  const summary = Object.entries(MERGE_POLICY)
    .map(([key, value]) => `${key}=${value}`)
    .join(' ')
  return `#!/bin/sh
${HOOK_MARK}
# Generado por project: aplica la política de merge de WeFaber (${summary})
# al repo de GitHub antes de cada push. Idempotente; no bloquea el push si gh falta o falla.
url="$2"
repo=""
case "$url" in
  https://github.com/*) repo="\${url#https://github.com/}" ;;
  ssh://git@github.com/*) repo="\${url#ssh://git@github.com/}" ;;
  git@github.com:*) repo="\${url#git@github.com:}" ;;
esac
repo="\${repo%.git}"
[ -n "$repo" ] || exit 0
if command -v gh >/dev/null 2>&1; then
  if ! gh api "repos/$repo" -X PATCH ${flags} >/dev/null 2>&1; then
    echo "project: no se pudo aplicar la política de merge a $repo con gh" >&2
  fi
fi
exit 0
`
}

/**
 * Install the hook into `<dir>/.git/hooks/pre-push`. Never overwrites an existing hook:
 * returns what happened so the caller can tell the user when to fall back to merge-policy.ts.
 */
export function installMergePolicyHook(
  dir: string,
): 'installed' | 'present' | 'exists' | 'skipped' {
  const gitDir = join(dir, '.git')
  if (!existsSync(gitDir)) return 'skipped'
  const hooksDir = join(gitDir, 'hooks')
  mkdirSync(hooksDir, { recursive: true })
  const hookPath = join(hooksDir, 'pre-push')
  if (existsSync(hookPath)) {
    return readFileSync(hookPath, 'utf8').includes(HOOK_MARK)
      ? 'present'
      : 'exists'
  }
  writeFileSync(hookPath, mergePolicyHook())
  try {
    chmodSync(hookPath, 0o755)
  } catch {
    // Windows: Git for Windows runs the hook without the executable bit.
  }
  return 'installed'
}
