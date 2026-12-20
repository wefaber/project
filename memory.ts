// Memoria local del proyecto: plantillas en configs/memory (frontmatter name/description,
// índice y archivos de conocimiento durable) con placeholders {{name}} y {{date}}.

export const MEMORY_FILES = [
  'index.md',
  'overview.md',
  'decisions.md',
  'ways-of-working.md',
  'learnings.md',
]

export function renderMemoryFile(
  template: string,
  name: string,
  date: string,
): string {
  return template.replaceAll('{{name}}', name).replaceAll('{{date}}', date)
}
