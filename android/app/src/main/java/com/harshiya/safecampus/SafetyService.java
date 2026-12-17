package com.harshiya.safecampus;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;

/**
 * Keeps SafeCampus watching while the app is closed.
 *
 *  - polls /api/me (30 s when calm, 15 s during an alert)
 *  - on a new alert: full-screen red alarm over the lock screen + alarm sound
 *  - until the student answers: "Are you safe?" reminder every 45 s and location to security every 30 s
 *  - on "all clear": dismisses everything and says so
 */
public class SafetyService extends Service {

    static final String TAG = "SafeCampus";
    static final String CH_STATUS = "protection";
    static final String CH_ALERT = "emergency";
    static final String CH_INFO = "updates";
    static final int ID_STATUS = 1;
    static final int ID_ALERT = 2;
    static final int ID_CLEAR = 3;
    static final int ID_RESCUE = 4;

    static final long REMIND_MS = 45_000;
    static final long PING_MS = 30_000;
    static final long ANSWERED_PING_MS = 60_000;
    /** While signed in, location is shared with campus security even when calm */
    static final long CALM_PING_MS = 5 * 60_000;

    private HandlerThread thread;
    private Handler handler;
    private PowerManager.WakeLock wake;

    private int alertId = -1;
    private JSONObject alert;
    private boolean responded;
    private long lastReminder;
    private long lastPing;
    private long lastCalmPing;
    /** Help request / SOS that security handled, waiting for "I'm safe" (-1 = none) */
    private int rescueId = -1;
    private long lastRescueReminder;

