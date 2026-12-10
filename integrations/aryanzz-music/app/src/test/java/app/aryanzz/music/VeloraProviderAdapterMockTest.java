package app.aryanzz.music;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.junit.BeforeClass;
import org.junit.Test;

import static org.junit.Assert.*;

/** Dedicated fork only: exercises production adapter entry points with hermetic HTTP fixtures. */
public final class VeloraProviderAdapterMockTest {
    private enum Mode { GOOD, REJECTED, MALFORMED, HTTP_403, HTTP_503, TIMEOUT, BLOCKED }
    private static final ThreadLocal<Fixture> ACTIVE = new ThreadLocal<>();
    private static final String TITLE = "Fixture Song";
    private static final String ARTIST = "Fixture Artist";
    private static final String BY = "https://creativecommons.org/licenses/by/4.0/";
    private static final String NC = "https://creativecommons.org/licenses/by-nc/4.0/";

    private enum Adapter {
        AUDIUS("audius", 2) {
            List<MusicTrack> search() { return AudiusSource.fetch("/tracks/search?query=Fixture"); }
            boolean accepts(URL url) {
                return (url.getHost().equals("api.audius.co")
                        || url.getHost().equals("discoveryprovider.audius.co"))
                        && url.getPath().equals("/v1/tracks/search");
            }
        },
        FUNKWHALE("funkwhale", 2) {
            List<MusicTrack> search() throws Exception { return FunkwhaleSource.search(TITLE, 7); }
            boolean accepts(URL url) { return url.getHost().equals("open.audio")
                    && url.getPath().matches("/api/v[12]/tracks/"); }
        },
        CCMIXTER("ccmixter", 1) {
            List<MusicTrack> search() throws Exception { return CcMixterSource.search(TITLE, 7); }
            boolean accepts(URL url) { return url.getHost().equals("ccmixter.org")
                    && url.getPath().equals("/api/query"); }
        },
        JAMENDO("jamendo", 1) {
            List<MusicTrack> search() throws Exception { return JamendoSource.search(TITLE, 7); }
            boolean accepts(URL url) { return url.getHost().equals("api.jamendo.com")
                    && url.getPath().equals("/v3.0/tracks/")
                    && url.getQuery().contains("client_id=velora-adapter-test-only"); }
        },
        OPENVERSE("openverse", 1) {
            List<MusicTrack> search() throws Exception { return OpenverseSource.search(TITLE, 7); }
            boolean accepts(URL url) { return url.getHost().equals("api.openverse.org")
                    && url.getPath().equals("/v1/audio/"); }
        },
        ARCHIVE("internet_archive", 1) {
            List<MusicTrack> search() throws Exception { return ArchiveSource.search(TITLE, 7); }
            boolean accepts(URL url) { return url.getHost().equals("archive.org")
                    && (url.getPath().equals("/advancedsearch.php")
                    || url.getPath().equals("/metadata/fixture-recording/files")); }
        },
        COMMONS("wikimedia_commons", 1) {
            List<MusicTrack> search() throws Exception { return WikimediaSource.findByPageId(123456L); }
            boolean accepts(URL url) { return url.getHost().equals("commons.wikimedia.org")
                    && url.getPath().equals("/w/api.php") && url.getQuery().contains("pageids=123456"); }
        },
        APPLE("apple_catalog", 2) {
            List<MusicTrack> search() throws Exception { return AppleMusicSource.search(TITLE, 7); }
            boolean accepts(URL url) { return url.getHost().equals("itunes.apple.com")
                    && url.getPath().equals("/search") && url.getQuery().matches(".*country=(id|us)&.*"); }
        };

        final String source;
        final int failedRequestLimit;
        Adapter(String source, int failedRequestLimit) {
            this.source = source;
            this.failedRequestLimit = failedRequestLimit;
        }
        abstract List<MusicTrack> search() throws Exception;
        abstract boolean accepts(URL url);
    }

