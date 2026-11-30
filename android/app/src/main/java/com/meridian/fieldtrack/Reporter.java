package com.meridian.fieldtrack;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Sends one location to the device_report() database function. Runs on a background thread. */
final class Reporter {
    private Reporter() {}

    /** Returns ok | outside | off_hours | unknown_device, or "error" when the network failed. */
    static String report(Context ctx, Double lat, Double lng, Double accuracy) {
        SharedPreferences p = Prefs.get(ctx);
        String url = p.getString("url", null);
        String anon = p.getString("anon", null);
        String token = p.getString("token", null);
        if (url == null || anon == null || token == null) return "unknown_device";
        HttpURLConnection con = null;
        try {
            JSONObject body = new JSONObject();
            body.put("p_token", token);
            body.put("p_lat", lat == null ? JSONObject.NULL : lat);
            body.put("p_lng", lng == null ? JSONObject.NULL : lng);
            body.put("p_accuracy", accuracy == null ? JSONObject.NULL : Math.round(accuracy));
            con = (HttpURLConnection) new URL(url.replaceAll("/+$", "") + "/rest/v1/rpc/device_report").openConnection();
            con.setRequestMethod("POST");
            con.setConnectTimeout(15000);
            con.setReadTimeout(15000);
            con.setDoOutput(true);
            con.setRequestProperty("Content-Type", "application/json");
            con.setRequestProperty("apikey", anon);
            con.setRequestProperty("Authorization", "Bearer " + anon);
            try (OutputStream out = con.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            int code = con.getResponseCode();
            if (code < 200 || code >= 300) return "error";
            try (InputStream in = con.getInputStream(); ByteArrayOutputStream buf = new ByteArrayOutputStream()) {
                byte[] b = new byte[1024];
                int n;
                while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                // The function returns a JSON string, e.g. "ok".
                return buf.toString("UTF-8").trim().replace("\"", "");
            }
        } catch (Exception e) {
            return "error";
        } finally {
            if (con != null) con.disconnect();
        }
    }
}
