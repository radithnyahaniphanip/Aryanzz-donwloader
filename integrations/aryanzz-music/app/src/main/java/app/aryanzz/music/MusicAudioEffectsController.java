package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.audiofx.BassBoost;
import android.media.audiofx.EnvironmentalReverb;
import android.media.audiofx.Equalizer;
import android.util.Log;

import org.json.JSONObject;

/**
 * Owns Android's device-bound audio effects for the active Media3 audio session.
 *
 * The controller intentionally keeps the existing preference keys and preset
 * curves so extracting this responsibility does not reset a user's sound setup.
 * Android audio effects are optional and may be unavailable or restricted by
 * the device's audio implementation.
 */
public final class MusicAudioEffectsController {
    private static final String TAG = "ARYANZZMusic";
    private static final String PREFS = "aryanzz_music_local_v1";
    private static final String CUSTOM_LEVELS_KEY = "audio_eq_custom_levels";

    private final SharedPreferences preferences;
    private Equalizer equalizer;
    private BassBoost bassBoost;
    private EnvironmentalReverb environmentalReverb;

    public MusicAudioEffectsController(Context context) {
        Context appContext = context.getApplicationContext();
        preferences = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public boolean attach(int audioSessionId, int bassLevel, int reverbLevel) {
        release();
        if (audioSessionId <= 0) return false;

        try {
            equalizer = new Equalizer(0, audioSessionId);
            equalizer.setEnabled(true);
        } catch (Exception error) {
            equalizer = null;
            Log.w(TAG, "Device equalizer is unavailable.", error);
        }

        try {
            bassBoost = new BassBoost(0, audioSessionId);
            setBassBoostLevel(bassLevel);
        } catch (Exception error) {
            bassBoost = null;
            Log.i(TAG, "Bass boost is unavailable on this device.", error);
        }

        try {
            environmentalReverb = new EnvironmentalReverb(0, audioSessionId);
            environmentalReverb.setDecayTime(1800);
            environmentalReverb.setDecayHFRatio((short) 500);
            environmentalReverb.setDiffusion((short) 1000);
            environmentalReverb.setDensity((short) 1000);
            setReverbLevel(reverbLevel);
        } catch (Exception error) {
            environmentalReverb = null;
            Log.i(TAG, "Environmental reverb is unavailable on this device.", error);
        }

        return equalizer != null;
    }

    public boolean isEqualizerAvailable() {
        return equalizer != null;
    }

    public short getNumberOfBands() {
        return equalizer == null ? 0 : equalizer.getNumberOfBands();
    }

    public short[] getBandLevelRange() {
        return equalizer == null ? new short[]{0, 0} : equalizer.getBandLevelRange();
    }

    public int getCenterFrequency(short band) {
        return equalizer == null ? 0 : equalizer.getCenterFreq(band);
    }

    public short getBandLevel(short band) {
        return equalizer == null ? 0 : equalizer.getBandLevel(band);
    }

    public boolean setBandLevel(short band, short level) {
        if (equalizer == null) return false;
        try {
            short[] range = equalizer.getBandLevelRange();
            equalizer.setBandLevel(band, (short) Math.max(range[0], Math.min(range[1], level)));
            return true;
        } catch (Exception error) {
            Log.w(TAG, "Could not update equalizer band " + band + ".", error);
            return false;
        }
    }

    public boolean applyPreset(String name) {
        if (equalizer == null) return false;

        final double[] frequencies = {31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};
        final double[][] values = {
                {0, 0, 0, 0, 0, 0, 0, 0, 0, 0},
                {7, 6, 5, 3, 1, 0, 0, 0, 0, 0},
                {0, 0, 0, 0, 0, 1, 3, 5, 6, 7},
                {-2, -2, -1, 1, 3, 4, 3, 1, 0, -1},
                {-1, 1, 3, 4, 3, 0, -1, -1, 1, 2},
                {5, 4, 2, -1, -2, -1, 2, 4, 5, 5},
                {3, 2, 1, 2, -2, -2, 0, 1, 2, 3},
                {6, 5, 3, 1, 2, 3, 2, 1, 2, 2},
                {3, 3, 2, 1, 1, 1, 2, 2, 3, 2},
                {5, 4, 1, 0, -2, 2, 1, 2, 4, 5}
        };
        String[] names = {"Flat", "Bass Boost", "Treble", "Vokal", "Pop",
                "Rock", "Jazz", "Dangdut", "Akustik", "Elektronik"};
        int selected = 0;
        for (int i = 0; i < names.length; i++) {
            if (names[i].equals(name)) selected = i;
        }

        short[] range = equalizer.getBandLevelRange();
        double[] gains = values[selected];
        try {
            for (short band = 0; band < equalizer.getNumberOfBands(); band++) {
                double hz = Math.max(frequencies[0], equalizer.getCenterFreq(band) / 1000.0);
                int upper = 0;
                while (upper < frequencies.length && frequencies[upper] < hz) upper++;

                double gain;
                if (upper == 0) {
                    gain = gains[0];
                } else if (upper >= frequencies.length) {
                    gain = gains[gains.length - 1];
                } else {
                    int lower = upper - 1;
                    double fraction = (Math.log(hz) - Math.log(frequencies[lower]))
                            / (Math.log(frequencies[upper]) - Math.log(frequencies[lower]));
                    gain = gains[lower] + (gains[upper] - gains[lower]) * fraction;
                }

                short level = (short) Math.max(range[0],
                        Math.min(range[1], Math.round(gain * 100.0)));
                equalizer.setBandLevel(band, level);
            }
            preferences.edit().remove(CUSTOM_LEVELS_KEY).apply();
            return true;
        } catch (Exception error) {
            Log.w(TAG, "Could not apply equalizer preset " + name + ".", error);
            return false;
        }
    }

    public void saveCustomLevels() {
        if (equalizer == null) return;
        JSONObject levels = new JSONObject();
        try {
            for (short band = 0; band < equalizer.getNumberOfBands(); band++) {
                levels.put(String.valueOf(equalizer.getCenterFreq(band)),
                        equalizer.getBandLevel(band));
            }
            preferences.edit().putString(CUSTOM_LEVELS_KEY, levels.toString()).apply();
        } catch (Exception error) {
            Log.w(TAG, "Could not save custom equalizer levels.", error);
        }
    }

    public void restoreCustomLevels() {
        if (equalizer == null) return;
        try {
            JSONObject levels = new JSONObject(preferences.getString(CUSTOM_LEVELS_KEY, "{}"));
            short[] range = equalizer.getBandLevelRange();
            for (short band = 0; band < equalizer.getNumberOfBands(); band++) {
                String frequency = String.valueOf(equalizer.getCenterFreq(band));
                if (!levels.has(frequency)) continue;
                int saved = levels.optInt(frequency, 0);
                short level = (short) Math.max(range[0], Math.min(range[1], saved));
                equalizer.setBandLevel(band, level);
            }
        } catch (Exception error) {
            Log.w(TAG, "Could not restore custom equalizer levels.", error);
        }
    }

    public void setBassBoostLevel(int value) {
        int level = Math.max(0, Math.min(100, value));
        if (bassBoost == null) return;
        try {
            bassBoost.setStrength((short) (level * 10));
            bassBoost.setEnabled(level > 0);
        } catch (Exception error) {
            Log.w(TAG, "Could not update bass boost.", error);
        }
    }

    public void setReverbLevel(int value) {
        int level = Math.max(0, Math.min(100, value));
        if (environmentalReverb == null) return;
        try {
            short roomLevel = (short) (-9000 + level * 90);
            environmentalReverb.setRoomLevel(roomLevel);
            environmentalReverb.setReverbLevel(roomLevel);
            environmentalReverb.setEnabled(level > 0);
        } catch (Exception error) {
            Log.w(TAG, "Could not update environmental reverb.", error);
        }
    }

    public void release() {
        if (equalizer != null) {
            try { equalizer.release(); } catch (Exception ignored) {}
            equalizer = null;
        }
        if (bassBoost != null) {
            try { bassBoost.release(); } catch (Exception ignored) {}
            bassBoost = null;
        }
        if (environmentalReverb != null) {
            try { environmentalReverb.release(); } catch (Exception ignored) {}
            environmentalReverb = null;
        }
    }
}
