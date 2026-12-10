package app.aryanzz.music;

/** One user-triggered additional batch for the currently submitted, ordinary search. */
final class VeloraCatalogContinuation {
    static final int ADDITIONAL_PAGE = 2;

    private int generation = -1;
    private String query = "", providerQuery = "", scope = "";
    private boolean consumed;

    static boolean validPage(int page) { return page >= 1 && page <= ADDITIONAL_PAGE; }

    void clear() {
        generation = -1;
        query = "";
        providerQuery = "";
        scope = "";
        consumed = false;
    }

    void open(int generation, String query, String providerQuery, String scope) {
        this.generation = generation;
        this.query = clean(query);
        this.providerQuery = clean(providerQuery);
        this.scope = clean(scope);
        consumed = false;
    }

    boolean available(int generation, String query, String editedQuery, String scope) {
        return !consumed && this.generation == generation && !this.query.isEmpty()
                && this.query.equals(clean(query)) && this.query.equals(clean(editedQuery))
                && this.scope.equals(clean(scope)) && !"local".equals(this.scope);
    }

    String take(int generation, String query, String editedQuery, String scope) {
        if (!available(generation, query, editedQuery, scope)) return "";
        consumed = true;
        return providerQuery;
    }

    static boolean preferDuplicate(String candidateKey, int candidatePriority, String currentKey, int currentPriority) {
        return candidatePriority < currentPriority
                || candidatePriority == currentPriority && candidateKey.compareTo(currentKey) < 0;
    }

    private static String clean(String value) { return value == null ? "" : value.trim(); }
}
