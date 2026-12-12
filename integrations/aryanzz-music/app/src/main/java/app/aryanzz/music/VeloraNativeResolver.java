package app.aryanzz.music;

import android.util.Log;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.*;
import java.util.function.Predicate;

/** Resolves a selected catalogue recording to an authorized full native stream. */
final class VeloraNativeResolver {
    private VeloraNativeResolver() {}
    interface Provider {
        List<MusicTrack> search(String query) throws Exception;
    }

    static MusicTrack resolve(MusicTrack reference, Predicate<MusicTrack> permitted) throws InterruptedException {
        List<Provider> providers = new ArrayList<>();
        providers.add(MusicCatalogRepository::searchAudius);
        providers.add(q -> MusicCatalogRepository.searchOpenverse(q, ""));
        providers.add(MusicCatalogRepository::searchInternetArchive);
        providers.add(MusicCatalogRepository::searchWikimedia);
        providers.add(MusicCatalogRepository::searchCcMixter);
        providers.add(MusicCatalogRepository::searchFunkwhale);
        if (JamendoSource.isConfigured()) providers.add(MusicCatalogRepository::searchJamendo);
        return resolveWith(reference, providers, permitted, MusicAudioUrlVerifier::isAccessible, 25000L);
    }

    static MusicTrack resolveWith(MusicTrack reference, List<Provider> providers, Predicate<MusicTrack> permitted,
                                  Predicate<MusicTrack> probe, long timeoutMs) throws InterruptedException {
        if (reference == null || reference.durationMs <= 0 || providers.isEmpty()) return null;
        ExecutorService pool = Executors.newFixedThreadPool(providers.size());
        CompletionService<MusicTrack> completion = new ExecutorCompletionService<>(pool);
        List<Future<MusicTrack>> jobs = new ArrayList<>();
        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        try {
            for (Provider provider : providers) jobs.add(completion.submit(() ->
                    findFromProvider(reference, provider, permitted, probe)));
            for (int i=0;i<jobs.size();i++) {
                long remaining = deadline - System.nanoTime();
                if (remaining <= 0) return null;
                Future<MusicTrack> job = completion.poll(remaining, TimeUnit.NANOSECONDS);
                if (job == null) return null;
                try {
                    MusicTrack match = job.get();
                    if (match != null) return match;
                } catch (ExecutionException unavailable) {
                    // One failed provider must not block successful peers.
                }
            }
            return null;
        } finally {
            for (Future<?> job : jobs) job.cancel(true);
            pool.shutdownNow();
        }
    }

    private static MusicTrack findFromProvider(MusicTrack reference, Provider provider,
                                                Predicate<MusicTrack> permitted, Predicate<MusicTrack> probe)
            throws InterruptedException {
        Set<String> tried = new HashSet<>();
        int probes = 0;
        String refined = (reference.title + " " + reference.artist).trim();
        for (String query : new String[]{refined,reference.title}) {
            if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
            List<MusicTrack> candidates;
            try { candidates = provider.search(query); }
            catch (InterruptedException interrupted) { throw interrupted; }
            catch (Exception unavailable) { continue; }
            if (candidates == null) continue;
            for (MusicTrack candidate : candidates) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                if (!VeloraCatalogueMatch.sameRecordingMetadata(reference,candidate)
                        || !permitted.test(candidate) || !tried.add(candidate.key())) continue;
                if (++probes > 4) return null;
                if (probe.test(candidate)) return candidate;
            }
        }
        return null;
    }
}
