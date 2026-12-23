package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.*;

/**
 * Read-only discovery and streaming adapter for openly licensed Internet Archive audio.
 *
 * Search is restricted to items that declare a Creative Commons or Public Domain
 * license URL. The original item page and license are retained for attribution.
 * This adapter only discovers streams. The separate offline cache accepts only the
 * open licenses verified here and preserves the original attribution metadata.
 */
public final class ArchiveSource {
    private static final String SEARCH_ENDPOINT = "https://archive.org/advancedsearch.php";
    private static final String METADATA_ENDPOINT = "https://archive.org/metadata/";
    private static final int CONNECT_TIMEOUT_MS = 6000;
    private static final int READ_TIMEOUT_MS = 8000;
    private static final ExecutorService DETAILS = Executors.newFixedThreadPool(4);
    private static final int MAX_BODY_CHARS = 3_000_000;

    private ArchiveSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.isEmpty()) return tracks;

        String safeQuery = clean.replaceAll("[^\\p{L}\\p{N} ]", " ")
                .replaceAll("\\s+", " ").trim();
        if (safeQuery.isEmpty()) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 10));
        StringBuilder termClauses = new StringBuilder();
        String[] terms = safeQuery.split("\\s+");
        int usedTerms = 0;
        for (String term : terms) {
            if (term.isEmpty() || usedTerms >= 8) continue;
            if (usedTerms > 0) termClauses.append(" AND ");
            String quoted = "\"" + term + "\"";
            termClauses.append("(title:").append(quoted)
                    .append(" OR creator:").append(quoted)
                    .append(" OR subject:").append(quoted)
                    .append(" OR (collection:netlabels AND description:").append(quoted).append("))");
            usedTerms++;
        }
        if (usedTerms == 0) return tracks;
        String lucene = "mediatype:audio AND licenseurl:http* AND NOT collection:librivox* AND NOT collection:audio_book* AND NOT collection:podcast* AND (" + termClauses + ")";
        StringBuilder address = new StringBuilder(SEARCH_ENDPOINT)
                .append("?q=").append(encode(lucene))
                .append("&fl%5B%5D=identifier")
                .append("&fl%5B%5D=title")
                .append("&fl%5B%5D=creator")
                .append("&fl%5B%5D=licenseurl")
                .append("&fl%5B%5D=collection")
                .append("&fl%5B%5D=subject")
                .append("&fl%5B%5D=year")
                .append("&fl%5B%5D=access-restricted-item")
                .append("&rows=").append(Math.min(60, safeLimit * 6))
                .append("&page=1&sort%5B%5D=downloads%20desc&output=json");

        JSONObject payload = new JSONObject(get(address.toString()));
        JSONObject response = payload.optJSONObject("response");
        JSONArray docs = response == null ? null : response.optJSONArray("docs");
        if (docs == null) return tracks;

        // A release may contain several individually named recordings. Fetch a
        // bounded group concurrently and keep only verified song-level identities.
        CompletionService<List<MusicTrack>> completed = new ExecutorCompletionService<>(DETAILS);
        List<Future<List<MusicTrack>>> pending = new ArrayList<>();
        for (int i=0;i<docs.length()&&pending.size()<Math.min(12,safeLimit+3);i++){
            JSONObject doc=docs.optJSONObject(i);
            if(doc==null||!safeDocument(doc))continue;
            pending.add(completed.submit(()->loadAlbumTracks(doc,clean,safeLimit)));
        }
        Map<String,MusicTrack> unique=new LinkedHashMap<>();
        long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(12);
        try{
            for(int remaining=pending.size();remaining>0&&unique.size()<safeLimit;remaining--){
                long wait=deadline-System.nanoTime();if(wait<=0)break;
                Future<List<MusicTrack>> job=completed.poll(wait,TimeUnit.NANOSECONDS);
                if(job==null)break;
                try{
                    for(MusicTrack track:job.get()){
                        unique.putIfAbsent(track.key(),track);
                        if(unique.size()>=safeLimit)break;
                    }
                }catch(ExecutionException unavailable){/* one album does not suppress other albums */}
            }
        }finally{for(Future<?> job:pending)if(!job.isDone())job.cancel(true);}
        tracks.addAll(unique.values());
        return tracks;
    }

    private static boolean safeDocument(JSONObject doc){
        String identifier=doc.optString("identifier","").trim(),title=cleanText(doc.optString("title",""));
        String license=secureUrl(firstString(doc.opt("licenseurl")));
        return identifier.matches("[A-Za-z0-9._-]{1,150}")&&!title.isEmpty()&&isOpenLicense(license)
                && !isTruthy(firstString(doc.opt("access-restricted-item")))
                && !isSpokenWordItem(identifier,title,allStrings(doc.opt("collection")),allStrings(doc.opt("subject")));
    }
    private static List<MusicTrack> loadAlbumTracks(JSONObject doc,String query,int limit)throws Exception{
        if(Thread.currentThread().isInterrupted())return new ArrayList<>();
        String id=doc.optString("identifier");
        JSONObject filePayload=new JSONObject(get(METADATA_ENDPOINT+encodePathSegment(id)+"/files?start=0&count=100"));
        JSONArray files=filePayload.optJSONArray("result");
        if(files==null)files=filePayload.optJSONArray("files");
        if(files==null)return new ArrayList<>();
        return parseAlbumTracks(doc,files,query,limit);
    }

    static List<MusicTrack> parseAlbumTracks(JSONObject doc,JSONArray files,String query,int limit)throws Exception{
        List<MusicTrack> out=new ArrayList<>();
        if(!safeDocument(doc)||files==null||limit<=0)return out;
        String id=doc.optString("identifier"),albumTitle=cleanText(doc.optString("title",""));
        String albumCreator=cleanText(firstString(doc.opt("creator")));
        String license=secureUrl(firstString(doc.opt("licenseurl")));
        String collection=cleanText(allStrings(doc.opt("collection")));
        String subject=cleanText(allStrings(doc.opt("subject")));
        String page="https://archive.org/details/"+encodePathSegment(id);
        String year=cleanText(doc.optString("year",""));
        List<JSONObject> originals=new ArrayList<>();
        for(int i=0;i<files.length();i++){
            JSONObject f=files.optJSONObject(i);
            if(f==null||rankPlayable(f)>=99||isTruthy(f.optString("private","false")))continue;
            String technical=f.optString("name","").toLowerCase(Locale.ROOT);
            if(technical.matches(".*(?:preview|sample|snippet|clip)(?:[_. -]|$).*"))continue;
            if("original".equalsIgnoreCase(f.optString("source","")))originals.add(f);
        }
        // When original formats are present, skip their derivative copies. If a
        // collection consists solely of derivatives, use only named musical entries.
        List<JSONObject> candidates=originals;
        if(candidates.isEmpty()){
            candidates=new ArrayList<>();
            for(int i=0;i<files.length();i++){
                JSONObject f=files.optJSONObject(i);
                if(f!=null&&rankPlayable(f)<99&&!isTruthy(f.optString("private","false"))
                   &&!f.optString("title","").trim().isEmpty())candidates.add(f);
            }
        }
        Map<String,JSONObject> distinct=new LinkedHashMap<>();
        for(JSONObject f:candidates){
            String title=cleanText(f.optString("title",""));
            String artist=cleanText(f.optString("artist", f.optString("creator","")));
            if(title.isEmpty()&&candidates.size()==1&&!VeloraEditorialFeed.genericCollection(albumTitle))title=albumTitle;
            if(artist.isEmpty())artist=albumCreator;
            long duration=parseDurationMs(f.opt("length"));
            String filename=f.optString("name","");
            String declared=secureUrl(firstString(f.opt("licenseurl")));
            if(!declared.isEmpty()&&!license.equals(declared))continue;
            if(title.isEmpty()||artist.isEmpty()||duration<40_000||VeloraEditorialFeed.genericCollection(title)
                ||VeloraFullTrackPolicy.isClip(title)||VeloraFullTrackPolicy.isUnreliableUpload(title,artist)
                ||filename.isEmpty()||filename.length()>240||filename.contains("/")||filename.contains("\\")
                ||filename.contains("..")||filename.toLowerCase(Locale.ROOT).matches(".*(?:preview|snippet|sample)(?:[_. -]|$).*"))continue;
            String key=MusicSearchRelevance.normalize(title)+"|"+MusicSearchRelevance.normalize(artist)+"|"+f.optString("track","");
            JSONObject previous=distinct.get(key);
            if(previous==null||rankPlayable(f)<rankPlayable(previous))distinct.put(key,f);
        }
        VeloraSearchEdition.Search intention=VeloraSearchEdition.parse(query);
        for(JSONObject f:distinct.values()){
            if(out.size()>=limit)break;
            String title=cleanText(f.optString("title",""));
            String artist=cleanText(f.optString("artist",f.optString("creator","")));
            if(title.isEmpty())title=albumTitle;if(artist.isEmpty())artist=albumCreator;
            String file=f.optString("name");
            String album=cleanText(f.optString("album",candidates.size()>1?albumTitle:year));
            long duration=parseDurationMs(f.opt("length"));
            String evidence=albumTitle+" "+subject+" "+collection+" "+cleanText(f.optString("genre",""));
            String url="https://archive.org/download/"+encodePathSegment(id)+"/"+encodePathSegment(file);
            MusicTrack track=new MusicTrack(id+"-"+file,title,artist,album,"",url,"internet_archive",
                page,duration,true,"Internet Archive",formatLicense(license),license,title+" by "+artist+". Source: "+page+". License: "+license,evidence);
            if(VeloraSearchEdition.scoreTrack(intention,query,track)<0
                || !VeloraTitleDirectory.matchesKnownTrack(query,track))continue;
            out.add(track);
        }
        return out;
    }
    private static int rankPlayable(JSONObject file){
        String name=file.optString("name","").toLowerCase(Locale.ROOT),format=file.optString("format","").toLowerCase(Locale.ROOT);
        if(format.contains("encrypted")||format.contains("metadata")||format.contains("thumbnail"))return 99;
        if(name.endsWith(".mp3"))return 0;if(name.endsWith(".m4a"))return 1;
        if(name.endsWith(".ogg")||name.endsWith(".oga"))return 2;
        if(name.endsWith(".opus"))return 3;if(name.endsWith(".flac"))return 4;if(name.endsWith(".wav"))return 5;
        return 99;
    }

    private static JSONObject choosePlayableFile(JSONArray files) {
        JSONObject best = null;
        int bestRank = Integer.MAX_VALUE;
        for (int i = 0; i < files.length(); i++) {
            JSONObject file = files.optJSONObject(i);
            if (file == null || isTruthy(file.optString("private", "false"))) continue;
            String name = file.optString("name", "").trim().toLowerCase(Locale.ROOT);
            String format = file.optString("format", "").toLowerCase(Locale.ROOT);
            int rank;
            if (name.endsWith(".mp3")) rank = 0;
            else if (name.endsWith(".m4a")) rank = 1;
            else if (name.endsWith(".ogg") || name.endsWith(".oga")) rank = 2;
            else if (name.endsWith(".opus")) rank = 3;
            else if (name.endsWith(".flac")) rank = 4;
            else if (name.endsWith(".wav")) rank = 5;
            else continue;

            if (format.contains("encrypted") || format.contains("metadata")
                    || format.contains("thumbnail")) continue;
            if (rank < bestRank) {
                best = file;
                bestRank = rank;
            }
        }
        return best;
    }

    private static String get(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "Auralys/1.0 (read-only catalogue)");
        try {
            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Internet Archive returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("Internet Archive response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Internet Archive returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    private static String firstString(Object value) {
        if (value == null || value == JSONObject.NULL) return "";
        if (value instanceof JSONArray) {
            JSONArray array = (JSONArray) value;
            return array.length() == 0 ? "" : array.optString(0, "");
        }
        return String.valueOf(value);
    }

    private static String allStrings(Object value) {
        if (value == null || value == JSONObject.NULL) return "";
        if (value instanceof JSONArray) {
            JSONArray array = (JSONArray) value;
            List<String> values = new ArrayList<>();
            for (int i = 0; i < array.length(); i++) {
                String item = array.optString(i, "").trim();
                if (!item.isEmpty()) values.add(item);
            }
            return String.join(" ", values);
        }
        return String.valueOf(value);
    }

    private static boolean isSpokenWordItem(String identifier, String title, String collection, String subject) {
        String combined = (identifier + " " + title + " " + collection + " " + subject)
                .toLowerCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        return combined.contains("librivox")
                || combined.contains("audio_book")
                || combined.contains("audiobook")
                || combined.contains("podcast")
                || combined.contains("spoken_word")
                || combined.contains("lecture")
                || combined.contains("speech")
                || combined.contains("talk_radio");
    }

    private static String cleanText(String value) {
        if (value == null) return "";
        return value.replaceAll("<[^>]*>", " ").replaceAll("\\s+", " ").trim();
    }

    private static boolean isTruthy(String value) {
        if (value == null) return false;
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return "true".equals(normalized) || "1".equals(normalized) || "yes".equals(normalized);
    }

    private static boolean isOpenLicense(String value) {
        String normalized = value == null ? "" : value.toLowerCase(Locale.ROOT);
        boolean creativeCommons = normalized.startsWith("https://creativecommons.org/licenses/")
                || normalized.startsWith("http://creativecommons.org/licenses/");
        boolean publicDomain = normalized.startsWith("https://creativecommons.org/publicdomain/")
                || normalized.startsWith("http://creativecommons.org/publicdomain/");
        return (creativeCommons && !normalized.contains("/by-nc")
                && !normalized.contains("/by-nd"))
                || publicDomain;
    }

    private static String formatLicense(String url) {
        String normalized = url == null ? "" : url.toLowerCase(Locale.ROOT);
        if (normalized.contains("/publicdomain/")) return "Public Domain";
        if (normalized.contains("/licenses/")) return "Creative Commons (see license)";
        return "Open license (see source)";
    }

    private static long parseDurationMs(Object value) {
        if (value == null || value == JSONObject.NULL) return 0L;
        String raw = String.valueOf(value).trim();
        try {
            if (raw.contains(":")) {
                String[] parts = raw.split(":");
                double seconds = 0;
                for (String part : parts) seconds = seconds * 60 + Double.parseDouble(part);
                return Math.max(0L, (long) (seconds * 1000.0));
            }
            return Math.max(0L, (long) (Double.parseDouble(raw) * 1000.0));
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private static String secureUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://")) clean = "https://" + clean.substring(7);
        return clean.startsWith("https://") ? clean : "";
    }

    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
    }

    private static String encodePathSegment(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name()).replace("+", "%20");
    }
}
