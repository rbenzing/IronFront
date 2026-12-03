// The asset gate, run by `npm test`: committed model files against
// assets/manifest.json, using the same parser the game uses. Needs no Blender.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ASSET_BUDGETS } from '../../src/render/assetBudgets.ts';
import { findNode, modelBounds, modelTriangles, parseGlb, worldMatrices } from '../../src/render/glb.ts';
import { blenderArgs, buildCommand, buildScriptPath } from './blenderArgs.mjs';
import { APPROVED_LICENSES, MODEL_FILE, PROJECT_AUTHOR, PROJECT_LICENSE, REQUIRED_FIELDS, checkAssets } from './check.mjs';
import { CREDITS_PATH, buildCredits } from './credits.mjs';
import { anmfChunk, pngBytes, triangleGlb, vp8Chunk, vp8xChunk, webpFile } from './fixtures.mjs';
import { sha256 } from './hash.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const manifest = JSON.parse(readFileSync(join(root, 'assets', 'manifest.json'), 'utf8'));

const readFile = (path) => (existsSync(join(root, path)) ? new Uint8Array(readFileSync(join(root, path))) : null);
/** Every file under public/, any case and extension, as repo-relative forward-slash paths. */
const listPublic = () =>
  existsSync(join(root, 'public'))
    ? readdirSync(join(root, 'public'), { recursive: true, withFileTypes: true })
        .filter((d) => d.isFile())
        .map((d) => relative(root, join(d.parentPath, d.name)).replaceAll('\\', '/'))
    : [];

/** Every file under src/, same form. */
const listSource = () =>
  readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => relative(root, join(d.parentPath, d.name)).replaceAll('\\', '/'));

const check = (overrides = {}) => checkAssets({ manifest, readFile, listPublic, listSource, ...overrides });
const withManifest = (edit) => {
  const m = structuredClone(manifest);
  edit(m.assets[0]);
  return check({ manifest: m });
};

/**
 * The gate over one in-memory model file, with its own manifest entry and credits file.
 * The entry starts as a project-built asset (its build script exists); `buildScript: false`
 * takes the script away. `files` and `sources` add paths to the public/ and src/ listings.
 */
function gateOn(bytes, edit = () => {}, { buildScript = true, files = [], sources = [], contents = {}, ...overrides } = {}) {
  const m = structuredClone(manifest);
  const e = m.assets[0];
  e.id = 'fix';
  e.path = 'public/models/fix.glb';
  e.sha256 = sha256(bytes);
  e.modifications[0].command = buildCommand('fix');
  edit(e, m);
  const credits = new TextEncoder().encode(buildCredits(m));
  const reads = [];
  const problems = checkAssets({
    manifest: m,
    readFile: (p) => {
      reads.push(p);
      if (p === e.path) return bytes;
      if (p === CREDITS_PATH) return credits;
      if (p in contents) return contents[p];
      if (p === buildScriptPath(e.id)) return buildScript === true ? new Uint8Array(1) : buildScript || null; // a Uint8Array here is the script's content
    },
    listPublic: () => [e.path, CREDITS_PATH, ...files],
    listSource: () => sources,
    ...overrides,
  });
  return { problems, reads, text: problems.join('\n') };
}

/** What a downloaded asset must record. */
const provenance = {
  sourceUrl: 'https://example.org/model',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  originalSha256: 'a'.repeat(64),
  author: 'A. Author',
};

