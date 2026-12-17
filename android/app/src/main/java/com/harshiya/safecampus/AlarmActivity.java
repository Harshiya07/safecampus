package com.harshiya.safecampus;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

/**
 * The red emergency screen. Shown by the alert notification's full-screen intent, so it
 * lights up the phone and appears over the lock screen with an alarm sound and vibration.
 */
public class AlarmActivity extends Activity {

    static final String ACTION_DISMISS = "com.harshiya.safecampus.DISMISS_ALARM";

    static void dismiss(Context c) {
        c.sendBroadcast(new Intent(ACTION_DISMISS).setPackage(c.getPackageName()));
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private Ringtone ringtone;
    private Vibrator vibrator;
    private TextView eyebrow, title, message;
    private int alertId;
    private Button safe, help;

    private final BroadcastReceiver dismissRx = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.parseColor("#8E0D12"));
        getWindow().setNavigationBarColor(Color.parseColor("#3A0306"));
        setContentView(buildUi());
        bind(getIntent());
        ContextCompat.registerReceiver(this, dismissRx, new IntentFilter(ACTION_DISMISS), ContextCompat.RECEIVER_NOT_EXPORTED);
        startNoise();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        bind(intent);
        startNoise();
    }

    @Override
    protected void onDestroy() {
        stopNoise();
        unregisterReceiver(dismissRx);
        super.onDestroy();
    }

    private void bind(Intent i) {
        alertId = i.getIntExtra("alertId", -1);
        boolean reminder = i.getBooleanExtra("reminder", false);
        String zone = i.getStringExtra("zone");
        eyebrow.setText((reminder ? "STILL NO ANSWER · " : "EMERGENCY · ") + (zone == null ? "" : zone.toUpperCase()));
        title.setText(reminder ? "Are you safe?" : i.getStringExtra("title"));
        message.setText(reminder ? i.getStringExtra("title") + "\n\nSecurity can see your location until you answer." : i.getStringExtra("message"));
    }

    private void respond(String status) {
        stopNoise();
        safe.setEnabled(false);
        help.setEnabled(false);
        NotificationManagerCompat.from(this).cancel(SafetyService.ID_ALERT);
        new Thread(() -> {
            String error = null;
            try {
                Api.checkIn(this, alertId, status, "help".equals(status) ? "Asked for help from the emergency screen" : null);
            } catch (Exception e) {
                error = e.getMessage();
            }
            final String err = error;
            main.post(() -> {
                Toast.makeText(
                    this,
                    err != null ? "Couldn’t send — open the app and try again" : "help".equals(status) ? "Help request sent to security" : "Marked safe. Thank you.",
                    Toast.LENGTH_LONG
                ).show();
                try {
                    SafetyService.start(this);
                } catch (Exception ignored) {}
                if ("help".equals(status) || err != null) openApp();
                finish();
            });
        }).start();
    }

    private void openApp() {
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && km.isKeyguardLocked()) km.requestDismissKeyguard(this, null);
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
    }

    // ---- sound + vibration ----

    private void startNoise() {
        stopNoise();
        ringtone = RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
        if (ringtone != null) {
            ringtone.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            if (Build.VERSION.SDK_INT >= 28) ringtone.setLooping(true);
            ringtone.play();
        }
        vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (vibrator != null) vibrator.vibrate(VibrationEffect.createWaveform(new long[] { 0, 700, 300, 700, 300 }, 0));
        main.postDelayed(this::stopNoise, 45_000); // don't drain the battery if nobody is there
    }

    private void stopNoise() {
        main.removeCallbacksAndMessages(null);
        if (ringtone != null && ringtone.isPlaying()) ringtone.stop();
        if (vibrator != null) vibrator.cancel();
    }

    // ---- UI, built in code: a red glass panel in the same style as the web app ----

    private View buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setPadding(dp(24), dp(48), dp(24), dp(32));
        root.setBackground(
            new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { Color.parseColor("#C4161C"), Color.parseColor("#8E0D12"), Color.parseColor("#2B0205") })
        );

        TextView pulse = new TextView(this);
        pulse.setText("●  SAFECAMPUS");
        pulse.setTextColor(Color.parseColor("#FFD9D6"));
        pulse.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        pulse.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        pulse.setLetterSpacing(0.2f);
        root.addView(pulse);

        eyebrow = text(13, "#FFB4AE", Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL));
        eyebrow.setLetterSpacing(0.12f);
        eyebrow.setPadding(0, dp(28), 0, dp(10));
        root.addView(eyebrow);

        title = text(40, "#FFFFFF", Typeface.create("sans-serif-black", Typeface.NORMAL));
        title.setLineSpacing(0, 0.95f);
        root.addView(title);

        message = text(18, "#FFE4E1", Typeface.create("sans-serif", Typeface.NORMAL));
        message.setPadding(0, dp(16), 0, dp(40));
        message.setLineSpacing(0, 1.15f);
        root.addView(message);

        safe = button("I’m safe", "#FFFFFF", "#1A7F52");
        safe.setOnClickListener(v -> respond("safe"));
        root.addView(safe, buttonParams());

        help = button("I need help", "#3A0306", "#FFFFFF");
        help.setOnClickListener(v -> respond("help"));
        root.addView(help, buttonParams());

        TextView open = text(14, "#FFC9C4", Typeface.MONOSPACE);
        open.setText("Open SafeCampus →");
        open.setGravity(Gravity.CENTER);
        open.setPadding(0, dp(18), 0, 0);
        open.setOnClickListener(v -> {
            stopNoise();
            openApp();
            finish();
        });
        root.addView(open);
        return root;
    }

    private TextView text(int sp, String color, Typeface tf) {
        TextView t = new TextView(this);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(Color.parseColor(color));
        t.setTypeface(tf);
        return t;
    }

    private Button button(String label, String bg, String fg) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        b.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        b.setTextColor(Color.parseColor(fg));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(Color.parseColor(bg));
        shape.setCornerRadius(dp(22));
        shape.setStroke(dp(1), Color.parseColor("#55FFFFFF"));
        b.setBackground(shape);
        b.setStateListAnimator(null);
        return b;
    }

    private LinearLayout.LayoutParams buttonParams() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(68));
        p.topMargin = dp(12);
        return p;
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }
}
