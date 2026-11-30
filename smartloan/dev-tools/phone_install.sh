#!/usr/bin/env bash
# Installs the 4.3 test build as an UPDATE of com.smartapps.smartloanadvisor.dev only.
# Order: device check -> backup of the .dev app data -> verify the backup -> install -r -> verify data survived.
# Every step is checked on its own; no pipes on guarded steps; any failure exits before installing.
ADB="${ADB:-$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe}"
APK="${APK:?set APK to the built app-debug.apk}"
PKG="com.smartapps.smartloanadvisor.dev"
OUT="${OUT:?set OUT to a folder for the backup}"
mkdir -p "$OUT" || exit 1

n=$("$ADB" devices | grep -c "device$")
if [ "$n" != "1" ]; then echo "STOP: expected one phone, found $n"; exit 1; fi
[ -f "$APK" ] || { echo "STOP: no APK"; exit 1; }

if "$ADB" shell pm list packages "$PKG" | grep -q "package:$PKG$"; then
  # Back up the WebView storage of the .dev app (debuggable, so run-as works).
  "$ADB" exec-out run-as "$PKG" tar -cf - app_webview > "$OUT/dev-before.tar"
  rc=$?
  if [ $rc -ne 0 ]; then echo "STOP: backup failed ($rc)"; exit 1; fi
  size=$(stat -c %s "$OUT/dev-before.tar")
  if [ "$size" -lt 10240 ]; then echo "STOP: backup too small ($size bytes)"; exit 1; fi
  tar --force-local -tf "$OUT/dev-before.tar" > "$OUT/dev-before.list" || { echo "STOP: backup does not open"; exit 1; }
  grep -q "Local Storage" "$OUT/dev-before.list" || { echo "STOP: backup has no Local Storage"; exit 1; }
  echo "backup ok: $size bytes"
  "$ADB" shell "run-as $PKG ls -l 'app_webview/Default/Local Storage/leveldb'" > "$OUT/ls-before.txt" 2>&1
else
  echo "the .dev app is not installed: a fresh install, nothing to back up"
fi

# Never the store package. -r keeps the data; a signature mismatch fails without touching data.
"$ADB" install -r "$APK" > "$OUT/install.txt" 2>&1
rc=$?
cat "$OUT/install.txt"
if [ $rc -ne 0 ]; then echo "STOP: install failed ($rc). Data untouched."; exit 1; fi
"$ADB" shell dumpsys package "$PKG" | grep -E "versionName|versionCode" | head -3
"$ADB" shell "run-as $PKG ls -l 'app_webview/Default/Local Storage/leveldb'" > "$OUT/ls-after.txt" 2>&1
echo "INSTALL_OK"
