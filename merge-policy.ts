#!/usr/bin/env bun
// Aplica la política de merge de la casa (MERGE_POLICY en baseline.ts): solo
// merge commit, sin squash ni rebase, para preservar siempre el historial.
// Uso:
//   bun merge-policy.ts <owner/repo> [<owner/repo> ...]   uno o más repos
//   bun merge-policy.ts --org <org>                       todos los de la org
//   --dry-run                                             solo muestra, no toca
// Requiere `gh` autenticado con permiso de admin en el repo. Los archivados
// se saltean. Idempotente: correrlo dos veces deja lo mismo.

import { MERGE_POLICY } from './baseline.ts'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const sinFlags = args.filter((a) => !a.startsWith('-'))

if (args.includes('--help') || args.includes('-h')) {
  console.log(
    'Uso: bun merge-policy.ts <owner/repo> [...] | --org <org> [--dry-run]',
  )
  process.exit(0)
}

const orgFlag = args.indexOf('--org')
const org = orgFlag >= 0 ? args[orgFlag + 1] : undefined
if (orgFlag >= 0 && !org) {
  console.error('Falta el nombre después de --org.')
  process.exit(1)
}
const explicitos = org ? [] : sinFlags
if (!org && explicitos.length === 0) {
  console.error(
    'Uso: bun merge-policy.ts <owner/repo> [...] | --org <org> [--dry-run]',
  )
  process.exit(1)
}
for (const repo of explicitos) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    console.error(`Repo inválido: ${repo} (formato owner/repo)`)
    process.exit(1)
  }
}

async function ghApi(
  path: string,
  method?: string,
): Promise<Record<string, unknown>> {
  const argv = ['api', path]
  if (method) argv.push('-X', method)
  if (method === 'PATCH') {
    for (const [k, v] of Object.entries(MERGE_POLICY))
      argv.push('-F', `${k}=${v}`)
  }
  const proc = Bun.spawn(['gh', ...argv], { stdout: 'pipe', stderr: 'pipe' })
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  const code = await proc.exited
  if (code !== 0)
    throw new Error(err.trim().slice(0, 300) || `gh api ${path} salió ${code}`)
  return JSON.parse(out) as Record<string, unknown>
}

interface RepoListado {
  full_name: string
  archived?: boolean
  permissions?: { admin?: boolean }
}

async function reposDeLaOrg(nombre: string): Promise<string[]> {
  const repos: string[] = []
  for (let page = 1; ; page++) {
    const data = (await ghApi(
      `orgs/${nombre}/repos?per_page=100&page=${page}`,
    )) as unknown as RepoListado[]
    for (const r of data) {
      if (r.archived || !r.permissions?.admin) continue
      repos.push(r.full_name)
    }
    if (data.length < 100) return repos
  }
}

async function aplicar(repo: string): Promise<boolean> {
  try {
    const pre = await ghApi(`repos/${repo}`)
    if (pre.archived === true) {
      console.log(`  skip ${repo} (archivado)`)
      return true
    }
    const actual = `merge=${String(pre.allow_merge_commit)} squash=${String(pre.allow_squash_merge)} rebase=${String(pre.allow_rebase_merge)}`
    if (dryRun) {
      console.log(
        `  ${repo}: ${actual}${cumple(pre) ? ' (ya cumple)' : ' (se aplicaría)'}`,
      )
      return true
    }
    const post = await ghApi(`repos/${repo}`, 'PATCH')
    if (!cumple(post))
      throw new Error(
        `verificación falló: ${JSON.stringify(post).slice(0, 200)}`,
      )
    console.log(`  ok ${repo}`)
    return true
  } catch (e) {
    console.error(
      `  FAIL ${repo}: ${e instanceof Error ? e.message : String(e)}`,
    )
    return false
  }
}

function cumple(r: Record<string, unknown>): boolean {
  return (
    r.allow_merge_commit === MERGE_POLICY.allow_merge_commit &&
    r.allow_squash_merge === MERGE_POLICY.allow_squash_merge &&
    r.allow_rebase_merge === MERGE_POLICY.allow_rebase_merge
  )
}

const targets = org ? await reposDeLaOrg(org) : explicitos
console.log(
  `${org ? `Org ${org}` : 'Repos'}: ${targets.length} repo(s)${dryRun ? ' (dry-run)' : ''}`,
)

let ok = 0
for (let i = 0; i < targets.length; i += 5) {
  const resultados = await Promise.all(targets.slice(i, i + 5).map(aplicar))
  ok += resultados.filter(Boolean).length
}
console.log(`\n${ok}/${targets.length} bien.`)
process.exit(ok === targets.length ? 0 : 1)
