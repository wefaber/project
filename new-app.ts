#!/usr/bin/env bun
// Crea un proyecto Vite base: React + TypeScript, SWC, Oxlint, Tailwind v4,
// @wefaber/tokens + @wefaber/ui + runeicons-react, motion, animejs, oxfmt,
// quality + slop gates y la herramienta de anotación en dev.
// Uso: project <nombre> [--docs] [--agent] | project --update

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import {
  DEV_DEPS,
  QUALITY_SCRIPTS,
  REMOVED_TEMPLATE_DEPS,
  RUNTIME_DEPS,
} from './baseline.ts'
import { installMergePolicyHook } from './merge-hook.ts'
import { MEMORY_FILES, renderMemoryFile } from './memory.ts'
import { selfUpdate } from './self-update.ts'

const TEMPLATE = 'react-ts'
const CONFIGS = resolve(import.meta.dir, 'configs')

const argv = process.argv.slice(2)
const flags = new Set(argv.filter((a) => a.startsWith('--')))
if (flags.has('--update')) {
  process.exit(selfUpdate(import.meta.dir, 'project'))
}
const name = argv.find((a) => !a.startsWith('--'))
if (!name || name.startsWith('-')) {
  console.error(
    'Uso: project <nombre-del-proyecto> [--docs] [--agent] | project --update',
  )
  process.exit(1)
}

const AGENT_ENV = [
  'CLAUDECODE',
  'CLAUDE_CODE',
  'CLAUDE_AGENT_SDK_VERSION',
  'OPENCODE',
  'OPENCODE_CONFIG_CONTENT',
  'OPENCODE_SESSION_ID',
  'CODEX_HOME',
  'CODEX_SANDBOX',
  'T3CODE_CLI_PATH',
  'T3_CODE',
  'AI_AGENT',
]
const isAgent =
  flags.has('--agent') ||
  flags.has('--docs') ||
  AGENT_ENV.some((key) => Boolean(process.env[key]))

const dir = resolve(process.cwd(), name)

// Usa el binario de bun que está corriendo este script (ruta explícita, sin depender del PATH).
async function bun(args: string[], cwd: string) {
  const proc = Bun.spawn([process.execPath, ...args], {
    cwd,
    stdio: ['inherit', 'inherit', 'inherit'],
  })
  const code = await proc.exited
  if (code !== 0) {
    console.error(`Falló: bun ${args.join(' ')} (exit ${code})`)
    process.exit(code)
  }
}

function patch(file: string, fn: (src: string) => string) {
  const path = resolve(dir, file)
  writeFileSync(path, fn(readFileSync(path, 'utf8')))
}

// 1. Scaffold base sin preguntas (React + TS, Oxlint por defecto).
await bun(
  ['create', 'vite@latest', name, '--template', TEMPLATE, '--no-interactive'],
  process.cwd(),
)

// 2. Extras: runtime del kit + dev tooling (SWC, Tailwind, oxfmt, quality, slop).
await bun(['add', ...RUNTIME_DEPS], dir)
await bun(['add', '-d', ...DEV_DEPS], dir)
// TypeScript 7 latest: @wefaber/quality 0.2.0 usa la API nueva (typescript/async + typescript/ast).
await bun(['add', '-d', 'typescript@latest'], dir)
if (REMOVED_TEMPLATE_DEPS.length > 0) {
  await bun(['remove', ...REMOVED_TEMPLATE_DEPS], dir)
}

// 3. Configs propias (vite.config.ts, .oxfmtrc.json y .oxlintrc.json).
copyFileSync(resolve(CONFIGS, 'vite.config.ts'), resolve(dir, 'vite.config.ts'))
copyFileSync(resolve(CONFIGS, '.oxfmtrc.json'), resolve(dir, '.oxfmtrc.json'))
copyFileSync(resolve(CONFIGS, 'oxlintrc.json'), resolve(dir, '.oxlintrc.json'))

