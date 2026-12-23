package app.aryanzz.music;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/** Public FM app-playback API; never archives recordings or persists signed URLs. */
final class EleMusicSource {
    static final String SOURCE="elemusic", PROVIDER="eleMusic.fm", BASE="https://elemusic.fm";
    static final String TERMS=BASE+"/terms", NOTICES=BASE+"/notices";
    static final String CREDIT="Music streamed via eleMusic.fm";
    static final String LICENSE="eleMusic FM app playback • AI original";
    private static final String API=BASE+"/api/v1/";
    private static final String MEDIA_HOST="7134e42ea023a686b49c0aafc9679e30.r2.cloudflarestorage.com";
    private static final long CATALOG_TTL=10*60*1000L;
    private static List<MusicTrack> cache=Collections.emptyList();
    private static long cacheUntil=0;
    private static final Map<String,Signed> signed=new LinkedHashMap<String,Signed>(8,.75f,true){
        @Override protected boolean removeEldestEntry(Map.Entry<String,Signed> e){return size()>8;}
    };
    private static final class Signed {
        final String url; final long expires;
        Signed(String u,long e){url=u;expires=e;}
    }
    private EleMusicSource(){}

    static List<MusicTrack> search(String query) throws Exception {
        if(query==null||query.trim().length()<2||query.length()>160)return Collections.emptyList();
        List<MusicTrack> all=loadCatalog(), out=new ArrayList<>();
        VeloraSearchEdition.Search intention=VeloraSearchEdition.parse(query);
        for(MusicTrack t:all) if(VeloraSearchEdition.score(intention,query,t.title,t.artist)>=0
                && VeloraTitleDirectory.matchesKnownIntent(query,t.title,t.artist))out.add(t);
        out.sort((a,b)->Integer.compare(VeloraSearchEdition.score(intention,query,b.title,b.artist),
                VeloraSearchEdition.score(intention,query,a.title,a.artist)));
        return new ArrayList<>(out.subList(0,Math.min(6,out.size())));
    }

    private static synchronized List<MusicTrack> loadCatalog() throws Exception {
        long now=System.currentTimeMillis();
        if(now<cacheUntil)return cache;
        List<MusicTrack> result=parseCatalog(new JSONObject(fetch(API+"originals")));
        cache=Collections.unmodifiableList(result);
        cacheUntil=now+CATALOG_TTL;
        return cache;
    }

    static List<MusicTrack> parseCatalog(JSONObject root) {
        List<MusicTrack> out=new ArrayList<>();
        if(!validCredit(root.optJSONObject("attribution")))return out;
        JSONArray rows=root.optJSONArray("tracks");
        if(rows==null)return out;
        Set<String> seen=new HashSet<>();
        for(int i=0;i<Math.min(rows.length(),400);i++){
            JSONObject o=rows.optJSONObject(i);
            if(o==null)continue;
            String id=o.optString("slug"), title=o.optString("title").trim(), artist=o.optString("artist").trim();
            double seconds=o.optDouble("duration_s",0);
            if(!slug(id)||title.isEmpty()||artist.isEmpty()||seen.contains(id)||!Double.isFinite(seconds)
                    ||seconds<40||seconds>86400||!"original".equals(o.optString("lane"))
                    ||o.optBoolean("is_cover",true)||o.optBoolean("is_community",false)
                    ||!safeRating(o.optJSONObject("content_advisory"))
                    ||VeloraFullTrackPolicy.isClip(title)||VeloraFullTrackPolicy.isUnreliableUpload(title,artist))continue;
            String art=o.optString("cover_art_url");
            if(art.startsWith("/"))art=BASE+art;
            if(!safeArtwork(art))art="";
            String source=API+"songs/"+id;
            out.add(new MusicTrack(id,title,artist,o.optString("album_title"),art,stableUrl(id),
                    SOURCE,source,Math.round(seconds*1000),false,PROVIDER,LICENSE,TERMS,
                    CREDIT+" • AI original • "+NOTICES));
            seen.add(id);
        }
        return out;
    }

