import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseUiXml, buildSnapshot, formatSnapshot, selectElements, resolveElement, refindElement,
  elementAtPoint, formatReference, parseForeground, shortRole, formatElement,
} from '../src/snapshot.js';
import { findShortcut, buildIntentCommand, parseAmStart } from '../src/shortcuts.js';
import { RecipeStore, renderRecipeSteps } from '../src/recipes.js';
import { AndroidHub } from '../src/hub.js';
import { DeviceQueue } from '../src/queue.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const XML = [
  '<hierarchy rotation="0">',
  '<node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.example.app" content-desc="" clickable="false" enabled="true" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[0,0][1080,2400]">',
  '  <node text="Settings" resource-id="com.example.app:id/title" class="android.widget.TextView" clickable="false" enabled="true" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[40,80][400,140]" />',
  '  <node text="" resource-id="com.example.app:id/search_row" class="android.widget.LinearLayout" clickable="true" enabled="true" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[40,180][1040,280]">',
  '    <node text="Search settings" resource-id="com.example.app:id/search_text" class="android.widget.TextView" clickable="false" enabled="true" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[80,200][500,260]" />',
  '  </node>',
  '  <node text="" resource-id="com.example.app:id/wifi_switch" class="android.widget.Switch" clickable="true" enabled="true" focused="false" scrollable="false" checkable="true" checked="true" selected="false" bounds="[900,400][1020,470]" />',
  '  <node text="Wi-Fi" resource-id="com.example.app:id/wifi_title" class="android.widget.TextView" clickable="false" enabled="true" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[40,400][300,470]" />',
  '  <node text="Disabled item" resource-id="com.example.app:id/disabled_btn" class="android.widget.Button" clickable="true" enabled="false" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[40,600][400,700]" />',
  '  <node text="" resource-id="" class="android.widget.EditText" clickable="true" enabled="true" focused="true" scrollable="false" checkable="false" checked="false" selected="false" bounds="[40,800][1040,900]" />',
  '  <node text="Hidden label &amp; more" resource-id="" class="android.widget.TextView" clickable="false" enabled="true" focused="false" scrollable="false" checkable="false" checked="false" selected="false" bounds="[500,0][500,0]" />',
  '</node>',
  '</hierarchy>',
].join('\n');

function snap(xml = XML) {
  return buildSnapshot({ xml, serial: 'SERIAL', naturalWidth: 1080, naturalHeight: 2400, foreground: { package: 'com.example.app', activity: 'com.example.app.MainActivity' }, now: 1000 });
}

test('parses uiautomator XML into a tree with bounds and decoded entities', () => {
  const { rotation, roots } = parseUiXml(XML);
  assert.equal(rotation, 0);
  assert.equal(roots.length, 1);
  assert.equal(roots[0].children.length, 7);
  assert.deepEqual(roots[0].children[1].bounds, [40, 180, 1040, 280]);
  assert.equal(shortRole('android.widget.EditText'), 'input');
  const xml2 = XML.replace('Hidden label &amp; more', 'A &amp; B &#10; C');
  const root2 = parseUiXml(xml2).roots[0];
  assert.ok(root2.children.some((n) => n.text === 'A & B \n C'));
});

test('compact snapshot keeps meaningful nodes, assigns stable refs and skips invisible ones', () => {
  const s = snap();
  const out = formatSnapshot(s);
  assert.match(out.text, /^app: com\.example\.app\/com\.example\.app\.MainActivity \| screen: 1080x2400/m);
  // pure layout container is skipped; clickable row aggregates its child label
  assert.match(out.text, /e1 text "Settings"/);
  assert.match(out.text, /e2 view "Search settings" id=search_row/);
  assert.match(out.text, /e3 switch "" id=wifi_switch \[checked\]/);
  assert.match(out.text, /e4 text "Wi-Fi" id=wifi_title/);
  assert.match(out.text, /e5 button "Disabled item" id=disabled_btn \[disabled\]/);
  assert.match(out.text, /e6 input "" \[focused\]/);
  assert.ok(!out.text.includes('Hidden label'), 'zero-size node is not shown');
  assert.ok(out.text.length < 500, 'compact output is small: ' + out.text.length);
  assert.equal(s.byRef.get('e1').bounds[0], 40);
});

test('filter selects matching elements and reports omission', () => {
  const s = snap();
  const hit = formatSnapshot(s, { filter: 'wifi' });
  assert.match(hit.text, /e3 switch/);
  assert.match(hit.text, /e4 text "Wi-Fi"/);
  assert.ok(!hit.text.includes('Settings'));
  const limited = formatSnapshot(s, { limit: 2 });
  assert.match(limited.text, /\+4 more/);
  assert.equal(limited.shown.length, 2);
});

