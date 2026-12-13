# Decisions

Every answer from the owner, newest last. Read before starting work.

## 2026-12-13: Team setup
- Lead coordinates; teammates ask questions through the lead.
- Models: map sonnet, coder opus, researcher sonnet, optimizer opus. Haiku only for simple repetitive jobs.
- Folder ownership (no two teammates edit the same file):
  - lead: .claude/, docs/decisions.md, docs/status.md
  - map: data/, docs/sources.md
  - coder: src/, public/, index.html, root build config, docs/requests.md
  - researcher: docs/research/
  - optimizer: docs/perf/ (src/ only when cleared with the coder)
