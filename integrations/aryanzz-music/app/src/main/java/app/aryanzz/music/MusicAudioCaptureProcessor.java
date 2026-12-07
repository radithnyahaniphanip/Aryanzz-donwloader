package app.aryanzz.music;

import android.os.SystemClock;

import androidx.media3.common.C;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.audio.BaseAudioProcessor;
import androidx.media3.common.util.UnstableApi;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Keeps a short, volatile PCM window of the audio already being played by Media3.
 *
 * No microphone permission is used. Audio is never written to disk. The ring buffer is
 * overwritten continuously and is read only when the user opens AI Lyrics.
 */
@UnstableApi
public final class MusicAudioCaptureProcessor extends BaseAudioProcessor {
    private static final int TARGET_SAMPLE_RATE = 16000;
    private static final int RING_SECONDS = 12;
    private static final int MIN_SAMPLE_SECONDS = 6;
    private static final short[] RING = new short[TARGET_SAMPLE_RATE * RING_SECONDS];
    private static final Object RING_LOCK = new Object();

    private static int writeIndex;
    private static long totalSamples;
    private static long lastCaptureAtMs;

    private int inputSampleRate;
    private int inputChannels;
    private int inputEncoding;
    private long inputFrameIndex;
    private double nextOutputFrame;

    @Override
    protected AudioFormat onConfigure(AudioFormat inputAudioFormat)
            throws UnhandledAudioFormatException {
        if (inputAudioFormat.sampleRate < TARGET_SAMPLE_RATE || inputAudioFormat.channelCount <= 0
                || (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT
                && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT)) {
            return AudioFormat.NOT_SET;
        }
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
        return inputAudioFormat;
    }

    @Override
    public void queueInput(ByteBuffer inputBuffer) {
        ByteBuffer capture = inputBuffer.duplicate().order(ByteOrder.nativeOrder());
        int byteCount = inputBuffer.remaining();
        ByteBuffer output = replaceOutputBuffer(byteCount);

        captureFrames(capture);
        output.put(inputBuffer);
        output.flip();
    }

    private void captureFrames(ByteBuffer input) {
        int bytesPerSample = inputEncoding == C.ENCODING_PCM_FLOAT ? 4 : 2;
        int bytesPerFrame = bytesPerSample * inputChannels;
        boolean wroteSamples = false;
        synchronized (RING_LOCK) {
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

    @Override
    protected void onFlush() {
        inputFrameIndex = 0L;
        nextOutputFrame = 0.0;
        clearRing();
    }

    @Override
    protected void onReset() {
        inputSampleRate = 0;
        inputChannels = 0;
        inputEncoding = C.ENCODING_INVALID;
        inputFrameIndex = 0L;
        nextOutputFrame = 0.0;
        clearRing();
    }

    private static void clearRing() {
        synchronized (RING_LOCK) {
            writeIndex = 0;
            totalSamples = 0L;
            lastCaptureAtMs = 0L;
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
        int seconds = Math.max(6, Math.min(RING_SECONDS, requestedSeconds));
        synchronized (RING_LOCK) {
            long now = SystemClock.elapsedRealtime();
            if (lastCaptureAtMs == 0L || now - lastCaptureAtMs > 3000L) return null;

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
        int seconds = Math.max(6, Math.min(RING_SECONDS, requestedSeconds));
        synchronized (RING_LOCK) {
            long count = Math.min(totalSamples, (long) TARGET_SAMPLE_RATE * seconds);
            return count * 1000L / TARGET_SAMPLE_RATE;
        }
    }

    public static int capturedSeconds() {
        synchronized (RING_LOCK) {
            return (int) Math.min(RING_SECONDS, totalSamples / TARGET_SAMPLE_RATE);
        }
    }
}
