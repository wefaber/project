// Fuente única del stack base. new-app.ts lo usa para scaffoldear y `audit` para comprobar deriva.

/** Dependencias runtime que agrega `project` encima del template de Vite. */
export const RUNTIME_DEPS = [
  'motion',
  'animejs',
  'runeicons-react',
  '@wefaber/tokens',
  '@wefaber/ui',
]

/** Dependencias de desarrollo que agrega `project`. */
export const DEV_DEPS = [
  'tailwindcss',
  '@tailwindcss/vite',
  'oxfmt',
  'postcss',
  '@tailwindcss/postcss',
  '@vitejs/plugin-react-swc',
  '@wefaber/config',
  '@wefaber/quality@^0.2.0',
  '@wefaber/slop',
  '@wefaber/annotate@^0.2.0',
]

/** Ya vienen con el template `react-ts` de Vite. */
export const TEMPLATE_DEPS = [
  'react',
  'react-dom',
  'typescript',
  'vite',
  'oxlint',
]

/** Dependencias del template que `project` reemplaza (Babel/React Compiler → SWC). */
export const REMOVED_TEMPLATE_DEPS = ['@vitejs/plugin-react']

/**
 * Scripts de calidad que `project` agrega. `check` = typecheck + lint + format:check + test +
 * quality + slop. `bun check` (type checker nativo, multihilo, ~60 ms) ejecuta el script `check`
 * si existe; por eso `typecheck` usa `--no-script` (fuerza el type check y evita la recursión).
 * Así `bun check` y `bun run check` corren el agregado completo.
 */
export const QUALITY_SCRIPTS: Record<string, string> = {
  typecheck: 'bun check --no-script',
  format: 'oxfmt',
  'format:check': 'oxfmt --check',
  // `bun test` sale con 1 si no hay tests; el repo nuevo arranca sin ninguno.
  test: 'bun test --pass-with-no-tests',
  quality: 'wefaber-quality src --max-issues 0',
  slop: 'wefaber-slop src --max-slop 15',
  check:
    'bun run typecheck && bun run lint && bun run format:check && bun run test && bun run quality && bun run slop',
}

/** Scripts que todo proyecto del stack debe tener (template + calidad). */
export const REQUIRED_SCRIPTS = [
  'build',
  'lint',
  ...Object.keys(QUALITY_SCRIPTS),
]

/** Archivos de configuración que `project` copia al repo. */
export const REQUIRED_FILES = [
  '.oxfmtrc.json',
  '.oxlintrc.json',
  'vite.config.ts',
]

/** Workflow de CI obligatorio: checks.yml llama al CI reusable de wefaber/.github (ci.yml@main). */
export const REQUIRED_WORKFLOWS = ['checks.yml']

/**
 * Política de merge de la casa: solo merge commit. Squash y rebase quedan
 * deshabilitados en el repo, así GitHub ni siquiera muestra la opción y el
 * historial (commits de la rama + merge) se preserva siempre. `project`
 * instala un hook pre-push que la aplica solo al publicar; `merge-policy.ts`
 * sirve para aplicarla a mano o a todos los repos de una org.
 */
export const MERGE_POLICY = {
  allow_merge_commit: true,
  allow_squash_merge: false,
  allow_rebase_merge: false,
} as const
