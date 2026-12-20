# @wefaber/project

Comando `project` de WeFaber: crea un proyecto Vite nuevo con el stack de la casa.

## Uso

```bash
project <nombre> [--docs] [--agent]
```

- `<nombre>`: carpeta del proyecto; se crea dentro del directorio actual (correr desde `E:\Proyectos\<org>`).
- `--docs` / `--agent`: además del scaffold escribe `README.md`, `ARCHITECTURE.md`, `DESIGN.md` y `docs/README.md` con los `[TODO]` para que el agente los complete. También se activa solo cuando detecta un agente (`CLAUDECODE`, `OPENCODE`, `CODEX_*`, `T3CODE_CLI_PATH`, ...).

## Qué crea

- Vite + React 19 + TypeScript strict con **SWC** (`@vitejs/plugin-react-swc`), sin Babel ni React Compiler.
- Tailwind v4 + `@wefaber/tokens` (tema `forest`) + `@wefaber/ui` + `runeicons-react`, `motion`, `animejs`.
- `.oxlintrc.json` extendiendo `@wefaber/config/oxlint.json` y `.oxfmtrc.json`.
- Scripts: `typecheck`, `lint`, `format`, `format:check`, `test`, `quality` (`wefaber-quality src --max-issues 0`), `slop` (`wefaber-slop src --max-slop 15`) y `check` (corre todo).
- CI `.github/workflows/checks.yml` llamando al workflow reusable de `wefaber/.github` (`ci.yml@main`), así quality y slop corren también en GitHub.
- Anotación de UI en dev (`tools/annotate.ts`): `Alt+Shift+A` marca un elemento; al guardar escribe `fixes/annotations/<proyecto>.json` y además exporta MD/JSON. Solo existe en `vite dev`.
- Git: `main` + `dev` (queda en `dev`) con commit inicial `chore: scaffold inicial [v0.0.0]`.
- `docs` completos cuando lo usa un agente o se pasa `--docs`.
- `typescript@~6.0.3` fijado: `@wefaber/quality` lee el AST con la API clásica de TypeScript y TypeScript 7 la rompe.

## Desarrollo

```bash
bun install
bun run check
```

El comando instalado corre TypeScript directo con Bun; para que cualquier cambio de `new-app.ts`, `baseline.ts` o `configs/` aplique al instante, el paquete global apunta con junction/symlink a esta carpeta (sin copia ni build intermedio).

## Publicar el repo nuevo

```bash
gh repo create wefaber/project --public --source . --remote origin --push
```

Fuera de esta PC:

```bash
bun add -g github:wefaber/project
```

En esta PC, `~/.bun/install/global` lo instala con `bun add -g file:E:/Proyectos/_tools/project` o por link directo.

Después de publicar un proyecto, aplicar la política de merge (solo merge commit):

```bash
bun merge-policy.ts <org>/<repo>
```