test('resolveElement taps by text via the actionable ancestor and reports ambiguity', () => {
  const s = snap();
  const byText = resolveElement(s, { text: 'Search settings' });
  assert.equal(byText.ref, 'e2', 'tapping text inside a clickable row targets the row');
  const byId = resolveElement(s, { id: 'com.example.app:id/wifi_switch' });
  assert.equal(byId.ref, 'e3');
  const byTail = resolveElement(s, { id: 'title' });
  assert.equal(byTail.ref, 'e1');
  const wifi = resolveElement(s, { text: 'Wi-Fi' });
  assert.equal(wifi.ref, 'e4', 'direct text match wins over an aggregated clickable label');
  assert.throws(() => resolveElement(s, { ref: 'e99' }), /unknown ref/);
  assert.throws(() => resolveElement(s, { text: 'Disabled item' }), /no element/);
  const dupXml = XML.replace('text="Settings"', 'text="重复"').replace('text="Disabled item"', 'text="重复"');
  const dup = snap(dupXml.replace('enabled="false"', 'enabled="true"'));
  assert.throws(() => resolveElement(dup, { text: '重复' }), /ambiguous/);
});

test('stale ref recovery re-finds by identity in a fresh snapshot', () => {
  const old = snap();
  const freshXml = XML.replace('[40,80][400,140]', '[40,120][400,180]');
  const fresh = snap(freshXml);
  const found = refindElement(fresh, old.byRef.get('e1'));
  assert.ok(found);
  assert.equal(found.label, 'Settings');
  assert.deepEqual(found.bounds, [40, 120, 400, 180]);
  // an unlabeled clickable EditText is recovered by its overlapping bounds
  const edit = refindElement(fresh, old.byRef.get('e6'));
  assert.ok(edit);
  assert.deepEqual(edit.bounds, [40, 800, 1040, 900]);
  // a truly removed element cannot be re-found
  const withoutWifi = snap(XML.replace(/<node text="Wi-Fi"[^>]*\/>/, ''));
  assert.equal(refindElement(withoutWifi, old.byRef.get('e4')), undefined);
});

test('elementAtPoint picks the most specific labelled candidate', () => {
  const s = snap();
  assert.equal(elementAtPoint(s, 200, 240).ref, 'e2', 'point inside search row text hits the row');
  assert.equal(elementAtPoint(s, 950, 430).ref, 'e3');
  assert.equal(elementAtPoint(s, 100, 300), undefined, 'blank area has no candidate');
});

test('rotation 1 swaps display width and height', () => {
  const s = snap(XML.replace('rotation="0"', 'rotation="1"'));
  assert.deepEqual(s.display, { width: 2400, height: 1080 });
});

test('reference text carries identity fields', () => {
  const s = snap();
  const ref = formatReference(s.byRef.get('e4'), { serial: 'SERIAL', app: s.app, device: { model: 'Pixel' } });
  assert.match(ref, /^\[Android组件引用\] 设备=SERIAL 型号=Pixel 页面=com\.example\.app\/com\.example\.app\.MainActivity ref=e4 类=android\.widget\.TextView/);
  assert.match(ref, /id=com\.example\.app:id\/wifi_title/);
  assert.match(ref, /文本="Wi-Fi"/);
  assert.match(ref, /边界=\[40,400\]\[300,470\]/);
});

test('foreground parser reads topResumedActivity and focuses', () => {
  const a = parseForeground('  topResumedActivity=ActivityRecord{abc u0 com.foo.bar/.MainActivity t12}');
  assert.equal(a.package, 'com.foo.bar');
  assert.equal(a.activity, 'com.foo.bar.MainActivity');
  const b = parseForeground('  mCurrentFocus=Window{1 u0 com.baz/.ui.Home}');
  assert.equal(b.component, 'com.baz/com.baz.ui.Home');
});

test('quick jump command building and am start parsing', () => {
  const wifi = findShortcut('wifi');
  assert.equal(wifi.action, 'android.settings.WIFI_SETTINGS');
  assert.match(buildIntentCommand(wifi), /^am start -W -a android\.settings\.WIFI_SETTINGS$/);
  const info = buildIntentCommand(findShortcut('app-info'), { package: 'com.x.y' });
  assert.match(info, /-d package:com\.x\.y/);
  const parsed = parseAmStart('Starting: Intent { act=android.settings.WIFI_SETTINGS }\nStatus: ok\nActivity: com.android.settings/.SubSettings\nTotalTime: 123');
  assert.equal(parsed.status, 'ok');
  assert.equal(parsed.totalTimeMs, 123);
  assert.equal(parsed.ok, true);
  const bad = parseAmStart('Error: Activity not started, unable to resolve Intent');
  assert.equal(bad.ok, false);
});

