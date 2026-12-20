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

  let branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).stdout
  if (!branch || branch === 'HEAD') branch = 'main'
  let remote = `origin/${branch}`
  if (git(root, ['rev-parse', '--verify', '--quiet', remote]).exitCode !== 0) {
    if (
      git(root, ['rev-parse', '--verify', '--quiet', 'origin/main'])
        .exitCode === 0
    ) {
      remote = 'origin/main'
    } else {
      console.error(`${name}: no encuentro la rama remota (${remote}).`)
      return 1
    }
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

  const changed = git(root, [
    'diff',
    '--name-only',
    beforeHash,
    afterHash,
    '--',
    'package.json',
    'bun.lock',
  ]).stdout
  if (changed) {
    console.log(
      `${name}: dependencias cambiaron; instalando con bun install...`,
    )
    const install = Bun.spawnSync(
      [process.execPath, 'install', '--frozen-lockfile'],
      {
        cwd: root,
        stdout: 'inherit',
        stderr: 'inherit',
      },
    )
    if (install.exitCode !== 0) {
      console.error(
        `${name}: actualizado a v${afterVersion} (${afterHash}) pero falló bun install.`,
      )
      return 1
    }
  }
  console.log(
    `${name}: actualizado v${beforeVersion} (${beforeHash}) -> v${afterVersion} (${afterHash}).`,
  )
  return 0
}
