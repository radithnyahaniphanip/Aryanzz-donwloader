package app.aryanzz.music;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import org.jsoup.Jsoup;
import org.jsoup.nodes.*;
import org.jsoup.select.Elements;

/** Dogmazic public search form and the artist-licensed, explicitly shared guest audio link.
 * No account, session scraping, private API, downloads into Velora, or provider bypass. */
final class DogmazicSource {
    static final String SOURCE="dogmazic", PROVIDER="Dogmazic";
    static final String BASE="https://play.dogmazic.net";
    private static final int MAX_BYTES=3_000_000, MAX_DETAILS=6;
    private static final ExecutorService DETAILS=Executors.newFixedThreadPool(3);

    static final class Candidate {
        final String id,title,artist,album,page,license;
        final long duration;
        Candidate(String id,String title,String artist,String album,String page,String license,long duration) {
            this.id=id;this.title=title;this.artist=artist;this.album=album;this.page=page;
            this.license=license;this.duration=duration;
        }
    }

    static List<MusicTrack> search(String query) throws Exception {
        if(query==null||query.trim().length()<2||query.length()>160) return Collections.emptyList();
        String core=MusicSearchRelevance.requestsRemix(query)?MusicSearchRelevance.remixCore(query):query;
        if(core.trim().length()<2) core=query;
        List<Candidate> candidates=parseSearch(fetch(BASE+"/search.php",core),query);
        List<Future<MusicTrack>> jobs=new ArrayList<>();
        for(Candidate c:candidates) {
            if(Thread.currentThread().isInterrupted()) break;
            jobs.add(DETAILS.submit(()->parseDetails(c,fetch(c.page,null))));
        }
        List<MusicTrack> out=new ArrayList<>();
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(15);
        try {
            for(Future<MusicTrack> job:jobs) {
                long remaining=end-System.nanoTime();
                if(remaining<=0) break;
                try {
                    MusicTrack t=job.get(remaining,TimeUnit.NANOSECONDS);
                    if(t!=null) out.add(t);
                } catch(ExecutionException|TimeoutException ignored){}
            }
        } finally { for(Future<?> job:jobs) if(!job.isDone())job.cancel(true); }
        return out;
    }

    static List<Candidate> parseSearch(String html,String query) {
        List<Candidate> out=new ArrayList<>();
        Set<String> seen=new HashSet<>();
        Document doc=Jsoup.parse(html,BASE);
        VeloraSearchEdition.Search intention=VeloraSearchEdition.parse(query);
        for(Element row:doc.select("tr")) {
            Element song=row.selectFirst("td.cel_song a[href]");
            Element credit=row.selectFirst("td.cel_license a[href]");
            if(song==null||credit==null)continue;
            String page=song.absUrl("href");
            String id=songId(page);
            String license=OpenverseMusicContract.reusableLicenseUrl(credit.attr("href"));
            if(id.isEmpty()||license.isEmpty()||seen.contains(id))continue;
            String title=song.text().trim(), artist=field(row,"td.cel_artist"), album=field(row,"td.cel_album");
            long duration=durationMs(field(row,"td.cel_time"));
            if(title.isEmpty()||artist.isEmpty()||duration<=0||VeloraFullTrackPolicy.isClip(title)
                    || VeloraFullTrackPolicy.isUnreliableUpload(title,artist)
                    || VeloraSearchEdition.score(intention,query,title,artist)<0
                    ||(!VeloraTitleDirectory.matchesKnownIntent(query,title,artist)
                        &&!VeloraTitleDirectory.licensedAlternate(query,title,artist,license)))continue;
            out.add(new Candidate(id,title,artist,album,page,license,duration));
            seen.add(id);
            if(out.size()>=MAX_DETAILS)break;
        }
        return out;
    }

    private static String field(Element row,String selector) {
        Element e=row.selectFirst(selector);return e==null?"":e.text().trim();
    }

    static MusicTrack parseDetails(Candidate c,String html) {
        Document doc=Jsoup.parse(html,c.page);
        boolean sameLicense=false;
        for(Element link:doc.select("a[href]"))
            if(c.license.equals(OpenverseMusicContract.reusableLicenseUrl(link.attr("href"))))sameLicense=true;
        if(!sameLicense)return null;
        // Only the song's published "Lien" link, not a script, hidden endpoint or download handler.
        for(Element a:doc.select("a[href]")) {
            String url=a.absUrl("href");
            if(!guestAudio(c.id,url))continue;
            String label=c.license.contains("/by-sa/")?"CC BY-SA":c.license.contains("/licenses/by/")?"CC BY":
                    c.license.contains("/zero/")?"CC0":"Public Domain Mark";
            return new MusicTrack(c.id,c.title,c.artist,c.album,"",url,SOURCE,c.page,c.duration,false,
                    PROVIDER,label,c.license,c.title+" · "+c.artist+" · "+c.page+" · "+c.license);
        }
        return null;
    }

