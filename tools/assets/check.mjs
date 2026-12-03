// The asset gate: checks committed model files against assets/manifest.json.
// Pure over its inputs (the caller supplies file access) so the tests can feed
// it broken manifests. It uses the same parser the game uses.
import { ASSET_BUDGETS, budgetProblems, isAssetClass } from '../../src/render/assetBudgets.ts';
import { escapeControl, modelTriangles, parseGlb } from '../../src/render/glb.ts';
import { buildCommand, buildScriptPath } from './blenderArgs.mjs';
import { CREDITS_PATH, buildCredits } from './credits.mjs';
import { sha256 } from './hash.mjs';
import { imageSize } from './imageInfo.mjs';

export const APPROVED_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'GPL-3.0-only'];
export const PROJECT_LICENSE = 'GPL-3.0-only';
/** The author string of every project-built asset. */
export const PROJECT_AUTHOR = 'IronFront project';
export const MODELS_DIR = 'public/models/';
/** What counts as a model file wherever it appears: these formats (VRM is a GLB container), optionally compressed; and x.gltf.json. */
export const MODEL_FILE = /\.(glb|gltf|bin|obj|fbx|dae|blend|ktx2?|basis|dds|vrm|usdz|3ds|stl|ply|gltf\.json)(\.(gz|br|zip))?$/i;
/** The four bytes every GLB starts with, "glTF". */
const GLB_MAGIC = [0x67, 0x6c, 0x54, 0x46];

/** Every key an entry must carry (nullable ones must still be present). */
export const REQUIRED_FIELDS = [
  'id', 'path', 'class', 'sha256', 'originalSha256', 'sourceUrl', 'author', 'license', 'licenseUrl',
  'attribution', 'retrieved', 'modifications', 'derivedFrom', 'aiGenerated', 'generatorLicense',
  'referenceImages', 'units', 'upAxis', 'forwardAxis',
];
const REQUIRED_STRINGS = ['id', 'path', 'class', 'author', 'attribution', 'units', 'upAxis', 'forwardAxis'];
const NULLABLE_STRINGS = ['originalSha256', 'sourceUrl', 'licenseUrl', 'generatorLicense'];
const NULLABLE_URLS = ['sourceUrl', 'licenseUrl'];
const SHA256 = /^[0-9a-f]{64}$/;
const ID = /^[a-z0-9-]+$/;

const isText = (v) => typeof v === 'string' && v.trim() !== '';

function isHttpsUrl(v) {
  if (typeof v !== 'string' || /\s/.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.hostname !== '';
  } catch {
    return false;
  }
}

