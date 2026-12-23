package app.aryanzz.music;
import java.util.Set;

/** An empty Android archive signature is not a demonstrated mismatch. */
final class VeloraUpdateSignerPolicy {
    enum Decision { MATCH, MISMATCH, ANDROID_INSTALLER, UNREADABLE }
    private VeloraUpdateSignerPolicy() {}
    static Decision decide(Set<String> installed,Set<String> archive,boolean manifestMatches) {
        if(installed==null||installed.isEmpty())return Decision.UNREADABLE;
        if(archive==null||archive.isEmpty())return manifestMatches&&installed.size()==1
                ?Decision.ANDROID_INSTALLER:Decision.UNREADABLE;
        return archive.equals(installed)?Decision.MATCH:Decision.MISMATCH;
    }
}