describe('asset gate: committed files', () => {
  it('passes for the committed manifest and models', () => {
    expect(check()).toEqual([]);
  });

  it('has an entry, and every licence is one of the three the project approves', () => {
    expect(manifest.assets.length).toBeGreaterThan(0);
    for (const e of manifest.assets) expect(['CC0-1.0', 'CC-BY-4.0', 'GPL-3.0-only']).toContain(e.license);
  });

  it('approves exactly CC0-1.0, CC-BY-4.0 and the project licence, nothing else (G1)', () => {
    expect([...APPROVED_LICENSES].sort()).toEqual(['CC-BY-4.0', 'CC0-1.0', 'GPL-3.0-only']);
    expect(PROJECT_LICENSE).toBe('GPL-3.0-only');
  });

  it('records the build command that npm run assets runs, from one argument list', () => {
    for (const e of manifest.assets) {
      for (const m of e.modifications.filter((x) => x.tool === 'Blender')) expect(m.command).toBe(buildCommand(e.id));
    }
    expect(buildCommand('tank-generic')).toBe(
      'blender -b --factory-startup --python-exit-code 1 -P assets/source/tank-generic/build.py -- public/models/tank-generic.glb',
    );
    expect(blenderArgs('in.py', 'out.glb')).toEqual(['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'in.py', '--', 'out.glb']);
    const build = readFileSync(join(root, 'tools', 'assets', 'build.mjs'), 'utf8');
    expect(build).toContain('blenderArgs(script, out)');
    expect(build).toContain('buildCommand(id)');
    expect(build).not.toContain('--factory-startup');
  });

  it('ships a credits file that matches the manifest', () => {
    expect(new TextDecoder().decode(readFile(CREDITS_PATH))).toBe(buildCredits(manifest));
  });

  it('passes on a clean in-memory fixture (the baseline for the fixture tests below)', () => {
    expect(gateOn(triangleGlb()).problems).toEqual([]);
  });
});

describe('asset gate: manifest failures', () => {
  it.each(REQUIRED_FIELDS)('fails when "%s" is missing', (field) => {
    const problems = withManifest((e) => delete e[field]);
    expect(problems.join('\n')).toContain(`missing field "${field}"`);
  });

  it('fails on an unapproved licence', () => {
    expect(withManifest((e) => (e.license = 'CC-BY-SA-4.0')).join('\n')).toMatch(/licence CC-BY-SA-4.0 is not approved/);
  });

  it.each(['GPL-3.0-or-later', 'GPL-3.0', 'GPL-2.0-only', 'LGPL-3.0-only', 'AGPL-3.0-only', 'MIT', 'Apache-2.0', 'CC0', 'cc0-1.0', 'CC-BY-4.0 ', 'CC-BY-3.0', 'CC-BY-NC-4.0', 'CC-BY-SA-4.0', ''])(
    'fails the licence %j even when every provenance field is filled in',
    (license) => {
      const r = gateOn(triangleGlb(), (e) => Object.assign(e, { license, ...provenance }), { buildScript: false });
      expect(r.text).toContain('is not approved');
    },
  );

  it.each(['CC0-1.0', 'CC-BY-4.0', 'GPL-3.0-only'])('accepts %s on a complete third-party entry', (license) => {
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, { license, ...provenance }), { buildScript: false }).problems).toEqual([]);
  });

  it('fails on a duplicate id', () => {
    const m = structuredClone(manifest);
    m.assets.push(structuredClone(m.assets[0]));
    expect(check({ manifest: m }).join('\n')).toMatch(/duplicate id/);
  });

  it('fails on an unknown asset class', () => {
    expect(gateOn(triangleGlb(), (e) => (e.class = 'spaceship')).text).toMatch(/not a known asset class/);
  });

  it('fails when an AI-generated asset names no generator licence', () => {
    const r = gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { aiGenerated: true }));
    expect(r.text).toMatch(/AI-generated asset needs "generatorLicense"/);
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { aiGenerated: true, generatorLicense: 'Apache-2.0' })).problems).toEqual([]);
  });

  it('fails when a project-built asset records no build', () => {
    expect(gateOn(triangleGlb(), (e) => (e.modifications = [])).text).toMatch(/must record how it was built/);
  });

  it.each(['9999-99-99', '2026-02-30', '2026-13-01', '01-12-2026', 'yesterday', 20261201])('fails on the retrieved date %j', (date) => {
    expect(gateOn(triangleGlb(), (e) => (e.retrieved = date)).text).toMatch(/"retrieved" must be a real date/);
  });

  it('accepts a leap day', () => {
    expect(gateOn(triangleGlb(), (e) => (e.retrieved = '2028-02-29')).problems).toEqual([]);
  });

  it.each(['author', 'attribution', 'units', 'upAxis', 'forwardAxis'])('fails on an empty "%s"', (field) => {
    expect(gateOn(triangleGlb(), (e) => (e[field] = '  ')).text).toContain(`field "${field}" must be a non-empty string`);
  });

  it.each(['sourceUrl', 'licenseUrl'])('fails when %s is not an https URL', (field) => {
    for (const bad of ['x', 'http://example.org/a', 'https://', 'ftp://example.org', 'https://a b', 'javascript:alert(1)']) {
      expect(gateOn(triangleGlb(), (e) => (e[field] = bad)).text, bad).toContain(`field "${field}" must be an https URL`);
    }
    expect(gateOn(triangleGlb(), (e) => (e[field] = '')).text).toContain(`field "${field}" must be a string or null`);
  });

  it('fails on malformed referenceImages, modifications, derivedFrom and hashes', () => {
    expect(gateOn(triangleGlb(), (e) => (e.referenceImages = [{ url: 'x', license: 'CC0-1.0' }])).text).toMatch(/referenceImages/);
    expect(gateOn(triangleGlb(), (e) => (e.referenceImages = [{ url: 'https://example.org/r.png' }])).text).toMatch(/referenceImages/);
    expect(gateOn(triangleGlb(), (e) => (e.modifications = [{ tool: 'Blender' }])).text).toMatch(/"modifications" must be a list/);
    expect(gateOn(triangleGlb(), (e) => (e.derivedFrom = [3])).text).toMatch(/"derivedFrom" must be a list of strings/);
    expect(gateOn(triangleGlb(), (e) => (e.aiGenerated = 'no')).text).toMatch(/"aiGenerated" must be true or false/);
    expect(gateOn(triangleGlb(), (e) => (e.originalSha256 = 'abc')).text).toMatch(/"originalSha256" must be null or 64/);
    expect(gateOn(triangleGlb(), (e) => (e.sha256 = 'ABC')).text).toMatch(/"sha256" must be 64 lowercase hex/);
  });

  it('reports a null or non-object entry instead of throwing', () => {
    const m = { assets: [null] };
    expect(check({ manifest: m }).join('\n')).toMatch(/entry is not an object/);
    expect(check({ manifest: { assets: [42, 'x', []] } }).join('\n')).toMatch(/entry is not an object/);
    expect(check({ manifest: { assets: 'no' } })).toEqual(['manifest must be {"assets": [...]}']);
    expect(check({ manifest: null })).toEqual(['manifest must be {"assets": [...]}']);
  });
});

describe('asset ids and paths (m3)', () => {
  it.each(['../../outside/tank', 'x/../tank-generic', 'Tank', '', 'a b', 'tank.glb', 'tank_generic'])('fails on the id %j and never reads a file for it', (id) => {
    const r = gateOn(triangleGlb(), (e) => {
      e.id = id;
      e.path = `public/models/${id}.glb`;
    });
    expect(r.text).toMatch(/id .* must match/);
    expect(r.reads.filter((p) => p !== CREDITS_PATH)).toEqual([]);
  });

  it('fails when the path is not public/models/<id>.glb', () => {
    const r = gateOn(triangleGlb(), (e) => (e.path = 'public/models/other.glb'));
    expect(r.text).toMatch(/path must be public\/models\/fix\.glb/);
    expect(r.reads.filter((p) => p !== CREDITS_PATH)).toEqual([]);
  });
});

