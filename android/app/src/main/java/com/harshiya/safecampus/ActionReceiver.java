package com.harshiya.safecampus;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import android.widget.Toast;
import androidx.core.app.NotificationManagerCompat;

/** "I'm safe" / "I need help" buttons on the alert notification: answer without opening the app. */
public class ActionReceiver extends BroadcastReceiver {

    static PendingIntent pending(Context c, String status, int alertId) {
        Intent i = new Intent(c, ActionReceiver.class).putExtra("status", status).putExtra("alertId", alertId);
        return PendingIntent.getBroadcast(c, status.equals("safe") ? 21 : 22, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String status = intent.getStringExtra("status");
        int alertId = intent.getIntExtra("alertId", -1);
        NotificationManagerCompat.from(c).cancel(SafetyService.ID_ALERT);
        AlarmActivity.dismiss(c);
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                Api.checkIn(c, alertId, status, "help".equals(status) ? "Asked for help from the lock screen" : null);
            } catch (Exception e) {
                Log.w(SafetyService.TAG, "check-in from notification failed", e);
            } finally {
                try {
                    SafetyService.start(c); // refresh immediately so reminders stop
                } catch (Exception ignored) {}
                result.finish();
            }
        }).start();
        Toast.makeText(c, "help".equals(status) ? "Help request sent to security" : "Marked safe. Thank you.", Toast.LENGTH_SHORT).show();
    }
}