// 3a. Anotación de UI (dev-only) desde @wefaber/annotate: cada guardado crea un
//     JSON histórico en fixes/annotations/<proyecto>/<timestamp>.json.
mkdirSync(resolve(dir, 'fixes/annotations'), { recursive: true })
writeFileSync(resolve(dir, 'fixes/annotations/.gitkeep'), '')

// 3b. Scripts de calidad y workflow de CI. Obligatorios en todo repo (standards/ARCHITECTURE.md).
//     check = typecheck + lint + format:check + test + quality + slop; checks.yml llama al CI
//     reusable de la casa (wefaber/.github/.github/workflows/ci.yml@main).
patch('package.json', (src) => {
  const pkg = JSON.parse(src)
  pkg.scripts = {
    ...pkg.scripts,
    // Vite corre sobre Bun: así vite.config.ts puede importar paquetes TS del kit
    // (@wefaber/annotate) sin el type stripping de Node sobre node_modules.
    dev: 'bun --bun vite',
    build: 'tsc -b && bun --bun vite build',
    preview: 'bun --bun vite preview',
    ...QUALITY_SCRIPTS,
  }
  return `${JSON.stringify(pkg, null, 2)}\n`
})
mkdirSync(resolve(dir, '.github/workflows'), { recursive: true })
copyFileSync(
  resolve(CONFIGS, 'workflows/checks.yml'),
  resolve(dir, '.github/workflows/checks.yml'),
)

// 4. Alias "@/*" -> src en TypeScript (tsc -b falla si solo está en Vite).
patch('tsconfig.app.json', (src) => {
  if (!src.includes('"jsx": "react-jsx",')) {
    throw new Error('tsconfig.app.json: no encuentro jsx')
  }
  return src.replace(
    '"jsx": "react-jsx",',
    '"jsx": "react-jsx",\n    "paths": {\n      "@/*": ["./src/*"]\n    },',
  )
})

// 5. Tailwind v4 + tokens de la casa en el CSS de entrada, y starter mínimo con
//    @wefaber/ui. Se reemplaza el demo de Vite para que quality/slop pasen limpios.
writeFileSync(
  resolve(dir, 'src/index.css'),
  [
    '@import "tailwindcss";',
    '@import "@wefaber/tokens/themes/forest.css";',
    '@import "@wefaber/tokens/theme.css";',
    '@source "../node_modules/@wefaber/ui";',
    '',
  ].join('\n'),
)
rmSync(resolve(dir, 'src/App.css'), { force: true })
rmSync(resolve(dir, 'src/assets'), { recursive: true, force: true })

writeFileSync(
  resolve(dir, 'src/main.tsx'),
  [
    'import { StrictMode } from "react";',
    'import { createRoot } from "react-dom/client";',
    'import "./index.css";',
    'import App from "./App.tsx";',
    '',
    'createRoot(document.getElementById("root")!).render(',
    '  <StrictMode>',
    '    <App />',
    '  </StrictMode>,',
    ');',
    '',
  ].join('\n'),
)
writeFileSync(
  resolve(dir, 'src/App.tsx'),
  [
    'import { Button } from "@wefaber/ui";',
    '',
    'export default function App() {',
    '  return (',
    '    <main className="min-h-dvh bg-bg p-gutter text-text">',
    '      <h1 className="text-h1 font-semibold">Hola.</h1>',
    '      <p className="mt-2 text-body text-muted">Editá src/App.tsx para empezar.</p>',
    '      <div className="mt-6">',
    '        <Button variant="primary">Empezar</Button>',
    '      </div>',
    '    </main>',
    '  );',
    '}',
    '',
  ].join('\n'),
)

// El index.html del template trae el título de Vite: usar el nombre del proyecto.
if (existsSync(resolve(dir, 'index.html'))) {
  patch('index.html', (src) =>
    src
      .replace(/<html lang="[^"]*">/, '<html lang="es">')
      .replace(/<title>[^<]*<\/title>/, `<title>${name}</title>`),
  )
}