describe('asset gate: files', () => {
  it('fails when the shipped file differs from the manifest hash', () => {
    const real = readFile(manifest.assets[0].path);
    const tampered = new Uint8Array(real);
    tampered[30_000] ^= 0xff;
    const problems = check({ readFile: (p) => (p === manifest.assets[0].path ? tampered : readFile(p)) });
    expect(problems.join('\n')).toMatch(/hash mismatch/);
  });

  it('fails when the file is missing', () => {
    expect(check({ readFile: (p) => (p === manifest.assets[0].path ? null : readFile(p)) }).join('\n')).toMatch(/is missing/);
  });

  it('fails when the file does not parse', () => {
    const junk = new Uint8Array(64);
    expect(gateOn(junk).text).toMatch(/does not parse: GLB: bad magic/);
  });

  it('fails when an asset exceeds its class budget', () => {
    const lowered = structuredClone(ASSET_BUDGETS);
    lowered.vehicle.lod0Triangles = 100;
    expect(check({ budgets: lowered }).join('\n')).toMatch(/triangles exceeds the vehicle LOD0 budget of 100/);
  });
});

describe('asset gate: nothing ships unrecorded (M4)', () => {
  const listing = (...extra) => () => [...listPublic(), ...extra];
  it.each([
    'public/models/stolen.GLB',
    'public/models/stolen.glb',
    'public/models/stolen.gltf',
    'public/models/stolen.bin',
    'public/models/texture.png',
    'public/models/sub/dir/anything.txt',
    'public/models/Tank-Generic.glb',
    'public/Models/texture.png',
  ])('fails on %s under public/models', (path) => {
    expect(check({ listPublic: listing(path) }).join('\n')).toContain(`${path} is under public/models/ but is neither a manifest asset nor the credits file`);
  });

  it.each(['public/other/tank.glb', 'public/TANK.GLB', 'public/a/b/model.gltf', 'public/x.bin', 'public/x.BIN'])(
    'fails on the model file %s outside public/models',
    (path) => {
      expect(check({ listPublic: listing(path) }).join('\n')).toContain(`${path} is a model file outside public/models/`);
    },
  );

  it('allows other public files (a favicon, a stylesheet) and the credits file', () => {
    expect(check({ listPublic: listing('public/favicon.png', 'public/css/site.css') })).toEqual([]);
    expect(listPublic()).toContain(CREDITS_PATH);
  });
});

describe('asset gate: credits (M5, m6)', () => {
  it('fails when the credits file is missing', () => {
    expect(check({ readFile: (p) => (p === CREDITS_PATH ? null : readFile(p)) }).join('\n')).toMatch(/credits.*is missing|CREDITS\.txt is missing/);
  });

  it('fails when the credits file is out of date', () => {
    const stale = new TextEncoder().encode('stale');
    expect(check({ readFile: (p) => (p === CREDITS_PATH ? stale : readFile(p)) }).join('\n')).toMatch(/out of date/);
  });

  it('accepts the credits file with CRLF line endings (a Git checkout with autocrlf)', () => {
    const lf = new TextDecoder().decode(readFile(CREDITS_PATH));
    const crlf = new TextEncoder().encode(lf.replaceAll('\n', '\r\n'));
    expect(crlf.length).toBeGreaterThan(lf.length);
    expect(check({ readFile: (p) => (p === CREDITS_PATH ? crlf : readFile(p)) })).toEqual([]);
  });

  it('still fails a CRLF credits file whose text differs', () => {
    const crlf = new TextEncoder().encode(new TextDecoder().decode(readFile(CREDITS_PATH)).replace('tank-generic', 'tank-other').replaceAll('\n', '\r\n'));
    expect(check({ readFile: (p) => (p === CREDITS_PATH ? crlf : readFile(p)) }).join('\n')).toMatch(/out of date/);
  });

  it('builds credits for a manifest with malformed entries without throwing', () => {
    expect(() => buildCredits({ assets: [null, 42, {}, { id: 3 }] })).not.toThrow();
  });
});

describe('asset gate: textures (m4)', () => {
  const png = (w, h) => pngBytes(w, h);

  it('fails when an asset has more textures than its class allows', () => {
    const r = gateOn(triangleGlb([png(8, 8), png(8, 8), png(8, 8), png(8, 8)]));
    expect(r.text).toMatch(/4 textures exceeds the vehicle budget of 3/);
    expect(gateOn(triangleGlb([png(8, 8), png(8, 8), png(8, 8)])).problems).toEqual([]);
  });

  it('fails on a texture larger than the class allows, reading its PNG header', () => {
    expect(gateOn(triangleGlb([png(2048, 2048)])).text).toMatch(/images\[0\] is 2048x2048; the vehicle budget is at most 1024x1024/);
    expect(gateOn(triangleGlb([png(1024, 2048)])).text).toMatch(/1024x2048/);
    expect(gateOn(triangleGlb([png(1024, 1024)])).problems).toEqual([]);
  });

  it('enforces the budget numbers of the asset class, not a fixed one', () => {
    const r = gateOn(triangleGlb([png(1024, 1024)]), (e) => (e.class = 'tree'));
    expect(r.text).toMatch(/is 1024x1024; the tree budget is at most 512x512/);
  });

  it('fails on bytes that are not the declared mime type', () => {
    expect(gateOn(triangleGlb([new Uint8Array(40)])).text).toMatch(/images\[0\]: bytes are not a PNG/);
    expect(gateOn(triangleGlb([png(8, 8)], 'image/webp')).text).toMatch(/not a WebP/);
  });

  it('fails on JPEG textures (the policy is PNG or WebP): the parser the gate runs refuses them', () => {
    expect(gateOn(triangleGlb([png(8, 8)], 'image/jpeg')).text).toMatch(/does not parse: GLB: images\[0\]\.mimeType image\/jpeg is not image\/png or image\/webp; the profile allows PNG and WebP textures only/);
  });
});

