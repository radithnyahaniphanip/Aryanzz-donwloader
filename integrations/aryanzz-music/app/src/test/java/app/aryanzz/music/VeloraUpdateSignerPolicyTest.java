package app.aryanzz.music;
import java.util.Collections;
import java.util.HashSet;
import java.util.Arrays;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraUpdateSignerPolicyTest {
    @Test public void matchingAndMismatchingCertificatesRemainDistinct() {
        assertEquals(VeloraUpdateSignerPolicy.Decision.MATCH,VeloraUpdateSignerPolicy.decide(Collections.singleton("a"),Collections.singleton("a"),true));
        assertEquals(VeloraUpdateSignerPolicy.Decision.MISMATCH,VeloraUpdateSignerPolicy.decide(Collections.singleton("a"),Collections.singleton("b"),true));
    }
    @Test public void missingArchiveCertificateUsesNativeVerificationOnlyWithMatchingManifest() {
        assertEquals(VeloraUpdateSignerPolicy.Decision.ANDROID_INSTALLER,VeloraUpdateSignerPolicy.decide(Collections.singleton("a"),Collections.emptySet(),true));
        assertEquals(VeloraUpdateSignerPolicy.Decision.UNREADABLE,VeloraUpdateSignerPolicy.decide(Collections.singleton("a"),Collections.emptySet(),false));
        assertEquals(VeloraUpdateSignerPolicy.Decision.UNREADABLE,VeloraUpdateSignerPolicy.decide(Collections.emptySet(),Collections.emptySet(),true));
        assertEquals(VeloraUpdateSignerPolicy.Decision.UNREADABLE,VeloraUpdateSignerPolicy.decide(new HashSet<>(Arrays.asList("a","b")),Collections.emptySet(),true));
    }
}
