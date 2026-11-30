package com.meridian.fieldtrack;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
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

/** Bridge for the web app (src/lib/native.ts): set up the phone and report what is still missing. */
@CapacitorPlugin(
        name = "Tracker",
        permissions = {
                @Permission(alias = "location", strings = {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}),
                @Permission(alias = "background", strings = {Manifest.permission.ACCESS_BACKGROUND_LOCATION}),
                @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
        }
)
public class TrackerPlugin extends Plugin {

    private Context ctx() {
        return getContext().getApplicationContext();
    }

    private String locationState() {
        return getPermissionState("location").toString();
    }

    private String backgroundState() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return locationState();
        return getPermissionState("background").toString();
    }

    private String notificationState() {
        if (Build.VERSION.SDK_INT < 33) {
            return NotificationManagerCompat.from(ctx()).areNotificationsEnabled() ? "granted" : "denied";
        }
        return getPermissionState("notifications").toString();
    }

    private boolean batteryUnrestricted() {
        PowerManager pm = (PowerManager) ctx().getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(ctx().getPackageName());
    }

    private JSObject status() {
        JSObject o = new JSObject();
        o.put("registered", Prefs.registered(ctx()));
        o.put("location", locationState());
        o.put("background", backgroundState());
        o.put("notifications", notificationState());
        o.put("exactAlarms", Schedule.canExact(ctx()));
        o.put("batteryUnrestricted", batteryUnrestricted());
        o.put("running", LocationService.isRunning());
        o.put("inWorkHours", Schedule.inWorkHours());
        String last = Prefs.get(ctx()).getString("lastResult", null);
        long sentAt = Prefs.get(ctx()).getLong("lastSentAt", 0L);
        o.put("lastResult", last == null ? JSObject.NULL : last);
        o.put("lastSentAt", sentAt == 0L ? JSObject.NULL : sentAt);
        return o;
    }

    private void kick() {
        Schedule.scheduleNext(ctx());
        LocationService.startIfDue(getContext());
    }

    @PluginMethod
    public void register(PluginCall call) {
        String token = call.getString("token");
        String url = call.getString("url");
        String anon = call.getString("anonKey");
        if (token == null || url == null || anon == null) {
            call.reject("Missing token, url or anonKey");
            return;
        }
        Prefs.save(ctx(), token, url, anon, call.getString("name", ""));
        kick();
        call.resolve(status());
    }

    @PluginMethod
    public void unregister(PluginCall call) {
        LocationService.stop(ctx());
        Schedule.cancel(ctx());
        String token = Prefs.clear(ctx());
        JSObject o = new JSObject();
        o.put("token", token == null ? JSObject.NULL : token);
        call.resolve(o);
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void requestLocation(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            kick();
            call.resolve(status());
            return;
        }
        requestPermissionForAlias("location", call, "afterPermission");
    }

    @PluginMethod
    public void requestBackground(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || getPermissionState("background") == PermissionState.GRANTED) {
            kick();
            call.resolve(status());
            return;
        }
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Allow location first.");
            return;
        }
        // Android 11+ opens the app's location page; the user picks "Allow all the time".
        requestPermissionForAlias("background", call, "afterBackground");
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33) {
            openAppSettingsPage();
            call.resolve(status());
            return;
        }
        requestPermissionForAlias("notifications", call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        kick();
        call.resolve(status());
    }

    @PermissionCallback
    private void afterBackground(PluginCall call) {
        if (getPermissionState("background") != PermissionState.GRANTED) {
            // Denied before: Android no longer shows the page, so open the app's settings instead.
            openAppSettingsPage();
        }
        kick();
        call.resolve(status());
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            startSettings(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + ctx().getPackageName())));
        }
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx().getPackageName()));
        if (!startSettings(i)) startSettings(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        call.resolve();
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        openAppSettingsPage();
        call.resolve();
    }

    private void openAppSettingsPage() {
        startSettings(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx().getPackageName())));
    }

    private boolean startSettings(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
