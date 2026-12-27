# Android 真机操作（DSH 超级 Android 操作助手）

目标是用最少的模型调用完成整段 UI 流程。核心原则：**先看一次，再一次做完**。

## 批量优先流程

1. 进入任务先调用 `android_observe` 一次，读取控件 ref（e1、e2…）和屏幕尺寸。ref 只在当前快照有效；屏幕变了旧 ref 会失效。
2. 在脑中规划完整步骤，把能连续执行的步骤写进**同一个** `android_do` 调用（最多 40 步）。不要一个动作调一次 `android_do`，不要把 tap、输入、滚动拆成多次调用。
3. 批量中段不需要观察；需要确认结果时加 `wait` / `assert` 步骤；调用末尾默认 `observe:true` 会返回最终屏幕。
4. 优先用 `ref` 定位；输入文字用 `text` 步骤（可带 `ref` 聚焦、`replace` 清空、`enter` 回车）。批量内 ref/text 会优先复用最近快照（快）；如果屏幕在步骤间发生切换，请加 `wait`/`assert` 触发刷新，或拆成新的 `android_observe` → `android_do`。只有当前流程依赖未知的中间结果、批量失败或屏幕意外变化时，才重新 `android_observe`。
5. 失败时看 per-step 报告：已成功的步骤不要重复，从失败步骤修复后继续。
6. 同一台设备的操作（包括多个对话）由插件按设备 FIFO 串行排队；输出里出现“排队等待”是正常的，不要为了绕过排队并发提交多个调用。

示例——一次调用填完表单并校验：

```json
{ "steps": [
  { "op": "tap", "text": "新建工单" },
  { "op": "text", "ref": "e5", "text": "Weekly Sync" },
  { "op": "tap", "text": "工作" },
  { "op": "tap", "text": "高" },
  { "op": "tap", "text": "+" },
  { "op": "tap", "text": "+" },
  { "op": "text", "ref": "e19", "text": "demo" },
  { "op": "tap", "text": "提交工单" },
  { "op": "wait", "text": "Weekly Sync", "timeoutMs": 4000 }
] }
```

## 手势速查（都可直接放进 `android_do.steps`）

坐标均为物理屏幕像素。

- `tap`：`ref` / `text` / `id` / `x`+`y`。
- `longpress`：同 tap 定位 + `durationMs`（默认 650）。
- `doubletap`：同 tap 定位 + `intervalMs`（默认 120）。
- `text`：`text` + `ref`（可选）、`replace`、`enter`。
- `key`：back、home、recents、enter、delete、tab、escape、power、volume_up、volume_down、search 或 `KEYCODE_*`。
- `swipe` / `scroll`：`direction`（up/down/left/right，以内容移动方向命名）常用 `amount`、`durationMs`；或显式 `x1,y1,x2,y2`。
- `fling`：同 swipe，默认 90ms 的快速滑动（惯性滑动）。
- `drag`：起点 `ref`/`text`/`id`/`x,y`，终点 `toRef`/`toText`/`toId`/`x2,y2`；`holdMs`（默认 500）后移动 `durationMs`（默认 450）再松开，用于拖拽排序/拖放。
- `path`：`points: [[x,y], ...]` 连续路径（画图、图案解锁）；`durationMs`、`holdMs`。
- `pinch`：`zoom: "in"|"out"`（或 `direction`），可选 `x`、`y`、`durationMs`。
- `rotate`：双指旋转，`angle` 度数（正数顺时针）、可选 `x`、`y` 中心与 `radius`、`durationMs`。
- `multitap`：`fingers` 2–5 + 同 tap 定位 + `holdMs`（默认 70）。
- `multiswipe`：`fingers` 2–5 + 同 swipe 的 `direction`/`x1..y2`/`amount`/`durationMs`，可选 `spread` 手指间距（如三指下滑截屏）。
- `gesture`：任意多指轨迹，`paths: [[[x,y], ...], ...]`（1–5 指），`durationMs`、`holdMs`；可组合捏合、旋转、多指划动。
- `wait` / `assert`：`text` / `id` / `app` / `activity`、`gone`、`timeoutMs`。
- `open`：`target` / `package` / `activity` / `url` / `action`+`data`。
- `sleep`：`ms`。

单指基础操作走 adb；拖拽、路径、多指与旋转走 scrcpy 控制通道（需要时会自动启动投屏会话）。

## 跨对话复用：`android_recipe`

在新对话里不知道某个任务的详细步骤时，先看有没有保存过的流程：

- `android_recipe({ action: "list" })` 列出已保存的 recipe（说明、步骤数）。
- `android_recipe({ action: "get", name })` 查看具体步骤。
- `android_recipe({ action: "run", name, vars: { title: "..." }, observe: true })` 整段执行；步骤字符串里的 `{{title}}` 占位符用 `vars` 填充。
- `android_recipe({ action: "save", name, description, steps: [...] })` 保存；同名必须带 `overwrite:true`。
- `android_recipe({ action: "delete", name })` 删除。

完成一段用户可能重复执行的多步流程后（用户说“记住这个流程”“下次按这个来”），用 `android_recipe` 保存成 recipe：把可变字段写成 `{{name}}` 占位符，名字用简短的英文/数字。下次直接 `run`，不要再让模型一步步摸索。

## 多会话与排队

- 同一设备上的 `android_observe`、`android_do`、`android_open`、`android_recipe`（run）、`android_dev` 等操作会自动进入该设备的 FIFO 队列；其他对话提交的操作会等待，不会与你的步骤交错。
- 工具输出前缀里的“排队等待 x.x s（前面还有 n 个操作）”说明等过队；这是正常现象，不需要重试。
- 用户随时可以暂停/继续/停止或直接触碰手机；被中断时按返回的剩余步骤从 `completed + 1` 继续，不要重复已完成步骤。

## 安全

- 不要修改代码、重装 App 或点“重置数据/清除数据”除非用户明确要求。
- 不要用猜的坐标代替控件 ref/text 定位；除非任务本身就是画路径或系统手势。

