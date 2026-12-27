# 试验 A：不使用插件（仅 DSH 终端 + adb / uiautomator）

- 会话 ID：`097b0603-4465-4168-86b6-01198d010f6a`
- 模型：`deepseek-account/deepseek-flash`（DeepSeek-V4.1-Flash）
- 结果：成功
- 会话日志首末事件耗时：90.5 s
- 模型调用 18 次；外层工具调用 16 次（{"run_code":16}）
- Token（会话日志 assistant usage 求和）：input 98,197 · output 9,243 · cacheRead 1,627,776 · 合计 1,735,216
- 过程录屏（手机屏幕 ×10 时间压缩）：../media/trial-no-plugin.gif
- 提示词：`no-plugin-prompt.txt`

工具返回结果与中间思考未收录（内容冗长/含大量 XML）；下面列出每次工具调用的实际参数与最终回答。

## 调用序列

### 1. run_code（313 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
const r = await tools.win_bash({command: `${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r);
```

### 2. run_code（340 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
const r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r);
```

### 3. run_code（412 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 574 765; sleep 1; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml >/dev/null && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stdout);
```

### 4. run_code（1054 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint'), desc = get('content-desc');
    if (text || hint || desc) out.push({text, hint, desc, cls: get('class').split('.').pop(), clickable: get('clickable'), selected: get('selected'), bounds: get('bounds')});
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 700 478; sleep 0.4; ${adb} -s '${serial}' shell input text 'Weekly%sSync'; sleep 0.5; ${adb} -s '${serial}' shell input keyevent 4; sleep 0.7; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml >/dev/null && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 5. run_code（1060 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), 'sel=' + get('selected'), get('bounds')].filter(Boolean).join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; A=${adb}; S='${serial}'; $A -s "$S" shell input tap 355 727; sleep 0.3; $A -s "$S" shell input tap 447 952; sleep 0.3; $A -s "$S" shell input tap 479 1197; sleep 0.3; $A -s "$S" shell input tap 479 1197; sleep 0.5; $A -s "$S" shell uiautomator dump /sdcard/ui.xml >/dev/null && $A -s "$S" exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 6. run_code（363 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; A=${adb}; S='${serial}'; sleep 1; $A -s "$S" shell uiautomator dump /sdcard/ui.xml; $A -s "$S" exec-out cat /sdcard/ui.xml | head -c 2000`, timeoutMs: 60000});
inspect(r);
```

