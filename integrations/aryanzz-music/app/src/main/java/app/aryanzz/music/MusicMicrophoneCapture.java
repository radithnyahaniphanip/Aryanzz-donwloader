package app.aryanzz.music;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.SystemClock;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Captures one short ambient-audio sample after the Activity has obtained
 * explicit in-app consent and Android RECORD_AUDIO permission.
 *
 * Audio remains in memory and is returned as a 16 kHz mono WAV buffer.
 * This class never writes recordings to disk or starts a background service.
 */
public final class MusicMicrophoneCapture {
    public static final int SAMPLE_RATE = 16000;
    public static final int SAMPLE_SECONDS = 12;
    public static final int MIN_SAMPLE_SECONDS = 6;
    private static final int BYTES_PER_SAMPLE = 2;
    private static final int BYTES_PER_SECOND = SAMPLE_RATE * BYTES_PER_SAMPLE;

    public interface ProgressListener {
        void onProgress(int secondsElapsed);
    }

    private MusicMicrophoneCapture() {}

    public static byte[] capture(AtomicBoolean cancelled, ProgressListener listener)
            throws IOException {
        int minimumBuffer = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
        );
        if (minimumBuffer <= 0) {
            throw new IOException("Perangkat tidak mendukung format perekaman mikrofon yang diperlukan.");
        }

        AudioRecord recorder = null;
        ByteArrayOutputStream pcm = new ByteArrayOutputStream(BYTES_PER_SECOND * SAMPLE_SECONDS);
        try {
            recorder = new AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    Math.max(minimumBuffer, 8192)
            );
            if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                throw new IOException("Perekam mikrofon tidak dapat diinisialisasi pada perangkat ini.");
            }

            recorder.startRecording();
            long startedAt = SystemClock.elapsedRealtime();
            int lastReportedSecond = 0;
            byte[] buffer = new byte[4096];

            while (SystemClock.elapsedRealtime() - startedAt < SAMPLE_SECONDS * 1000L) {
                if (cancelled != null && cancelled.get()) {
                    throw new IOException("Perekaman dibatalkan.");
                }

                int count = recorder.read(buffer, 0, buffer.length);
                if (count == AudioRecord.ERROR_BAD_VALUE
                        || count == AudioRecord.ERROR_INVALID_OPERATION
                        || count == AudioRecord.ERROR_DEAD_OBJECT) {
                    throw new IOException("Perangkat menghentikan perekaman mikrofon.");
                }
                if (count > 0) {
                    pcm.write(buffer, 0, count);
                }

                int elapsedSecond = (int) Math.min(
                        SAMPLE_SECONDS,
                        (SystemClock.elapsedRealtime() - startedAt) / 1000L
                );
                if (listener != null && elapsedSecond > lastReportedSecond) {
                    lastReportedSecond = elapsedSecond;
                    listener.onProgress(elapsedSecond);
                }
            }
        } catch (SecurityException denied) {
            throw new IOException("Izin mikrofon Android belum diberikan.", denied);
        } finally {
            if (recorder != null) {
                try {
                    if (recorder.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                        recorder.stop();
                    }
                } catch (Exception ignored) {
                }
                recorder.release();
            }
        }

        if (cancelled != null && cancelled.get()) {
            throw new IOException("Perekaman dibatalkan.");
        }

        byte[] samples = pcm.toByteArray();
        int dataLength = samples.length - (samples.length % BYTES_PER_SAMPLE);
        if (dataLength < MIN_SAMPLE_SECONDS * BYTES_PER_SECOND) {
            throw new IOException("Sampel mikrofon terlalu pendek. Diperlukan minimal 6 detik audio.");
        }
        return toWav(samples, dataLength);
    }

    private static byte[] toWav(byte[] pcm, int dataLength) {
        ByteBuffer output = ByteBuffer.allocate(44 + dataLength).order(ByteOrder.LITTLE_ENDIAN);
        output.put(new byte[]{'R', 'I', 'F', 'F'});
        output.putInt(36 + dataLength);
        output.put(new byte[]{'W', 'A', 'V', 'E'});
        output.put(new byte[]{'f', 'm', 't', ' '});
        output.putInt(16);
        output.putShort((short) 1);
        output.putShort((short) 1);
        output.putInt(SAMPLE_RATE);
        output.putInt(BYTES_PER_SECOND);
        output.putShort((short) BYTES_PER_SAMPLE);
        output.putShort((short) 16);
        output.put(new byte[]{'d', 'a', 't', 'a'});
        output.putInt(dataLength);
        output.put(pcm, 0, dataLength);
        return output.array();
    }
}
