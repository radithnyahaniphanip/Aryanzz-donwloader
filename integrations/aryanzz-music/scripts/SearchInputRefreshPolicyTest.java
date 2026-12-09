package app.aryanzz.music;

public final class SearchInputRefreshPolicyTest {
    private static void expect(boolean condition, String label) {
        if (!condition) throw new AssertionError(label);
    }

    public static void main(String[] args) {
        String submitted = "pop Indonesia";
        String draft = "DJ Tabola Bale";
        expect(!SearchInputRefreshPolicy.shouldDefer(false, submitted, submitted),
                "old results may render when no edit is active");
        expect(SearchInputRefreshPolicy.shouldDefer(true, submitted, submitted),
                "provider completion must not take focus before the first keystroke");
        expect(SearchInputRefreshPolicy.shouldDefer(true, submitted, draft),
                "provider A completed after typing B: keep the exact draft and focused field");
        expect(SearchInputRefreshPolicy.shouldDefer(false, submitted, draft),
                "untouched draft B must survive transient focus loss");
        expect(SearchInputRefreshPolicy.shouldDefer(false, submitted, ""),
                "intentional clearing of A is still an unsubmitted draft");
        expect(!SearchInputRefreshPolicy.shouldDefer(false, draft, draft),
                "after submitting B and leaving the field, allow current results");
        expect(!SearchInputRefreshPolicy.shouldDefer(false, submitted, submitted),
                "after abandoning draft B, show deferred results for A");
        System.out.println("PASS: asynchronous result rendering protects typed query and IME focus");
    }
}