    @BeforeClass public static void interceptAllHttpAndHttps() {
        org.junit.Assume.assumeTrue("Dedicated fake client and isolated JVM only",
                "velora-adapter-test-only".equals(BuildConfig.JAMENDO_CLIENT_ID));
        URL.setURLStreamHandlerFactory(protocol -> {
            if (!"https".equals(protocol) && !"http".equals(protocol)) return null;
            return new URLStreamHandler() {
                @Override protected URLConnection openConnection(URL url) {
                    Fixture fixture = ACTIVE.get();
                    if (fixture == null || !"https".equals(url.getProtocol()) || !fixture.adapter.accepts(url)) {
                        throw new AssertionError("Unexpected fixture endpoint; external HTTP blocked: " + url);
                    }
                    fixture.urls.add(url);
                    return new MockConnection(url, fixture);
                }
            };
        });
    }

    @Test public void eightEntryPointsKeepWireMetadataAndAppleNeverOffersPreview() throws Exception {
        for (Adapter adapter : Adapter.values()) {
            Fixture fixture = new Fixture(adapter, Mode.GOOD);
            List<MusicTrack> rows = execute(fixture);
            assertEquals(adapter.name(), 1, rows.size());
            MusicTrack track = rows.get(0);
            assertEquals(adapter.name(), adapter.source, track.source);
            assertEquals(adapter.name(), TITLE, track.title);
            assertEquals(adapter.name(), ARTIST, track.artist);
            assertTrue(adapter.name(), track.sourceUrl.startsWith("https://"));
            if (adapter != Adapter.COMMONS) assertEquals(adapter.name(), 63000L, track.durationMs);
            if (adapter == Adapter.JAMENDO) assertEquals("https://example.test/full.mp3", track.streamUrl);
            assertEquals(adapter.name(), adapter == Adapter.ARCHIVE ? 2 : 1, fixture.urls.size());
            if (adapter == Adapter.APPLE) {
                assertEquals("", track.streamUrl);
                assertFalse(track.downloadable);
                assertFalse(ProviderPlaybackRegistry.find(track.source).isReady());
            } else if (adapter != Adapter.AUDIUS) {
                assertTrue(adapter.name(), track.streamUrl.startsWith("https://"));
                assertFalse(adapter.name(), track.attribution.isEmpty());
                if (adapter != Adapter.FUNKWHALE) assertEquals(adapter.name(), BY, track.licenseUrl);
            }
            // Synthetic discovery success never proves the real recording/license pairing.
            assertFalse(adapter.name(), MusicCatalogRepository.hasAuthorizedAutomaticFallback(track));
        }
    }

    @Test public void invalidRowsAreNotEmittedByAnyAdapter() throws Exception {
        for (Adapter adapter : Adapter.values()) {
            Fixture fixture = new Fixture(adapter, Mode.REJECTED);
            assertTrue(adapter.name(), execute(fixture).isEmpty());
            assertEquals(adapter.name(), adapter.failedRequestLimit, fixture.urls.size());
        }
    }

    @Test public void malformedJsonForbiddenUnavailableAndTimeoutNeverProduceAPlayableRow() throws Exception {
        for (Mode mode : new Mode[]{Mode.MALFORMED, Mode.HTTP_403, Mode.HTTP_503, Mode.TIMEOUT}) {
            for (Adapter adapter : Adapter.values()) {
                Fixture fixture = new Fixture(adapter, mode);
                try {
                    List<MusicTrack> rows = execute(fixture);
                    assertEquals("Only Audius converts exhausted adapter errors to an empty list",
                            Adapter.AUDIUS, adapter);
                    assertTrue(adapter.name(), rows.isEmpty());
                } catch (Exception error) {
                    assertNotEquals("Audius must fail closed without propagating the failure",
                            Adapter.AUDIUS, adapter);
                    if (mode == Mode.TIMEOUT) assertTrue(adapter.name(), error instanceof SocketTimeoutException);
                    else if (mode == Mode.MALFORMED) assertTrue(adapter.name(), error instanceof JSONException);
                    else assertTrue(adapter.name() + ": " + error,
                            error.getMessage().contains(mode == Mode.HTTP_403 ? "403" : "503"));
                }
                assertEquals(adapter.name() + " " + mode, adapter.failedRequestLimit, fixture.urls.size());
            }
        }
    }

