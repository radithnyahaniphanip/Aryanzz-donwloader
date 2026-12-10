package app.aryanzz.music;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Application;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.text.InputType;
import android.view.WindowManager;
import android.widget.EditText;

import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

/** One PIN session while at least one Velora activity is visible, not per screen. */
final class VeloraPinPrompt {
    private static Application owner;
    private static final Set<Activity> visible = Collections.newSetFromMap(new IdentityHashMap<>());
    private static boolean unlocked;
    private final Activity activity;
    private AlertDialog current;

    VeloraPinPrompt(Activity activity) {
        this.activity = activity;
        register(activity.getApplication());
    }

    // Both activities construct this before onStart. All callbacks and PIN UI run on main.
    private static void register(Application app) {
        if (owner == app) return;
        owner = app;
        app.registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityStarted(Activity a) { visible.add(a); }

            @Override public void onActivityStopped(Activity a) {
                if (visible.remove(a) && visible.isEmpty()) unlocked = false;
            }

            @Override public void onActivityDestroyed(Activity a) {
                // Stopped activities have already been removed; this handles unusual teardown.
                if (visible.remove(a) && visible.isEmpty()) unlocked = false;
            }

            @Override public void onActivityCreated(Activity a, Bundle b) { }
            @Override public void onActivityResumed(Activity a) { }
            @Override public void onActivityPaused(Activity a) { }
            @Override public void onActivitySaveInstanceState(Activity a, Bundle b) { }
        });
    }

    void markUnlocked() {
        if (visible.contains(activity)) unlocked = true;
    }

    void showIfRequired() {
        if (unlocked || activity.isFinishing() || activity.isDestroyed()
                || current != null && current.isShowing()) return;
        SharedPreferences prefs = activity.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
        String salt = prefs.getString("app_pin_salt", "");
        String hash = prefs.getString("app_pin_hash", "");
        String algorithm = prefs.getString("app_pin_algorithm", "");
        if (salt.isEmpty() || hash.isEmpty() || algorithm.isEmpty()) return;

        EditText input = new EditText(activity);
        input.setHint("Masukkan PIN");
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle("Velora terkunci")
                .setMessage("Masukkan PIN untuk melanjutkan.")
                .setView(input)
                .setPositiveButton("Buka", null)
                .setNegativeButton("Keluar", (ignored, which) -> activity.finishAffinity())
                .create();
        current = dialog;
        dialog.setCancelable(false);
        dialog.setCanceledOnTouchOutside(false);
        dialog.setOnDismissListener(ignored -> { if (current == dialog) current = null; });
        dialog.setOnShowListener(ignored -> {
            if (dialog.getWindow() != null) {
                dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                if (!MusicPinManager.verify(input.getText().toString(), salt, hash, algorithm)) {
                    input.setError("PIN salah.");
                    input.setText("");
                    return;
                }
                markUnlocked();
                dialog.dismiss();
            });
        });
        dialog.show();
    }
}