describe('tank-generic.glb', () => {
  const entry = manifest.assets.find((a) => a.id === 'tank-generic');
  const model = parseGlb(readFile(entry.path));
  const node = (name) => model.nodes[findNode(model, name)];
  const named = (name) => {
    expect(findNode(model, name), `node ${name}`).toBeGreaterThanOrEqual(0);
    return findNode(model, name);
  };

  it('has the hull > turret > barrel hierarchy and running gear', () => {
    const hull = named('hull');
    const turret = named('turret');
    const barrel = named('barrel');
    expect(model.roots).toEqual([hull]);
    expect(node('turret').parent).toBe(hull);
    expect(node('barrel').parent).toBe(turret);
    expect(model.nodes[barrel].children).toEqual([]);
    for (const side of ['L', 'R']) {
      expect(node(`track.${side}`).parent).toBe(hull);
      for (let i = 0; i < 6; i++) expect(node(`wheel.${side}${i}`).parent).toBe(hull);
    }
    expect(model.materials.length).toBeGreaterThanOrEqual(1);
  });

  it('is within the vehicle LOD0 triangle budget', () => {
    const triangles = modelTriangles(model);
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThanOrEqual(ASSET_BUDGETS.vehicle.lod0Triangles);
  });

  it('is a real-size tank in metres, +Y up, gun toward +Z', () => {
    const b = modelBounds(model);
    const size = b.max.map((v, i) => v - b.min[i]);
    expect(size[0]).toBeGreaterThan(3.3); // width
    expect(size[0]).toBeLessThan(4.2);
    expect(size[1]).toBeGreaterThan(2.0); // height
    expect(size[1]).toBeLessThan(2.8);
    expect(size[2]).toBeGreaterThan(8.5); // length, gun forward
    expect(size[2]).toBeLessThan(11);
    expect(b.min[1]).toBeGreaterThanOrEqual(-0.01); // sits on the ground plane
    // the gun points toward +Z: the barrel's world position is ahead of the hull centre
    const world = worldMatrices(model);
    expect(world[named('barrel')][14]).toBeGreaterThan(world[named('hull')][14]);
    expect(b.max[2]).toBeGreaterThan(-b.min[2] + 1);
    expect(entry.forwardAxis).toBe('+Z');
  });
});

describe('asset gate: provenance decides what an asset must record (finding 6, G2)', () => {
  const noSource = { sourceUrl: null, licenseUrl: null, originalSha256: null };

  it('lets a project-built asset (script exists, derives from nothing, not AI) have no source URL or original hash', () => {
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, noSource)).problems).toEqual([]);
  });

  it.each(['CC0-1.0', 'CC-BY-4.0'])('refuses the licence %s on a project-built asset: the project licence is GPL-3.0-only', (license) => {
    const r = gateOn(triangleGlb(), (e) => Object.assign(e, noSource, { license }));
    expect(r.text).toMatch(/a project-built asset .* must be GPL-3\.0-only, found /);
    // and the same asset with full provenance is still project-built: the licence is what is wrong
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { license })).text).toMatch(/must be GPL-3\.0-only/);
  });

  it.each(['CC0-1.0', 'CC-BY-4.0', 'GPL-3.0-only'])('needs a source for a %s asset that has no build script', (license) => {
    const r = gateOn(triangleGlb(), (e) => Object.assign(e, noSource, { license }), { buildScript: false });
    expect(r.text).toMatch(/not project-built needs "sourceUrl"/);
    expect(r.text).toMatch(/not project-built needs "licenseUrl"/);
    expect(r.text).toMatch(/not project-built needs "originalSha256"/);
  });

  it('refuses a GPL-3.0-only asset by somebody else that names no source (the old loophole)', () => {
    const r = gateOn(triangleGlb(), (e) => Object.assign(e, noSource, { author: 'Somebody Else' }), { buildScript: false });
    expect(r.text).toMatch(/not project-built needs "sourceUrl"/);
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { author: 'Somebody Else' }), { buildScript: false }).problems).toEqual([]);
  });

  it('refuses a GPL-3.0-only asset that has a script but derives from something', () => {
    const r = gateOn(triangleGlb(), (e) => Object.assign(e, noSource, { derivedFrom: ['https://example.org/original'] }));
    expect(r.text).toMatch(/not project-built needs "sourceUrl"/);
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { derivedFrom: ['https://example.org/original'] })).problems).toEqual([]);
  });

  it('refuses an AI-generated asset that names no source, script or not', () => {
    const edit = (e) => Object.assign(e, noSource, { aiGenerated: true, generatorLicense: 'Apache-2.0' });
    expect(gateOn(triangleGlb(), edit).text).toMatch(/not project-built needs "sourceUrl"/);
    expect(gateOn(triangleGlb(), edit, { buildScript: false }).text).toMatch(/not project-built needs "originalSha256"/);
  });

  it('needs the licence URL, the author and the 64-hex original hash of a third-party asset, each', () => {
    const edit = (change) => (e) => Object.assign(e, provenance, { license: 'CC0-1.0' }, change);
    const run = (change) => gateOn(triangleGlb(), edit(change), { buildScript: false }).text;
    expect(run({ licenseUrl: null })).toMatch(/needs "licenseUrl"/);
    expect(run({ sourceUrl: null })).toMatch(/needs "sourceUrl"/);
    expect(run({ originalSha256: null })).toMatch(/needs "originalSha256"/);
    expect(run({ originalSha256: 'a'.repeat(63) })).toMatch(/"originalSha256" must be null or 64/);
    expect(run({ author: ' ' })).toMatch(/field "author" must be a non-empty string/);
  });

  it('checks that the Blender command recorded for a project-built asset is the one build.mjs runs', () => {
    const wrong = gateOn(triangleGlb(), (e) => (e.modifications[0].command = 'blender -b -P assets/source/fix/build.py'));
    expect(wrong.text).toMatch(/recorded Blender command .* is not the one npm run assets runs: blender -b --factory-startup/);
    expect(gateOn(triangleGlb()).problems).toEqual([]);
  });

  it('refuses any other tool entry, or an additional entry, on a project-built asset (R3 item 3)', () => {
    const extra = { tool: 'gltf-transform', version: '1', command: 'whatever' };
    const other = gateOn(triangleGlb(), (e) => e.modifications.push(extra));
    expect(other.text).toMatch(/records exactly one modification, its generated Blender build; found 2/);
    expect(other.text).toMatch(/modification tool must be exactly "Blender", found gltf-transform/);
    const two = gateOn(triangleGlb(), (e) => e.modifications.push({ ...e.modifications[0] }));
    expect(two.text).toMatch(/exactly one modification.*found 2/);
    expect(two.problems).toHaveLength(1);
    expect(gateOn(triangleGlb(), (e) => (e.modifications = [extra])).text).toMatch(/tool must be exactly "Blender", found gltf-transform/);
    expect(gateOn(triangleGlb(), (e) => (e.modifications = [])).text).toMatch(/must record how it was built/);
  });

  it('refuses the two cases the third review found approved: another author with a hand tool, and a lower-case tool name', () => {
    const hand = gateOn(triangleGlb(), (e) => {
      Object.assign(e, { author: 'Somebody Else', sourceUrl: null, originalSha256: null, licenseUrl: null });
      e.modifications = [{ tool: 'Hand', version: '1', command: 'downloaded it' }];
    });
    expect(hand.text).toMatch(/must have the author IronFront project, found Somebody Else/);
    expect(hand.text).toMatch(/tool must be exactly "Blender", found Hand/);
    const lower = gateOn(triangleGlb(), (e) => (e.modifications = [{ tool: 'blender', version: '5.3.0', command: 'anything' }]));
    expect(lower.text).toMatch(/tool must be exactly "Blender", found blender/);
  });

  it('holds the project author as one constant and refuses near-misses', () => {
    expect(PROJECT_AUTHOR).toBe('IronFront project');
    expect(manifest.assets[0].author).toBe(PROJECT_AUTHOR);
    for (const author of ['ironfront project', 'IronFront project ', 'IronFront  project', 'IronFront']) {
      expect(gateOn(triangleGlb(), (e) => (e.author = author)).text, author).toMatch(/must have the author IronFront project, found /);
    }
  });

  it('does not take an empty build.py for a build script: the asset then needs a source like any other', () => {
    const empty = gateOn(triangleGlb(), (e) => Object.assign(e, { sourceUrl: null, originalSha256: null, licenseUrl: null }), { buildScript: new Uint8Array(0) });
    expect(empty.text).toMatch(/not project-built needs "sourceUrl"/);
    expect(empty.text).toMatch(/not project-built needs "originalSha256"/);
    const one = gateOn(triangleGlb(), (e) => Object.assign(e, { sourceUrl: null, originalSha256: null, licenseUrl: null }), { buildScript: new Uint8Array(1) });
    expect(one.problems).toEqual([]);
  });
});

