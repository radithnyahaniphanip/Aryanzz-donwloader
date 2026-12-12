package app.aryanzz.music;

import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.JSONObject;

/** Last.fm signed API requests. Only the official fixed HTTPS endpoint is used. */
final class VeloraLastFmApi {
    private static final String ENDPOINT="https://ws.audioscrobbler.com/2.0/";
    static boolean validKey(String value){return value!=null&&value.matches("[a-fA-F0-9]{32}");}
    static String signature(Map<String,String> parameters,String secret)throws Exception{
        StringBuilder raw=new StringBuilder();
        for(Map.Entry<String,String> entry:new TreeMap<>(parameters).entrySet()){
            if("format".equals(entry.getKey())||"callback".equals(entry.getKey())||"api_sig".equals(entry.getKey()))continue;
            raw.append(entry.getKey()).append(entry.getValue());
        }
        byte[] digest=MessageDigest.getInstance("MD5").digest(raw.append(secret).toString().getBytes(StandardCharsets.UTF_8));
        StringBuilder hex=new StringBuilder(32);
        for(byte b:digest)hex.append(String.format(Locale.ROOT,"%02x",b&255));
        return hex.toString();
    }
    static final class ApiError extends IOException {
        final int code;
        ApiError(int code){super("Last.fm API error "+code);this.code=code;}
    }
    static JSONObject request(String method,String key,String secret,Map<String,String> values)throws Exception{
        if(!validKey(key)||!validKey(secret))throw new IOException("Invalid API credentials");
        Map<String,String> params=new TreeMap<>(values);
        params.put("method",method);params.put("api_key",key);
        params.put("api_sig",signature(params,secret));params.put("format","json");
        StringBuilder form=new StringBuilder();
        for(Map.Entry<String,String> e:params.entrySet()){
            if(form.length()>0)form.append('&');
            form.append(URLEncoder.encode(e.getKey(),"UTF-8")).append('=').append(URLEncoder.encode(e.getValue(),"UTF-8"));
        }
        byte[] body=form.toString().getBytes(StandardCharsets.UTF_8);
        boolean write=method.equals("track.scrobble");
        URL url=new URL(ENDPOINT+(write?"":"?"+form));
        HttpURLConnection c=(HttpURLConnection)url.openConnection();
        c.setConnectTimeout(10000);c.setReadTimeout(15000);c.setInstanceFollowRedirects(false);
        c.setRequestMethod(write?"POST":"GET");
        c.setRequestProperty("Accept","application/json");
        c.setRequestProperty("User-Agent","Velora-LastFM");
        if(write){
            c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded; charset=UTF-8");
            c.setFixedLengthStreamingMode(body.length);
        }
        try{
            if(write)try(OutputStream out=c.getOutputStream()){out.write(body);}
            int status=c.getResponseCode();
            if(status>=300&&status<400)throw new IOException("Unexpected redirect");
            InputStream stream=status>=400?c.getErrorStream():c.getInputStream();
            if(stream==null)throw new IOException("Last.fm HTTP "+status);
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=stream){
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){if(out.size()+n>65536)throw new IOException("Response too large");out.write(buf,0,n);}
            }
            JSONObject result=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            if(result.has("error"))throw new ApiError(result.optInt("error",-1));
            if(status<200||status>=300)throw new IOException("Last.fm HTTP "+status);
            return result;
        }finally{c.disconnect();}
    }
    static String token(String key,String secret)throws Exception{
        String token=request("auth.getToken",key,secret,Collections.emptyMap()).optString("token");
        if(!validKey(token))throw new IOException("Invalid authentication token");
        return token;
    }
    static JSONObject session(String key,String secret,String token)throws Exception{
        JSONObject result=request("auth.getSession",key,secret,Collections.singletonMap("token",token)).optJSONObject("session");
        if(result==null||result.optString("key").isEmpty()||result.optString("name").isEmpty())throw new IOException("Missing session");
        return result;
    }
    static Map<String,String> scrobbleParameters(JSONObject event,String session){
        Map<String,String> params=new HashMap<>();
        params.put("sk",session);params.put("artist",event.optString("artist"));params.put("track",event.optString("track"));
        params.put("timestamp",event.optString("timestamp"));params.put("duration",event.optString("duration"));
        String album=event.optString("album");if(!album.isEmpty())params.put("album",album);
        return params;
    }
    static boolean accepted(JSONObject result){
        JSONObject list=result.optJSONObject("scrobbles");if(list==null)return false;
        JSONObject counts=list.optJSONObject("@attr");if(counts==null)return false;
        return counts.optInt("accepted",-1)==1&&counts.optInt("ignored",-1)==0;
    }
}
