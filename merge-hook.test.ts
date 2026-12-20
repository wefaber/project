import { describe, expect, test } from 'bun:test'
import { MERGE_POLICY } from './baseline.ts'
import { mergePolicyHook, parseGitHubRepo } from './merge-hook.ts'

describe('parseGitHubRepo', () => {
  test('reads https, ssh and scp-like GitHub remotes', () => {
    expect(parseGitHubRepo('https://github.com/wefaber/project.git')).toBe(
      'wefaber/project',
    )
    expect(parseGitHubRepo('ssh://git@github.com/wefaber/project.git')).toBe(
      'wefaber/project',
    )
    expect(parseGitHubRepo('git@github.com:wefaber/project.git')).toBe(
      'wefaber/project',
    )
  })

  test('ignores non-GitHub remotes', () => {
    expect(parseGitHubRepo('https://gitlab.com/wefaber/project.git')).toBeNull()
    expect(parseGitHubRepo('C:/repos/project')).toBeNull()
  })
})

describe('mergePolicyHook', () => {
  test('writes the house policy values into the pre-push hook', () => {
    const hook = mergePolicyHook()
    for (const [key, value] of Object.entries(MERGE_POLICY)) {
      expect(hook).toContain(`-F ${key}=${value}`)
    }
    expect(hook).toContain('gh api "repos/$repo" -X PATCH')
    expect(hook).toContain('#!/bin/sh')
  })
})