    @Test(timeout = 6000) public void trackChangeCancelsARealAdapterCallAndDiscardsItsTicket() throws Exception {
        Fixture fixture = new Fixture(Adapter.OPENVERSE, Mode.BLOCKED);
        VeloraDeferredPlayback gate = new VeloraDeferredPlayback();
        long old = gate.begin();
        CountDownLatch exited = new CountDownLatch(1);
        FutureTask<List<MusicTrack>> task = new FutureTask<>(() -> {
            try { return execute(fixture); }
            finally { exited.countDown(); }
        });
        Thread worker = new Thread(task, "offline-provider-fixture");
        worker.setDaemon(true);
        gate.attach(old, task);
        worker.start();
        try {
            assertTrue(fixture.entered.await(2, TimeUnit.SECONDS));
            long next = gate.begin();
            assertTrue(task.isCancelled());
            assertFalse(gate.finish(old));
            assertTrue(gate.finish(next));
            assertTrue("mock transport observed interrupt", fixture.interrupted.await(2, TimeUnit.SECONDS));
            assertTrue("adapter cleanup returned", exited.await(2, TimeUnit.SECONDS));
            assertEquals(1, fixture.urls.size());
        } finally {
            fixture.released.countDown();
            gate.invalidate();
        }
    }

    private static List<MusicTrack> execute(Fixture fixture) throws Exception {
        ACTIVE.set(fixture);
        try { return fixture.adapter.search(); }
        finally { ACTIVE.remove(); }
    }

    private static final class Fixture {
        final Adapter adapter;
        final Mode mode;
        final List<URL> urls = new ArrayList<>();
        final CountDownLatch entered = new CountDownLatch(1);
        final CountDownLatch interrupted = new CountDownLatch(1);
        final CountDownLatch released = new CountDownLatch(1);
        Fixture(Adapter adapter, Mode mode) { this.adapter = adapter; this.mode = mode; }
    }

