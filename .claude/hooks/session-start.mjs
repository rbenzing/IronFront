// SessionStart hook: prints the orchestration handoff so a new or resumed
// session starts from recorded state. Stdout becomes context for the session.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
try {
  const handoff = readFileSync(join(root, 'orchestration', 'handoff.md'), 'utf8');
  console.log('[IRONFRONT orchestration] Recorded state from orchestration/handoff.md. Run /orchestrate to resume.\n');
  console.log(handoff.trim());
} catch (error) {
  console.log(`[IRONFRONT orchestration] orchestration/handoff.md could not be read (${error.code ?? error.message}). Rebuild it with /handoff.`);
}