describe('asset gate: no manifest value can crash it (finding 5)', () => {
  const bombs = [{ toString: 1 }, { toString: 1, valueOf: 1 }, { toJSON: 1, toString: 2 }, [{ toString: 1 }]];

  it.each(REQUIRED_FIELDS)('reports a hostile object in "%s" instead of throwing', (field) => {
    for (const bomb of bombs) {
      let problems;
      expect(() => (problems = withManifest((e) => (e[field] = structuredClone(bomb))))).not.toThrow();
      expect(problems.length, `${field} = ${JSON.stringify(bomb)}`).toBeGreaterThan(0);
    }
  });

  it('reports hostile values inside the nested lists too', () => {
    for (const bomb of bombs) {
      expect(withManifest((e) => (e.modifications = [{ tool: bomb, version: bomb, command: bomb }])).join('\n')).toMatch(/"modifications" must be a list/);
      expect(withManifest((e) => (e.referenceImages = [{ url: bomb, license: bomb }])).join('\n')).toMatch(/"referenceImages" must be a list/);
      expect(withManifest((e) => (e.derivedFrom = [bomb])).join('\n')).toMatch(/"derivedFrom" must be a list/);
    }
  });

  it('names the id and the original hash problems for {"toString":1}', () => {
    expect(withManifest((e) => (e.id = { toString: 1 })).join('\n')).toMatch(/id \{"toString":1\} must match/);
    expect(withManifest((e) => (e.originalSha256 = { toString: 1 })).join('\n')).toMatch(/"originalSha256" must be null or 64 lowercase hex digits/);
  });

  it('survives a manifest of nothing but hostile entries', () => {
    for (const bomb of bombs) expect(() => check({ manifest: { assets: [bomb, { id: bomb }, { path: bomb }] } })).not.toThrow();
  });
});

describe('asset ids with control characters (finding 7 ii)', () => {
  const noControl = (text) => [...text].every((c) => c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) !== 0x7f);

  it.each(['a\nb', 'a\r\nb', 'a\u0000b', '\u001b[31mred', 'x\u007fy', 'x\u0085y', 'x y', 'tank-generic\n'])('refuses the id %j and never echoes it raw', (id) => {
    const r = gateOn(triangleGlb(), (e) => {
      e.id = id;
      e.path = `public/models/${id}.glb`;
    });
    expect(r.text).toMatch(/id .* must match/);
    expect(r.problems.every(noControl), r.problems.join(' | ')).toBe(true);
    expect(r.reads.filter((p) => p !== CREDITS_PATH)).toEqual([]);
  });

  it('shows a newline as its escape, so the problem stays one line', () => {
    const r = gateOn(triangleGlb(), (e) => (e.id = 'a\nb'));
    expect(r.text).toContain('a\\u000ab');
  });

  it('escapes a hostile file name in the scan messages too', () => {
    const r = gateOn(triangleGlb(), () => {}, { files: ['public/models/a\nb.png'], sources: ['src/c\u001b[2J.glb'] });
    expect(r.problems.every(noControl)).toBe(true);
    expect(r.text).toContain('public/models/a\\u000ab.png is under');
    expect(r.text).toContain('src/c\\u001b[2J.glb is a model file');
  });
});

