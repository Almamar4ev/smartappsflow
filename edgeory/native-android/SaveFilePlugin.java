package com.tradelog.pro;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * "Save to phone": Android's own save window, where the user picks the folder
 * (saveToPhone in js/app.js). The share sheet does not list the file manager.
 * The app first writes the file to its cache; this copies it to the chosen place.
 * Needs no storage permission.
 */
@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        File src = source(call);
        if (src == null || !src.isFile()) {
            call.reject("File not found");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mime", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, src.getName());
        try {
            startActivityForResult(call, intent, "onPicked");
        } catch (ActivityNotFoundException e) {
            call.reject("No file manager");
        }
    }

    @ActivityCallback
    private void onPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        // A backup with photos can be large: copy it away from the main thread.
        new Thread(() -> copy(call, target)).start();
    }

    private void copy(PluginCall call, Uri target) {
        ContentResolver resolver = getContext().getContentResolver();
        try {
            File src = source(call);
            if (src == null) throw new IOException("File not found");
            long copied = 0;
            try (InputStream in = new FileInputStream(src); OutputStream out = resolver.openOutputStream(target, "wt")) {
                if (out == null) throw new IOException("Cannot write there");
                byte[] buffer = new byte[65536];
                int n;
                while ((n = in.read(buffer)) > 0) {
                    out.write(buffer, 0, n);
                    copied += n;
                }
                out.flush();
            }
            if (copied == 0 || copied != src.length()) throw new IOException("Incomplete copy");
            call.resolve(new JSObject().put("saved", true));
        } catch (Exception e) {
            // Never leave an empty or partial file that looks like a backup.
            try {
                DocumentsContract.deleteDocument(resolver, target);
            } catch (Exception ignored) {}
            call.reject("Save failed: " + e.getMessage());
        }
    }

    /** Only a plain file name inside this app's cache folder. */
    private File source(PluginCall call) {
        String name = call.getString("name", "");
        if (name.isEmpty() || !name.equals(new File(name).getName()) || name.equals("..") || name.equals(".")) return null;
        return new File(getContext().getCacheDir(), name);
    }
}
