package app.aryanzz.music;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.StringReader;
import java.net.URI;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Bounded, network-free RSS 2.0 and Atom parser for user-supplied podcast feeds. */
public final class PodcastFeedParser {
    public static final int MAX_EPISODES = 100;

    public static final class Feed {
        public final String url;
        public final String title;
        public final String description;
        public final String imageUrl;
        public final List<Episode> episodes;

        Feed(String url, String title, String description, String imageUrl,
             List<Episode> episodes) {
            this.url = url;
            this.title = title;
            this.description = description;
            this.imageUrl = imageUrl;
            this.episodes = Collections.unmodifiableList(new ArrayList<>(episodes));
        }
    }

    public static final class Episode {
        public final String id;
        public final String title;
        public final String author;
        public final String description;
        public final String publishedAt;
        public final String audioUrl;
        public final String mimeType;
        public final String link;
        public final long durationMs;

        Episode(String id, String title, String author, String description,
                String publishedAt, String audioUrl, String mimeType,
                String link, long durationMs) {
            this.id = id;
            this.title = title;
            this.author = author;
            this.description = description;
            this.publishedAt = publishedAt;
            this.audioUrl = audioUrl;
            this.mimeType = mimeType;
            this.link = link;
            this.durationMs = durationMs;
        }
    }

    private PodcastFeedParser() {}

    public static Feed parse(String xml, String feedUrl) throws Exception {
        if (xml == null || xml.trim().isEmpty()) {
            throw new IllegalArgumentException("Feed podcast kosong.");
        }
        String lower = xml.toLowerCase(Locale.ROOT);
        if (lower.contains("<!doctype") || lower.contains("<!entity")) {
            throw new IllegalArgumentException("Deklarasi DTD dan entity eksternal tidak diizinkan.");
        }

        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        setFeature(factory, XMLConstants.FEATURE_SECURE_PROCESSING, true);
        setFeature(factory, "http://apache.org/xml/features/disallow-doctype-decl", true);
        setFeature(factory, "http://xml.org/sax/features/external-general-entities", false);
        setFeature(factory, "http://xml.org/sax/features/external-parameter-entities", false);
        setFeature(factory, "http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        try { factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, ""); }
        catch (Exception ignored) {}
        try { factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, ""); }
        catch (Exception ignored) {}

        Document document = factory.newDocumentBuilder()
                .parse(new InputSource(new StringReader(xml)));
        Element root = document.getDocumentElement();
        if (root == null) throw new IllegalArgumentException("Struktur feed tidak valid.");

        Element channel = child(root, "channel");
        Element container = channel == null ? root : channel;
        String title = childText(container, "title");
        if (title.isEmpty()) title = "Podcast";
        String description = limit(childText(container, "description", "subtitle"), 2000);
        String imageUrl = findImage(container);

        ArrayList<Episode> episodes = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Node node = container.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (!(node instanceof Element)) continue;
            Element item = (Element) node;
            String name = localName(item);
            if (!"item".equals(name) && !"entry".equals(name)) continue;
            Episode episode = parseEpisode(item);
            if (episode == null || !seen.add(episode.id)) continue;
            episodes.add(episode);
            if (episodes.size() >= MAX_EPISODES) break;
        }

