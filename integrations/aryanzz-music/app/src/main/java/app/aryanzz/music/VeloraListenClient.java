package app.aryanzz.music;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

/** Network transport for invite-only public Audius playback state, never audio. */
final class VeloraListenClient {
    static final class RoomError extends IOException {
        final int status;
        RoomError(int status){super("Room service unavailable: "+status);this.status=status;}
    }
    static JSONObject request(JSONObject input)throws Exception{
        byte[] body=input.toString().getBytes(StandardCharsets.UTF_8);
        if(body.length>2048)throw new IOException("Room request too large");
        HttpURLConnection c=(HttpURLConnection)new URL(BuildConfig.VELORA_LISTEN_API_BASE_URL+"/api/velora/listen-together").openConnection();
        c.setRequestMethod("POST");c.setConnectTimeout(6000);c.setReadTimeout(8000);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Accept","application/json");c.setRequestProperty("User-Agent","Velora-ListenTogether");
        c.setDoOutput(true);c.setFixedLengthStreamingMode(body.length);
        try{
            try(OutputStream out=c.getOutputStream()){out.write(body);}
            int status=c.getResponseCode();if(status!=200)throw new RoomError(status);
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buf=new byte[1024];int n;while((n=in.read(buf))!=-1){if(out.size()+n>8192)throw new IOException("Room response too large");out.write(buf,0,n);}
                JSONObject result=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
                if(!result.optBoolean("ok"))throw new IOException("Invalid room response");return result;
            }
        }finally{c.disconnect();}
    }
    static JSONObject state(String id,long position,boolean playing,float speed)throws JSONException{
        return new JSONObject().put("trackId",id).put("positionMs",Math.max(0L,Math.min(86400000L,position))).put("playing",playing).put("speed",(double)speed);
    }
    static JSONObject action(String type,String room,String host,JSONObject state)throws JSONException{
        JSONObject result=new JSONObject().put("action",type);
        if(room!=null&&!room.isEmpty())result.put("room",room);
        if(host!=null&&!host.isEmpty())result.put("host",host);
        if(state!=null)result.put("state",state);
        return result;
    }
    static boolean validRoom(String code){return code!=null&&code.matches("[a-f0-9]{32}");}
    static boolean validHost(String key){return key!=null&&key.matches("[a-f0-9]{64}");}
    static long targetPosition(long position,long age,float speed,boolean playing,long duration){
        long next=Math.max(0,position)+(playing?Math.round(Math.max(0,Math.min(20000,age))*(double)speed):0);
        return duration>0?Math.min(next,Math.max(0,duration-100)):Math.min(next,86400000L);
    }
}