describe('asset gate: nothing ships unrecorded, in public/ or src/ (finding 7 iii, G5)', () => {
  const FORMATS = ['glb', 'gltf', 'bin', 'obj', 'fbx', 'dae', 'blend', 'ktx', 'ktx2', 'basis', 'dds'];
  const SUFFIXES = ['', '.gz', '.br', '.zip'];
  const names = FORMATS.flatMap((f) => SUFFIXES.map((x) => `m.${f}${x}`));

  it.each(['src', 'public/other', 'public', 'src/a/b/c'])('fails every model format, each compression suffix and letter case under %s', (dir) => {
    for (const name of [...names, ...names.map((n) => n.toUpperCase()), 'm.Glb.Gz']) {
      const path = `${dir}/${name}`;
      const sources = dir.startsWith('src') ? [path] : [];
      const files = dir.startsWith('src') ? [] : [path];
      expect(gateOn(triangleGlb(), () => {}, { files, sources }).text, path).toContain(`${path} is a model file outside public/models/`);
    }
  });

  it('does not mistake other files for models', () => {
    const files = ['public/favicon.png', 'public/data.zip', 'public/a.glbx', 'public/model.glb.txt', 'public/bin', 'public/x.binary', 'public/img/hero.webp', 'public/readme.obj.md'];
    const sources = ['src/render/glb.ts', 'src/a.glbx', 'src/img/logo.png', 'src/bin/x.ts', 'src/ui/x.obj.ts', 'src/globe.glb.map'];
    expect(gateOn(triangleGlb(), () => {}, { files, sources }).problems).toEqual([]);
  });

  it('scans src/ for the committed repository, and finds none', () => {
    const sources = listSource();
    expect(sources.length).toBeGreaterThan(20);
    expect(sources).toContain('src/render/glb.ts');
    expect(sources.filter((p) => MODEL_FILE.test(p))).toEqual([]);
    expect(check()).toEqual([]);
  });

  it('fails a model file under src/ in the real check', () => {
    expect(check({ listSource: () => ['src/render/tank.glb'] }).join('\n')).toContain('src/render/tank.glb is a model file outside public/models/');
  });

  it.each(['public/models/credits.txt', 'public/models/Credits.txt', 'public/models/CREDITS.TXT', 'public/models/CREDITS.txt.bak'])(
    'accepts only the credits file by its exact name: fails %s',
    (path) => {
      expect(check({ listPublic: () => [...listPublic(), path] }).join('\n')).toContain(`${path} is under public/models/ but is neither a manifest asset nor the credits file`);
    },
  );

  it('fails an image inside public/models that no manifest entry names, and allows one outside', () => {
    for (const path of ['public/models/tank-generic.png', 'public/models/sub/albedo.webp', 'public/models/a.jpg']) {
      expect(check({ listPublic: () => [...listPublic(), path] }).join('\n')).toContain(`${path} is under public/models/ but is neither a manifest asset`);
    }
    expect(check({ listPublic: () => [...listPublic(), 'public/images/logo.png', 'public/img/a.webp'] })).toEqual([]);
  });

  it('allows a model file only at the path its own manifest entry names', () => {
    expect(gateOn(triangleGlb()).problems).toEqual([]);
    const stray = gateOn(triangleGlb(), () => {}, { files: ['public/models/fix.glb.gz'] });
    expect(stray.text).toContain('public/models/fix.glb.gz is under public/models/');
  });
});

describe('asset gate: texture budgets of every class (G3, G4)', () => {
  const png = (w, h) => pngBytes(w, h);
  const LIMITS = { vehicle: 1024, aircraft: 1024, ship: 2048, infantry: 512, building: 1024, tree: 512 };

  it.each(Object.entries(LIMITS))('%s: accepts its limit square and refuses one pixel more in either direction', (cls, max) => {
    const run = (w, h) => gateOn(triangleGlb([png(w, h)]), (e) => (e.class = cls)).text;
    expect(run(max, max)).toBe('');
    expect(run(max + 1, 8)).toContain(`images[0] is ${max + 1}x8; the ${cls} budget is at most ${max}x${max}`);
    expect(run(8, max + 1)).toContain(`images[0] is 8x${max + 1}; the ${cls} budget is at most ${max}x${max}`);
  });
});

describe('asset gate: the frame that will be decoded sets the texture size (finding 7 i)', () => {
  it('refuses a WebP whose VP8X canvas says 16x16 around a 4096x4096 frame', () => {
    const lying = webpFile(vp8xChunk(16, 16), vp8Chunk(4096, 4096));
    expect(gateOn(triangleGlb([lying], 'image/webp')).text).toMatch(/images\[0\] is 4096x4096; the vehicle budget is at most 1024x1024/);
  });

  it('refuses a big animation frame under a small canvas, and a big canvas around a small frame', () => {
    expect(gateOn(triangleGlb([webpFile(vp8xChunk(16, 16), anmfChunk(8, 8, vp8Chunk(2048, 8)))], 'image/webp')).text).toMatch(/images\[0\] is 2048x16/);
    expect(gateOn(triangleGlb([webpFile(vp8xChunk(2048, 16), vp8Chunk(8, 8))], 'image/webp')).text).toMatch(/images\[0\] is 2048x16/);
    expect(gateOn(triangleGlb([webpFile(vp8xChunk(512, 512), vp8Chunk(512, 512))], 'image/webp')).problems).toEqual([]);
  });

  it('refuses a PNG that is only a header', () => {
    const header = pngBytes(8, 8).slice(0, 33);
    expect(header).toHaveLength(33);
    expect(gateOn(triangleGlb([header])).text).toMatch(/images\[0\]: PNG ends without an IEND chunk/);
    const noData = pngBytes(8, 8);
    const noIdat = new Uint8Array([...noData.slice(0, 33), ...noData.slice(noData.length - 12)]);
    expect(gateOn(triangleGlb([noIdat])).text).toMatch(/images\[0\]: PNG has no IDAT chunk before IEND/);
  });
});

