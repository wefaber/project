import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MEMORY_FILES, renderMemoryFile } from './memory.ts'

describe('project memory templates', () => {
  test('ships the five memory files with frontmatter and no leftover placeholders', () => {
    expect(MEMORY_FILES).toEqual([
      'index.md',
      'overview.md',
      'decisions.md',
      'ways-of-working.md',
      'learnings.md',
    ])
    for (const file of MEMORY_FILES) {
      const template = readFileSync(
        resolve(import.meta.dir, 'configs/memory', file),
        'utf8',
      )
      const rendered = renderMemoryFile(template, 'my-app', '2026-12-20')
      expect(rendered).not.toContain('{{name}}')
      expect(rendered).not.toContain('{{date}}')
      expect(rendered).toMatch(
        /^---\nname: ['"].*['"]\ndescription: ['"].*['"]\nupdated: ['"]2026-12-20['"]\n---/,
      )
      expect(rendered).toContain('my-app')
    }
  })

  test('index links every memory file', () => {
    const index = readFileSync(
      resolve(import.meta.dir, 'configs/memory/index.md'),
      'utf8',
    )
    for (const file of MEMORY_FILES.filter((name) => name !== 'index.md')) {
      expect(index).toContain(`[${file}](${file})`)
    }
  })
})
