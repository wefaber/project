# @wefaber/project

Comando `project` de WeFaber: crea un proyecto Vite nuevo con el stack de la casa.

## Uso

```bash
project <nombre> [--docs] [--agent]
project --update
```

- `<nombre>`: carpeta del proyecto; se crea dentro del directorio actual (correr desde `E:\Proyectos\<org>`).
- `--docs` / `--agent`: además del scaffold escribe `README.md`, `ARCHITECTURE.md`, `DESIGN.md` y `docs/README.md` con los `[TODO]` para que el agente los complete. También se activa solo cuando detecta un agente (`CLAUDECODE`, `OPENCODE`, `CODEX_*`, `T3CODE_CLI_PATH`, ...).
- `--update`: actualiza la copia global instalada con `git fetch` + `git merge --ff-only origin <rama>`, informa versión y commit antes/después y corre `bun install` si cambiaron `package.json` o `bun.lock`. Sale 0 si actualizó o ya estaba al día, 1 si falla (por ejemplo, cambios locales).

## Qué crea

- Vite + React 19 + TypeScript strict con **SWC** (`@vitejs/plugin-react-swc`), sin Babel ni React Compiler. Vite corre sobre Bun (`bun --bun vite`) para que el config pueda importar paquetes TS del kit.
- Tailwind v4 + `@wefaber/tokens` (tema `forest`) + `@wefaber/ui` + `runeicons-react`, `motion`, `animejs`.
- `.oxlintrc.json` extendiendo `@wefaber/config/oxlint.json` y `.oxfmtrc.json`.
- Scripts: `typecheck`, `lint`, `format`, `format:check`, `test`, `quality` (`wefaber-quality src --max-issues 0`), `slop` (`wefaber-slop src --max-slop 15`) y `check` (corre todo).
- CI `.github/workflows/checks.yml` llamando al workflow reusable de `wefaber/.github` (`ci.yml@main`), así quality y slop corren también en GitHub.
- Anotación de UI en dev con `@wefaber/annotate`: `Alt+Shift+A` marca un elemento; al guardar crea un JSON histórico en `fixes/annotations/<proyecto>/<timestamp>.json` (un archivo por guardado) y además exporta MD/JSON. Solo existe en `vite dev`.
- Memoria propia del proyecto en `memory/` (`index.md`, `overview.md`, `decisions.md`, `ways-of-working.md`, `learnings.md`), con el mismo formato que la memoria compartida (frontmatter `name`/`description`), para que los agentes lean y actualicen ahí el conocimiento durable del repo. Se crea siempre, con o sin `--docs`.
- Git: `main` + `dev` (queda en `dev`) con commit inicial `chore: scaffold inicial [v0.0.0]`.
- `docs` completos cuando lo usa un agente o se pasa `--docs`.
- TypeScript 7 latest y `@wefaber/quality@^0.3.0` (API nueva `typescript/async` + `typescript/ast`, compatible con Bun en Linux).
- Política de merge automática: hook `pre-push` que aplica solo merge commit en GitHub (sin squash ni rebase) al publicar el repo.

## Desarrollo

```bash
bun install
bun run check
```

El comando instalado corre TypeScript directo con Bun. `project --update` actualiza la copia instalada (`~/.bun/install/global/node_modules/project`) con `git fetch` + `git merge --ff-only` e informa versión y commit antes/después; si cambiaron dependencias corre `bun install`. Si el global es un junction/symlink a esta carpeta, el update igual funciona sobre el repo local.

## Publicar el repo nuevo

```bash
gh repo create wefaber/project --public --source . --remote origin --push
```

Fuera de esta PC:

```bash
bun add -g github:wefaber/project
```

En esta PC, `~/.bun/install/global` lo instala con `bun add -g file:E:/Proyectos/_tools/project` o por link directo.

La política de merge (solo merge commit) se aplica sola: `project` instala un hook `pre-push` que hace `PATCH` del repo en GitHub con `gh` antes de cada push. Si `gh` falta o falla, avisa por stderr y no bloquea el push. Para aplicarla a mano o a toda una org sigue existiendo `merge-policy.ts`:

```bash
bun merge-policy.ts <org>/<repo>
bun merge-policy.ts --org <org>
```
