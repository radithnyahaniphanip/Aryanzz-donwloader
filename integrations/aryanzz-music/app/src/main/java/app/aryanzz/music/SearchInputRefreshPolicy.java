package app.aryanzz.music;

/** Keep active input independent of asynchronous results for the previous query. */
final class SearchInputRefreshPolicy {
    private SearchInputRefreshPolicy() {}

    static boolean shouldDefer(boolean focused, String submitted, String draft) {
        String previousQuery = submitted == null ? "" : submitted;
        String currentInput = draft == null ? "" : draft;
        // Focus alone protects the gap between opening the IME and the first
        // keystroke; a draft remains protected even if focus temporarily moves.
        return focused || !previousQuery.equals(currentInput);
    }
}
