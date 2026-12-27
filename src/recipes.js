/** Persistent named UI workflows (recipes) under ~/.dsh/dsh-super-android/recipes.json. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DATA_DIR } from './config.js';

export const RECIPES_FILE = join(DATA_DIR, 'recipes.json');
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const PLACEHOLDER_RE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;
export const MAX_RECIPE_STEPS = 40;

export function validateRecipeName(name) {
  const s = String(name || '').trim();
  if (!NAME_RE.test(s)) throw new Error('recipe name must match [A-Za-z0-9][A-Za-z0-9._-]{0,63}');
  return s;
}

/** Replace {{var}} placeholders inside string values of recipe steps. */
export function renderRecipeSteps(steps, vars = {}) {
  const values = vars && typeof vars === 'object' && !Array.isArray(vars) ? vars : {};
  const missing = new Set();
  const walk = (v) => {
    if (typeof v === 'string') return v.replace(PLACEHOLDER_RE, (m, key) => {
      if (Object.prototype.hasOwnProperty.call(values, key) && values[key] !== undefined && values[key] !== null) return String(values[key]);
      missing.add(key); return m;
    });
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') { const out = {}; for (const k of Object.keys(v)) out[k] = walk(v[k]); return out; }
    return v;
  };
  const rendered = walk(steps);
  if (missing.size > 0) throw new Error('missing recipe variables: ' + [...missing].sort().join(', '));
  return rendered;
}

export class RecipeStore {
  constructor(options = {}) {
    this.file = options.file || RECIPES_FILE;
    this.log = options.log || (() => {});
  }

  load() {
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'));
      if (raw && raw.recipes && typeof raw.recipes === 'object') return { version: 1, recipes: raw.recipes };
    } catch {}
    return { version: 1, recipes: {} };
  }

  write(data) {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.' + process.pid + '.tmp';
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    renameSync(tmp, this.file);
  }

  list() {
    const data = this.load();
    return Object.values(data.recipes)
      .map((r) => ({ name: r.name, description: r.description || '', stepCount: Array.isArray(r.steps) ? r.steps.length : 0, updatedAt: r.updatedAt || '' }))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  get(name) {
    const n = validateRecipeName(name);
    const rec = this.load().recipes[n];
    if (!rec) throw new Error('recipe "' + n + '" not found; call android_recipe with action=list');
    return rec;
  }

  save(name, { description, steps, overwrite = false } = {}) {
    const n = validateRecipeName(name);
    if (!Array.isArray(steps) || steps.length === 0) throw new Error('recipe needs a non-empty steps array');
    if (steps.length > MAX_RECIPE_STEPS) throw new Error('a recipe supports at most ' + MAX_RECIPE_STEPS + ' steps');
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (!s || typeof s !== 'object' || Array.isArray(s) || typeof s.op !== 'string' || !s.op.trim()) throw new Error('recipe step ' + (i + 1) + ' must be an object with a non-empty op');
    }
    const clean = JSON.parse(JSON.stringify(steps));
    if (Buffer.byteLength(JSON.stringify(clean)) > 256 * 1024) throw new Error('recipe steps are too large');
    const data = this.load();
    const existed = Boolean(data.recipes[n]);
    if (existed && overwrite !== true) throw new Error('recipe "' + n + '" already exists; pass overwrite:true to replace it');
    const desc = (description === undefined || description === null) ? (existed ? String(data.recipes[n].description || '') : '') : String(description);
    data.recipes[n] = { name: n, description: desc.replace(/\s+/g, ' ').trim().slice(0, 300), steps: clean, updatedAt: new Date().toISOString() };
    this.write(data);
    return { name: n, stepCount: clean.length, updated: existed };
  }

  remove(name) {
    const n = validateRecipeName(name);
    const data = this.load();
    if (!data.recipes[n]) throw new Error('recipe "' + n + '" not found');
    delete data.recipes[n];
    this.write(data);
    return { name: n, removed: true };
  }
}