// 5b. Documentación del proyecto cuando lo usa un agente (o con --docs/--agent):
//     README, ARCHITECTURE y DESIGN para que el proyecto se mantenga coherente.
if (isAgent) {
  const docs = resolve(CONFIGS, 'docs')
  const fill = (file: string) =>
    readFileSync(resolve(docs, file), 'utf8').replaceAll('{{name}}', name)
  writeFileSync(resolve(dir, 'README.md'), fill('README.md'))
  writeFileSync(resolve(dir, 'ARCHITECTURE.md'), fill('ARCHITECTURE.md'))
  writeFileSync(resolve(dir, 'DESIGN.md'), fill('DESIGN.md'))
  mkdirSync(resolve(dir, 'docs'), { recursive: true })
  writeFileSync(resolve(dir, 'docs/README.md'), fill('docs-README.md'))
}

// 5c. Memoria propia del proyecto (siempre): carpeta memory/ con el mismo formato
//     que la memoria compartida (frontmatter name/description + índice), para que
//     los agentes lean y actualicen ahí el conocimiento durable del repo.
const memoryDocs = resolve(CONFIGS, 'memory')
const today = new Date().toISOString().slice(0, 10)
mkdirSync(resolve(dir, 'memory'), { recursive: true })
for (const file of MEMORY_FILES) {
  const template = readFileSync(resolve(memoryDocs, file), 'utf8')
  writeFileSync(
    resolve(dir, 'memory', file),
    renderMemoryFile(template, name, today),
  )
}

// 6. Formatear con oxfmt usando las reglas de .oxfmtrc.json.
await bun(['x', 'oxfmt', '--write', '.'], dir)

// 7. Repo git: main (base) y dev (trabajo). Queda parado en dev.
async function git(args: string[], cwd: string) {
  const proc = Bun.spawn(['git', ...args], {
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  const code = await proc.exited
  if (code !== 0) {
    console.error(`Falló: git ${args.join(' ')} (exit ${code})`)
    process.exit(code)
  }
}

async function hasGitIdentity(cwd: string) {
  const proc = Bun.spawn(['git', 'config', 'user.email'], {
    cwd,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const out = await new Response(proc.stdout).text()
  return (await proc.exited) === 0 && out.trim() !== ''
}

const identity = (await hasGitIdentity(dir))
  ? []
  : ['-c', 'user.name=Faku', '-c', 'user.email=hola@facupresa.com']
await git(['init', '-b', 'main'], dir)
await git(['add', '-A'], dir)
await git(
  [
    ...identity,
    'commit',
    '-m',
    'chore: scaffold inicial [v0.0.0]',
    '-m',
    'Co-authored-by: Ether <ether@wefaber.net>',
  ],
  dir,
)
await git(['branch', 'dev'], dir)
await git(['checkout', 'dev'], dir)

console.log(`\nListo: ${dir}\n  cd ${name}\n  bun dev`)
console.log(
  `\nMemoria del proyecto: memory/index.md (lectura y escritura para agentes; completá los [TODO]).`,
)
if (isAgent) {
  console.log(
    '\nDocs creados (README.md, ARCHITECTURE.md, DESIGN.md, docs/README.md): completá cada [TODO] con el pedido real.',
  )
} else {
  console.log(
    '\nSin docs de proyecto: pasá --docs (o usalo desde un agente) para crear README, ARCHITECTURE y DESIGN.',
  )
}
const hook = installMergePolicyHook(dir)
if (hook === 'installed' || hook === 'present') {
  console.log(
    '\nPolítica de merge (solo merge commit): se aplica automáticamente al hacer push a GitHub (hook pre-push).',
  )
} else {
  console.log(
    `\nNo se pudo instalar el hook pre-push (${hook}); al publicar en GitHub aplicá:` +
      `\n  bun ${resolve(import.meta.dir, 'merge-policy.ts')} <org>/${name}`,
  )
}
