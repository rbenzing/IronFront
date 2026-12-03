// npm run assets: rebuild every model from its Blender script.
//
//   assets/source/<id>/build.py  --(Blender, headless)-->  public/models/<id>.glb
//
// then record the new hash in assets/manifest.json and regenerate the credits.
// Not part of `npm run check`: the gate only checks the committed files.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blenderArgs, buildCommand, buildScriptPath, modelPath } from './blenderArgs.mjs';
import { CREDITS_PATH, buildCredits } from './credits.mjs';
import { sha256 } from './hash.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const manifestPath = join(root, 'assets', 'manifest.json');
const sourceDir = join(root, 'assets', 'source');
const DEFAULT_BLENDER = 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';

function fail(message) {
  console.error(`assets: ${message}`);
  process.exit(1);
}

function findBlender() {
  const fromEnv = process.env.BLENDER;
  if (fromEnv) {
    if (!existsSync(fromEnv)) fail(`BLENDER is set to ${fromEnv}, which does not exist`);
    return fromEnv;
  }
  if (existsSync(DEFAULT_BLENDER)) return DEFAULT_BLENDER;
  return fail(`Blender not found. Install Blender, or set the BLENDER environment variable to its executable (looked for ${DEFAULT_BLENDER}).`);
}

function blenderVersion(blender) {
  const r = spawnSync(blender, ['--version'], { encoding: 'utf8' });
  const m = /^Blender (\S+)/m.exec(r.stdout ?? '');
  if (r.status !== 0 || !m) fail(`could not read the Blender version from ${blender}`);
  return m[1];
}

const blender = findBlender();
const version = blenderVersion(blender);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const ids = readdirSync(sourceDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(sourceDir, d.name, 'build.py')))
  .map((d) => d.name)
  .sort();
if (ids.length === 0) fail(`no assets/source/<id>/build.py found`);

mkdirSync(join(root, 'public', 'models'), { recursive: true });
for (const id of ids) {
  const entry = manifest.assets.find((a) => a.id === id);
  if (!entry) fail(`assets/source/${id} has no entry in assets/manifest.json; add the entry (licence record) first`);
  const script = join(root, buildScriptPath(id));
  const out = join(root, modelPath(id));
  console.log(`assets: building ${id} with Blender ${version}`);
  const r = spawnSync(blender, blenderArgs(script, out), { encoding: 'utf8' });
  if (r.status !== 0) fail(`Blender failed on ${relative(root, script)} (exit ${r.status}):\n${r.stdout}\n${r.stderr}`);
  if (!existsSync(out)) fail(`Blender finished but ${relative(root, out)} was not written`);

  const bytes = readFileSync(out);
  const hash = sha256(bytes);
  entry.sha256 = hash;
  for (const m of entry.modifications) {
    if (m.tool !== 'Blender') continue;
    m.version = version;
    m.command = buildCommand(id);
  }
  console.log(`assets: ${relative(root, out)}  ${bytes.length} bytes  sha256 ${hash}`);
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(join(root, CREDITS_PATH), buildCredits(manifest));
console.log('assets: manifest and credits updated');
