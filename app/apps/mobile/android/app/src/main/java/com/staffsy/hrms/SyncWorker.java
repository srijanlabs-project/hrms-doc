package com.staffsy.hrms;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkManager;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Periodic background poll: GET {baseUrl}/api/v1/mobile/sync?since=... and raise local notifications.
 * Pure AOSP + AndroidX (WorkManager) — no FCM / Play Services.
 */
public class SyncWorker extends Worker {

    static final String PREFS = "staffsy_sync";
    static final String KEY_BASE_URL = "baseUrl";
    /** Name of the token inside {@link SecureStore}; never written to plain SharedPreferences. */
    static final String SECURE_TOKEN = "sync.token";
    static final String KEY_SINCE = "since";
    static final String WORK_NAME = "staffsy_background_sync";

    private static final int TIMEOUT_MS = 15_000;
    private static final int MAX_BODY_BYTES = 1_000_000;
    private static final int SIGN_IN_AGAIN_NOTIFICATION_ID = 0x5157_0001;
    private static final int SUMMARY_NOTIFICATION_ID = 0x5157_0002;

    public SyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            return sync();
        } catch (Throwable t) {
            // Never crash the process from a background job; WorkManager applies backoff on retry.
            return Result.retry();
        }
    }

    private Result sync() throws Exception {
        Context ctx = getApplicationContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String baseUrl = prefs.getString(KEY_BASE_URL, "");
        String token = SecureStore.get(ctx, SECURE_TOKEN);
        prefs.edit().remove("token").apply(); // legacy plaintext copy, if an older build left one
        String since = prefs.getString(KEY_SINCE, "");
        if (baseUrl == null || baseUrl.trim().isEmpty() || token == null || token.isEmpty()) {
            return Result.success(); // not configured (e.g. signed out): nothing to do
        }
        while (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length() - 1);

        String url = baseUrl + "/api/v1/mobile/sync";
        if (since != null && !since.isEmpty()) {
            url += "?since=" + URLEncoder.encode(since, StandardCharsets.UTF_8.name());
        }

        int status;
        String body = "";
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(TIMEOUT_MS);
            conn.setReadTimeout(TIMEOUT_MS);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            status = conn.getResponseCode();
            if (status >= 200 && status < 300) {
                body = readAll(conn.getInputStream());
            }
        } catch (IOException e) {
            return Result.retry(); // offline / timeout / DNS
        } finally {
            if (conn != null) conn.disconnect();
        }

        if (status == 401) {
            StaffsyNotifications.post(ctx, SIGN_IN_AGAIN_NOTIFICATION_ID, "Staffsy", "Please sign in again");
            WorkManager.getInstance(ctx).cancelUniqueWork(WORK_NAME);
            SecureStore.remove(ctx, SECURE_TOKEN);
            return Result.success();
        }
        if (status >= 500 || status == 429 || status == 408) return Result.retry();
        if (status < 200 || status >= 300) return Result.success(); // other 4xx: retrying won't help; try next period

        JSONObject root = new JSONObject(body);
        JSONObject data = root.optJSONObject("data");
        if (data == null) data = root;

        JSONArray items = data.optJSONArray("notifications");
        int count = items == null ? 0 : items.length();
        if (count > 3) {
            List<String> lines = new ArrayList<>();
            for (int i = 0; i < count && lines.size() < 5; i++) {
                JSONObject n = items.optJSONObject(i);
                if (n != null) lines.add(n.optString("title", "Update"));
            }
            StaffsyNotifications.post(ctx, SUMMARY_NOTIFICATION_ID, count + " new notifications", "Open Staffsy to view them", lines);
        } else {
            for (int i = 0; i < count; i++) {
                JSONObject n = items.optJSONObject(i);
                if (n == null) continue;
                String title = n.optString("title", "Staffsy");
                String text = n.optString("body", "");
                String key = n.optString("id", "") + "|" + n.optString("createdAt", "") + "|" + title;
                StaffsyNotifications.post(ctx, key.hashCode() & 0x7fffffff, title, text);
            }
        }

        String serverTime = data.optString("serverTime", "");
        if (!serverTime.isEmpty()) {
            prefs.edit().putString(KEY_SINCE, serverTime).apply();
        }
        return Result.success();
    }

    private static String readAll(InputStream in) throws IOException {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            char[] buf = new char[4096];
            int n;
            while ((n = r.read(buf)) != -1) {
                sb.append(buf, 0, n);
                if (sb.length() > MAX_BODY_BYTES) throw new IOException("Response too large");
            }
            return sb.toString();
        }
    }
}
