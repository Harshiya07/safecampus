package com.harshiya.safecampus;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import androidx.core.util.Consumer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/** Small HTTP + location helpers shared by the service, the alarm screen and notification actions. */
final class Api {

    static final String PREFS = "safety";

    static class HttpException extends IOException {
        final int status;

        HttpException(int status, String body) {
            super("HTTP " + status + ": " + body);
            this.status = status;
        }
    }

    private Api() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String deviceId(Context c) {
        return prefs(c).getString("deviceId", "");
    }

    /** Blocking call: never run on the main thread. Returns null for an empty / "null" body. */
    static JSONObject request(Context c, String method, String path, JSONObject body) throws IOException, JSONException {
        SharedPreferences p = prefs(c);
        HttpURLConnection conn = (HttpURLConnection) new URL(p.getString("apiBase", "") + path).openConnection();
        try {
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(10_000);
            conn.setRequestMethod(method);
            conn.setRequestProperty("Authorization", "Bearer " + p.getString("token", ""));
            if (body != null) {
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json");
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
            int code = conn.getResponseCode();
            InputStream is = code < 400 ? conn.getInputStream() : conn.getErrorStream();
            String text = is == null ? "" : read(is);
            if (code >= 400) throw new HttpException(code, text);
            text = text.trim();
            return text.isEmpty() || text.equals("null") ? null : new JSONObject(text);
        } finally {
            conn.disconnect();
        }
    }

    static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }

    /** Check in for an alert from outside the WebView (alarm screen / notification button). */
    static void checkIn(Context c, int alertId, String status, String note) throws IOException, JSONException {
        SharedPreferences p = prefs(c);
        JSONObject b = new JSONObject();
        b.put("deviceId", deviceId(c));
        if (alertId > 0) b.put("alertId", alertId);
        b.put("status", status);
        b.put("note", note);
        if (p.contains("lat")) {
            b.put("lat", (double) p.getFloat("lat", 0));
            b.put("lng", (double) p.getFloat("lng", 0));
            b.put("accuracy", (double) p.getFloat("acc", 0));
        }
        request(c, "POST", "/api/checkins", b);
    }

    static boolean hasLocationPermission(Context c) {
        return ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    /** Best current fix (GPS, else network), falling back to the last known one. Callback runs on the main thread. */
    @SuppressLint("MissingPermission")
    static void currentLocation(Context c, Consumer<Location> cb) {
        if (!hasLocationPermission(c)) {
            cb.accept(null);
            return;
        }
        LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        String provider = lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
            ? LocationManager.GPS_PROVIDER
            : lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null;
        if (provider == null) {
            cb.accept(lastKnown(lm));
            return;
        }
        LocationManagerCompat.getCurrentLocation(
            lm,
            provider,
            new CancellationSignal(),
            ContextCompat.getMainExecutor(c),
            loc -> {
                Location l = loc != null ? loc : lastKnown(lm);
                if (l != null) {
                    prefs(c)
                        .edit()
                        .putFloat("lat", (float) l.getLatitude())
                        .putFloat("lng", (float) l.getLongitude())
                        .putFloat("acc", l.getAccuracy())
                        .apply();
                }
                cb.accept(l);
            }
        );
    }

    @SuppressLint("MissingPermission")
    private static Location lastKnown(LocationManager lm) {
        Location best = null;
        for (String p : lm.getProviders(true)) {
            Location l = lm.getLastKnownLocation(p);
            if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
        }
        return best;
    }

    private static String read(InputStream is) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = is.read(buf)) > 0) out.write(buf, 0, n);
        return out.toString("UTF-8");
    }
}
