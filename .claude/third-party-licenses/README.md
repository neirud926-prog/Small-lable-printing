# Vendored agent skills

Copied into `.claude/skills/` and `.claude/agents/` so every Claude Code session on this repo,
including cloud sessions where `/plugin` is unavailable, can use them. All are MIT-licensed;
the license texts are in this folder.

| Source | Commit | What |
|---|---|---|
| [michael-denyer/pstack-claude](https://github.com/michael-denyer/pstack-claude) (Claude Code port of Lauren Tan's pstack) | `3089f16` | `plugins/pstack/skills/*` (all) and `plugins/pstack/agents/*` |
| [mattpocock/skills](https://github.com/mattpocock/skills) | `fe3b143` | `grilling`, `grill-me`, `grill-with-docs`, `domain-modeling` |

Changes from upstream:

- `pstack:<name>` agent and skill names are rewritten to bare names, as project skills and
  agents register without the plugin prefix. The other harnesses' mapping files
  (`poteto-mode/references/*-tools.md`) keep the prefix.
- `statechart/scripts/test/` (a 4 MB test corpus) is left out.
- pstack's `SessionStart` routing hook is not installed: ask for `poteto-mode` by name.

To update, copy the same folders again from a newer commit and repeat the changes above.