function isCalendarDate(v) {
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/**
 * Cuts a file value down and escapes control characters before it goes into a
 * message. Never calls String() on a value it has not type-checked.
 */
const brief = (v) => {
  let s;
  try {
    s = typeof v === 'string' ? v : JSON.stringify(v) ?? typeof v;
  } catch {
    s = Array.isArray(v) ? 'an array nested too deeply to show' : 'an object nested too deeply to show'; // JSON.stringify ran out of stack
  }
  return escapeControl(s.length > 60 ? `${s.slice(0, 60)}...` : s);
};

function checkFields(e) {
  const problems = [];
  for (const f of REQUIRED_FIELDS) {
    if (!(f in e) || e[f] === undefined) problems.push(`missing field "${f}"`);
  }
  if (problems.length > 0) return problems;

  for (const f of REQUIRED_STRINGS) if (!isText(e[f])) problems.push(`field "${f}" must be a non-empty string`);
  for (const f of NULLABLE_STRINGS) if (e[f] !== null && !isText(e[f])) problems.push(`field "${f}" must be a string or null`);
  for (const f of NULLABLE_URLS) if (isText(e[f]) && !isHttpsUrl(e[f])) problems.push(`field "${f}" must be an https URL, found ${brief(e[f])}`);
  if (typeof e.sha256 !== 'string' || !SHA256.test(e.sha256)) problems.push('field "sha256" must be 64 lowercase hex digits');
  if (e.originalSha256 !== null && (typeof e.originalSha256 !== 'string' || !SHA256.test(e.originalSha256))) {
    problems.push('field "originalSha256" must be null or 64 lowercase hex digits');
  }
  if (!isCalendarDate(e.retrieved)) problems.push(`field "retrieved" must be a real date, YYYY-MM-DD, found ${brief(e.retrieved)}`);
  if (typeof e.aiGenerated !== 'boolean') problems.push('field "aiGenerated" must be true or false');
  if (!Array.isArray(e.derivedFrom) || !e.derivedFrom.every(isText)) problems.push('field "derivedFrom" must be a list of strings');
  if (!Array.isArray(e.modifications) || !e.modifications.every((m) => m && isText(m.tool) && isText(m.version) && isText(m.command))) {
    problems.push('field "modifications" must be a list of {tool, version, command}');
  }
  if (!Array.isArray(e.referenceImages) || !e.referenceImages.every((r) => r && isHttpsUrl(r.url) && isText(r.license))) {
    problems.push('field "referenceImages" must be a list of {url (https), license}');
  }
  if (!isAssetClass(e.class)) problems.push(`field "class" ${brief(e.class)} is not a known asset class`);
  if (typeof e.id !== 'string' || !ID.test(e.id)) problems.push(`id ${brief(e.id)} must match ${ID}`);
  else if (e.path !== `${MODELS_DIR}${e.id}.glb`) problems.push(`path must be ${MODELS_DIR}${e.id}.glb`);

  if (!APPROVED_LICENSES.includes(e.license)) {
    problems.push(`licence ${brief(e.license)} is not approved (allowed: ${APPROVED_LICENSES.join(', ')})`);
  }
  if (e.aiGenerated === true && !isText(e.generatorLicense)) problems.push('an AI-generated asset needs "generatorLicense"');
  return problems;
}

/**
 * Provenance rules. An asset is project-built only if its build script exists
 * and is not empty, it derives from nothing and it is not AI-generated; only
 * then may it have no source URL or original hash, and then it must be the
 * project's own: the project's licence and author, and exactly one recorded
 * modification, the generated Blender build with the exact command that builds
 * it. Every other asset, whatever its licence, must say where it came from.
 * `e.id` is a well-formed id.
 */
function provenanceProblems(e, hasBuildScript) {
  const problems = [];
  const projectBuilt = hasBuildScript && Array.isArray(e.derivedFrom) && e.derivedFrom.length === 0 && e.aiGenerated === false;
  if (!projectBuilt) {
    for (const f of ['sourceUrl', 'licenseUrl', 'author']) if (!isText(e[f])) problems.push(`an asset that is not project-built needs "${f}"`);
    if (typeof e.originalSha256 !== 'string' || !SHA256.test(e.originalSha256)) {
      problems.push('an asset that is not project-built needs "originalSha256" (64 hex digits)');
    }
    return problems;
  }
  if (e.license !== PROJECT_LICENSE) {
    problems.push(`a project-built asset (it has ${buildScriptPath(e.id)}, derives from nothing and is not AI-generated) must be ${PROJECT_LICENSE}, found ${brief(e.license)}`);
  }
  if (e.author !== PROJECT_AUTHOR) {
    problems.push(`a project-built asset must have the author ${brief(PROJECT_AUTHOR)}, found ${brief(e.author)}`);
  }
  if (Array.isArray(e.modifications)) {
    if (e.modifications.length === 0) problems.push('a project-built asset must record how it was built in "modifications"');
    else if (e.modifications.length > 1) {
      problems.push(`a project-built asset records exactly one modification, its generated Blender build; found ${e.modifications.length}`);
    }
    for (const m of e.modifications) {
      if (!m || m.tool !== 'Blender') problems.push(`a project-built asset's modification tool must be exactly "Blender", found ${brief(m && m.tool)}`);
      else if (m.command !== buildCommand(e.id)) {
        problems.push(`the recorded Blender command ${brief(m.command)} is not the one npm run assets runs: ${buildCommand(e.id)}`);
      }
    }
  }
  return problems;
}

/**
 * @param {object} args
 * @param {{assets: object[]}} args.manifest
 * @param {(path: string) => Uint8Array | null} args.readFile  repo-relative path; null when missing
 * @param {() => string[]} args.listPublic  repo-relative paths (forward slashes) of EVERY file under public/
 * @param {() => string[]} [args.listSource]  the same for EVERY file under src/
 * @param {Record<string, import('../../src/render/assetBudgets.ts').AssetBudget>} [args.budgets]
 * @returns {string[]} one line per problem; empty means the gate passes
 */
export function checkAssets({ manifest, readFile, listPublic, listSource = () => [], budgets = ASSET_BUDGETS }) {
  const problems = [];
  if (!manifest || !Array.isArray(manifest.assets)) return ['manifest must be {"assets": [...]}'];

  const seen = new Set();
  manifest.assets.forEach((e, i) => {
    const label = `assets[${i}] (${brief(e && e.id)})`;
    const add = (m) => problems.push(`${label}: ${m}`);
    if (!e || typeof e !== 'object' || Array.isArray(e)) return add('entry is not an object');
    for (const m of checkFields(e)) add(m);
    if (seen.has(e.id)) add('duplicate id');
    seen.add(e.id);
    // Only a well-formed path is ever read.
    if (typeof e.id !== 'string' || !ID.test(e.id) || e.path !== `${MODELS_DIR}${e.id}.glb`) return;
    const script = readFile(buildScriptPath(e.id));
    for (const m of provenanceProblems(e, Boolean(script && script.length > 0))) add(m);

    const bytes = readFile(e.path);
    if (!bytes) return add(`file ${e.path} is missing`);
    const actual = sha256(bytes);
    if (actual !== e.sha256) add(`hash mismatch: manifest ${brief(e.sha256)}, file ${actual}`);
    let model;
    try {
      model = parseGlb(bytes);
    } catch (err) {
      return add(`does not parse: ${err.message}`);
    }
    if (!isAssetClass(e.class)) return;
    for (const m of budgetProblems(e.class, { triangles: modelTriangles(model), textures: model.images.length }, budgets)) add(m);
    model.images.forEach((img, k) => {
      const size = imageSize(img.bytes, img.mimeType);
      if (size.error) return add(`images[${k}]: ${size.error}`);
      const max = budgets[e.class].maxTextureSize;
      if (size.width > max || size.height > max) add(`images[${k}] is ${size.width}x${size.height}; the ${e.class} budget is at most ${max}x${max}`);
    });
  });

  // Everything under public/models must be a manifest asset or the credits file
  // (images there included); a model file anywhere else under public/ or src/
  // (served, or imported by the app) must not exist.
  const listed = new Set(manifest.assets.map((e) => e && e.path));
  const publicFiles = listPublic();
  for (const path of [...publicFiles, ...listSource()]) {
    const shown = escapeControl(path);
    if (path.toLowerCase().startsWith(MODELS_DIR)) {
      if (path !== CREDITS_PATH && !listed.has(path)) problems.push(`${shown} is under ${MODELS_DIR} but is neither a manifest asset nor the credits file`);
    } else if (MODEL_FILE.test(path) && !listed.has(path)) {
      problems.push(`${shown} is a model file outside ${MODELS_DIR}; models ship only as manifest assets`);
    } else if (shown !== path) {
      problems.push(`${shown} has a control, bidirectional or invisible character in its name; no such file name is allowed`);
    }
  }
  // A model is recognised by its content too: a GLB served under any other name.
  for (const path of publicFiles) {
    if (listed.has(path) || path.toLowerCase().startsWith(MODELS_DIR) || MODEL_FILE.test(path)) continue;
    const head = readFile(path);
    if (head && GLB_MAGIC.every((b, i) => head[i] === b)) {
      problems.push(`${escapeControl(path)} starts with the glTF binary magic: it is a model whatever its name; models ship only as manifest assets`);
    }
  }

  const credits = readFile(CREDITS_PATH);
  if (!credits) problems.push(`${CREDITS_PATH} is missing; run npm run assets`);
  else if (new TextDecoder().decode(credits).replace(/\r\n/g, '\n') !== buildCredits(manifest)) {
    problems.push(`${CREDITS_PATH} is out of date with the manifest; run npm run assets`);
  }
  return problems;
}