// ---- WP-048-R3 ------------------------------------------------------------------------

const BS = String.fromCharCode(92);
/** Bidirectional, zero-width and format characters a terminal or a reader would not show. */
const INVISIBLE = [0x061c, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff];
const hex4 = (c) => `${BS}u${c.toString(16).padStart(4, '0')}`;

describe('asset gate: echoes are terminal-safe against bidirectional and invisible characters (R3 item 4)', () => {
  const clean = (text) => INVISIBLE.every((c) => !text.includes(String.fromCodePoint(c)));

  it.each(INVISIBLE)('escapes U+%i in an id, a licence and a listed path', (c) => {
    const ch = String.fromCodePoint(c);
    const id = gateOn(triangleGlb(), (e) => (e.id = `a${ch}b`));
    expect(id.text).toContain(`a${hex4(c)}b`);
    expect(clean(id.text)).toBe(true);
    const licence = gateOn(triangleGlb(), (e) => (e.license = `GPL${ch}-3.0`));
    expect(licence.text).toContain(`GPL${hex4(c)}-3.0`);
    expect(clean(licence.text)).toBe(true);
    const listed = gateOn(triangleGlb(), () => {}, { files: [`public/models/x${ch}.png`], sources: [`src/y${ch}.glb`] });
    expect(listed.text).toContain(`public/models/x${hex4(c)}.png is under`);
    expect(listed.text).toContain(`src/y${hex4(c)}.glb is a model file`);
    expect(clean(listed.text)).toBe(true);
  });
});

describe('asset gate: no manifest value can crash it, however deep (R3 item 5)', () => {
  const nest = (leaf, depth, wrap) => {
    let v = leaf;
    for (let i = 0; i < depth; i++) v = wrap(v);
    return v;
  };
  const deep = [
    ['arrays', () => nest(1, 20_000, (v) => [v])],
    ['objects', () => nest(1, 20_000, (v) => ({ a: v }))],
  ];

  for (const field of ['retrieved', 'license', 'class', 'id']) {
    it.each(deep)(`reports 20,000 nested %s in "${field}" as a problem`, (_name, make) => {
      let problems;
      expect(() => (problems = withManifest((e) => (e[field] = make())))).not.toThrow();
      expect(problems.length).toBeGreaterThan(0);
      expect(problems.join('\n')).toMatch(/nested too deeply to show|must be|not approved|not a known/);
    });
  }

  it.each(REQUIRED_FIELDS)('survives 20,000 nested arrays in "%s"', (field) => {
    expect(withManifest((e) => (e[field] = nest(1, 20_000, (v) => [v]))).length).toBeGreaterThan(0);
  });

  it('still shows a shallow object as its JSON', () => {
    expect(withManifest((e) => (e.license = { a: [1] })).join('\n')).toContain('licence {"a":[1]} is not approved');
  });
});

