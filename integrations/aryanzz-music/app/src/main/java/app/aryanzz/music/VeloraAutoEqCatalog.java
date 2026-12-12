package app.aryanzz.music;
import android.net.Uri;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Public AutoEq repository, fetched on demand. No bundled or invented headphone profiles. */
final class VeloraAutoEqCatalog {
    private static final String API="https://api.github.com/repos/jaakkopasanen/AutoEq";
    static final class Entry {
        final String name,path,sha;
        Entry(String name,String path,String sha){this.name=name;this.path=path;this.sha=sha;}
    }
    static final class Matches {
        final List<Entry> entries;final boolean truncated;
        Matches(List<Entry> entries,boolean truncated){this.entries=entries;this.truncated=truncated;}
    }
    static List<Entry> sources() throws Exception {
        JSONArray data=new JSONArray(read(API+"/contents/results",512*1024));
        List<Entry> out=new ArrayList<>();
        for(int i=0;i<data.length();i++){
            JSONObject row=data.optJSONObject(i);if(row==null||!"dir".equals(row.optString("type")))continue;
            String name=row.optString("name"),path=row.optString("path"),sha=row.optString("sha");
            if(validPath(path)&&path.equals("results/"+name)&&sha.matches("[0-9a-f]{40}"))out.add(new Entry(name,path,sha));
        }
        return out;
    }
    static Matches search(Entry source,String query) throws Exception {
        return search(source,query,false);
    }
    static Matches search(Entry source,String query,boolean parametric) throws Exception {
        if(!source.sha.matches("[0-9a-f]{40}")||!validPath(source.path))throw new IOException("Invalid AutoEq source");
        String q=normalize(query);if(q.length()<2)throw new IOException("Masukkan minimal dua karakter.");
        JSONObject data=new JSONObject(read(API+"/git/trees/"+source.sha+"?recursive=1",12*1024*1024));
        JSONArray tree=data.optJSONArray("tree");List<Entry> result=new ArrayList<>();
        if(tree!=null)for(int i=0;i<tree.length();i++){
            JSONObject row=tree.optJSONObject(i);if(row==null||!"blob".equals(row.optString("type")))continue;
            String relative=row.optString("path"),sha=row.optString("sha");
            if(!relative.toLowerCase(Locale.ROOT).endsWith(parametric?"parametriceq.txt":"graphiceq.txt")||!sha.matches("[0-9a-f]{40}"))continue;
            String full=source.path+"/"+relative;
            if(!validPath(full)||!normalize(relative).contains(q))continue;
            String model=relative.substring(relative.lastIndexOf('/')+1).replaceFirst("(?i)\\s*(Graphic|Parametric)EQ\\.txt$","");
            result.add(new Entry(model+" · "+relative,full,sha));
        }
        result.sort(Comparator.comparing(e->e.name,String.CASE_INSENSITIVE_ORDER));
        boolean truncated=data.optBoolean("truncated")||result.size()>60;
        return new Matches(result.size()>60?new ArrayList<>(result.subList(0,60)):result,truncated);
    }
    static int[] profile(Entry entry) throws Exception {
        return VeloraGraphicEqImport.parse(profileText(entry,false));
    }
    static String parametricProfile(Entry entry) throws Exception {
        String raw=profileText(entry,true);
        VeloraParametricEq.parse(raw);
        return raw;
    }
    private static String profileText(Entry entry,boolean parametric) throws Exception {
        if(!validPath(entry.path)||!entry.sha.matches("[0-9a-f]{40}")||!entry.path.toLowerCase(Locale.ROOT).endsWith(parametric?"parametriceq.txt":"graphiceq.txt"))throw new IOException("Invalid AutoEq file");
        JSONObject blob=new JSONObject(read(API+"/git/blobs/"+entry.sha,96*1024));
        if(!"base64".equals(blob.optString("encoding")))throw new IOException("Unsupported AutoEq response");
        byte[] bytes=android.util.Base64.decode(blob.optString("content"),android.util.Base64.DEFAULT);
        if(bytes.length>32768)throw new IOException("Profil terlalu besar.");
        return new String(bytes,StandardCharsets.UTF_8);
    }
    static boolean validPath(String path){
        if(path==null||!path.startsWith("results/")||path.length()>700||path.indexOf('\\')>=0)return false;
        for(String part:path.split("/",-1))if(part.isEmpty()||".".equals(part)||"..".equals(part))return false;
        return true;
    }
    static String normalize(String text){return text==null?"":text.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");}
    private static String read(String address,int cap)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setConnectTimeout(10000);c.setReadTimeout(20000);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","Velora-AutoEq");
        try{
            if(c.getResponseCode()!=200)throw new IOException("AutoEq belum tersedia (HTTP "+c.getResponseCode()+").");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buffer=new byte[8192];int n;
                while((n=in.read(buffer))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                    if(out.size()+n>cap)throw new IOException("Indeks terlalu besar.");
                    out.write(buffer,0,n);
                }
                return new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
        }finally{c.disconnect();}
    }
}