    static void start(Context c) {
        ContextCompat.startForegroundService(c, new Intent(c, SafetyService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannels(this);
        thread = new HandlerThread("safety");
        thread.start();
        handler = new Handler(thread.getLooper());
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SafeCampus:alert");
        wake.setReferenceCounted(false);
        goForeground("Protection on", "You’ll be alerted about campus emergencies, even when the app is closed.");
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!Api.prefs(this).getBoolean("enabled", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        handler.removeCallbacks(tick);
        handler.post(tick);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        thread.quitSafely();
        if (wake.isHeld()) wake.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void goForeground(String title, String text) {
        Notification n = new NotificationCompat.Builder(this, CH_STATUS)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(openApp(this))
            .build();
        // Location type lets us read GPS while closed; fall back if permission is missing
        int type = Api.hasLocationPermission(this)
            ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            : ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
        try {
            ServiceCompat.startForeground(this, ID_STATUS, n, type);
        } catch (Exception e) {
            Log.w(TAG, "location foreground start refused, using dataSync", e);
            try {
                ServiceCompat.startForeground(this, ID_STATUS, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } catch (Exception e2) {
                Log.e(TAG, "cannot run in foreground", e2);
                stopSelf();
            }
        }
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            long next = 30_000;
            try {
                JSONObject me = Api.request(SafetyService.this, "GET", "/api/me?deviceId=" + Api.enc(Api.deviceId(SafetyService.this)), null);
                JSONObject a = me == null ? null : me.optJSONObject("alert");
                JSONObject checkin = me == null ? null : me.optJSONObject("checkin");
                JSONObject rescue = me == null ? null : me.optJSONObject("rescue");
                if (a == null) {
                    if (alertId != -1) allClear();
                    alertId = -1;
                    alert = null;
                    if (wake.isHeld()) wake.release();
                    calmPing();
                    status("Protection on", "No active alerts · sharing location with campus security.");
                } else {
                    next = onAlert(a, checkin != null);
                }
                if (onRescue(rescue)) next = Math.min(next, 15_000);
            } catch (Api.HttpException e) {
                if (e.status == 401) {
                    // Session expired: stop until the student signs in again
                    Api.prefs(SafetyService.this).edit().putBoolean("enabled", false).apply();
                    stopSelf();
                    return;
                }
                Log.w(TAG, "poll failed", e);
            } catch (Exception e) {
                Log.w(TAG, "poll failed", e);
                next = 20_000;
            }
            handler.postDelayed(this, next);
        }
    };

    private long onAlert(JSONObject a, boolean answered) {
        int id = a.optInt("id");
        if (id != alertId) {
            alertId = id;
            lastReminder = 0;
            lastPing = 0;
            responded = false;
        }
        alert = a;
        String title = a.optString("title");
        if (answered) {
            if (!responded) {
                NotificationManagerCompat.from(this).cancel(ID_ALERT);
                AlarmActivity.dismiss(this);
            }
            responded = true;
            if (wake.isHeld()) wake.release();
            // Still on the security map during the crisis: location every minute
            long t = System.currentTimeMillis();
            if (t - lastPing >= ANSWERED_PING_MS) {
                lastPing = t;
                sendLocation();
            }
            status("Alert live: " + title, "You’ve checked in. We’ll tell you when it’s all clear.");
            return 30_000;
        }
        responded = false;
        // Keep the CPU awake so reminders and location pings stay on time
        if (!wake.isHeld()) wake.acquire(60 * 60 * 1000L);
        long now = System.currentTimeMillis();
        if (now - lastReminder >= REMIND_MS) {
            remind(a, lastReminder == 0);
            lastReminder = now;
        }
        if (now - lastPing >= PING_MS) {
            lastPing = now;
            sendLocation();
        }
        status("Alert live: " + title, "Not answered yet — sharing your location with campus security.");
        return 15_000;
    }

    /**
     * Security marked my request handled: ask "Are you safe now?" every 45 s until I confirm.
     * Returns true while waiting, so the service polls faster.
     */
    private boolean onRescue(JSONObject rescue) {
        if (rescue == null) {
            if (rescueId != -1) NotificationManagerCompat.from(this).cancel(ID_RESCUE);
            rescueId = -1;
            lastRescueReminder = 0;
            return false;
        }
        int id = rescue.optInt("id");
        if (id != rescueId) {
            rescueId = id;
            lastRescueReminder = 0;
        }
        long now = System.currentTimeMillis();
        if (now - lastRescueReminder < REMIND_MS) return true;
        lastRescueReminder = now;

        int forAlert = rescue.isNull("alert_id") ? -1 : rescue.optInt("alert_id", -1);
        String what = "sos".equals(rescue.optString("status")) ? "SOS" : "help request";
        String text = "Security marked your " + what + " as handled. Tap “I’m safe” so they can close it.";
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent openPi = PendingIntent.getActivity(this, 11, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_ALERT)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setColor(0xFFFF8A1F)
            .setColorized(true)
            .setContentTitle("Are you safe now?")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(false)
            .setAutoCancel(false)
            .setContentIntent(openPi)
            .addAction(0, "I’m safe", ActionReceiver.pending(this, "safe", forAlert))
            .addAction(0, "I still need help", ActionReceiver.pending(this, forAlert > 0 ? "help" : "sos", forAlert));
        try {
            NotificationManagerCompat.from(this).notify(ID_RESCUE, b.build());
        } catch (SecurityException e) {
            Log.w(TAG, "notifications not permitted", e);
        }
        return true;
    }

    private void remind(JSONObject a, boolean first) {
        String severity = a.optString("severity");
        String title = first ? a.optString("title") : "Are you safe? " + a.optString("title");
        String text = first ? a.optString("message") : "You haven’t checked in. Tell security you’re okay — or that you need help.";

        Intent full = new Intent(this, AlarmActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("alertId", alertId)
            .putExtra("title", a.optString("title"))
            .putExtra("message", a.optString("message"))
            .putExtra("zone", a.optString("zone"))
            .putExtra("severity", severity)
            .putExtra("reminder", !first);
        PendingIntent fullPi = PendingIntent.getActivity(this, 10, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CH_ALERT)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setColor(0xFFE5332A)
            .setColorized(true)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(false)
            .setAutoCancel(false)
            .setContentIntent(fullPi)
            .addAction(0, "I’m safe", ActionReceiver.pending(this, "safe", alertId))
            .addAction(0, "I need help", ActionReceiver.pending(this, "help", alertId));
        // Critical and warning alerts take over the lock screen with the red alarm
        if (!"info".equals(severity)) b.setFullScreenIntent(fullPi, true);
        try {
            NotificationManagerCompat.from(this).notify(ID_ALERT, b.build());
        } catch (SecurityException e) {
            Log.w(TAG, "notifications not permitted", e);
        }
    }

    private void calmPing() {
        long now = System.currentTimeMillis();
        if (now - lastCalmPing < CALM_PING_MS) return;
        lastCalmPing = now;
        sendLocation();
    }

    private void sendLocation() {
        final int forAlert = alertId;
        Api.currentLocation(this, loc -> {
            if (loc == null) return;
            handler.post(() -> {
                try {
                    JSONObject b = new JSONObject();
                    b.put("deviceId", Api.deviceId(this));
                    b.put("lat", loc.getLatitude());
                    b.put("lng", loc.getLongitude());
                    b.put("accuracy", (double) loc.getAccuracy());
                    if (forAlert == alertId) Api.request(this, "POST", "/api/me", b);
                } catch (Exception e) {
                    Log.w(TAG, "location ping failed", e);
                }
            });
        });
    }

    private void allClear() {
        NotificationManagerCompat.from(this).cancel(ID_ALERT);
        AlarmActivity.dismiss(this);
        String title = alert != null ? alert.optString("title") : "the alert";
        Notification n = new NotificationCompat.Builder(this, CH_INFO)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setColor(0xFF3DDC97)
            .setContentTitle("All clear")
            .setContentText(title + " has been resolved.")
            .setAutoCancel(true)
            .setContentIntent(openApp(this))
            .build();
        try {
            NotificationManagerCompat.from(this).notify(ID_CLEAR, n);
        } catch (SecurityException ignored) {}
    }

    private void status(String title, String text) {
        Notification n = new NotificationCompat.Builder(this, CH_STATUS)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(openApp(this))
            .build();
        try {
            NotificationManagerCompat.from(this).notify(ID_STATUS, n);
        } catch (SecurityException ignored) {}
    }

    static PendingIntent openApp(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void createChannels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
        NotificationChannel status = new NotificationChannel(CH_STATUS, "Protection status", NotificationManager.IMPORTANCE_LOW);
        status.setDescription("Shows that SafeCampus is watching for alerts");

        NotificationChannel alert = new NotificationChannel(CH_ALERT, "Emergency alerts", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("Campus emergencies and “Are you safe?” reminders");
        alert.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        );
        alert.enableVibration(true);
        alert.setVibrationPattern(new long[] { 0, 600, 250, 600, 250, 600 });
        alert.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        alert.enableLights(true);
        alert.setLightColor(0xFFE5332A);

        NotificationChannel info = new NotificationChannel(CH_INFO, "Updates", NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(status);
        nm.createNotificationChannel(alert);
        nm.createNotificationChannel(info);
    }
}
