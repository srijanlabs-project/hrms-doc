package com.staffsy.hrms;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.List;

/** Local-notification helpers shared by {@link StaffsyNativePlugin} and {@link SyncWorker}. AOSP/AndroidX only. */
final class StaffsyNotifications {

    static final String CHANNEL_ID = "staffsy_updates";

    private StaffsyNotifications() {}

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Staffsy updates", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Approvals, leave, attendance and other HR updates");
        nm.createNotificationChannel(ch);
    }

    private static PendingIntent openAppIntent(Context ctx, int requestCode) {
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, requestCode, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Posts a notification; silently does nothing when the user has notifications disabled / not granted. */
    @SuppressLint("MissingPermission")
    static void post(Context ctx, int id, String title, String body) {
        post(ctx, id, title, body, null);
    }

    /** @param inboxLines when non-null, rendered as an InboxStyle summary. */
    @SuppressLint("MissingPermission")
    static void post(Context ctx, int id, String title, String body, List<String> inboxLines) {
        try {
            if (Build.VERSION.SDK_INT >= 33
                && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return;
            }
            ensureChannel(ctx);
            NotificationManagerCompat mgr = NotificationManagerCompat.from(ctx);
            if (!mgr.areNotificationsEnabled()) return;

            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_notify)
                .setColor(0xFF6B8F3A)
                .setContentTitle(title == null ? "Staffsy" : title)
                .setContentText(body == null ? "" : body)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(openAppIntent(ctx, id));
            if (inboxLines != null && !inboxLines.isEmpty()) {
                NotificationCompat.InboxStyle style = new NotificationCompat.InboxStyle();
                for (String line : inboxLines) style.addLine(line);
                style.setBigContentTitle(title);
                b.setStyle(style);
            } else if (body != null && body.length() > 40) {
                b.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
            }
            mgr.notify(id, b.build());
        } catch (Throwable ignored) {
            // A failed notification must never take down the app or the background worker.
        }
    }
}
