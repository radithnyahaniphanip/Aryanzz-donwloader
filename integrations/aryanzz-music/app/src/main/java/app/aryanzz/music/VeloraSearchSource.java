package app.aryanzz.music;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Statically registered built-in adapters only; no downloadable providers or executable data. */
final class VeloraSearchSource {
    static final String WIKIMEDIA = "wikimedia_commons";
    static final String OPENVERSE = "openverse";
    enum Request { REGULAR, DEVICE_ONLY, SINGLE_PROVIDER_SEARCH, SINGLE_PROVIDER_EXACT, NO_MATCH }
    private VeloraSearchSource() {}

    static List<ProviderPlaybackRegistry.ProviderInfo> choices() {
        List<ProviderPlaybackRegistry.ProviderInfo> result = new ArrayList<>();
        for (ProviderPlaybackRegistry.ProviderInfo provider : ProviderPlaybackRegistry.all()) {
            if (provider.supportsManualLicensedSearch()) result.add(provider);
        }
        return Collections.unmodifiableList(result);
    }

    static ProviderPlaybackRegistry.ProviderInfo selection(String scope) {
        for (ProviderPlaybackRegistry.ProviderInfo provider : choices()) {
            if (provider.id.equals(scope)) return provider;
        }
        return null;
    }

    static boolean accepts(String scope, String source, String license) {
        return selection(scope) != null && scope.equals(source) && license != null && !license.isEmpty();
    }

    static Request plan(String scope, VeloraOpenRecording exact) {
        if ("local".equals(scope)) return Request.DEVICE_ONLY;
        if (selection(scope) == null) return Request.REGULAR;
        if (exact == null) return Request.SINGLE_PROVIDER_SEARCH;
        return exact.belongsTo(scope) ? Request.SINGLE_PROVIDER_EXACT : Request.NO_MATCH;
    }

    static List<MusicTrack> search(String scope, String query) throws Exception {
        switch (scope) {
            case WIKIMEDIA: return MusicCatalogRepository.searchWikimedia(query);
            case OPENVERSE: return MusicCatalogRepository.searchOpenverse(query, "");
            case "internet_archive": return MusicCatalogRepository.searchInternetArchive(query);
            case "ccmixter": return MusicCatalogRepository.searchCcMixter(query);
            case "funkwhale": return MusicCatalogRepository.searchFunkwhale(query);
            case "dogmazic": return DogmazicSource.search(query);
            case "jamendo": return MusicCatalogRepository.searchJamendo(query);
            case "audius": return MusicCatalogRepository.searchAudius(query);
            default: throw new IllegalArgumentException("No registered audio adapter");
        }
    }
}
