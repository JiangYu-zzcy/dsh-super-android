import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseUiXml, buildSnapshot, formatSnapshot, selectElements, resolveElement, refindElement,
  elementAtPoint, formatReference, parseForeground, shortRole, formatElement,
} from '../src/snapshot.js';
import { findShortcut, buildIntentCommand, parseAmStart } from '../src/shortcuts.js';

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
