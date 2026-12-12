package app.aryanzz.music;

import java.net.URI;
import java.util.Locale;

/** Only public, direct HTTPS audio that a receiver can fetch without phone credentials.
 * No proxy, private-file server, arbitrary URL or DRM bypass. */
final class VeloraCastPolicy {
    private VeloraCastPolicy(){}
    static String mime(String source,String address){
        if(source==null||address==null||address.length()>4096)return "";
        try{
            URI uri=new URI(address);
            String host=uri.getHost(),path=uri.getPath();
            if(!"https".equalsIgnoreCase(uri.getScheme())||host==null||uri.getUserInfo()!=null||uri.getFragment()!=null||
                (uri.getPort()!=-1&&uri.getPort()!=443)||path==null)return "";
            host=host.toLowerCase(Locale.ROOT);
            path=path.toLowerCase(Locale.ROOT);
            if("audius".equals(source)&&host.equals("api.audius.co")&&path.matches("/v1/tracks/[a-z0-9]{3,24}/stream"))
                return "audio/mpeg";
            // Receiver receives only public catalog URLs, not arbitrary URLs or local files.
            if("wikimedia_commons".equals(source)&&host.equals("upload.wikimedia.org")&&path.startsWith("/wikipedia/commons/")){
                if(uri.getRawQuery()!=null)return "";
                if(path.endsWith(".mp3"))return "audio/mpeg";
                if(path.endsWith(".ogg")||path.endsWith(".oga"))return "audio/ogg";
                if(path.endsWith(".wav"))return "audio/wav";
                if(path.endsWith(".flac"))return "audio/flac";
                if(path.endsWith(".m4a"))return "audio/mp4";
            }
            if("lirava-radio".equals(source)&&host.equals("stream.radioparadise.com")&&uri.getRawQuery()==null
                &&path.matches("/(flac|mellow-flac|rock-flac|global-flac)"))return "audio/flac";
        }catch(Exception ignored){}
        return "";
    }
    static boolean live(String source){return "lirava-radio".equals(source);}
}
