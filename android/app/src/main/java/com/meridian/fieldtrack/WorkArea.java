package com.meridian.fieldtrack;

import android.content.Context;

import org.json.JSONArray;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Kannur + Kasaragod (assets/work_area.json, same shape as the work_area table: rings of [lat, lng];
 * the first ring is the outer edge, the rest are holes). Outside it, no coordinates leave the phone.
 */
final class WorkArea {
    private static double[][][] rings;

    private WorkArea() {}

    private static synchronized double[][][] load(Context ctx) {
        if (rings != null) return rings;
        try (InputStream in = ctx.getAssets().open("work_area.json"); ByteArrayOutputStream all8 = new ByteArrayOutputStream()) {
            // Read to the end: available() is only an estimate and can cut the file short.
            byte[] chunk = new byte[4096];
            int n;
            while ((n = in.read(chunk)) > 0) all8.write(chunk, 0, n);
            JSONArray all = new JSONArray(new String(all8.toByteArray(), StandardCharsets.UTF_8));
            double[][][] out = new double[all.length()][][];
            for (int r = 0; r < all.length(); r++) {
                JSONArray ring = all.getJSONArray(r);
                out[r] = new double[ring.length()][2];
                for (int i = 0; i < ring.length(); i++) {
                    out[r][i][0] = ring.getJSONArray(i).getDouble(0);
                    out[r][i][1] = ring.getJSONArray(i).getDouble(1);
                }
            }
            rings = out;
        } catch (Exception e) {
            rings = new double[0][][];
        }
        return rings;
    }

    private static boolean inRing(double lat, double lng, double[][] ring) {
        boolean inside = false;
        for (int i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            double yi = ring[i][0], xi = ring[i][1], yj = ring[j][0], xj = ring[j][1];
            if ((yi > lat) != (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
    }

    static boolean contains(Context ctx, double lat, double lng) {
        double[][][] r = load(ctx);
        if (r.length == 0) return true; // no area file: the server still checks
        if (!inRing(lat, lng, r[0])) return false;
        for (int k = 1; k < r.length; k++) if (inRing(lat, lng, r[k])) return false;
        return true;
    }
}
