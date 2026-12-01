---
paths:
  - "docs/**"
  - "README.md"
---

# Documentation rules

- **One fact, one place.** Link instead of restating. Game values belong to the
  code; design pages quote them and defer to the code.
- **Design pages describe what exists.** Anything not built goes in
  `docs/roadmap.md`.
- **Status lives only in the roadmap; history only in the changelog.** When a
  work package is accepted: remove its item from the roadmap's known issues or
  outstanding work, update the status table's counts from a real run, and add
  an entry under "Unreleased" in `docs/history/CHANGELOG.md`.
- **Accepted ADRs are not rewritten** — a changed decision gets a new record
  that supersedes the old one. New records take the next free number and a row
  in `docs/adr/README.md`; update the "next free number" there too.
- A new document gets a line in `docs/README.md`.
- Links between documents are relative and must resolve to a file in this
  repository.
- Write counts and results only from a run you were shown or performed.
