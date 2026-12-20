// Autactualización de un comando global instalado como clone git (por ejemplo
// ~/.bun/install/global/node_modules/project): fetch + merge --ff-only contra
// origin/<rama actual>, informa versión y commit antes/después y corre bun install
// si cambiaron package.json o bun.lock.

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

type GitResult = { exitCode: number; stdout: string; stderr: string }

function git(root: string, args: string[]): GitResult {
  const proc = Bun.spawnSync(['git', '-C', root, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
  })
  return {
    exitCode: proc.exitCode ?? 1,
    stdout: proc.stdout.toString().trim(),
    stderr: proc.stderr.toString().trim(),
  }
}

function readVersion(root: string): string {
  try {
    const pkg = JSON.parse(
      readFileSync(resolve(root, 'package.json'), 'utf8'),
    ) as {
      version?: string
    }
    return pkg.version ?? '?'
  } catch {
    return '?'
  }
}

function existsBranch(root: string, ref: string): boolean {
  return git(root, ['rev-parse', '--verify', '--quiet', ref]).exitCode === 0
}

/** La rama remota a seguir: origin/<rama actual>, o origin/main en HEAD detached. */
function resolveRemote(root: string): string | null {
  const head = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).stdout
  const branch = !head || head === 'HEAD' ? 'main' : head
  const remote = `origin/${branch}`
  if (existsBranch(root, remote)) return remote
  return existsBranch(root, 'origin/main') ? 'origin/main' : null
}

function installDepsIfChanged(
  root: string,
  name: string,
  beforeHash: string,
  afterHash: string,
  afterVersion: string,
): boolean {
  const changed = git(root, [
    'diff',
    '--name-only',
    beforeHash,
    afterHash,
    '--',
    'package.json',
    'bun.lock',
  ]).stdout
  if (!changed) return true
  console.log(`${name}: dependencias cambiaron; instalando con bun install...`)
  const install = Bun.spawnSync(
    [process.execPath, 'install', '--frozen-lockfile'],
    {
      cwd: root,
      stdout: 'inherit',
      stderr: 'inherit',
    },
  )
  if (install.exitCode === 0) return true
  console.error(
    `${name}: actualizado a v${afterVersion} (${afterHash}) pero falló bun install.`,
  )
  return false
}

export function selfUpdate(root: string, name: string): number {
  if (!existsSync(resolve(root, '.git'))) {
    console.error(`${name}: no encuentro el repo git en ${root}.`)
    return 1
  }
  const beforeHash = git(root, ['rev-parse', '--short', 'HEAD']).stdout || '?'
  const beforeVersion = readVersion(root)

  const fetch = git(root, ['fetch', '--quiet', 'origin'])
  if (fetch.exitCode !== 0) {
    console.error(`${name}: falló git fetch: ${fetch.stderr || fetch.stdout}`)
    return 1
  }

  const remote = resolveRemote(root)
  if (!remote) {
    console.error(`${name}: no encuentro la rama remota (origin/main).`)
    return 1
  }

  const merge = git(root, ['merge', '--ff-only', remote])
  if (merge.exitCode !== 0) {
    console.error(
      `${name}: no se pudo actualizar: ${merge.stderr || merge.stdout}. Revisá cambios locales en ${root}.`,
    )
    return 1
  }

  const afterHash = git(root, ['rev-parse', '--short', 'HEAD']).stdout || '?'
  const afterVersion = readVersion(root)
  if (afterHash === beforeHash) {
    console.log(
      `${name}: ya estás en la última versión (v${afterVersion}, ${afterHash}).`,
    )
    return 0
  }
  if (!installDepsIfChanged(root, name, beforeHash, afterHash, afterVersion)) {
    return 1
  }
  console.log(
    `${name}: actualizado v${beforeVersion} (${beforeHash}) -> v${afterVersion} (${afterHash}).`,
  )
  return 0
}
