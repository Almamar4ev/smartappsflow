package com.tradelog.pro;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/**
 * Google permission for the automatic backup (js/drive-backup.js). The only scope is
 * drive.appdata: Edgeory's own hidden folder in the user's Drive, never their other files.
 * The access token goes to the app's memory only; Google Play services renews it.
 */
@CapacitorPlugin(name = "DriveAuth")
public class DriveAuthPlugin extends Plugin {
    private static final String SCOPE = "https://www.googleapis.com/auth/drive.appdata";
    private ActivityResultLauncher<IntentSenderRequest> consent;
    private PluginCall waiting;

    @Override
    public void load() {
        consent = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::onConsent);
    }

    /** Android's own account list. Resolves { email }, or { cancelled: true }. */
    @PluginMethod
    public void chooseAccount(PluginCall call) {
        String current = call.getString("current", "");
        Account selected = current.isEmpty() ? null : new Account(current, "com.google");
        Intent intent = AccountManager.newChooseAccountIntent(selected, null, new String[] { "com.google" }, null, null, null, null);
        try {
            startActivityForResult(call, intent, "onAccount");
        } catch (ActivityNotFoundException e) {
            call.reject("No Google account list");
        }
    }

    @ActivityCallback
    private void onAccount(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String email = result.getData() == null ? null : result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
        if (result.getResultCode() != Activity.RESULT_OK || email == null) call.resolve(new JSObject().put("cancelled", true));
        else call.resolve(new JSObject().put("email", email));
    }

    /** Resolves { token }, { needsConsent: true } when Google must ask and interactive is false, { refused: true } without the Drive permission, or { cancelled: true }. */
    @PluginMethod
    public void token(PluginCall call) {
        String email = call.getString("email", "");
        if (email.isEmpty()) {
            call.reject("No account");
            return;
        }
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(SCOPE)))
            .setAccount(new Account(email, "com.google"))
            .build();
        client().authorize(request)
            .addOnSuccessListener((result) -> {
                if (!result.hasResolution()) finish(call, result);
                else if (!interactive) call.resolve(new JSObject().put("needsConsent", true));
                else ask(call, result.getPendingIntent());
            })
            .addOnFailureListener((e) -> fail(call, e));
    }

    /** Drops a token Google no longer accepts, so the next one is new. */
    @PluginMethod
    public void clearToken(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) {
            call.resolve();
            return;
        }
        client().clearToken(ClearTokenRequest.builder().setToken(token).build()).addOnCompleteListener((task) -> call.resolve());
    }

    private AuthorizationClient client() {
        return Identity.getAuthorizationClient(getActivity());
    }

    private void ask(PluginCall call, PendingIntent intent) {
        if (intent == null) {
            call.reject("Google sign-in is not available");
            return;
        }
        if (waiting != null) waiting.resolve(new JSObject().put("cancelled", true));
        waiting = call;
        consent.launch(new IntentSenderRequest.Builder(intent.getIntentSender()).build());
    }

    private void onConsent(ActivityResult result) {
        PluginCall call = waiting;
        waiting = null;
        if (call == null) return;
        if (result.getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        try {
            finish(call, client().getAuthorizationResultFromIntent(result.getData()));
        } catch (ApiException e) {
            // Only closing Google's screen is a cancel; anything else is reported with its code.
            if (e.getStatusCode() == CommonStatusCodes.CANCELED) call.resolve(new JSObject().put("cancelled", true));
            else fail(call, e);
        }
    }

    private void finish(PluginCall call, AuthorizationResult result) {
        // Google's screen lets the user leave the Drive box unticked.
        if (result.getAccessToken() == null || !result.getGrantedScopes().contains(SCOPE)) call.resolve(new JSObject().put("refused", true));
        else call.resolve(new JSObject().put("token", result.getAccessToken()));
    }

    private void fail(PluginCall call, Exception e) {
        String code = e instanceof ApiException ? String.valueOf(((ApiException) e).getStatusCode()) : "";
        call.reject("Google sign-in failed", code);
    }
}
