/**
 * uiautomator hierarchy -> compact, token-light screen snapshots with stable refs (e1, e2, ...).
 */
import { createHash } from 'node:crypto';

const ROLE_MAP = {
  TextView: 'text', Button: 'button', EditText: 'input', ImageView: 'image', ImageButton: 'imgbtn',
  CheckBox: 'check', Switch: 'switch', ToggleButton: 'toggle', RadioButton: 'radio', SeekBar: 'slider',
  RecyclerView: 'list', ListView: 'list', ScrollView: 'scroll', HorizontalScrollView: 'scroll',
  NestedScrollView: 'scroll', ViewPager: 'pager', ViewPager2: 'pager', WebView: 'webview',
  CheckedTextView: 'checktext', AutoCompleteTextView: 'input', MultiAutoCompleteTextView: 'input',
  TabLayout: 'tabs', BottomNavigationView: 'navbar',
};
const INPUT_ROLES = new Set(['input', 'check', 'switch', 'toggle', 'radio', 'slider', 'checktext']);
const CONTAINER_RE = /(Layout|Container|Group|DecorView|ContentFrameLayout|RecyclerView|ScrollView|ViewPager|Toolbar)$/;

export function decodeEntities(value) {
  return String(value || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ''; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(Number(d)); } catch { return ''; } })
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export function parseBounds(value) {
  const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(String(value || ''));
  if (!m) return [0, 0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
}

export function shortRole(cls) {
  const tail = String(cls || '').split('.').pop() || 'view';
  return ROLE_MAP[tail] || (CONTAINER_RE.test(tail) ? 'view' : tail.replace(/View$/, '').toLowerCase() || 'view');
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([\w:-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(raw)) !== null) attrs[m[1]] = decodeEntities(m[2]);
  return attrs;
}

/** Parse the uiautomator XML into a node tree. Tolerates vendor noise around the XML. */
export function parseUiXml(xml) {
  const text = String(xml || '');
  const start = text.indexOf('<hierarchy');
  const roots = [];
  if (start < 0) return { rotation: 0, roots };
  const rotationMatch = /rotation="(\d)"/.exec(text.slice(start, start + 200));
  const rotation = rotationMatch ? Number(rotationMatch[1]) : 0;
  const stack = [];
  const tagRe = /<(\/?)([a-zA-Z][\w.:-]*)([^>]*?)(\/?)>/g;
  tagRe.lastIndex = start;
  let match;
  while ((match = tagRe.exec(text)) !== null) {
    const closing = match[1] === '/';
    const name = match[2];
    if (name !== 'node') continue;
    if (closing) {
      if (stack.length > 0) {
        const node = stack.pop();
        node.end = match.index + match[0].length;
      }
      continue;
    }
    const attrs = parseAttrs(match[3]);
    const bounds = parseBounds(attrs.bounds);
    const node = {
      cls: attrs.class || '',
      pkg: attrs.package || '',
      text: attrs.text || '',
      desc: attrs['content-desc'] || '',
      rid: attrs['resource-id'] || '',
      clickable: attrs.clickable === 'true',
      longClickable: attrs['long-clickable'] === 'true',
      enabled: attrs.enabled !== 'false',
      focused: attrs.focused === 'true',
      scrollable: attrs.scrollable === 'true',
      checkable: attrs.checkable === 'true',
      checked: attrs.checked === 'true',
      selected: attrs.selected === 'true',
      password: attrs.password === 'true',
      bounds,
      children: [],
      parent: stack.length > 0 ? stack[stack.length - 1] : null,
      depth: stack.length,
    };
    node.role = shortRole(node.cls);
    if (node.parent) node.parent.children.push(node); else roots.push(node);
    if (match[4] !== '/') stack.push(node);
  }
  return { rotation, roots };
}

function walk(node, visit) {
  visit(node);
  for (const child of node.children) walk(child, visit);
}

function cleanLabel(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function ridTail(rid) {
  const s = String(rid || '');
  if (!s) return '';
  const slash = s.lastIndexOf('/');
  return slash >= 0 ? s.slice(slash + 1) : s;
}

function isVisible(node) {
  const [l, t, r, b] = node.bounds;
  return r > l && b > t;
}

function aggregateLabel(node, limit = 3) {
  const parts = [];
  const collect = (n) => {
    if (parts.length >= limit) return;
    const own = cleanLabel(n.text) || cleanLabel(n.desc);
    if (own && !parts.includes(own)) parts.push(own);
    for (const c of n.children) collect(c);
  };
  for (const c of node.children) collect(c);
  return parts.slice(0, 2).join(' / ').slice(0, 80);
}

/**
 * Build an immutable snapshot with candidate elements and refs e1..eN.
 * @param {{xml: string, serial: string, naturalWidth?: number, naturalHeight?: number, foreground?: {package?: string, activity?: string}, facts?: object, now?: number}} input
 */
export function buildSnapshot(input) {
  const { xml, serial, foreground, facts } = input;
  const { rotation, roots } = parseUiXml(xml);
  const naturalW = input.naturalWidth || facts?.naturalWidth || 0;
  const naturalH = input.naturalHeight || facts?.naturalHeight || 0;
  const rotated = rotation === 1 || rotation === 3;
  const display = { width: rotated ? naturalH : naturalW, height: rotated ? naturalW : naturalH };
  const candidates = [];
  const byNode = new Map();
  const texts = [];
  const includedLabels = new Set();
  let nextRef = 1;

  const visit = (node, inheritedLabels) => {
    node.role = node.role || shortRole(node.cls);
    if (!isVisible(node)) { for (const c of node.children) visit(c, inheritedLabels); return; }
    const own = cleanLabel(node.text) || cleanLabel(node.desc);
    const ownText = cleanLabel(node.text);
    const ownDesc = cleanLabel(node.desc);
    if (ownText) texts.push(ownText.toLowerCase());
    if (ownDesc && ownDesc !== ownText) texts.push(ownDesc.toLowerCase());
    const isClickable = node.clickable;
    const isInput = INPUT_ROLES.has(node.role);
    const label = own || (isClickable ? aggregateLabel(node) : '');
    const tail = ridTail(node.rid);
    const duplicateOfAncestor = own !== '' && !isClickable && inheritedLabels.has(own) && node.role === 'text';
    const meaningful = !duplicateOfAncestor && (own !== '' || isClickable || isInput || tail !== '' || node.scrollable);
    let element;
    if (meaningful) {
      const flags = [];
      if (!node.enabled) flags.push('disabled');
      if (node.checked) flags.push('checked');
      if (node.focused) flags.push('focused');
      if (node.selected) flags.push('selected');
      element = {
        ref: 'e' + nextRef++,
        role: node.role,
        label,
        text: ownText,
        desc: ownDesc,
        rid: node.rid || '',
        tail,
        cls: node.cls,
        bounds: node.bounds,
        clickable: node.clickable,
        enabled: node.enabled,
        focused: node.focused,
        scrollable: node.scrollable,
        node,
      };
      candidates.push(element);
      byNode.set(node, element);
    }
    let nextInherited = inheritedLabels;
    if (element && element.label) {
      if (inheritedLabels.size > 64) nextInherited = new Set();
      else nextInherited = new Set(inheritedLabels);
      nextInherited.add(element.label);
    }
    for (const child of node.children) visit(child, nextInherited);
  };
  for (const root of roots) visit(root, new Set());

  const byRef = new Map(candidates.map((e) => [e.ref, e]));
  const hash = createHash('sha1');
  for (const e of candidates) hash.update(e.role + '|' + e.label + '|' + e.tail + '|' + (e.node.checked ? '1' : '0') + '\n');
  const pkg = foreground?.package || '';
  const act = foreground?.activity || '';
  const component = pkg && act ? pkg + '/' + act : (foreground?.component || '');
  const app = { package: pkg, activity: act, component };

  return {
    at: input.now || Date.now(),
    serial,
    rotation,
    display,
    facts: facts || undefined,
    app,
    roots,
    candidates,
    byNode,
    byRef,
    texts,
    hash: hash.digest('hex').slice(0, 12),
    stale: false,
  };
}

const EXTRA_KEYS = ['stateDescription', 'hint'];

export function formatElement(element) {
  const label = element.label ? element.label.replace(/"/g, "'") : '';
  let line = element.ref + ' ' + element.role + ' "' + label + '"';
  if (element.tail) line += ' id=' + element.tail;
  const flags = [];
  if (!element.enabled) flags.push('disabled');
  if (element.node.checked) flags.push('checked');
  if (element.focused) flags.push('focused');
  if (element.selected) flags.push('selected');
  if (flags.length > 0) line += ' [' + flags.join(',') + ']';
  return line;
}

/** Select which candidates appear in a tool result; refs stay as assigned in the snapshot. */
export function selectElements(snapshot, options = {}) {
  const { full = false, filter = '', limit } = options;
  const needle = String(filter || '').trim().toLowerCase();
  let selected = snapshot.candidates;
  if (needle !== '') {
    selected = selected.filter((e) =>
      e.label.toLowerCase().includes(needle) || e.tail.toLowerCase().includes(needle) || e.desc.toLowerCase().includes(needle) || e.role.toLowerCase().includes(needle));
  } else if (!full) {
    // compact: hide bare resource-id-only containers that add no meaning for the model
    selected = selected.filter((e) => e.label !== '' || e.clickable || INPUT_ROLES.has(e.role) || e.scrollable || (e.tail !== '' && e.node.children.length === 0));
  }
  const max = Number.isFinite(limit) && limit > 0 ? Math.min(120, Math.floor(limit)) : (full ? 60 : 30);
  const shown = selected.slice(0, max);
  return { selected, shown, omitted: selected.length - shown.length };
}

export function formatSnapshot(snapshot, options = {}) {
  const { selected, shown, omitted } = selectElements(snapshot, options);
  const lines = shown.map(formatElement);
  const appText = snapshot.app.component || snapshot.app.package || 'unknown';
  const head = 'app: ' + appText + ' | screen: ' + snapshot.display.width + 'x' + snapshot.display.height + (snapshot.rotation ? ' rot' + snapshot.rotation : '');
  const parts = [head];
  if (lines.length === 0) parts.push(options.filter ? '(no element matches "' + options.filter + '")' : '(no labelled elements)');
  else parts.push(...lines);
  if (omitted > 0) parts.push('… +' + omitted + ' more (use full=true, filter=, or limit=)');
  const text = parts.join('\n');
  return { text, shown, selectedCount: selected.length, omitted, lines };
}

function lower(value) { return String(value || '').toLowerCase(); }

/** Nearest clickable ancestor candidate (including the element itself). */
export function actionableTarget(element, snapshot) {
  let node = element.node;
  while (node) {
    const candidate = snapshot.byNode.get(node);
    if (candidate && candidate.clickable && candidate.enabled) return candidate;
    node = node.parent;
  }
  return element;
}

function intersect(a, b) {
  const l = Math.max(a[0], b[0]); const t = Math.max(a[1], b[1]);
  const r = Math.min(a[2], b[2]); const bo = Math.min(a[3], b[3]);
  return r - l > 0 && bo - t > 0;
}

/**
 * Resolve simple locators: `ref`, `text` (exact first, then substring), `id` (resource-id tail).
 * Returns the unique target or throws an Error whose message lists candidates compactly.
 */
export function resolveElement(snapshot, locator, what = 'element') {
  if (locator.ref) {
    const el = snapshot.byRef.get(String(locator.ref));
    if (!el) throw new Error('unknown ref ' + locator.ref + '; call android_observe for current refs');
    if (!el.enabled) throw new Error(locator.ref + ' is disabled: ' + formatElement(el));
    return el;
  }
  if (locator.id) {
    const needle = lower(locator.id).replace(/^.*:id\//, '');
    let matches = snapshot.candidates.filter((e) => e.tail && lower(e.tail) === needle);
    if (matches.length === 0) matches = snapshot.candidates.filter((e) => e.tail && lower(e.tail).includes(needle));
    return pickUnique(matches, snapshot, 'id=' + locator.id);
  }
  if (locator.text) {
    const needle = lower(cleanLabel(locator.text));
    const candidates = snapshot.candidates.filter((e) => e.enabled);
    const direct = (e, fn) => fn(lower(e.text)) || fn(lower(e.desc));
    let hits = candidates.filter((e) => direct(e, (s) => s === needle));
    if (hits.length === 0) hits = candidates.filter((e) => direct(e, (s) => s.includes(needle)));
    if (hits.length === 0) hits = candidates.filter((e) => lower(e.label).includes(needle));
    if (hits.length === 0) throw new Error('no element with text/id "' + locator.text + '"; use android_observe to see the current screen');
    // Choose the most specific text node; nested duplicates collapse to the actionable target.
    hits.sort((a, b) => area(a) - area(b));
    const targetSet = new Map();
    for (const hit of hits) {
      const target = actionableTarget(hit, snapshot);
      if (!targetSet.has(target.ref)) targetSet.set(target.ref, target);
    }
    return pickUnique([...targetSet.values()], snapshot, 'text="' + locator.text + '"');
  }
  throw new Error('missing locator: pass ref, text, or id');
}

function area(e) { return Math.max(1, (e.bounds[2] - e.bounds[0]) * (e.bounds[3] - e.bounds[1])); }

function pickUnique(list, snapshot, what) {
  if (list.length === 1) return list[0];
  const lines = list.slice(0, 6).map((e) => formatElement(e)).join('; ');
  throw new Error((list.length === 0 ? 'no element matches ' : 'ambiguous ' + what + ' (' + list.length + ' matches): ') + lines);
}

/** Locate a candidate in a fresh snapshot by the identity recorded in an old element (for stale refs). */
export function refindElement(fresh, old) {
  const exactRid = old.rid ? fresh.candidates.find((e) => e.rid === old.rid && e.label === old.label && e.role === old.role) : undefined;
  if (exactRid) return exactRid;
  if (old.rid) {
    const ridMatches = fresh.candidates.filter((e) => e.rid === old.rid && e.enabled);
    if (ridMatches.length === 1) return ridMatches[0];
    if (ridMatches.length > 1) {
      const sameLabel = ridMatches.find((e) => e.label === old.label);
      if (sameLabel) return sameLabel;
    }
  }
  const byLabel = fresh.candidates.filter((e) => e.label === old.label && e.role === old.role && e.enabled);
  if (byLabel.length === 1) return byLabel[0];
  if (byLabel.length > 1) {
    const sameBounds = byLabel.find((e) => e.bounds.join(',') === old.bounds.join(','));
    if (sameBounds) return sameBounds;
    const overlapping = byLabel.filter((e) => intersect(e.bounds, old.bounds));
    if (overlapping.length === 1) return overlapping[0];
  }
  if (old.label === '' && old.clickable) {
    const overlappingClickable = fresh.candidates.filter((e) => e.clickable && e.enabled && intersect(e.bounds, old.bounds));
    if (overlappingClickable.length === 1) return overlappingClickable[0];
  }
  return undefined;
}

/** Hit-test a display-pixel point against a snapshot; returns the most specific labelled element. */
export function elementAtPoint(snapshot, x, y) {
  const inside = snapshot.candidates.filter((e) => {
    const [l, t, r, b] = e.bounds;
    return x >= l && x <= r && y >= t && y <= b;
  });
  const preferred = inside.filter((e) => e.label !== '' || e.tail !== '' || e.clickable);
  const list = preferred.length > 0 ? preferred : inside;
  if (list.length === 0) return undefined;
  list.sort((a, b) => area(a) - area(b));
  return list[0];
}

/** Compact reference text inserted into the composer. */
export function formatReference(element, { serial, app, device }) {
  const esc = (v) => String(v || '').replace(/\s+/g, ' ').replace(/"/g, "'").trim();
  const parts = ['[Android组件引用]'];
  if (serial) parts.push('设备=' + serial);
  if (device?.model) parts.push('型号=' + esc(device.model));
  if (app?.component) parts.push('页面=' + app.component);
  parts.push('ref=' + element.ref);
  parts.push('类=' + (element.cls || element.role));
  if (element.rid) parts.push('id=' + element.rid);
  parts.push('文本="' + esc(element.text || element.label) + '"');
  if (element.desc && element.desc !== element.text) parts.push('描述="' + esc(element.desc) + '"');
  parts.push('边界=[' + element.bounds[0] + ',' + element.bounds[1] + '][' + element.bounds[2] + ',' + element.bounds[3] + ']');
  parts.push('请用 android_observe/android_do 依据这些定位信息操作或修改此组件。');
  return parts.join(' ');
}

/** Extract package/activity from dumpsys text. */
export function parseForeground(stdout) {
  const text = String(stdout || '').replace(/\r/g, '');
  const findComponent = (fragment) => {
    const re = /([A-Za-z][\w]*(?:\.[A-Za-z0-9_$]+)+)\/([A-Za-z0-9_.$]+)/g;
    let m;
    while ((m = re.exec(fragment)) !== null) {
      const pkg = m[1];
      if (pkg === 'u0' || pkg.startsWith('android.intent')) continue;
      let act = m[2];
      if (act.startsWith('.')) act = pkg + act;
      return { package: pkg, activity: act, component: pkg + '/' + act };
    }
    return undefined;
  };
  for (const line of text.split('\n')) {
    if (/topResumedActivity|mResumedActivity|ResumedActivity/.test(line)) {
      const found = findComponent(line);
      if (found) return found;
    }
  }
  for (const line of text.split('\n')) {
    if (/mCurrentFocus|mFocusedApp/.test(line)) {
      const found = findComponent(line);
      if (found) return found;
    }
  }
  return { package: '', activity: '', component: '' };
}

