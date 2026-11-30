package com.meridian.fieldtrack;

import android.content.Context;
import android.content.SharedPreferences;

/** What the background service needs to report without the web app: the device key and the server. */
final class Prefs {
    private static final String FILE = "fieldtrack_tracker";

    private Prefs() {}

    static SharedPreferences get(Context c) {
        return c.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    static boolean registered(Context c) {
        SharedPreferences p = get(c);
        return p.getString("token", null) != null && p.getString("url", null) != null && p.getString("anon", null) != null;
    }

    static void save(Context c, String token, String url, String anon, String name) {
        get(c).edit().putString("token", token).putString("url", url).putString("anon", anon).putString("name", name).apply();
    }

    static String clear(Context c) {
        String token = get(c).getString("token", null);
        get(c).edit().clear().apply();
        return token;
    }

    static void result(Context c, String result) {
        SharedPreferences.Editor e = get(c).edit().putString("lastResult", result);
        if ("ok".equals(result) || "outside".equals(result)) e.putLong("lastSentAt", System.currentTimeMillis());
        e.apply();
    }
}