        return new Feed(clean(feedUrl), limit(title, 300), description, imageUrl, episodes);
    }

    private static Episode parseEpisode(Element item) {
        String title = limit(childText(item, "title"), 300);
        if (title.isEmpty()) return null;

        String audioUrl = "";
        String mimeType = "";
        String link = "";
        for (Node node = item.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (!(node instanceof Element)) continue;
            Element element = (Element) node;
            String name = localName(element);
            if ("enclosure".equals(name)) {
                audioUrl = first(attribute(element, "url"), audioUrl);
                mimeType = first(attribute(element, "type"), mimeType);
            } else if ("link".equals(name)) {
                String rel = attribute(element, "rel");
                String href = attribute(element, "href");
                if ("enclosure".equalsIgnoreCase(rel)) {
                    audioUrl = first(href, audioUrl);
                    mimeType = first(attribute(element, "type"), mimeType);
                } else if (rel.isEmpty() || "alternate".equalsIgnoreCase(rel)) {
                    link = first(href, clean(element.getTextContent()), link);
                }
            } else if ("content".equals(name)) {
                String medium = attribute(element, "medium");
                String type = attribute(element, "type");
                if ("audio".equalsIgnoreCase(medium) || type.toLowerCase(Locale.ROOT).startsWith("audio/")) {
                    audioUrl = first(attribute(element, "url"), audioUrl);
                    mimeType = first(type, mimeType);
                }
            }
        }

        if (!isAudioUrl(audioUrl, mimeType)) return null;
        String safeLink = isHttpsUrl(link) ? clean(link) : "";
        String guid = childText(item, "guid", "id");
        String id = first(guid, safeLink, clean(audioUrl));
        if (id.isEmpty()) return null;

        String author = limit(childText(item, "author", "creator", "artist"), 300);
        String description = limit(childText(item, "description", "summary", "encoded", "content"), 2000);
        String published = limit(childText(item, "pubDate", "published", "updated", "date"), 120);
        long durationMs = parseDurationMs(childText(item, "duration"));
        return new Episode(id, title, author, description, published,
                clean(audioUrl), clean(mimeType), safeLink, durationMs);
    }

    private static String findImage(Element container) {
        for (Node node = container.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (!(node instanceof Element)) continue;
            Element element = (Element) node;
            String name = localName(element);
            if ("image".equals(name)) {
                String href = attribute(element, "href");
                if (isHttpsUrl(href)) return clean(href);
                String url = childText(element, "url");
                if (isHttpsUrl(url)) return clean(url);
            } else if ("logo".equals(name) || "icon".equals(name)) {
                String url = clean(element.getTextContent());
                if (isHttpsUrl(url)) return url;
            }
        }
        return "";
    }

    private static Element child(Element parent, String... names) {
        if (parent == null) return null;
        for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (!(node instanceof Element)) continue;
            String found = localName((Element) node);
            for (String wanted : names) {
                if (wanted.equalsIgnoreCase(found)) return (Element) node;
            }
        }
        return null;
    }

    private static String childText(Element parent, String... names) {
        Element element = child(parent, names);
        if (element == null) return "";
        Element nestedName = child(element, "name");
        return cleanText(nestedName == null ? element.getTextContent() : nestedName.getTextContent());
    }

    private static String localName(Element element) {
        String name = element.getLocalName();
        if (name == null || name.isEmpty()) name = element.getTagName();
        int colon = name.indexOf(':');
        return colon >= 0 ? name.substring(colon + 1).toLowerCase(Locale.ROOT)
                : name.toLowerCase(Locale.ROOT);
    }

    private static String attribute(Element element, String name) {
        if (element == null || !element.hasAttribute(name)) return "";
        return clean(element.getAttribute(name));
    }

    static boolean isAudioUrl(String value, String mimeType) {
        if (!isHttpsUrl(value)) return false;
        String mime = clean(mimeType).toLowerCase(Locale.ROOT);
        if (mime.startsWith("audio/") || "application/ogg".equals(mime)) return true;
        if (!mime.isEmpty() && !"application/octet-stream".equals(mime)) return false;
        try {
            String path = new URI(value.trim()).getPath();
            if (path == null) return false;
            String lower = path.toLowerCase(Locale.ROOT);
            return lower.endsWith(".mp3") || lower.endsWith(".m4a")
                    || lower.endsWith(".m4b") || lower.endsWith(".aac")
                    || lower.endsWith(".ogg") || lower.endsWith(".oga")
                    || lower.endsWith(".opus") || lower.endsWith(".wav")
                    || lower.endsWith(".flac");
        } catch (Exception ignored) {
            return false;
        }
    }

    static boolean isHttpsUrl(String value) {
        if (value == null || value.trim().isEmpty()) return false;
        try {
            URI uri = new URI(value.trim());
            return "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null && uri.getUserInfo() == null;
        } catch (Exception ignored) {
            return false;
        }
    }

    static long parseDurationMs(String raw) {
        String value = clean(raw);
        if (value.isEmpty()) return 0L;
        try {
            String[] parts = value.split(":");
            long seconds;
            if (parts.length == 1) {
                seconds = Long.parseLong(parts[0]);
            } else if (parts.length == 2) {
                seconds = Math.addExact(Math.multiplyExact(Long.parseLong(parts[0]), 60L),
                        Long.parseLong(parts[1]));
            } else if (parts.length == 3) {
                seconds = Math.addExact(
                        Math.addExact(Math.multiplyExact(Long.parseLong(parts[0]), 3600L),
                                Math.multiplyExact(Long.parseLong(parts[1]), 60L)),
                        Long.parseLong(parts[2]));
            } else {
                return 0L;
            }
            if (seconds < 0L || seconds > 7L * 24L * 60L * 60L) return 0L;
            return seconds * 1000L;
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private static String cleanText(String value) {
        String text = clean(value);
        text = text.replaceAll("(?is)<script[^>]*>.*?</script>", " ")
                .replaceAll("(?is)<style[^>]*>.*?</style>", " ")
                .replaceAll("(?is)<[^>]+>", " ")
                .replace("&nbsp;", " ").replace("&#160;", " ");
        return clean(text);
    }

    private static String limit(String value, int max) {
        String text = clean(value);
        return text.length() <= max ? text : text.substring(0, max);
    }

    private static String first(String... values) {
        for (String value : values) {
            String candidate = clean(value);
            if (!candidate.isEmpty()) return candidate;
        }
        return "";
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim().replaceAll("\\s+", " ");
    }

    private static void setFeature(DocumentBuilderFactory factory, String feature, boolean enabled) {
        try { factory.setFeature(feature, enabled); }
        catch (Exception ignored) {}
    }
}