    static boolean safeRating(JSONObject a) {
        return a!=null && "not_explicit".equals(a.optString("rating")) && "assessed".equals(a.optString("status"));
    }
    private static boolean validCredit(JSONObject a){
        return a!=null && CREDIT.equals(a.optString("required_text"))
                && a.optString("required_url").startsWith(BASE+"/") && NOTICES.equals(a.optString("notices_url"))
                && TERMS.equals(a.optString("terms_url"));
    }
    private static boolean slug(String id){return id!=null && id.matches("[a-z0-9][a-z0-9-]{1,119}");}
    static String stableUrl(String id){return API+"originals/"+id+"/url";}
    static String slugForStable(String address) {
        if(address==null||!address.startsWith(API+"originals/")||!address.endsWith("/url"))return "";
        String id=address.substring((API+"originals/").length(),address.length()-4);
        return slug(id)&&address.equals(stableUrl(id))?id:"";
    }
    static boolean safeArtwork(String a){
        return a!=null && a.matches("https://elemusic[.]fm/assets/albums/[a-z0-9][a-z0-9-]{1,119}[.]jpg");
    }
    static boolean safeTrack(MusicTrack t){
        return t!=null&&SOURCE.equals(t.source)&&PROVIDER.equals(t.provider)&&slug(t.id)
                &&stableUrl(t.id).equals(t.streamUrl)&&(API+"songs/"+t.id).equals(t.sourceUrl)
                &&LICENSE.equals(t.license)&&TERMS.equals(t.licenseUrl)&&t.attribution.contains(CREDIT)
                &&t.attribution.contains(NOTICES)&&!t.downloadable&&t.durationMs>=40000&&t.durationMs<=86400000L
                &&!VeloraFullTrackPolicy.isClip(t.title)&&!VeloraFullTrackPolicy.isUnreliableUpload(t.title,t.artist);
    }

    static String resolve(String stable) throws IOException {
        String id=slugForStable(stable);
        if(id.isEmpty())throw new IOException("Invalid FM recording");
        long now=System.currentTimeMillis()/1000L;
        synchronized(signed){
            Signed cached=signed.get(id);
            if(cached!=null&&cached.expires>now+90)return cached.url;
        }
        try {
            Signed result=parseResolution(id,new JSONObject(fetch(stable)),now);
            if(result==null)throw new IOException("FM stream unavailable");
            synchronized(signed){signed.put(id,result);}
            return result.url;
        } catch(IOException e){throw e;}catch(Exception e){throw new IOException("FM stream unavailable",e);}
    }

    private static Signed parseResolution(String id,JSONObject o,long now){
        if(!id.equals(o.optString("slug"))||!safeRating(o.optJSONObject("content_advisory"))
                ||!validCredit(o.optJSONObject("attribution")))return null;
        long expiry=o.optLong("url_expires_at",0);
        String url=o.optString("url");
        if(expiry<=now+60||expiry>now+24*3600||!safeMedia(id,url))return null;
        return new Signed(url,expiry);
    }

    static boolean safeMedia(String id,String address){
        try{
            URI u=new URI(address);
            String path=u.getRawPath();
            return slug(id)&&"https".equals(u.getScheme())&&MEDIA_HOST.equalsIgnoreCase(u.getHost())
                    &&u.getPort()==-1&&u.getRawUserInfo()==null&&u.getRawFragment()==null&&u.getRawQuery()!=null
                    &&path!=null&&path.matches("/elemusic-fm-delivery/originals/[a-z0-9-]+/"+id+"[.]mp3")
                    &&u.getRawQuery().contains("X-Amz-Signature=")&&u.getRawQuery().contains("X-Amz-Expires=");
        }catch(Exception ignored){return false;}
    }

    private static String fetch(String address) throws IOException {
        if(!address.equals(API+"originals")&&slugForStable(address).isEmpty())throw new IOException("Invalid FM API path");
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setConnectTimeout(8000);c.setReadTimeout(12000);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","application/json");
        c.setRequestProperty("User-Agent","Velora/2.0 (public FM playback)");
        try{
            if(c.getResponseCode()!=200)throw new IOException("FM HTTP "+c.getResponseCode());
            String mime=c.getContentType();
            if(mime==null||!mime.toLowerCase(Locale.ROOT).contains("json"))throw new IOException("Unexpected FM response");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buffer=new byte[16384];int n;
                while((n=in.read(buffer))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                    if(out.size()+n>5_000_000)throw new IOException("FM response too large");
                    out.write(buffer,0,n);
                }
                return new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
        }finally{c.disconnect();}
    }
}
