# Development and Validation / 开发与验证指南

Requires Node.js `>=24.22.1` (verified on `v24.22.2`). Development dependencies pin DSH `0.2.2-rc.3` and `@deepseek-ai/cordis` `4.1.0`; peer ranges accept both `0.2.1-rc.5` and `0.2.2-rc.*`.

要求 Node.js `>=24.22.1`（已在 `v24.22.2` 实测）。开发依赖精确锁定 DSH `0.2.2-rc.3` 与 `@deepseek-ai/cordis` `4.1.0`，peer 范围兼容 `0.2.1-rc.5` 与 `0.2.2-rc.*`。

```sh
npm ci
npm run check
```

`lib/` and `node_modules/` are generated artifacts and excluded from git.

## What `npm run check` covers / 自动化门禁覆盖范围

1. `npm run typecheck`: TypeScript strict check (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
2. `npm run build`: emits `lib/**/*.js` and `lib/**/*.d.ts`, then copies `client/scifig.js` to `lib/client.js` after verifying the module loader id matches `package.json.name` and syntax passes `node --check`.
3. `npm test`: runs 70 Vitest unit, workspace-security, HTTP route, and jsdom React panel tests across 11 files (`tests/`), completely offline.
4. `npm run test:runtime`: runs `scripts/probe-runtime.mjs` with 15 real DSH `0.2.2-rc.3` runtime checks (Cordis `Context`, `dsh-system-prompt`, `dsh-tools`, `dsh-tool-executor-native`, `dsh-fs-local`, `SkillRegistry`, `ctx.scifig`, and all 6 tools including real Python script rendering with `PYTHONDONTWRITEBYTECODE=1`, automatic post-render SVG audit, workspace escape rejection, and timeout enforcement).

## Not covered / 未验证范围

- External Python libraries (`matplotlib`, `numpy`, `scipy`, `pymupdf`) and vector CLI tools (`rsvg-convert`, `inkscape`) are user-installed and not bundled. The offline test suite verifies probe accuracy, missing-dependency hints, and zero-dependency Python SVG generation, rather than assuming `matplotlib` is installed in CI.
- Real LLM multi-turn conversations inside the desktop EduWork Electron app are outside `npm run check`.
- Verified on macOS arm64; Windows and Linux host execution have not been exercised locally (cross-platform path/PATHEXT/symlink guards are unit-tested only).

## Package contents / 打包核验

Verify tarball contents before release:

```sh
npm pack --dry-run --json
```

The archive must contain `lib/index.js`, `lib/core/index.js`, `lib/tool/index.js`, `lib/client.js`, `cordis.patch.yml`, `cordis-patch.schema.json`, both `skills/*/SKILL.md` files, `docs/examples/*`, and the MIT `LICENSE`, with no `tests/`, `node_modules/`, `__pycache__/`, or `.DS_Store` entries.
