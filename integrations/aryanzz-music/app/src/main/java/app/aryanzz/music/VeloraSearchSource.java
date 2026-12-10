package app.aryanzz.music;
final class VeloraSearchSource {
    static final String WIKIMEDIA = "wikimedia_commons";
    static final String LABEL = "Wikimedia Commons";
    enum Request { REGULAR, DEVICE_ONLY, WIKIMEDIA_SEARCH, WIKIMEDIA_EXACT, NO_MATCH }
    private VeloraSearchSource() {}
    static boolean isWikimedia(String scope) { return WIKIMEDIA.equals(scope); }
    static boolean accepts(String source, String license) {
        return WIKIMEDIA.equals(source) && license != null && !license.isEmpty();
    }
    static Request plan(String scope, VeloraOpenRecording exact) {
        if ("local".equals(scope)) return Request.DEVICE_ONLY;
        if (!isWikimedia(scope)) return Request.REGULAR;
        if (exact == null) return Request.WIKIMEDIA_SEARCH;
        return exact.isWikimedia() ? Request.WIKIMEDIA_EXACT : Request.NO_MATCH;
    }
}
