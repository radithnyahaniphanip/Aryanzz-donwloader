package app.aryanzz.music;

import android.os.SystemClock;

import androidx.media3.common.C;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Captures a short, volatile PCM window only during an explicit AI Lyrics session.
 *
 * A five-minute listening session is processed as overlapping short samples; the
 * app never uploads one five-minute audio file. This processor is a zero-copy
 * pass-through, uses no microphone permission, and never writes captured audio to disk.
 */
@UnstableApi
public final class MusicAudioCaptureProcessor implements AudioProcessor {
    private static final int TARGET_SAMPLE_RATE = 16000;
    private static final int RING_SECONDS = 20;
    private static final int MIN_SAMPLE_SECONDS = 6;
    private static final long MAX_CAPTURE_SESSION_MS = 5L * 60L * 1000L;
    private static final short[] RING = new short[TARGET_SAMPLE_RATE * RING_SECONDS];
    private static final Object RING_LOCK = new Object();

    private static int writeIndex;
    private static long totalSamples;
    private static long lastCaptureAtMs;
    private static boolean captureEnabled;
    private static long captureDeadlineMs;

    private AudioFormat pendingInputAudioFormat = AudioFormat.NOT_SET;
    private AudioFormat pendingOutputAudioFormat = AudioFormat.NOT_SET;
    private AudioFormat inputAudioFormat = AudioFormat.NOT_SET;
    private AudioFormat outputAudioFormat = AudioFormat.NOT_SET;
    private ByteBuffer outputBuffer = AudioProcessor.EMPTY_BUFFER;
    private boolean inputEnded;

    private int inputSampleRate;
    private int inputChannels;
    private int inputEncoding;
    private long inputFrameIndex;
    private double nextOutputFrame;

    @Override
    public AudioFormat configure(AudioFormat inputAudioFormat)
            throws UnhandledAudioFormatException {
        pendingInputAudioFormat = inputAudioFormat;
        if (inputAudioFormat.sampleRate < TARGET_SAMPLE_RATE || inputAudioFormat.channelCount <= 0
                || (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT
                && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT)) {
            pendingOutputAudioFormat = AudioFormat.NOT_SET;
        } else {
            pendingOutputAudioFormat = inputAudioFormat;
        }
        return pendingOutputAudioFormat;
    }

    @Override
    public boolean isActive() {
        return pendingOutputAudioFormat != AudioFormat.NOT_SET;
    }

    @Override
    public void queueInput(ByteBuffer inputBuffer) {
        if (!inputBuffer.hasRemaining()) return;

        // Read samples from a duplicate, then return a distinct slice as pass-through output.
        // The original input is advanced to its limit as required by AudioProcessor.
        ByteBuffer capture = inputBuffer.duplicate().order(ByteOrder.nativeOrder());
        captureFrames(capture);
        outputBuffer = inputBuffer.slice().order(ByteOrder.nativeOrder());
        inputBuffer.position(inputBuffer.limit());
    }

    @Override
    public void queueEndOfStream() {
        inputEnded = true;
    }

    @Override
    public ByteBuffer getOutput() {
        ByteBuffer result = outputBuffer;
        outputBuffer = AudioProcessor.EMPTY_BUFFER;
        return result;
    }

    @Override
    public boolean isEnded() {
        return inputEnded && !outputBuffer.hasRemaining();
    }

    @Override
    public void flush() {
        outputBuffer = AudioProcessor.EMPTY_BUFFER;
        inputEnded = false;
        inputAudioFormat = pendingInputAudioFormat;
        outputAudioFormat = pendingOutputAudioFormat;

        if (outputAudioFormat != AudioFormat.NOT_SET) {
            boolean formatChanged = inputSampleRate != inputAudioFormat.sampleRate
                    || inputChannels != inputAudioFormat.channelCount
                    || inputEncoding != inputAudioFormat.encoding;
            if (formatChanged) {
                inputFrameIndex = 0L;
                nextOutputFrame = 0.0;
                clearRing();
            }
            inputSampleRate = inputAudioFormat.sampleRate;
            inputChannels = inputAudioFormat.channelCount;
            inputEncoding = inputAudioFormat.encoding;
        }
    }

    @Override
    public void reset() {
        flush();
        pendingInputAudioFormat = AudioFormat.NOT_SET;
        pendingOutputAudioFormat = AudioFormat.NOT_SET;
        inputAudioFormat = AudioFormat.NOT_SET;
        outputAudioFormat = AudioFormat.NOT_SET;
        inputSampleRate = 0;
        inputChannels = 0;
        inputEncoding = C.ENCODING_INVALID;
        inputFrameIndex = 0L;
        nextOutputFrame = 0.0;
        clearRing();
    }

