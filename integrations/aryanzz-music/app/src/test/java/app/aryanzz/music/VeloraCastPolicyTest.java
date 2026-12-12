package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraCastPolicyTest {
    @Test public void recognizesKnownPublicAudio(){
        assertEquals("audio/mpeg",VeloraCastPolicy.mime("audius","https://api.audius.co/v1/tracks/4gd4y/stream?app_name=Velora"));
        assertEquals("audio/ogg",VeloraCastPolicy.mime("wikimedia_commons","https://upload.wikimedia.org/wikipedia/commons/a/ab/example.ogg"));
        assertEquals("audio/flac",VeloraCastPolicy.mime("lirava-radio","https://stream.radioparadise.com/flac"));
        assertTrue(VeloraCastPolicy.live("lirava-radio"));
        assertFalse(VeloraCastPolicy.live("audius"));
    }
    @Test public void rejectsPrivateUntrustedAndNonAudioSources(){
        assertEquals("",VeloraCastPolicy.mime("local","file:///storage/music/song.mp3"));
        assertEquals("",VeloraCastPolicy.mime("offline","content://media/audio/1"));
        assertEquals("",VeloraCastPolicy.mime("url","https://example.com/song.mp3"));
        assertEquals("",VeloraCastPolicy.mime("audius","https://api.audius.co.evil.invalid/v1/tracks/abc/stream"));
        assertEquals("",VeloraCastPolicy.mime("audius","https://secret@api.audius.co/v1/tracks/abc/stream"));
        assertEquals("",VeloraCastPolicy.mime("audius","http://api.audius.co/v1/tracks/abc/stream"));
        assertEquals("",VeloraCastPolicy.mime("wikimedia_commons","https://upload.wikimedia.org/wikipedia/commons/a/ab/video.webm"));
        assertEquals("",VeloraCastPolicy.mime("wikimedia_commons","https://upload.wikimedia.org/wikipedia/commons/a/ab/example.mp3?token=private"));
        assertEquals("",VeloraCastPolicy.mime("lirava-radio","https://stream.radioparadise.com/flac?token=private"));
    }
}
