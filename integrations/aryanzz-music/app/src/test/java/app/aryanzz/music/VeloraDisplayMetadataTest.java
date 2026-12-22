package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VeloraDisplayMetadataTest {
    @Test public void removesOnlyFileSuffixWithoutInventingAnArtist() {
        assertEquals("TULUS Tujuh Belas", VeloraDisplayMetadata.title("TULUS Tujuh Belas (128kbps)"));
        assertEquals("Tulus - 1000 Tahun Lamanya", VeloraDisplayMetadata.title("Tulus - 1000 Tahun Lamanya(MP3_160K)"));
        assertEquals("Night Dancing (Remix)", VeloraDisplayMetadata.title("Night Dancing (Remix)"));
        assertEquals("",VeloraDisplayMetadata.artist("person@example.com","audius","Audius","Track",""));
        assertEquals("Kurnia Destrianto",VeloraDisplayMetadata.artist("Kurnia Destrianto","openverse","jamendo","Hujan","CC BY-SA"));
        assertTrue(VeloraFullTrackPolicy.isUnreliableUpload("Tujuh Belas (128kbps)","Uploader"));
    }
    @Test public void allowsOnlyArtworkAttachedToExactCatalogIdentity() {
        String id="aeaa8329-66a1-4ca0-a976-b8312d9e6c1f";
        assertTrue(VeloraDisplayMetadata.providerCover("openverse",id,"https://api.openverse.org/v1/audio/"+id+"/thumb/"));
        assertFalse(VeloraDisplayMetadata.providerCover("openverse",id,"https://api.openverse.org/v1/audio/f772704f-e53e-4733-8546-90363655e42c/thumb/"));
    }
}
