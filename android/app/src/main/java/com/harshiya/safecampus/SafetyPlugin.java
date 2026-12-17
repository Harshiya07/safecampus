package com.harshiya.safecampus;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** JS ↔ native bridge: `Safety.start/stop/status` from src/lib/native.ts. */
@CapacitorPlugin(
    name = "Safety",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class SafetyPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        String apiBase = call.getString("apiBase");
        String token = call.getString("token");
        String deviceId = call.getString("deviceId");
        if (apiBase == null || token == null || deviceId == null) {
            call.reject("apiBase, token and deviceId are required");
            return;
        }
        Api.prefs(getContext())
            .edit()
            .putString("apiBase", apiBase)
            .putString("token", token)
            .putString("deviceId", deviceId)
            .putBoolean("enabled", true)
            .apply();

        boolean needNotif = Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED;
        boolean needLoc = getPermissionState("location") != PermissionState.GRANTED;
        if (needNotif || needLoc) {
            requestPermissionForAliases(new String[] { "notifications", "location" }, call, "afterPermissions");
        } else {
            startService(call);
        }
    }

    @PermissionCallback
    private void afterPermissions(PluginCall call) {
        startService(call);
    }

    private void startService(PluginCall call) {
        try {
            SafetyService.start(getContext());
        } catch (Exception e) {
            call.reject("Could not start protection: " + e.getMessage());
            return;
        }
        call.resolve(status());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Api.prefs(getContext()).edit().clear().apply();
        getContext().stopService(new Intent(getContext(), SafetyService.class));
        NotificationManagerCompat.from(getContext()).cancelAll();
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        Intent i = Build.VERSION.SDK_INT >= 34
            ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName()))
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        getActivity().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        getActivity()
            .startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    private JSObject status() {
        Context c = getContext();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        JSObject o = new JSObject();
        o.put("running", Api.prefs(c).getBoolean("enabled", false));
        o.put("location", Api.hasLocationPermission(c));
        o.put("notifications", NotificationManagerCompat.from(c).areNotificationsEnabled());
        o.put("fullScreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
        return o;
    }
}
