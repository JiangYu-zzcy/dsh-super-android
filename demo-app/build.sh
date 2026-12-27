#!/usr/bin/env bash
# 构建演示测试 APP「DSH 测试台」（无第三方依赖，直接调用 Android SDK 命令行工具）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_SDK:-${ANDROID_HOME:-$HOME/Android/Sdk}}"
BT="$SDK/build-tools/36.1.0"
ANDROID_JAR="$SDK/platforms/android-36/android.jar"
PY="${DSH_PYTHON:-$(command -v python3 || command -v python || true)}"
KS="${HOME}/.android/debug.keystore"
OUT="$ROOT/build"
rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/dex"
"$BT/aapt2.exe" link -o "$OUT/base.apk" -I "$ANDROID_JAR" --manifest "$ROOT/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35
javac -source 8 -target 8 -Xlint:-options -classpath "$ANDROID_JAR" -d "$OUT/classes" "$ROOT"/src/com/dsh/testbench/*.java
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --lib "$ANDROID_JAR" --min-api 26 --output "$OUT/dex" "$OUT"/classes/com/dsh/testbench/*.class
cp "$OUT/base.apk" "$OUT/unsigned.apk"
env -u PYTHONHOME -u PYTHONPATH "$PY" -c "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1],'a',zipfile.ZIP_DEFLATED); z.write(sys.argv[2],'classes.dex'); z.close()" "$OUT/unsigned.apk" "$OUT/dex/classes.dex"
"$BT/zipalign.exe" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
java -jar "$BT/lib/apksigner.jar" sign --v4-signing-enabled false --ks "$KS" --ks-pass pass:android --ks-key-alias androiddebugkey --key-pass pass:android --out "$ROOT/dsh-testbench.apk" "$OUT/aligned.apk"
java -jar "$BT/lib/apksigner.jar" verify --verbose "$ROOT/dsh-testbench.apk" | head -4
ls -la "$ROOT/dsh-testbench.apk"