    private static final class MockConnection extends HttpURLConnection {
        private final Fixture fixture;
        MockConnection(URL url, Fixture fixture) {
            super(url);
            this.fixture = fixture;
        }
        @Override public void connect() {}
        @Override public void disconnect() {}
        @Override public boolean usingProxy() { return false; }
        @Override public int getResponseCode() throws IOException {
            assertEquals("GET", getRequestMethod());
            assertTrue(getConnectTimeout() > 0 && getConnectTimeout() <= 12000);
            assertTrue(getReadTimeout() > 0 && getReadTimeout() <= 18000);
            assertNull("no listener authorization", getRequestProperty("Authorization"));
            assertNull("no cookie/account", getRequestProperty("Cookie"));
            if (fixture.mode == Mode.BLOCKED) {
                fixture.entered.countDown();
                try { fixture.released.await(); }
                catch (InterruptedException interrupted) {
                    fixture.interrupted.countDown();
                    Thread.currentThread().interrupt();
                    throw new InterruptedIOException("mock cancellation");
                }
            }
            if (fixture.mode == Mode.TIMEOUT) throw new SocketTimeoutException("mock read timeout");
            if (fixture.mode == Mode.HTTP_403) return 403;
            if (fixture.mode == Mode.HTTP_503) return 503;
            return 200;
        }
        @Override public InputStream getInputStream() throws IOException {
            int status = getResponseCode();
            if (status >= 400) throw new IOException("mock HTTP " + status);
            String body = fixture.mode == Mode.MALFORMED ? "not valid JSON"
                    : body(fixture.adapter, fixture.mode == Mode.REJECTED, url);
            return stream(body);
        }
        @Override public InputStream getErrorStream() { return stream("{\"error\":\"fixture\"}"); }
        private static InputStream stream(String s) {
            return new ByteArrayInputStream(s.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static String body(Adapter adapter, boolean bad, URL url) {
        switch (adapter) {
            case AUDIUS:
                return "{\"data\":[{\"id\":\"a1\",\"title\":\"Fixture Song\","
                        + "\"user\":{\"name\":\"Fixture Artist\"},\"duration\":63,"
                        + "\"permalink\":\"/fixture/song\",\"is_streamable\":" + !bad + "}]}";
            case FUNKWHALE:
                return "{\"results\":[{\"id\":\"f1\",\"title\":\"Fixture Song\","
                        + "\"artist\":{\"name\":\"Fixture Artist\"},\"duration\":63,"
                        + "\"license\":\"CC BY 4.0\",\"listen_url\":\"/listen/f1\","
                        + "\"is_playable\":" + !bad + "}]}";
            case CCMIXTER:
                return "[{\"upload_id\":\"c1\",\"upload_name\":\"Fixture Song\","
                        + "\"user_real_name\":\"Fixture Artist\",\"license_url\":\"" + (bad ? NC : BY)
                        + "\",\"files\":[{\"download_url\":\"https://ccmixter.org/fixture.mp3\","
                        + "\"file_format_info\":{\"media-type\":\"audio\",\"default-ext\":\"mp3\",\"ps\":\"1:03\"}}]}]";
            case JAMENDO:
                return "{\"headers\":{\"code\":0},\"results\":[{\"id\":\"j1\",\"name\":\"Fixture Song\","
                        + "\"artist_name\":\"Fixture Artist\",\"license_ccurl\":\"" + BY
                        + "\",\"audio\":\"https://example.test/preview.mp3\","
                        + "\"audiodownload\":\"https://example.test/full.mp3\",\"duration\":63,"
                        + "\"audiodownload_allowed\":" + !bad + "}]}";
            case OPENVERSE:
                return "{\"results\":[{\"id\":\"o1\",\"title\":\"Fixture Song\",\"creator\":\"Fixture Artist\","
                        + "\"category\":\"music\",\"duration\":63000,\"license_version\":\"4.0\","
                        + "\"license\":\"" + (bad ? "by-nc" : "by") + "\",\"license_url\":\"" + (bad ? NC : BY)
                        + "\",\"attribution\":\"Fixture Artist\",\"url\":\"https://example.test/full.ogg\","
                        + "\"foreign_landing_url\":\"https://example.test/track\"}]}";
            case ARCHIVE:
                if (url.getPath().startsWith("/metadata/")) {
                    return "{\"result\":[{\"name\":\"fixture.ogg\",\"format\":\"Ogg Vorbis\",\"length\":\"63\"}]}";
                }
                return "{\"response\":{\"docs\":[{\"identifier\":\"fixture-recording\",\"title\":\"Fixture Song\","
                        + "\"creator\":\"Fixture Artist\",\"licenseurl\":\"" + BY
                        + "\",\"access-restricted-item\":" + bad + "}]}}";
            case COMMONS:
                return "{\"query\":{\"pages\":{\"123456\":{\"pageid\":123456,\"title\":\"File:Fixture.ogg\","
                        + "\"imageinfo\":[{\"url\":\"https://upload.wikimedia.org/wikipedia/commons/a/aa/Fixture.ogg\","
                        + "\"extmetadata\":{\"ObjectName\":{\"value\":\"Fixture Song\"},"
                        + "\"Artist\":{\"value\":\"Fixture Artist\"},\"Credit\":{\"value\":\"Own work\"},"
                        + "\"LicenseShortName\":{\"value\":\"CC BY 4.0\"},\"LicenseUrl\":{\"value\":\""
                        + (bad ? NC : BY) + "\"}}}]}}}}";
            case APPLE:
                return "{\"results\":[{\"kind\":\"" + (bad ? "podcast" : "song") + "\","
                        + "\"trackId\":123,\"trackName\":\"Fixture Song\",\"artistName\":\"Fixture Artist\","
                        + "\"trackViewUrl\":\"https://music.apple.com/id/song/fixture/123\","
                        + "\"previewUrl\":\"https://example.test/preview.m4a\",\"trackTimeMillis\":63000}]}";
            default: throw new AssertionError(adapter);
        }
    }
}
