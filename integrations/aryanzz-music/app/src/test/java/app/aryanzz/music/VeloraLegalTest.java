package app.aryanzz.music;
import org.junit.Test;
import java.net.URI;
import static org.junit.Assert.*;
public class VeloraLegalTest {
 @Test public void onlyRemovesExactDuplicateArtist(){
   assertEquals("Spur",VeloraDisplayMetadata.title("Stephanno - Spur","Stephanno"));
   assertEquals("Eye - Need Somebody",VeloraDisplayMetadata.title("Eye - Need Somebody","Fly Boy Records"));
   assertEquals("Love - Hate",VeloraDisplayMetadata.title("Love - Hate","Another Artist"));
 }
 @Test public void privacyHasNoUnsupportedArrowsOrProviderDirectory(){
   for(String[] section:VeloraLegal.PRIVACY){
     assertNotEquals("Layanan pihak ketiga",section[0]);
     assertFalse(section[1].contains("→"));
     assertFalse(section[1].contains("github.com"));
   }
   assertEquals("wa.me",URI.create(VeloraLegal.SUPPORT).getHost());
   assertTrue(URI.create(VeloraLegal.SUPPORT).getPath().matches("/62[0-9]+"));
   assertEquals("3.0 ke 4.0",VeloraLegal.cleanReleaseText("3.0 → 4.0"));
   assertEquals("Perbaikan baru",VeloraLegal.cleanReleaseText("Perbaikan\\nbaru"));
 }
}
