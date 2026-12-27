# DSH 测试台（demo-app）

「DSH 超级 Android 操作助手」真机演示与端到端对照试验用的 Android 测试应用，纯 Java + 原生 View，无 AndroidX/Gradle 依赖。

- 应用名：**DSH 测试台**；包名：`com.dsh.testbench`。
- 多页面工单流程：
  - **列表页**：顶部统计（待处理 / 已完成 / 高优先）、新建工单、重置数据、筛选 chips（全部 / 待处理 / 已完成 / 高优先）和工单卡片。初始 3 条工单，统计为 待处理 2 / 已完成 1 / 高优先 1。
  - **新建表单**：标题（EditText）、分类（学习 / 工作 / 生活）、优先级（低 / 中 / 高）、数量 stepper（− / +）、备注（EditText）、提交工单。提交后插入列表首位并显示 banner。
  - **详情页**：标题、状态、分类、优先级、数量、备注、编号，以及“标记完成”“返回列表”。
- 数据在进程内存中，`am force-stop` / 重启或点“重置数据”会回到初始状态。
- 用途：`docs/trials/` 的端到端双对照试验（同一任务分别在不用插件 / 用插件条件下完成）；早期面板演示 GIF 录自本应用的旧版单页计数器界面。
- 源码：`src/com/dsh/testbench/MainActivity.java`、`AndroidManifest.xml`、`build.sh`。

## 构建

需要：

- JDK 21（`javac` / `java` 在 PATH，或设置 `JAVA_HOME`）
- Android SDK：`build-tools/36.1.0` 与 `platforms/android-36/android.jar`；用环境变量 `ANDROID_SDK`（或 `ANDROID_HOME`）指向 SDK 根目录，未设置时默认 `~/Android/Sdk`
- Python 3（只需标准库 `zipfile`；默认取 PATH 里的 `python3`/`python`，也可用 `DSH_PYTHON` 指定）
- 调试签名密钥 `~/.android/debug.keystore`（别名 `androiddebugkey`，密码 `android`；Android Studio 或 `keytool -genkeypair` 可生成）

```bash
cd demo-app
bash build.sh                      # 产出 demo-app/dsh-testbench.apk
adb install -r dsh-testbench.apk   # 安装到真机
adb shell monkey -p com.dsh.testbench -c android.intent.category.LAUNCHER 1
```

也可以直接在手机上点开「DSH 测试台」图标。构建产物（`build/`、`dsh-testbench.apk`）不进 git 白名单；源码进仓库。

