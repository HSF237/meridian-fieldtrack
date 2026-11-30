package com.meridian.fieldtrack;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Shares this phone's location about once a minute, 9 am–6 pm Mon–Sat, even when the app is closed
 * or the screen is locked. Android requires the visible notification while it runs.
 * Outside Kannur + Kasaragod it sends no coordinates, only "outside".
 */
public class LocationService extends Service {
    static final String CHANNEL = "location_sharing";
    static final int NOTIFICATION_ID = 4101;
    static final long INTERVAL_MS = 60_000L;
    /** Rougher fixes (Wi-Fi / mobile tower) cannot tell inside from outside, so they are not sent. */
    static final float MAX_ACCURACY_M = 500f;

    private static volatile boolean running = false;

    private FusedLocationProviderClient fused;
    private LocationCallback callback;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Location last;
    private long lastSent = 0;

    static boolean isRunning() {
        return running;
    }

    /** Starts the service if this phone is set up and it is work time. Safe to call any time. */
    static void startIfDue(Context ctx) {
        if (!Prefs.registered(ctx) || !Schedule.inWorkHours() || !hasLocation(ctx)) return;
        try {
            ContextCompat.startForegroundService(ctx, new Intent(ctx, LocationService.class));
        } catch (Exception e) {
            // Android blocked a start from the background (usually "Allow all the time" is off).
            Notifier.needsApp(ctx);
        }
    }

    static void stop(Context ctx) {
        ctx.stopService(new Intent(ctx, LocationService.class));
    }

    static boolean hasLocation(Context ctx) {
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel(this);
        fused = LocationServices.getFusedLocationProviderClient(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = build("Starting location sharing…");
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
        } catch (Exception e) {
            Notifier.needsApp(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!Prefs.registered(this) || !Schedule.inWorkHours() || !hasLocation(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        running = true;
        Notifier.clearNeedsApp(this);
        requestUpdates();
        handler.removeCallbacks(tick);
        handler.postDelayed(tick, INTERVAL_MS);
        return START_STICKY;
    }

    private void requestUpdates() {
        if (callback != null) return;
        LocationRequest req = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, INTERVAL_MS)
                .setMinUpdateIntervalMillis(30_000L)
                .setMaxUpdateDelayMillis(INTERVAL_MS * 2)
                .build();
        callback = new LocationCallback() {
            @Override
            public void onLocationResult(@NonNull LocationResult result) {
                Location l = result.getLastLocation();
                if (l != null) {
                    last = l;
                    if (System.currentTimeMillis() - lastSent >= INTERVAL_MS - 5_000L) send(l);
                }
            }
        };
        try {
            fused.requestLocationUpdates(req, callback, Looper.getMainLooper());
        } catch (SecurityException e) {
            stopSelf();
        }
    }

    /** Heartbeat: re-send the latest fix if Android did not deliver a new one, and stop at 6 pm. */
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!Schedule.inWorkHours() || !Prefs.registered(LocationService.this)) {
                stopSelf();
                return;
            }
            if (System.currentTimeMillis() - lastSent >= INTERVAL_MS) {
                if (last != null) send(last);
                else {
                    try {
                        fused.getLastLocation().addOnSuccessListener(l -> {
                            if (l != null) {
                                last = l;
                                send(l);
                            }
                        });
                    } catch (SecurityException ignored) {
                        // permission removed; the next start will notice
                    }
                }
            }
            handler.postDelayed(this, INTERVAL_MS);
        }
    };

    private void send(Location l) {
        lastSent = System.currentTimeMillis();
        if (l.hasAccuracy() && l.getAccuracy() > MAX_ACCURACY_M) {
            update("Waiting for a GPS fix…");
            return;
        }
        final boolean inside = WorkArea.contains(this, l.getLatitude(), l.getLongitude());
        final Double lat = inside ? l.getLatitude() : null;
        final Double lng = inside ? l.getLongitude() : null;
        final Double acc = inside && l.hasAccuracy() ? (double) l.getAccuracy() : null;
        io.execute(() -> {
            String res = Reporter.report(this, lat, lng, acc);
            Prefs.result(this, res);
            String time = new SimpleDateFormat("h:mm a", Locale.ENGLISH).format(new Date());
            switch (res) {
                case "ok":
                    update("Sharing your location · sent " + time);
                    break;
                case "outside":
                    update("Outside Kannur & Kasaragod · location paused");
                    break;
                case "inaccurate":
                    update("Waiting for a GPS fix…");
                    break;
                case "off_hours":
                    handler.post(this::stopSelf);
                    break;
                case "unknown_device":
                    // The key was removed (signed out, or the account was turned off).
                    Prefs.clear(this);
                    Schedule.cancel(this);
                    handler.post(this::stopSelf);
                    break;
                default:
                    update("No internet · will retry");
            }
        });
    }

    private void update(String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.notify(NOTIFICATION_ID, build(text));
    }

    private Notification build(String text) {
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_location)
                .setContentTitle("Meridian FieldTrack")
                .setContentText(text)
                .setSubText("9 am–6 pm, Mon–Sat")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setContentIntent(pi)
                .build();
    }

    static void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Location sharing", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shown while your location is shared with the office (9 am–6 pm, Mon–Sat).");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(tick);
        if (callback != null) fused.removeLocationUpdates(callback);
        callback = null;
        io.shutdown();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
