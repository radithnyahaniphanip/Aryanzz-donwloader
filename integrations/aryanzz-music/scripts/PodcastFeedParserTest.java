package app.aryanzz.music;

public final class PodcastFeedParserTest {
    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void expectFailure(String xml) throws Exception {
        boolean failed = false;
        try {
            PodcastFeedParser.parse(xml, "https://example.com/feed.xml");
        } catch (Exception expected) {
            failed = true;
        }
        check(failed, "Expected parser to reject unsafe or malformed XML.");
    }

    public static void main(String[] args) throws Exception {
        String rss = "<?xml version='1.0' encoding='UTF-8'?>"
                + "<rss version='2.0' xmlns:itunes='http://www.itunes.com/dtds/podcast-1.0.dtd'>"
                + "<channel><title>ARYANZZ Test Podcast</title>"
                + "<description><![CDATA[<p>Uji feed RSS.</p>]]></description>"
                + "<itunes:image href='https://cdn.example.com/cover.jpg'/>"
                + "<item><title>Episode Satu</title><guid>episode-1</guid>"
                + "<link>https://example.com/episodes/1</link>"
                + "<enclosure url='https://cdn.example.com/episode-1.mp3' type='audio/mpeg'/>"
                + "<itunes:author>Host Satu</itunes:author><itunes:duration>01:02:03</itunes:duration>"
                + "<description>Deskripsi episode.</description></item>"
                + "<item><title>HTTP ditolak</title>"
                + "<enclosure url='http://cdn.example.com/episode-2.mp3' type='audio/mpeg'/>"
                + "</item>"
                + "<item><title>Video ditolak</title>"
                + "<enclosure url='https://cdn.example.com/video.mp4' type='video/mp4'/>"
                + "</item></channel></rss>";

        PodcastFeedParser.Feed feed = PodcastFeedParser.parse(rss, "https://example.com/feed.xml");
        check("ARYANZZ Test Podcast".equals(feed.title), "RSS channel title was not parsed.");
        check("https://cdn.example.com/cover.jpg".equals(feed.imageUrl), "RSS artwork was not parsed.");
        check(feed.description.contains("Uji feed RSS"), "RSS description was not cleaned.");
        check(feed.episodes.size() == 1, "Only supported HTTPS audio enclosures should be accepted.");
        PodcastFeedParser.Episode episode = feed.episodes.get(0);
        check("Episode Satu".equals(episode.title), "RSS episode title was not parsed.");
        check("Host Satu".equals(episode.author), "iTunes author was not parsed.");
        check(episode.durationMs == 3723000L, "iTunes duration was not parsed.");
        check("https://example.com/episodes/1".equals(episode.link), "RSS episode link was not parsed.");

        String atom = "<?xml version='1.0'?>"
                + "<feed xmlns='http://www.w3.org/2005/Atom'><title>Atom Cast</title>"
                + "<subtitle>Feed Atom.</subtitle><icon>https://cdn.example.com/atom.png</icon>"
                + "<entry><title>Episode Atom</title><id>atom-1</id>"
                + "<author><name>Host Atom</name></author><updated>2026-12-09T00:00:00Z</updated>"
                + "<link rel='alternate' href='https://example.com/atom/1'/>"
                + "<link rel='enclosure' href='https://cdn.example.com/atom-1.m4a' type='audio/mp4'/>"
                + "<content>Isi episode.</content></entry></feed>";
        PodcastFeedParser.Feed atomFeed = PodcastFeedParser.parse(atom, "https://example.com/atom.xml");
        check("Atom Cast".equals(atomFeed.title), "Atom title was not parsed.");
        check(atomFeed.episodes.size() == 1, "Atom enclosure was not parsed.");
        check("Host Atom".equals(atomFeed.episodes.get(0).author), "Atom author was not parsed.");
        check(atomFeed.episodes.get(0).durationMs == 0L, "Missing duration must remain unknown.");
        check("https://example.com/atom/1".equals(atomFeed.episodes.get(0).link), "Atom alternate link was not parsed.");

        check(PodcastFeedParser.parseDurationMs("3:07") == 187000L, "MM:SS duration failed.");
        check(PodcastFeedParser.parseDurationMs("90") == 90000L, "Seconds duration failed.");
        check(PodcastFeedParser.parseDurationMs("999:99:99") == 0L, "Unbounded duration was not rejected.");
        check(!PodcastFeedParser.isHttpsUrl("http://example.com/feed.xml"), "HTTP feed URL must be rejected.");
        check(!PodcastFeedParser.isAudioUrl("https://example.com/movie.mp4", "video/mp4"),
                "Video enclosure must not be treated as podcast audio.");
        check(PodcastFeedParser.isAudioUrl("https://example.com/audio.mp3", ""),
                "Recognized audio extension should be accepted.");

        expectFailure("<!DOCTYPE rss [<!ENTITY xxe SYSTEM 'file:///etc/passwd'>]>"
                + "<rss><channel><title>&xxe;</title></channel></rss>");
        expectFailure("<rss><channel><item>");

        System.out.println("PASS PodcastFeedParser: RSS, Atom, HTTPS audio enclosures, metadata, duration bounds and XML entity rejection.");
    }
}