describe('asset gate: model files by content as well as by name (R3 item 6)', () => {
  const FORMATS = ['vrm', 'usdz', '3ds', 'stl', 'ply'];

  it.each(['public', 'public/other', 'src', 'src/a/b'])('refuses .vrm, .usdz, .3ds, .stl, .ply and x.gltf.json under %s, in any case and compressed', (dir) => {
    const names = [...FORMATS.flatMap((f) => [`x.${f}`, `X.${f.toUpperCase()}`, `x.${f}.gz`]), 'x.gltf.json', 'x.GLTF.JSON', 'x.gltf.json.br'];
    for (const name of names) {
      const path = `${dir}/${name}`;
      const r = gateOn(triangleGlb(), () => {}, dir.startsWith('src') ? { sources: [path] } : { files: [path] });
      expect(r.text, path).toContain(`${path} is a model file outside public/models/`);
    }
  });

  it('exports one MODEL_FILE that knows the new formats and still leaves plain json and text alone', () => {
    for (const f of FORMATS) expect(MODEL_FILE.test(`a.${f}`)).toBe(true);
    expect(MODEL_FILE.test('a.gltf.json')).toBe(true);
    for (const name of ['package.json', 'a.json', 'gltf.json.txt', 'a.stlx', 'a.plyx', 'a.vrmx', 'a.usdz.txt']) expect(MODEL_FILE.test(name), name).toBe(false);
  });

  it.each(INVISIBLE)('refuses a file name with U+%i, wherever it is, even when it looks like an ordinary file', (c) => {
    const ch = String.fromCodePoint(c);
    for (const path of [`public/x.glb${ch}`, `public/img/a${ch}.png`, `public/${ch}`]) {
      const r = gateOn(triangleGlb(), () => {}, { files: [path] });
      expect(r.text, path).toContain(`${escapeShown(path)} `);
    }
    const src = gateOn(triangleGlb(), () => {}, { sources: [`src/a${ch}.ts`] });
    expect(src.text).toContain(`src/a${hex4(c)}.ts has a control, bidirectional or invisible character in its name`);
  });

  it('refuses control characters in a file name, with the name escaped', () => {
    for (const name of ['a\nb.png', 'a\u0000b.png', 'a\u001bb.png', 'a\u007fb.png', 'a\u0085b.png']) {
      const r = gateOn(triangleGlb(), () => {}, { files: [`public/img/${name}`] });
      expect(r.text, JSON.stringify(name)).toContain('in its name');
      expect([...r.text].every((ch) => ch.charCodeAt(0) >= 0x20 && ch.charCodeAt(0) !== 0x7f && !(ch.charCodeAt(0) >= 0x80 && ch.charCodeAt(0) <= 0x9f) || ch === '\n')).toBe(true);
    }
  });

  it('refuses any file under public/ that starts with "glTF", whatever its extension, and only that', () => {
    const glbHead = Uint8Array.of(0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0);
    for (const path of ['public/data.dat', 'public/x', 'public/img/hero.png', 'public/a.txt', 'public/deep/er/a.json']) {
      const r = gateOn(triangleGlb(), () => {}, { files: [path], contents: { [path]: glbHead } });
      expect(r.text, path).toContain(`${path} starts with the glTF binary magic: it is a model whatever its name`);
    }
    // the real models are listed assets, not findings; near misses are not models
    expect(gateOn(triangleGlb(), () => {}, { files: ['public/ok.dat'], contents: { 'public/ok.dat': glbHead.slice(0, 4) } }).text).toContain('public/ok.dat starts with');
    for (const head of [[0x67, 0x6c, 0x54], [0x47, 0x6c, 0x54, 0x46], [0x67, 0x6c, 0x54, 0x47], [0x00, 0x67, 0x6c, 0x54, 0x46], []]) {
      const r = gateOn(triangleGlb(), () => {}, { files: ['public/ok.dat'], contents: { 'public/ok.dat': Uint8Array.from(head) } });
      expect(r.problems, head.join(',')).toEqual([]);
    }
    expect(gateOn(triangleGlb(), () => {}, { files: ['public/missing.dat'] }).problems).toEqual([]);
  });

  it('does not read src/ files for content, and does not report a magic file twice under public/models', () => {
    const glbHead = Uint8Array.of(0x67, 0x6c, 0x54, 0x46);
    const r = gateOn(triangleGlb(), () => {}, { files: ['public/models/stray.dat'], sources: ['src/a.dat'], contents: { 'public/models/stray.dat': glbHead, 'src/a.dat': glbHead } });
    expect(r.problems).toHaveLength(1);
    expect(r.text).toContain('public/models/stray.dat is under public/models/');
    expect(r.reads).not.toContain('src/a.dat');
  });

  it('passes the real repository with the content scan on', () => {
    expect(check()).toEqual([]);
  });
});

/** The escape of a path in the scan messages: control characters as backslash-u escapes (what the gate prints). */
function escapeShown(path) {
  return [...path].map((ch) => (INVISIBLE.includes(ch.codePointAt(0)) ? hex4(ch.codePointAt(0)) : ch)).join('');
}

describe('asset gate: string rules (R3 item 9)', () => {
  it.each(['https://example.com/a b', 'https://example.com/a\tb', 'https://example.com/a\nb', ' https://example.com/', 'https://example.com/ ', 'https://exa mple.com/'])(
    'refuses the URL %j (whitespace) in sourceUrl, licenseUrl and a reference image',
    (url) => {
      const r = gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { sourceUrl: url }), { buildScript: false });
      expect(r.text).toMatch(/field "sourceUrl" must be an https URL/);
      expect(gateOn(triangleGlb(), (e) => (e.licenseUrl = url)).text).toMatch(/field "licenseUrl" must be an https URL/);
      expect(gateOn(triangleGlb(), (e) => (e.referenceImages = [{ url, license: 'CC0-1.0' }])).text).toMatch(/"referenceImages" must be a list/);
    },
  );

  it('accepts a clean https URL in the same places', () => {
    expect(gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { author: PROJECT_AUTHOR })).problems).toEqual([]);
  });

  it('refuses an upper-case or mixed-case originalSha256 and sha256: the rule is lower-case hex', () => {
    for (const hash of ['A'.repeat(64), `${'a'.repeat(63)}A`, `${'0'.repeat(32)}${'F'.repeat(32)}`]) {
      expect(gateOn(triangleGlb(), (e) => Object.assign(e, provenance, { originalSha256: hash })).text, hash).toMatch(/"originalSha256" must be null or 64 lowercase hex digits/);
    }
    const bytes = triangleGlb();
    expect(gateOn(bytes, (e) => (e.sha256 = sha256(bytes).toUpperCase())).text).toMatch(/"sha256" must be 64 lowercase hex digits/);
  });

  it.each(['public/models/x-CREDITS.txt', 'public/models/sub/CREDITS.txt', 'public/models/CREDITS.txt/', 'public/models/xCREDITS.txt'])('does not take %s for the credits file', (path) => {
    expect(gateOn(triangleGlb(), () => {}, { files: [path] }).text).toContain(`${path} is under public/models/ but is neither a manifest asset nor the credits file`);
    expect(check({ listPublic: () => [...listPublic(), path] }).join('\n')).toContain(`${path} is under public/models/`);
  });
});

describe('asset gate: checks the review judged redundant, pinned by their messages (R3 item 10)', () => {
  it('names a field whose value is undefined as missing, as a deleted one is', () => {
    for (const field of REQUIRED_FIELDS) {
      expect(withManifest((e) => (e[field] = undefined)).join('\n'), field).toContain(`missing field "${field}"`);
    }
  });

  it('says an array, a string, a number or null entry is not an object, and no more', () => {
    for (const entry of [[], [1, 2], 'x', 7, null, true]) {
      const problems = check({ manifest: { assets: [entry] } });
      expect(problems.filter((p) => p.startsWith('assets[0]')), JSON.stringify(entry)).toHaveLength(1);
      expect(problems.join('\n'), JSON.stringify(entry)).toContain('entry is not an object');
    }
  });
});
