package app.aryanzz.music;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import java.util.ArrayList;
import java.util.Locale;

/** Explicit title dictation through Android's local recognition service; no audio upload or cloud fallback. */
final class VeloraVoiceTitle {
    interface Engine {
        boolean available();
        Session start(Result result);
    }

    interface Session { void close(); }

    interface Result {
        void finalTitle(String phrase);
        void unavailable();
    }

    static Engine onDevice(Context context) {
        return new Engine() {
            @Override public boolean available() {
                // Do not substitute isRecognitionAvailable(), which accepts cloud-backed services.
                try {
                    return Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context);
                } catch (RuntimeException unavailable) {
                    return false;
                }
            }

            @Override public Session start(Result result) {
                if (!available()) throw new IllegalStateException("On-device recognition unavailable");
                SpeechRecognizer speech = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
                try {
                    speech.setRecognitionListener(new RecognitionListener() {
                        @Override public void onReadyForSpeech(Bundle params) {}
                        @Override public void onBeginningOfSpeech() {}
                        @Override public void onRmsChanged(float rmsdB) {}
                        @Override public void onBufferReceived(byte[] buffer) {}
                        @Override public void onEndOfSpeech() {}
                        @Override public void onError(int error) { result.unavailable(); }
                        @Override public void onResults(Bundle results) {
                            ArrayList<String> options = results == null ? null
                                    : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            result.finalTitle(options == null || options.isEmpty() ? "" : options.get(0));
                        }
                        @Override public void onPartialResults(Bundle partialResults) {}
                        @Override public void onEvent(int eventType, Bundle params) {}
                    });
                    Intent request = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    request.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    request.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
                    request.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                    request.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
                    request.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    speech.startListening(request);
                    return () -> {
                        try { speech.cancel(); }
                        finally { speech.destroy(); }
                    };
                } catch (RuntimeException failed) {
                    speech.destroy();
                    throw failed;
                }
            }
        };
    }

    static String titleFromTranscript(String raw) {
        if (raw == null) return "";
        String title = raw.replaceAll("[\\p{C}\\p{Z}\\s]+", " ").trim();
        // Dictation is title-only. Do not route URLs or open external apps from the mic.
        if (title.codePointCount(0, title.length()) > 160 || VeloraServiceLink.looksLikeLink(title)
                || title.contains("://") || !title.matches("(?s).*[\\p{L}\\p{N}].*")) return "";
        return title;
    }
}