    static boolean safeTrack(MusicTrack track) {
        return track!=null&&SOURCE.equals(track.source)&&PROVIDER.equals(track.provider)
                && track.id.equals(songId(track.sourceUrl))
                && guestAudio(track.id,track.streamUrl)
                && !OpenverseMusicContract.reusableLicenseUrl(track.licenseUrl).isEmpty()
                && track.durationMs>0&&track.durationMs<=86400000L&&!track.downloadable
                && !VeloraFullTrackPolicy.isClip(track.title) && !VeloraFullTrackPolicy.isUnreliableUpload(track.title,track.artist)
                && !track.attribution.isEmpty();
    }

    private static boolean official(URI u) {
        return "https".equals(u.getScheme())&&"play.dogmazic.net".equalsIgnoreCase(u.getHost())
                &&u.getRawUserInfo()==null&&u.getPort()==-1&&u.getRawFragment()==null;
    }

    static String songId(String page) {
        try {
            URI u=new URI(page);
            if(!official(u)||!"/song.php".equals(u.getPath()))return "";
            Matcher m=Pattern.compile("^action=show_song&song_id=([0-9]{1,12})$").matcher(u.getRawQuery()==null?"":u.getRawQuery());
            return m.matches()?m.group(1):"";
        }catch(Exception ignored){return "";}
    }

    static boolean guestAudio(String id,String address) {
        try {
            URI u=new URI(address);
            if(!id.matches("[0-9]{1,12}")||!official(u)||u.getRawQuery()!=null)return false;
            String path=u.getRawPath(),decoded=u.getPath();
            return path!=null&&decoded!=null&&!decoded.contains("..")&&!decoded.contains("\\")
                    &&path.matches("/play/type/song/oid/"+id+"/uid/-1/name/[^/]+\\.(?i:mp3|ogg|flac|m4a|wav|opus)");
        }catch(Exception ignored){return false;}
    }

    static long durationMs(String time) {
        try {
            String[] parts=time.trim().split(":");
            if(parts.length<2||parts.length>3)return 0;
            long s=0;
            for(int i=0;i<parts.length;i++){
                if(!parts[i].matches("[0-9]{1,3}"))return 0;
                int n=Integer.parseInt(parts[i]);if(i>0&&n>=60)return 0;s=s*60+n;
            }
            return s>0&&s<=86400?s*1000:0;
        }catch(Exception error){return 0;}
    }

    private static String fetch(String address,String search) throws Exception {
        if(!official(new URI(address)))throw new IOException("Unexpected Dogmazic address");
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setConnectTimeout(6000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","text/html");
        c.setRequestProperty("User-Agent","Velora/2.0 (public licensed music search)");
        try {
            if(search!=null) {
                String boundary="----Velora"+UUID.randomUUID().toString().replace("-","");
                String[] names={"rule_1_input","action","rule_1_operator","object_type","rule_1","limit"};
                String[] values={search.replaceAll("[\\r\\n]"," "),"search","0","song","anywhere","10"};
                ByteArrayOutputStream body=new ByteArrayOutputStream();
                for(int i=0;i<names.length;i++) body.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+names[i]+"\"\r\n\r\n"+values[i]+"\r\n").getBytes(StandardCharsets.UTF_8));
                body.write(("--"+boundary+"--\r\n").getBytes(StandardCharsets.UTF_8));
                c.setRequestMethod("POST");c.setDoOutput(true);
                c.setRequestProperty("Content-Type","multipart/form-data; boundary="+boundary);
                c.setFixedLengthStreamingMode(body.size());
                try(OutputStream stream=c.getOutputStream()){body.writeTo(stream);}
            }
            if(c.getResponseCode()!=200||c.getContentType()==null||!c.getContentType().contains("text/html"))
                throw new IOException("Dogmazic public catalogue unavailable");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream data=new ByteArrayOutputStream()){
                byte[] buffer=new byte[16384];int n;
                while((n=in.read(buffer))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedException();
                    if(data.size()+n>MAX_BYTES)throw new IOException("Dogmazic response exceeds limit");
                    data.write(buffer,0,n);
                }
                return new String(data.toByteArray(),StandardCharsets.UTF_8);
            }
        } finally { c.disconnect(); }
    }
}
