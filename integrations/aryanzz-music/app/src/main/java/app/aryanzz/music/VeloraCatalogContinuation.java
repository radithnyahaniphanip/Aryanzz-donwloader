package app.aryanzz.music;

/** One user-triggered additional batch for the currently submitted, ordinary search. */
final class VeloraCatalogContinuation {
    static final int ADDITIONAL_PAGE = 2;

    private int generation = -1;
    private String query = "", providerQuery = "", scope = "";
    private int nextPage = ADDITIONAL_PAGE;
    private int lastTakenPage = 1;

    static int maxPage() { return BuildConfig.VELORA_LIRAVA_PREVIEW ? 6 : ADDITIONAL_PAGE; }

    static boolean validPage(int page) { return page >= 1 && page <= maxPage(); }

    int lastTakenPage() { return lastTakenPage; }

    void clear() {
        generation = -1;
        query = "";
        providerQuery = "";
        scope = "";
        nextPage = ADDITIONAL_PAGE;
        lastTakenPage = 1;
    }

    void open(int generation, String query, String providerQuery, String scope) {
        this.generation = generation;
        this.query = clean(query);
        this.providerQuery = clean(providerQuery);
        this.scope = clean(scope);
        nextPage = ADDITIONAL_PAGE;
        lastTakenPage = 1;
    }

    boolean available(int generation, String query, String editedQuery, String scope) {
        return validPage(nextPage) && this.generation == generation && !this.query.isEmpty()
                && this.query.equals(clean(query)) && this.query.equals(clean(editedQuery))
                && this.scope.equals(clean(scope)) && !"local".equals(this.scope);
    }

    String take(int generation, String query, String editedQuery, String scope) {
        if (!available(generation, query, editedQuery, scope)) return "";
        lastTakenPage = nextPage++;
        return providerQuery;
    }

    static boolean preferDuplicate(String candidateKey, int candidatePriority, String currentKey, int currentPriority) {
        return candidatePriority < currentPriority
                || candidatePriority == currentPriority && candidateKey.compareTo(currentKey) < 0;
    }

    private static String clean(String value) { return value == null ? "" : value.trim(); }
}