### 7. run_code（877 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), 'sel=' + get('selected'), get('bounds')].filter(Boolean).join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml >/dev/null && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 8. run_code（1111 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), 'sel=' + get('selected'), get('bounds')].filter(Boolean).join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 355 727; sleep 0.3; ${adb} -s '${serial}' shell input tap 447 952; sleep 0.3; ${adb} -s '${serial}' shell input tap 479 1197; sleep 0.3; ${adb} -s '${serial}' shell input tap 479 1197; sleep 0.5; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml >/dev/null && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 9. run_code（1035 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'sel=' + get('selected'), 'checked=' + get('checked'), get('bounds')].join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 700 1467; sleep 0.4; ${adb} -s '${serial}' shell input text 'demo'; sleep 0.5; ${adb} -s '${serial}' shell input keyevent 4; sleep 0.8; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml >/dev/null && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 10. run_code（399 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
let r = await tools.win_bash({command: `${adb} -s '${serial}' exec-out screencap -p > trial_form.png; ls -l trial_form.png`, timeoutMs: 60000});
inspect(r);
const img = await tools.read_image({file_path: 'trial_form.png'});
inspect(img);
```

### 11. run_code（883 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), get('bounds')].join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 720 1669; sleep 1.5; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 12. run_code（883 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), get('bounds')].join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 600 1200; sleep 1.2; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 13. run_code（883 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), get('bounds')].join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 720 1309; sleep 1.2; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 14. run_code（883 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), get('bounds')].join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 720 1507; sleep 1.2; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 15. run_code（909 字符）

```js
const adb = '"adb"';
const serial = '<device-serial>';
function nodes(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b[^>]*\/?>/g)) {
    const s = m[0];
    const get = (k) => (s.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1] || '';
    const text = get('text'), hint = get('hint');
    if (text || hint) out.push([get('class').split('.').pop(), text, hint ? 'hint=' + hint : '', 'click=' + get('clickable'), 'sel=' + get('selected'), get('bounds')].join(' | '));
  }
  return out;
}
let r = await tools.win_bash({command: `export MSYS_NO_PATHCONV=1; ${adb} -s '${serial}' shell input tap 615 1025; sleep 1.0; ${adb} -s '${serial}' shell uiautomator dump /sdcard/ui.xml && ${adb} -s '${serial}' exec-out cat /sdcard/ui.xml`, timeoutMs: 60000});
inspect(r.stderr, typeof r.stdout === 'string' ? nodes(r.stdout) : r);
```

### 16. run_code（155 字符）

```js
let r = await tools.win_bash({command: 'rm -f trial_form.png; test ! -e trial_form.png && echo cleaned', timeoutMs: 10000});
inspect(r.stdout, r.exitCode);
```

## 最终回答

```text
**What I ran**
- 通过 `adb -s <serial> shell uiautomator dump /sdcard/ui.xml` 和 `adb -s <serial> exec-out cat /sdcard/ui.xml` 读取控件树，并按控件 bounds 计算点击坐标后执行 `adb shell input tap`。
- 初始控件树确认统计为 待处理 2 / 已完成 1 / 高优先 1；点击“新建工单”(574,765)。
- 点击标题输入框(700,478)，执行 `input text 'Weekly%sSync'`，再执行 `input keyevent 4` 收起键盘；控件树显示标题为 `Weekly Sync`。
- 点击“工作”(355,727)、“高”(447,952)，并点击“+”两次(479,1197)；控件树显示数量为 `3`。执行 `adb exec-out screencap -p` 截图并查看，确认“工作”和“高”为蓝底选中，标题 `Weekly Sync`、数量 `3`。
- 点击备注输入框(700,1467)，执行 `input text 'demo'`，再执行 `input keyevent 4`；控件树显示备注为 `demo`。
- 点击“提交工单”(720,1669)；控件树显示“已创建工单：Weekly Sync”，顶部统计 待处理 3 / 已完成 1 / 高优先 2，列表新卡片为 `Weekly Sync`，状态待处理，摘要“工作 · 优先级 高 · 数量 3”，备注“demo”。
- 点击 `Weekly Sync` 卡片(600,1200)打开详情；控件树显示：标题 `Weekly Sync`、分类 `工作`、优先级 `高`、数量 `3`、备注 `demo`、状态 `待处理`、编号 `#0001`。
- 点击“标记完成”(720,1309)；控件树显示状态为 `已完成`，顶部状态也为 `已完成`，按钮区文字变为“该工单已完成”。
- 点击“返回列表”(720,1507)；控件树显示顶部统计 待处理 2 / 已完成 2 / 高优先 2。
- 点击可点击的“已完成”筛选(615,1025)；控件树显示 `Weekly Sync` 及另一条已完成工单。
- 清理临时截图：`rm -f trial_form.png`。

**What it showed**
- 最终“已完成”筛选下列表包含 `Weekly Sync`，状态 `已完成`，摘要“工作 · 优先级 高 · 数量 3”，备注“备注：demo”。
- 最终顶部统计：待处理 `2`、已完成 `2`、高优先 `2`。
- 最终结果：`Weekly Sync | 状态=已完成 | 分类=工作 | 优先级=高 | 数量=3 | 备注=demo | 待处理=2 | 已完成=2 | 高优先=2 | 成功=是`

**What I did not verify**
- 未检查应用数据库、SharedPreferences、源码或日志，仅依据 UI 控件树和截图。
- 未强制停止或重启 App 验证持久化。
- 未检查筛选结果之外的完整底层数据或未显示项。
```
