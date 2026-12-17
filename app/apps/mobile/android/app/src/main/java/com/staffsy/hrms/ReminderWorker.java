package com.staffsy.hrms;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * Forgot-to-punch reminder. Scheduled by the app for (shift start + 30 min). When it fires it does one quick
 * best-effort check that the employee still has no punch today (so a punch made on another device suppresses it);
 * if the check can't run (offline), the reminder is shown anyway. AOSP + WorkManager only.
 */
public class ReminderWorker extends Worker {

    static final String WORK_NAME = "staffsy_punch_reminder";
    private static final int NOTIFICATION_ID = 0x5157_0003;

    public ReminderWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        try {
            Context ctx = getApplicationContext();
            if (alreadyPunched(ctx)) return Result.success();
            StaffsyNotifications.post(ctx, NOTIFICATION_ID, getInputData().getString("title"), getInputData().getString("body"));
        } catch (Throwable ignored) {
            // never crash a background job
        }
        return Result.success();
    }

    private boolean alreadyPunched(Context ctx) {
        HttpURLConnection conn = null;
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(SyncWorker.PREFS, Context.MODE_PRIVATE);
            String baseUrl = prefs.getString(SyncWorker.KEY_BASE_URL, "");
            String token = SecureStore.get(ctx, SyncWorker.SECURE_TOKEN);
            if (baseUrl == null || baseUrl.isEmpty() || token == null || token.isEmpty()) return true; // signed out: no reminder
            while (baseUrl.endsWith("/")) baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
            conn = (HttpURLConnection) new URL(baseUrl + "/api/v1/attendance/punch/state").openConnection();
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(10_000);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            if (conn.getResponseCode() != 200) return false;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null && sb.length() < 200_000) sb.append(line);
            }
            JSONObject data = new JSONObject(sb.toString()).optJSONObject("data");
            return data != null && !data.isNull("firstIn");
        } catch (Exception e) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
