package com.meridian.fieldtrack;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationCompat;

/** A tap-to-fix notice for when Android would not let location sharing start by itself. */
final class Notifier {
    private static final int NEEDS_APP_ID = 4102;

    private Notifier() {}

    static void needsApp(Context ctx) {
        LocationService.createChannel(ctx);
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.notify(NEEDS_APP_ID, new NotificationCompat.Builder(ctx, LocationService.CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_location)
                .setContentTitle("Location sharing could not start")
                .setContentText("Tap to open Meridian FieldTrack and finish the setup.")
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build());
    }

    static void clearNeedsApp(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(NEEDS_APP_ID);
    }
}
