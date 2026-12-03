// The Blender command line, in one place: build.mjs spawns it, and the
// manifest records it (and the gate checks the record) from the same list.

/** Arguments for one headless build: the script to run and the .glb to write. */
export function blenderArgs(script, out) {
  return ['-b', '--factory-startup', '--python-exit-code', '1', '-P', script, '--', out];
}

export const buildScriptPath = (id) => `assets/source/${id}/build.py`;
export const modelPath = (id) => `public/models/${id}.glb`;

/** The command recorded in the manifest for asset `id`, with repo-relative paths. */
export function buildCommand(id) {
  return ['blender', ...blenderArgs(buildScriptPath(id), modelPath(id))].join(' ');
}
