package com.meridian.fieldtrack;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 9 am: start sharing. 6 pm: stop. Then set the next alarms. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (Schedule.ACTION_STOP.equals(action)) {
            LocationService.stop(ctx);
        } else if (Schedule.ACTION_START.equals(action)) {
            LocationService.startIfDue(ctx);
        }
        Schedule.scheduleNext(ctx);
    }
}
