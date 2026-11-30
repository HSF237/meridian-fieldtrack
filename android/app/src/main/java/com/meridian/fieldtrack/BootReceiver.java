package com.meridian.fieldtrack;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart, an app update or a clock change: set the alarms again and resume if it is work time. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        Schedule.scheduleNext(ctx);
        LocationService.startIfDue(ctx);
    }
}
