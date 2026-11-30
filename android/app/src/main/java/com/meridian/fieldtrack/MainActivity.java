package com.meridian.fieldtrack;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TrackerPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onResume() {
        super.onResume();
        // Opening the app always (re)starts sharing during work hours, even if Android blocked it earlier.
        Schedule.scheduleNext(this);
        LocationService.startIfDue(this);
    }
}