test('recipes persist across store instances, render placeholders and validate overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsa-recipes-'));
  const file = join(dir, 'recipes.json');
  try {
    const store = new RecipeStore({ file });
    const steps = [
      { op: 'tap', text: '新建工单' },
      { op: 'text', ref: 'e5', text: '{{title}}' },
      { op: 'tap', text: '{{category}}' },
      { op: 'multiswipe', fingers: 3, direction: 'down', durationMs: 200 },
    ];
    const saved = store.save('weekly-order', { description: 'create a work order', steps });
    assert.equal(saved.stepCount, 4);
    assert.equal(saved.updated, false);
    assert.deepEqual(store.list().map((r) => r.name), ['weekly-order']);
    assert.throws(() => store.save('weekly-order', { steps }), /already exists/);
    assert.equal(store.save('weekly-order', { steps, overwrite: true }).updated, true);
    assert.throws(() => store.save('bad name', { steps }), /recipe name/);
    assert.throws(() => store.save('empty', { steps: [] }), /non-empty/);
    assert.throws(() => store.save('bad-step', { steps: [{ text: 'x' }] }), /op/);
    const reopened = new RecipeStore({ file });
    const rec = reopened.get('weekly-order');
    assert.equal(rec.description, 'create a work order');
    const rendered = renderRecipeSteps(rec.steps, { title: 'Weekly Sync', category: '工作' });
    assert.equal(rendered[1].text, 'Weekly Sync');
    assert.equal(rendered[2].text, '工作');
    assert.equal(rendered[0].text, '新建工单');
    assert.throws(() => renderRecipeSteps(rec.steps, { title: 'x' }), /missing recipe variables: category/);
    assert.throws(() => reopened.get('missing'), /not found/);
    reopened.remove('weekly-order');
    assert.equal(reopened.list().length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('device queue serializes concurrent callers FIFO across two hub instances and reports wait/ahead', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsa-queue-'));
  try {
    const q1 = new DeviceQueue({ root: dir, instanceId: 'hub-one' });
    const q2 = new DeviceQueue({ root: dir, instanceId: 'hub-two' });
    const hub1 = Object.create(AndroidHub.prototype); hub1.deviceQueue = q1;
    const hub2 = Object.create(AndroidHub.prototype); hub2.deviceQueue = q2;
    const events = [];
    const job = (hub, name, ms) => hub.serialized('S1', name, async () => { events.push('start:' + name); await new Promise((r) => setTimeout(r, ms)); events.push('end:' + name); return name; }, undefined, { owner: 'sess-' + name });
    const p1 = job(hub1, 'a', 80);
    await new Promise((r) => setTimeout(r, 20));
    const p2 = job(hub2, 'b', 10);
    await new Promise((r) => setTimeout(r, 20));
    const p3 = job(hub1, 'c', 10);
    const info = q2.info('S1');
    assert.equal(info.waiting, 2);
    assert.equal(info.active.label, 'a');
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    assert.deepEqual(events, ['start:a', 'end:a', 'start:b', 'end:b', 'start:c', 'end:c']);
    assert.equal(r1.value, 'a');
    assert.ok(r2.waitedMs >= 40);
    assert.ok(r2.ahead >= 1);
    assert.ok(r3.ahead >= 2);
    assert.equal(q1.info('S1').active, null);
    assert.equal(q1.info('S1').waiting, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('queued callers can abort while waiting without blocking later callers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsa-queue-abort-'));
  try {
    const q = new DeviceQueue({ root: dir, instanceId: 'hub-x' });
    const hub = Object.create(AndroidHub.prototype); hub.deviceQueue = q;
    const ran = [];
    const p1 = hub.serialized('S2', 'first', async () => { ran.push('first'); await new Promise((r) => setTimeout(r, 80)); return 1; });
    const ac = new AbortController();
    const p2 = hub.serialized('S2', 'cancelled', async () => { ran.push('cancelled'); return 2; }, ac.signal);
    const p3 = hub.serialized('S2', 'third', async () => { ran.push('third'); return 3; });
    await new Promise((r) => setTimeout(r, 15));
    ac.abort();
    await assert.rejects(p2, /取消/);
    const [r1, r3] = await Promise.all([p1, p3]);
    assert.equal(r1.value, 1);
    assert.equal(r3.value, 3);
    assert.deepEqual(ran, ['first', 'third']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
