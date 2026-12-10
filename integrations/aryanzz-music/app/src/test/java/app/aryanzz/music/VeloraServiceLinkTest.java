package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraServiceLinkTest {
    @Test public void canonicalIdsUseOnlyPreverifiedOpenRecordingIdentities() {
        exact("https://commons.wikimedia.org/?curid=121870274", VeloraOpenRecording.GAMELAN);
        exact("https://commons.wikimedia.org/wiki/File:Gending_Lir-Ilir.ogg", VeloraOpenRecording.GENDING_LIR_ILIR);
        exact("https://www.jamendo.com/track/1109748/samba-par-ici", VeloraOpenRecording.SAMBA);
        exact("https://openverse.org/audio/87bcf176-a2d4-457e-aba6-a667a113bf29/", VeloraOpenRecording.SAMBA);
        assertNull(VeloraOpenRecording.forServiceLink(VeloraServiceLink.parse("https://commons.wikimedia.org/?curid=123")));
        assertNull(VeloraOpenRecording.forServiceLink(VeloraServiceLink.parse("https://www.jamendo.com/track/123")));
    }

    @Test public void appleAndYoutubeExtractExactIdsWithoutGrantingPlayback() {
        reference("https://music.apple.com/id/album/fixture/123?i=456&uo=4", VeloraServiceLink.Provider.APPLE, "456");
        reference("https://music.apple.com/id/song/fixture/456", VeloraServiceLink.Provider.APPLE, "456");
        reference("https://music.youtube.com/watch?v=jV1vkHv4zq8", VeloraServiceLink.Provider.YOUTUBE, "jV1vkHv4zq8");
        reference("https://youtu.be/jV1vkHv4zq8?si=tag123", VeloraServiceLink.Provider.YOUTUBE, "jV1vkHv4zq8");
        assertNull(VeloraServiceLink.parse("https://music.apple.com/id/album/fixture/123"));
        assertNull(VeloraServiceLink.parse("https://www.youtube.com/watch?v=jV1vkHv4zq8&v=ABCDEFGHIJK"));
        assertNull(VeloraServiceLink.parse("https://www.youtube.com/playlist?list=jV1vkHv4zq8"));
    }

    @Test public void deceptiveOrUnsupportedLinksFailClosedWithoutBeingTitles() {
        for (String input : new String[]{
                "https://youtube.com.example.test/watch?v=jV1vkHv4zq8",
                "https://music.apple.com@fixture.test/id/song/456",
                "https://user@music.apple.com/id/song/456",
                "https://music.apple.com:443/id/song/456",
                "https://music.apple.com/id/song/fi%2fxture/456",
                "https://www.youtube.com/redirect?v=jV1vkHv4zq8",
                "https://www.youtube.com/watch?v=jV1vkHv4zq8#extra",
                "http://youtu.be/jV1vkHv4zq8",
                "music.youtube.com/watch?v=jV1vkHv4zq8",
                "https://upload.wikimedia.org/example.ogg",
                "https://commons.wikimedia.org/wiki/Special:Redirect/page/121870274",
                "javascript:alert(1)"}) {
            assertTrue(input, VeloraServiceLink.looksLikeLink(input));
            assertNull(input, VeloraServiceLink.parse(input));
        }
        assertFalse(VeloraServiceLink.looksLikeLink("Tabola Bale"));
        assertFalse(VeloraServiceLink.looksLikeLink("Teh Hijau"));
        assertFalse(VeloraServiceLink.looksLikeLink("Lagu: judul"));
        assertFalse(VeloraServiceLink.looksLikeLink("will.i.am"));
        assertFalse(VeloraServiceLink.looksLikeLink("radio:active"));
    }

    private static void exact(String text, VeloraOpenRecording recording) {
        VeloraServiceLink link = VeloraServiceLink.parse(text);
        assertNotNull(text, link);
        assertFalse(link.referenceOnly());
        assertSame(recording, VeloraOpenRecording.forServiceLink(link));
    }

    private static void reference(String text, VeloraServiceLink.Provider provider, String id) {
        VeloraServiceLink link = VeloraServiceLink.parse(text);
        assertNotNull(text, link);
        assertEquals(provider, link.provider);
        assertEquals(id, link.id);
        assertTrue(link.referenceOnly());
        assertNull(VeloraOpenRecording.forServiceLink(link));
    }
}
