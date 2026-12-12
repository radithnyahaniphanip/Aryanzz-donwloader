package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import java.io.*;
import java.util.*;
import org.json.*;

/** Offline copies of public RSS enclosures. Preserve the original podcast media ID and progress. */
final class VeloraPodcastDownloads {
    private static final String KEY="velora_podcast_downloads_v1";
    private static final int MAX_FILES=100;
    private static final long MAX_BYTES=1024L*1024L*1024L;
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("aryanzz_music_local_v1",Context.MODE_PRIVATE);}
    private static JSONArray rows(Context c){try{return new JSONArray(prefs(c).getString(KEY,"[]"));}catch(Exception e){return new JSONArray();}}
    private static File owned(Context c,String name){
        if(name==null||!name.matches("[0-9a-f-]{36}\\.(mp3|m4a|ogg|oga|opus|flac|wav|aac|audio)"))return null;
        try{
            File dir=new File(c.getFilesDir(),"podcast-downloads").getCanonicalFile();
            File file=new File(dir,name).getCanonicalFile();
            return file.getParentFile().equals(dir)&&file.isFile()?file:null;
        }catch(IOException e){return null;}
    }
    static boolean validLocal(Context c,MusicTrack t){
        if(t==null||!"podcast".equals(t.source))return false;
        Uri u=Uri.parse(t.streamUrl);
        if(!"file".equals(u.getScheme()))return false;
        File file=owned(c,u.getLastPathSegment());
        if(file==null||!Uri.fromFile(file).equals(u))return false;
        for(MusicTrack saved:load(c))if(saved.key().equals(t.key())&&saved.streamUrl.equals(t.streamUrl))return true;
        return false;
    }
    static synchronized List<MusicTrack> load(Context c){
        ArrayList<MusicTrack> list=new ArrayList<>();JSONArray entries=rows(c);
        for(int i=0;i<entries.length()&&i<MAX_FILES;i++){
            JSONObject row=entries.optJSONObject(i);if(row==null)continue;
            MusicTrack t=MusicTrack.fromJson(row.optJSONObject("track"));
            File f=owned(c,row.optString("file"));
            if(t==null||f==null||!"podcast".equals(t.source)||!PodcastFeedParser.isHttpsUrl(t.streamUrl))continue;
            list.add(new MusicTrack(t.id,t.title,t.artist,t.album,t.artworkUrl,Uri.fromFile(f).toString(),t.source,t.sourceUrl,t.durationMs,false,t.provider,t.license,t.licenseUrl,t.attribution));
        }return list;
    }
    static MusicTrack find(Context c,String key){for(MusicTrack t:load(c))if(t.key().equals(key))return t;return null;}
    static synchronized long bytes(Context c){long total=0;for(MusicTrack t:load(c)){File f=owned(c,Uri.parse(t.streamUrl).getLastPathSegment());if(f!=null)total+=f.length();}return total;}
    private static final Object DOWNLOAD_LOCK=new Object();
    static MusicTrack save(Context c,MusicTrack t)throws Exception{synchronized(DOWNLOAD_LOCK){return saveInternal(c,t);}}
    private static MusicTrack saveInternal(Context c,MusicTrack t)throws Exception{
        if(t==null||!"podcast".equals(t.source)||!PodcastFeedParser.isHttpsUrl(t.streamUrl))throw new IOException("Enclosure RSS tidak valid.");
        MusicTrack existing=find(c,t.key());if(existing!=null)return existing;
        if(load(c).size()>=MAX_FILES||bytes(c)>=MAX_BYTES)throw new IOException("Batas penyimpanan podcast tercapai.");
        File file=MusicOfflineDownloadManager.downloadPodcast(c,t.streamUrl);
        boolean saved=false;
        try{
            if(Thread.currentThread().isInterrupted())throw new InterruptedIOException("Unduhan dibatalkan.");
            if(bytes(c)+file.length()>MAX_BYTES)throw new IOException("Batas 1 GB podcast tercapai.");
            synchronized(VeloraPodcastDownloads.class){
            JSONArray old=rows(c),next=new JSONArray();
            next.put(new JSONObject().put("track",t.toJson()).put("file",file.getName()));
            for(int i=0;i<old.length()&&next.length()<MAX_FILES;i++){
                JSONObject row=old.optJSONObject(i);if(row==null||owned(c,row.optString("file"))==null)continue;
                MusicTrack previous=MusicTrack.fromJson(row.optJSONObject("track"));
                if(previous!=null&&!previous.key().equals(t.key()))next.put(row);
            }
            if(!prefs(c).edit().putString(KEY,next.toString()).commit())throw new IOException("Gagal menyimpan indeks podcast.");
            saved=true;return find(c,t.key());
            }
        }finally{if(!saved)file.delete();}
    }
    static synchronized boolean remove(Context c,String key){
        JSONArray old=rows(c),next=new JSONArray();File target=null;
        for(int i=0;i<old.length();i++){
            JSONObject row=old.optJSONObject(i);if(row==null)continue;
            MusicTrack t=MusicTrack.fromJson(row.optJSONObject("track"));
            if(t!=null&&key.equals(t.key()))target=owned(c,row.optString("file"));else next.put(row);
        }
        if(target!=null&&!target.delete())return false;
        return prefs(c).edit().putString(KEY,next.toString()).commit();
    }
}
