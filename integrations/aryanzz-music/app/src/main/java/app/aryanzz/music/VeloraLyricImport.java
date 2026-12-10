package app.aryanzz.music;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Bounded local text validation for a user-selected LRC/TXT file. */
final class VeloraLyricImport {
    static final int MAX_BYTES = 1_048_576;

    static final class InvalidFile extends IOException {
        InvalidFile(String explanation) { super(explanation); }
    }

    private VeloraLyricImport() {}

    static String read(String displayName, InputStream input) throws IOException {
        String name = displayName == null ? "" : displayName.trim().toLowerCase(Locale.ROOT);
        if (!name.endsWith(".lrc") && !name.endsWith(".txt")) {
            throw new InvalidFile("Pilih file dengan akhiran .lrc atau .txt.");
        }
        if (input == null) throw new IOException("Selected file is unavailable");
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] block = new byte[8_192];
        for (int count; (count = input.read(block)) != -1;) {
            if (count > MAX_BYTES - buffer.size()) {
                throw new InvalidFile("File lirik melebihi 1 MB.");
            }
            buffer.write(block, 0, count);
        }

        byte[] bytes = buffer.toByteArray();
        Charset charset = StandardCharsets.UTF_8;
        int skip = 0;
        if (starts(bytes, 0xEF, 0xBB, 0xBF)) skip = 3;
        else if (starts(bytes, 0xFF, 0xFE)) { charset = StandardCharsets.UTF_16LE; skip = 2; }
        else if (starts(bytes, 0xFE, 0xFF)) { charset = StandardCharsets.UTF_16BE; skip = 2; }
        String text;
        try {
            text = charset.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes, skip, bytes.length - skip)).toString();
        } catch (CharacterCodingException invalid) {
            throw unsupportedEncoding();
        }
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (Character.isISOControl(ch) && ch != '\n' && ch != '\r' && ch != '\t') {
                throw unsupportedEncoding();
            }
        }
        text = text.replace("\r\n", "\n").replace('\r', '\n').trim();
        if (text.isEmpty()) throw new InvalidFile("File lirik kosong.");
        return text;
    }

    private static InvalidFile unsupportedEncoding() {
        return new InvalidFile("Simpan file lirik sebagai teks UTF-8 atau UTF-16 dengan BOM.");
    }

    private static boolean starts(byte[] bytes, int... prefix) {
        if (bytes.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) if ((bytes[i] & 255) != prefix[i]) return false;
        return true;
    }
}
