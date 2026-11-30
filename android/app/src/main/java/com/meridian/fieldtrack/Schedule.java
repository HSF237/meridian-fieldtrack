package com.meridian.fieldtrack;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Calendar;
import java.util.TimeZone;

/** Work hours: Monday–Saturday, 9:00 to 18:00 India time. Same rule as in_work_hours() in the database. */
final class Schedule {
    static final TimeZone IST = TimeZone.getTimeZone("Asia/Kolkata");
    static final int START_HOUR = 9;
    static final int END_HOUR = 18;
    static final String ACTION_START = "com.meridian.fieldtrack.START";
    static final String ACTION_STOP = "com.meridian.fieldtrack.STOP";

    private Schedule() {}

    static boolean isWorkDay(Calendar c) {
        return c.get(Calendar.DAY_OF_WEEK) != Calendar.SUNDAY;
    }

    static boolean inWorkHours() {
        Calendar c = Calendar.getInstance(IST);
        int h = c.get(Calendar.HOUR_OF_DAY);
        return isWorkDay(c) && h >= START_HOUR && h < END_HOUR;
    }

    /** Next moment at hour:00 IST on a work day, strictly after now. */
    static long next(int hour) {
        Calendar c = Calendar.getInstance(IST);
        long now = c.getTimeInMillis();
        c.set(Calendar.HOUR_OF_DAY, hour);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        while (c.getTimeInMillis() <= now || !isWorkDay(c)) c.add(Calendar.DAY_OF_MONTH, 1);
        return c.getTimeInMillis();
    }

    private static PendingIntent pending(Context ctx, String action, int code) {
        Intent i = new Intent(ctx, AlarmReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canExact(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
    }

    private static void set(Context ctx, long at, PendingIntent pi) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (canExact(ctx)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    /** Sets the next 9 am start and 6 pm stop. Called after every alarm, on boot and when the app opens. */
    static void scheduleNext(Context ctx) {
        if (!Prefs.registered(ctx)) {
            cancel(ctx);
            return;
        }
        set(ctx, next(START_HOUR), pending(ctx, ACTION_START, 1));
        set(ctx, next(END_HOUR), pending(ctx, ACTION_STOP, 2));
    }

    static void cancel(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        am.cancel(pending(ctx, ACTION_START, 1));
        am.cancel(pending(ctx, ACTION_STOP, 2));
    }
}
