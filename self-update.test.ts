import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { selfUpdate } from './self-update.ts'

function git(cwd: string, args: string[]): string {
  const proc = Bun.spawnSync(['git', '-C', cwd, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
  })
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')}: ${proc.stderr.toString()}`)
  }
  return proc.stdout.toString().trim()
}

function commit(cwd: string, message: string) {
  git(cwd, ['add', '.'])
  git(cwd, [
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.com',
    'commit',
    '-m',
    message,
  ])
}

describe('selfUpdate', () => {
  test('fast-forwards the installed clone, updates the version and reports it', () => {
    const base = mkdtempSync(join(tmpdir(), 'wf-self-update-'))
    const seed = join(base, 'seed')
    const remote = join(base, 'remote.git')
    const installed = join(base, 'installed')
    const logs: string[] = []
    const originalLog = console.log
    console.log = (...args: unknown[]) => logs.push(args.join(' '))
    try {
      git(base, ['init', '-b', 'main', seed])
      writeFileSync(
        join(seed, 'package.json'),
        '{"name":"demo","version":"0.1.0"}\n',
      )
      writeFileSync(join(seed, 'tool.ts'), 'export const version = 1\n')
      commit(seed, 'v0.1.0')
      git(base, ['clone', '--bare', seed, remote])
      git(base, ['clone', remote, installed])

      writeFileSync(
        join(seed, 'package.json'),
        '{"name":"demo","version":"0.2.0"}\n',
      )
      writeFileSync(join(seed, 'tool.ts'), 'export const version = 2\n')
      commit(seed, 'v0.2.0')
      git(seed, ['push', remote, 'main'])

      expect(selfUpdate(installed, 'demo')).toBe(0)
      expect(
        JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
          .version,
      ).toBe('0.2.0')
      expect(readFileSync(join(installed, 'tool.ts'), 'utf8')).toContain(
        'version = 2',
      )
      expect(logs.at(-1)).toContain('actualizado v0.1.0')
      expect(logs.at(-1)).toContain('v0.2.0')

      expect(selfUpdate(installed, 'demo')).toBe(0)
      expect(logs.at(-1)).toContain('ya estás en la última versión')
      expect(logs.at(-1)).toContain('v0.2.0')
    } finally {
      console.log = originalLog
      rmSync(base, { recursive: true, force: true })
    }
  })

  test('returns 1 and explains when the folder is not a git clone', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wf-self-update-nogit-'))
    const errors: string[] = []
    const originalError = console.error
    console.error = (...args: unknown[]) => errors.push(args.join(' '))
    try {
      expect(selfUpdate(dir, 'demo')).toBe(1)
      expect(errors[0]).toContain('no encuentro el repo git')
    } finally {
      console.error = originalError
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
