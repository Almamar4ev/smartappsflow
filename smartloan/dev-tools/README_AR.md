# أدوات نسخة التجربة على الهاتف (emiGo تجربة)

بناء نسخة جانبية من التطبيق باسم الحزمة `com.smartapps.smartloanadvisor.dev` واسم «emiGo تجربة»، وتثبيتها على هاتف المالك بجانب تطبيق المتجر. **لا تلمس تطبيق المتجر الأصلي أبدا.**

## المتطلبات (على جهاز المالك)

- Android Studio (يستعمل `jbr` فيه، JDK 21. JDK 25 في النظام أحدث من اللازم).
- Android SDK في `%LOCALAPPDATA%\Android\Sdk` وفيه `platforms;android-36`.
- Python مع Pillow، وNode.js.

## الخطوات

1. **أول مرة فقط: بناء المشروع من خطوات CI.**
   ```bash
   python mkbuild.py ../../.github/workflows/build-smartloan.yml build.sh   # يحول خطوات CI إلى سكربت محلي
   BUILD_DIR=/c/temp/apk SRC=/c/Users/DELL/Documents/GitHub/<worktree> bash run_build.sh
   ```
   - يضيف `applicationIdSuffix ".dev"` و`versionNameSuffix "-test"` واسم «emiGo تجربة».
   - ImageMagick غير موجود على الجهاز، فيستبدل `mkbuild.py` أمر `convert` ببايثون Pillow.
2. **بعد كل تعديل:** انسخ `index.html` الجديد إلى `$BUILD_DIR/android/app/src/main/assets/public/index.html` و`$BUILD_DIR/www/index.html`، ثم:
   ```bash
   cd $BUILD_DIR/android && JAVA_HOME="C:/Program Files/Android/Android Studio/jbr" bash ./gradlew assembleDebug --no-daemon -q
   ```
3. **التثبيت:**
   ```bash
   APK=$BUILD_DIR/android/app/build/outputs/apk/debug/app-debug.apk OUT=/c/temp/phone bash phone_install.sh
   ```
   - يأخذ أولا نسخة احتياطية من `app_webview` لنسخة التجربة عبر `run-as`.
   - يتوقف إذا فشلت النسخة، أو كانت أصغر من 10KB، أو لا تفتح، أو ليس فيها `Local Storage`.
   - ثم `adb install -r` لنسخة `.dev` فقط، وهذا يحفظ البيانات. إذا اختلف التوقيع يفشل التثبيت ولا تلمس البيانات.
   - يسجل ملفات التخزين قبل وبعد للمقارنة. تدوير ملف `LOG` النصي في LevelDB عند فتح التطبيق طبيعي.
4. **التشغيل:** `adb shell monkey -p com.smartapps.smartloanadvisor.dev -c android.intent.category.LAUNCHER 1`. إذا كان الهاتف مقفلا لا يظهر التطبيق حتى يفتحه المالك.

## ملاحظات من التجربة

- على Windows استعمل `tar --force-local`، وإلا قرأ `C:` كاسم جهاز بعيد.
- اكتب المسار الذي فيه مسافة (`Local Storage`) داخل نص واحد لـ `adb shell`.
- في `local.properties` اكتب `sdk.dir` بشرطات أمامية: `C:/Users/DELL/AppData/Local/Android/Sdk`.
- آخر نسخة احتياطية لبيانات «emiGo تجربة»: `Downloads/emiGo-dev-backups/`.
