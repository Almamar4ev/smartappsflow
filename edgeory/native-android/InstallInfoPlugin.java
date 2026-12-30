package com.tradelog.pro;

import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Tells the app when it was first installed on this phone (recordFirstInstall in js/app.js). */
@CapacitorPlugin(name = "InstallInfo")
public class InstallInfoPlugin extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        try {
            JSObject out = new JSObject();
            out.put("firstInstallTime", getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).firstInstallTime);
            call.resolve(out);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Package not found");
        }
    }
}
