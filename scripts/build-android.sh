#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# بناء APK محليًا بدون EAS.
# ينزّل JDK 17 و Android cmdline-tools، يعمل prebuild، ثم يبني APK.
# يعمل على لينكس (x64/arm64) وماك. يحتاج إنترنت في أول مرة فقط.
#
#   bash scripts/build-android.sh            # نسخة debug قابلة للتثبيت فورًا
#   bash scripts/build-android.sh release    # نسخة release موقعة بمفتاح debug
# -----------------------------------------------------------------------------
set -euo pipefail

MODE="${1:-debug}"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WORK_DIR="${WARD_BUILD_DIR:-$HOME/.ward-build}"
JDK_DIR="$WORK_DIR/jdk17"
SDK_DIR="$WORK_DIR/android-sdk"
CMDLINE_ZIP="commandlinetools-linux-13114758_latest.zip"
CMDLINE_URL="https://dl.google.com/android/repository/$CMDLINE_ZIP"

log() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }

# ---------- 1) JDK 17 ---------------------------------------------------------
if [ ! -x "$JDK_DIR/bin/java" ]; then
  log "تنزيل JDK 17"
  mkdir -p "$WORK_DIR"
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64)  JDK_OS=linux;  JDK_ARCH=x64 ;;
    Linux-aarch64) JDK_OS=linux;  JDK_ARCH=aarch64 ;;
    Darwin-x86_64) JDK_OS=mac;    JDK_ARCH=x64 ;;
    Darwin-arm64)  JDK_OS=mac;    JDK_ARCH=aarch64 ;;
    *) echo "نظام غير مدعوم: $(uname -s)-$(uname -m)"; exit 1 ;;
  esac
  curl -fL --retry 3 -o "$WORK_DIR/jdk.tar.gz" \
    "https://api.adoptium.net/v3/binary/latest/17/ga/$JDK_OS/$JDK_ARCH/jdk/hotspot/normal/eclipse?project=jdk"
  mkdir -p "$JDK_DIR"
  tar -xzf "$WORK_DIR/jdk.tar.gz" -C "$JDK_DIR" --strip-components=1
  rm -f "$WORK_DIR/jdk.tar.gz"
fi
export JAVA_HOME="$JDK_DIR"
export PATH="$JAVA_HOME/bin:$PATH"
java -version

# ---------- 2) Android SDK ----------------------------------------------------
if [ ! -x "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ]; then
  log "تنزيل Android cmdline-tools"
  mkdir -p "$WORK_DIR/sdk-tmp"
  curl -fL --retry 3 -o "$WORK_DIR/sdk.zip" "$CMDLINE_URL"
  unzip -q -o "$WORK_DIR/sdk.zip" -d "$WORK_DIR/sdk-tmp"
  mkdir -p "$SDK_DIR/cmdline-tools"
  rm -rf "$SDK_DIR/cmdline-tools/latest"
  mv "$WORK_DIR/sdk-tmp/cmdline-tools" "$SDK_DIR/cmdline-tools/latest"
  rm -rf "$WORK_DIR/sdk-tmp" "$WORK_DIR/sdk.zip"
fi
export ANDROID_HOME="$SDK_DIR"
export ANDROID_SDK_ROOT="$SDK_DIR"
export PATH="$SDK_DIR/cmdline-tools/latest/bin:$SDK_DIR/platform-tools:$PATH"

log "قبول تراخيص SDK وتنزيل platform-tools"
yes | sdkmanager --sdk_root="$SDK_DIR" --licenses >/dev/null 2>&1 || true
sdkmanager --sdk_root="$SDK_DIR" "platform-tools" >/dev/null
# ملاحظة: Gradle ينزّل platforms/build-tools/NDK تلقائيًا بعد قبول التراخيص.

# ---------- 3) الاعتماديات + prebuild ----------------------------------------
cd "$PROJECT_DIR"
log "تثبيت اعتماديات Node"
npm ci || npm install

log "توليد مجلد android"
npx expo prebuild -p android --clean

log "ضبط Gradle لجهاز بإمكانيات محدودة"
GP="$PROJECT_DIR/android/gradle.properties"
sed -i.bak 's/^org\.gradle\.jvmargs=.*/org.gradle.jvmargs=-Xmx1400m -XX:MaxMetaspaceSize=512m/' "$GP"
sed -i.bak 's/^org\.gradle\.parallel=.*/org.gradle.parallel=false/' "$GP"
sed -i.bak 's/^reactNativeArchitectures=.*/reactNativeArchitectures=arm64-v8a/' "$GP"
grep -q '^org.gradle.daemon=' "$GP" || echo 'org.gradle.daemon=false' >> "$GP"
grep -q '^kotlin.compiler.execution.strategy=' "$GP" || echo 'kotlin.compiler.execution.strategy=in-process' >> "$GP"
rm -f "$GP.bak"

# ---------- 4) البناء ---------------------------------------------------------
cd "$PROJECT_DIR/android"
if [ "$MODE" = "release" ]; then
  log "بناء release موقّع بمفتاح debug (للتجربة فقط)"
  ./gradlew assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a
  APK="$PROJECT_DIR/android/app/build/outputs/apk/release/app-release.apk"
else
  log "بناء debug"
  ./gradlew assembleDebug --no-daemon -PreactNativeArchitectures=arm64-v8a
  APK="$PROJECT_DIR/android/app/build/outputs/apk/debug/app-debug.apk"
fi

if [ -f "$APK" ]; then
  cp "$APK" "$PROJECT_DIR/ward-$MODE.apk"
  log "تم: $PROJECT_DIR/ward-$MODE.apk"
else
  echo "لم يُنتج ملف APK. راجع مخرجات Gradle فوق."; exit 1
fi
