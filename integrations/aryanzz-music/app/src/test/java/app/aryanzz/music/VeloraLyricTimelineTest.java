package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

public final class VeloraLyricTimelineTest {
    private static final String KEY = "local:fixture-a";
    private static VeloraLyricTimeline.Input manual(String key, String plain, String lrc) {
        return new VeloraLyricTimeline.Input(key, VeloraLyricTimeline.Origin.USER_SUPPLIED, null, plain, lrc);
    }
    private static VeloraLyricTimeline.Input provider(String key, String proof, String lrc) {
        return new VeloraLyricTimeline.Input(key, VeloraLyricTimeline.Origin.AUTHORIZED_PROVIDER, proof, "", lrc);
    }

    @Test public void identityAndAuthorizationPrecedeTimingAndManualWins() {
        String fixture = "[00:01.000]A\n[00:02.000]B";
        VeloraLyricTimeline unverified = VeloraLyricTimeline.select(KEY, 5000, false,
                manual("local:fixture-b", "other edition", fixture),
                provider(KEY, " ", fixture),
                new VeloraLyricTimeline.Input(KEY, VeloraLyricTimeline.Origin.UNVERIFIED, "fixture", "", fixture));
        assertEquals(VeloraLyricTimeline.Format.UNAVAILABLE, unverified.format);

        VeloraLyricTimeline permitted = VeloraLyricTimeline.select(KEY, 5000, false,
                provider(KEY, "fixture-license", fixture));
        assertEquals(VeloraLyricTimeline.Format.TIMED, permitted.format);

        VeloraLyricTimeline preferred = VeloraLyricTimeline.select(KEY, 5000, false,
                provider(KEY, "fixture-license", fixture), manual(KEY, "A\nB", ""));
        assertEquals(VeloraLyricTimeline.Format.PLAIN, preferred.format);
        assertEquals("A\nB", preferred.text);
        assertEquals(-1, preferred.cursorAt(1700).lineIndex);
    }

    @Test public void knownInstrumentalUsesWaveformButDoesNotDeleteSavedImport() {
        VeloraLyricTimeline instrumental = VeloraLyricTimeline.select(KEY, 5000, true,
                provider(KEY, "fixture-license", "[00:01]A"));
        assertEquals(VeloraLyricTimeline.Format.WAVEFORM, instrumental.format);
        assertEquals(-1L, instrumental.cursorAt(0).nextCueMs);
        assertTrue(instrumental.text.isEmpty());
        assertEquals(VeloraLyricTimeline.Format.PLAIN,
                VeloraLyricTimeline.select(KEY, 5000, true, manual(KEY, "User note", "")).format);
        assertEquals(VeloraLyricTimeline.Format.UNAVAILABLE,
                VeloraLyricTimeline.select(KEY, 5000, false).format);
    }

    @Test public void checksHalfOpenCuesWordAnchorsAndSeekInBothDirections() {
        VeloraLyricTimeline result = VeloraLyricTimeline.select(KEY, 5000, false,
                manual(KEY, "", "[00:01.000]prefix <00:01.200>été <00:01.600>尾\n"
                        + "[00:02.000]<00:02.200>B<00:02.450>\n[offset:+200]"));
        assertEquals(VeloraLyricTimeline.Format.TIMED, result.format);
        assertEquals(1200L, result.lines.get(0).startMs);
        assertEquals(2200L, result.lines.get(1).startMs);
        assertEquals(-1, result.cursorAt(1199).lineIndex);
        assertEquals(1200L, result.cursorAt(1199).nextCueMs);
        assertEquals(0, result.cursorAt(1200).lineIndex);
        assertEquals(-1, result.cursorAt(1200).wordIndex); // untagged prefix
        assertEquals(1400L, result.cursorAt(1200).nextCueMs);
        assertEquals(0, result.cursorAt(1400).wordIndex);
        assertEquals(1800L, result.cursorAt(1400).nextCueMs);
        assertEquals(-1, result.cursorAt(1800).wordIndex); // unbounded final word
        VeloraLyricTimeline.Word word = result.lines.get(0).words.get(0);
        assertEquals("été", result.lines.get(0).text.substring(word.textStart, word.textEnd));
        assertEquals(1, result.cursorAt(2400).lineIndex);
        assertEquals(0, result.cursorAt(2400).wordIndex);
        assertEquals(2650L, result.cursorAt(2400).nextCueMs);
        assertEquals(-1, result.cursorAt(2650).wordIndex);
        assertEquals(0, result.cursorAt(1500).lineIndex); // backwards seek
        assertEquals(-1, result.cursorAt(5000).lineIndex);
    }

    @Test public void unsupportedTimingDegradesWithoutFakingAlignment() {
        VeloraLyricTimeline repeated = VeloraLyricTimeline.select(KEY, 9000, false,
                manual(KEY, "", "[00:01][00:07]<00:01.200>A<00:01.900>"));
        assertEquals(7000L, repeated.lines.get(1).startMs);
        assertEquals(-1, repeated.cursorAt(1500).wordIndex);
        assertEquals(-1, repeated.cursorAt(7500).wordIndex);

        for (String raw : new String[]{"[00:99.1]A", "[00:01]A\n[00:01]B",
                "[00:01]A\n[offset:bad]", "[00:01]A\n[offset:+10]\n[offset:+20]"}) {
            VeloraLyricTimeline r = VeloraLyricTimeline.select(KEY, 5000, false, manual(KEY, "A", raw));
            assertEquals(VeloraLyricTimeline.Format.PLAIN, r.format);
            assertEquals(-1, r.cursorAt(1500).lineIndex);
        }
        VeloraLyricTimeline crossing = VeloraLyricTimeline.select(KEY, 5000, false,
                manual(KEY, "", "[00:01]<00:01.100>A<00:02.100>\n[00:02]B"));
        assertTrue(crossing.lines.get(0).words.isEmpty());
        assertEquals(2000L, crossing.cursorAt(1150).nextCueMs);
    }

    @Test public void globalNegativeOffsetBOMNonLatinAndUnknownEndAreDeterministic() {
        VeloraLyricTimeline result = VeloraLyricTimeline.select(KEY, 0, false,
                manual(KEY, "", "\uFEFF[ar:fixture]\r\n[00:00.900] 가\r\n[00:03.7]尾\r\n[offset:-250]\r\n"));
        assertEquals(VeloraLyricTimeline.Format.TIMED, result.format);
        assertEquals("가", result.lines.get(0).text);
        assertEquals(650L, result.lines.get(0).startMs);
        assertEquals(3450L, result.lines.get(1).startMs);
        assertEquals(-1L, result.cursorAt(3450).nextCueMs);
    }
}