    private void captureFrames(ByteBuffer input) {
        int bytesPerSample = inputEncoding == C.ENCODING_PCM_FLOAT ? 4 : 2;
        int bytesPerFrame = bytesPerSample * inputChannels;
        boolean wroteSamples = false;
        synchronized (RING_LOCK) {
            if (!captureSessionActiveLocked()) return;
            while (input.remaining() >= bytesPerFrame) {
                double mono = 0.0;
                for (int channel = 0; channel < inputChannels; channel++) {
                    double sample = inputEncoding == C.ENCODING_PCM_FLOAT
                            ? input.getFloat()
                            : input.getShort() / 32768.0;
                    mono += Math.max(-1.0, Math.min(1.0, sample));
                }
                mono /= inputChannels;

                if (inputFrameIndex + 0.0001 >= nextOutputFrame) {
                    short value = (short) Math.max(Short.MIN_VALUE,
                            Math.min(Short.MAX_VALUE, Math.round(mono * 32767.0)));
                    RING[writeIndex] = value;
                    writeIndex = (writeIndex + 1) % RING.length;
                    totalSamples++;
                    wroteSamples = true;
                    nextOutputFrame += (double) inputSampleRate / TARGET_SAMPLE_RATE;
                }
                inputFrameIndex++;
            }
            if (wroteSamples) lastCaptureAtMs = SystemClock.elapsedRealtime();
        }
    }

    private static void clearRingLocked() {
        writeIndex = 0;
        totalSamples = 0L;
        lastCaptureAtMs = 0L;
    }

    private static void clearRing() {
        synchronized (RING_LOCK) {
            clearRingLocked();
        }
    }

    private static boolean captureSessionActiveLocked() {
        if (!captureEnabled) return false;
        if (SystemClock.elapsedRealtime() >= captureDeadlineMs) {
            captureEnabled = false;
            captureDeadlineMs = 0L;
            clearRingLocked();
            return false;
        }
        return true;
    }

    /** Starts an explicit, in-memory AI listening session, capped at five minutes. */
    public static void startCaptureSession(long requestedDurationMs) {
        synchronized (RING_LOCK) {
            clearRingLocked();
            long duration = Math.max(1000L,
                    Math.min(MAX_CAPTURE_SESSION_MS, requestedDurationMs));
            captureDeadlineMs = SystemClock.elapsedRealtime() + duration;
            captureEnabled = true;
        }
    }

    public static boolean isCaptureSessionActive() {
        synchronized (RING_LOCK) {
            return captureSessionActiveLocked();
        }
    }

    public static void stopCaptureSession() {
        synchronized (RING_LOCK) {
            captureEnabled = false;
            captureDeadlineMs = 0L;
            clearRingLocked();
        }
    }

    public static void resetCaptureWindow() {
        clearRing();
    }

    /**
     * Returns the most recent audio as a mono 16 kHz PCM WAV, or null until enough
     * recent playback has been captured. The returned bytes are intended for one
     * user-requested AI Lyrics recognition request only.
     */
    public static byte[] snapshotWav(int requestedSeconds) {
        int seconds = Math.max(MIN_SAMPLE_SECONDS, Math.min(RING_SECONDS, requestedSeconds));
        synchronized (RING_LOCK) {
            long now = SystemClock.elapsedRealtime();
            if (!captureSessionActiveLocked()
                    || lastCaptureAtMs == 0L || now - lastCaptureAtMs > 3000L) return null;

            int count = (int) Math.min(totalSamples, (long) TARGET_SAMPLE_RATE * seconds);
            if (count < TARGET_SAMPLE_RATE * seconds) return null;

            int start = (writeIndex - count + RING.length) % RING.length;
            int dataBytes = count * 2;
            byte[] wav = new byte[44 + dataBytes];
            ByteBuffer header = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
            header.put(new byte[]{'R','I','F','F'});
            header.putInt(36 + dataBytes);
            header.put(new byte[]{'W','A','V','E'});
            header.put(new byte[]{'f','m','t',' '});
            header.putInt(16);
            header.putShort((short) 1);
            header.putShort((short) 1);
            header.putInt(TARGET_SAMPLE_RATE);
            header.putInt(TARGET_SAMPLE_RATE * 2);
            header.putShort((short) 2);
            header.putShort((short) 16);
            header.put(new byte[]{'d','a','t','a'});
            header.putInt(dataBytes);
            for (int i = 0; i < count; i++) {
                header.putShort(RING[(start + i) % RING.length]);
            }
            return wav;
        }
    }

    public static long snapshotDurationMs(int requestedSeconds) {
        int seconds = Math.max(MIN_SAMPLE_SECONDS, Math.min(RING_SECONDS, requestedSeconds));
        synchronized (RING_LOCK) {
            if (!captureSessionActiveLocked()) return 0L;
            long count = Math.min(totalSamples, (long) TARGET_SAMPLE_RATE * seconds);
            return count * 1000L / TARGET_SAMPLE_RATE;
        }
    }

    public static int capturedSeconds() {
        synchronized (RING_LOCK) {
            if (!captureSessionActiveLocked()) return 0;
            return (int) Math.min(RING_SECONDS, totalSamples / TARGET_SAMPLE_RATE);
        }
    }
}
