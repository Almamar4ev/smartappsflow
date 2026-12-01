#!/usr/bin/env bash
# Local side-by-side test build of emiGo: package com.smartapps.smartloanadvisor.dev, name "emiGo تجربة".
# Never touches the store package. Each step is checked; any failure stops the script.
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="${SRC:?set SRC to the repo or worktree root}"
B="${BUILD_DIR:?set BUILD_DIR to an empty build folder}"
rm -rf "$B" || exit 1
mkdir -p "$B" || exit 1
cp -r "$SRC/smartloan" "$B/smartloan" || exit 1
rm -rf "$B/smartloan/node_modules"
cd "$B" || exit 1
bash "$HERE/build.sh" || { echo "BUILD STEPS FAILED"; exit 1; }
G=android/app/build.gradle
# .dev package and its own name, so it installs beside the store app
grep -q 'applicationIdSuffix' $G || sed -i '/buildTypes {/a\        debug {\n            applicationIdSuffix ".dev"\n            versionNameSuffix "-test"\n        }' $G || exit 1
grep -n 'applicationIdSuffix\|versionName\|versionCode' $G
python -I - <<'PY' || exit 1
import re
p='android/app/src/main/res/values/strings.xml'
s=open(p,encoding='utf-8').read()
s=re.sub(r'(<string name="app_name">)[^<]*(</string>)', '\\1emiGo \u062a\u062c\u0631\u0628\u0629\\2', s)
s=re.sub(r'(<string name="title_activity_main">)[^<]*(</string>)', '\\1emiGo \u062a\u062c\u0631\u0628\u0629\\2', s)
open(p,'w',encoding='utf-8').write(s)
print(s)
PY
export JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"
export PATH="$JAVA_HOME/bin:$PATH"
cd android || exit 1
echo "sdk.dir=$(cygpath -m "$LOCALAPPDATA" 2>/dev/null || echo "$LOCALAPPDATA")/Android/Sdk" > local.properties
bash ./gradlew assembleDebug --no-daemon -q || { echo "GRADLE FAILED"; exit 1; }
ls -la app/build/outputs/apk/debug/
echo BUILD_OK
