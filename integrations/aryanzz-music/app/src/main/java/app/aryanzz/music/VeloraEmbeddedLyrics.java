package app.aryanzz.music;

import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** A bounded ID3v2.3/2.4 lyrics reader for user-selected local audio; no network I/O. */
final class VeloraEmbeddedLyrics {
    private static final int MAX_TAG_BYTES = 1_048_576;
    private static final int MAX_TEXT = 65_536;
    private static final int MAX_CUES = 960;

    static final class Tag {
        final String text;
        final boolean useFileTimestamps;
        Tag(String text, boolean useFileTimestamps) {
            this.text = text;
            this.useFileTimestamps = useFileTimestamps;
        }
    }

    private VeloraEmbeddedLyrics() {}

    static Tag read(InputStream stream) throws IOException {
        DataInputStream input = new DataInputStream(stream);
        byte[] header = new byte[10];
        input.readFully(header);
        if (header[0] != 'I' || header[1] != 'D' || header[2] != '3') return null;
        int version = header[3] & 255;
        int length = synchsafe(header, 6);
        // Unsupported extended, unsynchronized or experimental tags are not guessed.
        if ((version != 3 && version != 4) || header[5] != 0
                || length < 10 || length > MAX_TAG_BYTES) return null;
        byte[] body = new byte[length];
        input.readFully(body);
        Tag unsynchronized = null;
        Tag synchronizedPlain = null;
        for (int frame = 0; frame + 10 <= length;) {
            if (body[frame] == 0) break; // padding
            long frameSize = version == 4 ? synchsafe(body, frame + 4) : uint32(body, frame + 4);
            int start = frame + 10;
            if (frameSize <= 0 || frameSize > length - start) break;
            int end = start + (int) frameSize;
            // Format flags can mean compressed/encrypted/unsynchronized data, not text.
            if (body[frame + 9] == 0) {
                String id = new String(body, frame, 4, StandardCharsets.US_ASCII);
                try {
                    if ("SYLT".equals(id)) {
                        Tag tag = sylt(body, start, end, version);
                        if (tag != null && tag.useFileTimestamps) return tag;
                        if (synchronizedPlain == null) synchronizedPlain = tag;
                    } else if (unsynchronized == null && "USLT".equals(id)) {
                        unsynchronized = uslt(body, start, end, version);
                    }
                } catch (IOException invalidFrame) {
                    // A broken lyric frame is ignored; it must not replace a valid one.
                }
            }
            frame = end;
        }
        return unsynchronized != null ? unsynchronized : synchronizedPlain;
    }

    private static Tag uslt(byte[] body, int start, int end, int version) throws IOException {
        if (end - start < 6) return null;
        int encoding = body[start] & 255;
        int terminator = terminator(body, start + 4, end, encoding, version);
        if (terminator < 0) return null;
        int begin = terminator + terminatorWidth(encoding);
        if (begin >= end || end - begin > MAX_TEXT * 4) return null;
        String value = clean(decode(body, begin, end, encoding, version));
        // Some encoders store LRC in USLT. The app's strict parser decides if it is actually timed.
        return value.isEmpty() ? null : new Tag(value, true);
    }

    private static Tag sylt(byte[] body, int start, int end, int version) throws IOException {
        if (end - start < 13 || body[start + 4] != 2 || body[start + 5] != 1) return null;
        int encoding = body[start] & 255;
        int descriptor = terminator(body, start + 6, end, encoding, version);
        if (descriptor < 0) return null;
        int cursor = descriptor + terminatorWidth(encoding);
        StringBuilder plain = new StringBuilder(), timed = new StringBuilder();
        boolean lineCues = true;
        long previous = -1;
        for (int cues = 0; cursor < end; cues++) {
            if (cues == MAX_CUES) return null;
            int stop = terminator(body, cursor, end, encoding, version);
            if (stop < 0 || end - stop - terminatorWidth(encoding) < 4) return null;
            int timestamp = stop + terminatorWidth(encoding);
            String current = decode(body, cursor, stop, encoding, version).replace("\r\n", "\n");
            long time = uint32(body, timestamp);
            if (time < previous || time >= 3_600_000L) return null;
            cursor = timestamp + 4;
            plain.append(current);
            if (plain.length() > MAX_TEXT) return null;

            String line = clean(current.trim());
            // SYLT may encode syllables. Do not display fragment timing as if they
            // were full lines, or reinterpret textual brackets as timing tags.
            if (line.isEmpty() || (cues > 0 && !current.startsWith("\n"))
                    || line.indexOf('\n') >= 0 || line.indexOf('[') >= 0
                    || line.indexOf('<') >= 0 || time == previous) lineCues = false;
            if (lineCues) {
                timed.append(String.format(Locale.ROOT, "[%02d:%02d.%03d]", time / 60000,
                        time / 1000 % 60, time % 1000)).append(line).append('\n');
            }
            previous = time;
        }
        String text = clean(plain.toString());
        if (text.isEmpty()) return null;
        return lineCues ? new Tag(timed.toString(), true) : new Tag(text, false);
    }

    private static String clean(String value) {
        if (value.length() > MAX_TEXT) return "";
        return value.replace("\ufeff", "").replace("\r\n", "\n")
                .replaceAll("[\\p{Cc}&&[^\\n\\t]]", "").trim();
    }

    private static int terminator(byte[] data, int from, int end, int enc, int version) {
        if (enc > 3 || (version == 3 && enc > 1)) return -1;
        int unit = terminatorWidth(enc);
        for (int i = from; i + unit <= end; i += unit) {
            if (data[i] == 0 && (unit == 1 || data[i + 1] == 0)) return i;
        }
        return -1;
    }

    private static int terminatorWidth(int enc) { return enc == 1 || enc == 2 ? 2 : 1; }

    private static String decode(byte[] data, int from, int end, int enc, int version) throws IOException {
        if (enc > 3 || (version == 3 && enc > 1)) throw new IOException("Unsupported ID3 text encoding");
        Charset charset = enc == 0 ? StandardCharsets.ISO_8859_1 : enc == 1 ? StandardCharsets.UTF_16
                : enc == 2 ? StandardCharsets.UTF_16BE : StandardCharsets.UTF_8;
        return charset.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(data, from, end - from)).toString();
    }

    private static int synchsafe(byte[] bytes, int start) {
        int result = 0;
        for (int i = start; i < start + 4; i++) {
            if ((bytes[i] & 128) != 0) return -1;
            result = result << 7 | (bytes[i] & 127);
        }
        return result;
    }

    private static long uint32(byte[] bytes, int start) {
        return ((bytes[start] & 255L) << 24) | ((bytes[start + 1] & 255L) << 16)
                | ((bytes[start + 2] & 255L) << 8) | (bytes[start + 3] & 255L);
    }
}
