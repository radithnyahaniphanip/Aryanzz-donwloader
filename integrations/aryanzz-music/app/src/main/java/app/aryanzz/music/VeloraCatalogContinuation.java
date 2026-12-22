package app.aryanzz.music;

/** Sequential, generation-scoped Audius results plus one extra batch from other providers. */
final class VeloraCatalogContinuation {
    static final int ADDITIONAL_PAGE = 2;

    private int generation = -1;
    private String query = "", providerQuery = "", scope = "";
    private boolean consumed;
    private int audiusPage;
    private boolean audiusHasNext;

    static final class Batch {
        final String providerQuery;
        final boolean otherSources;
        final int audiusPage;
        Batch(String providerQuery, boolean otherSources, int audiusPage) {
            this.providerQuery = providerQuery; this.otherSources = otherSources; this.audiusPage = audiusPage;
        }
    }

    static boolean validPage(int page) { return page >= 1 && page <= ADDITIONAL_PAGE; }

    void clear() {
        generation = -1;
        query = "";
        providerQuery = "";
        scope = "";
        consumed = false;
        audiusPage = 1;
        audiusHasNext = false;
    }

    void open(int generation, String query, String providerQuery, String scope) {
        this.generation = generation;
        this.query = clean(query);
        this.providerQuery = clean(providerQuery);
        this.scope = clean(scope);
        consumed = false;
        audiusPage = 1;
        audiusHasNext = false;
    }

    boolean available(int generation, String query, String editedQuery, String scope) {
        return (!consumed || audiusHasNext) && matches(generation, query, scope)
                && this.query.equals(clean(editedQuery));
    }

    String take(int generation, String query, String editedQuery, String scope) {
        Batch batch = takeBatch(generation, query, editedQuery, scope);
        return batch == null ? "" : batch.providerQuery;
    }

    private boolean matches(int generation, String query, String scope) {
        return this.generation == generation && !this.query.isEmpty()
                && this.query.equals(clean(query)) && this.scope.equals(clean(scope)) && !"local".equals(this.scope);
    }

    void reportAudiusPage(int generation, String query, String scope, int page, boolean hasNext) {
        if (matches(generation, query, scope) && page == audiusPage) audiusHasNext = hasNext;
    }

    Batch takeBatch(int generation, String query, String editedQuery, String scope) {
        if (!available(generation, query, editedQuery, scope)) return null;
        boolean other = !consumed;
        consumed = true;
        int next = 0;
        if (audiusHasNext && audiusPage < Integer.MAX_VALUE / MusicCatalogRepository.AUDIUS_PAGE_SIZE) {
            next = ++audiusPage;
            audiusHasNext = false;
        }
        return new Batch(providerQuery, other, next);
    }

    static boolean preferDuplicate(String candidateKey, int candidatePriority, String currentKey, int currentPriority) {
        return candidatePriority < currentPriority
                || candidatePriority == currentPriority && candidateKey.compareTo(currentKey) < 0;
    }

    private static String clean(String value) { return value == null ? "" : value.trim(); }
}
