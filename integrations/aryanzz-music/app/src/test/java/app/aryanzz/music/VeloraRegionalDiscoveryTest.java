package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;
import org.json.JSONObject;

public class VeloraRegionalDiscoveryTest {
    private MusicTrack track(String title,String artist,String tags) {
        return new MusicTrack("regional",title,artist,"","","","audius","https://audius.co/test/track",
                168000L,false,"Audius","public","","",tags);
    }
    private int match(String query,MusicTrack t) {
        return VeloraSearchEdition.scoreTrack(VeloraSearchEdition.parse(query),query,t);
    }
    @Test public void verifiedCountryTagsFindNativeCommercialOriginalWithoutChangingIdentity() throws Exception {
        JSONObject item=new JSONObject().put("id","V5ZymOa").put("title","Gila").put("duration",168)
                .put("permalink","/Euphoryn/gila").put("is_streamable",true)
                .put("tags","malaysian,indonesian,love,crazy,female,new,synth,pop,hiphop,upbeat")
                .put("genre","Pop").put("user",new JSONObject().put("name","Euphoryn").put("is_verified",true));
        MusicTrack t=AudiusSource.parsePublicStream(item);
        assertNotNull(t);
        assertEquals("Gila",t.title);
        assertEquals("Euphoryn",t.artist);
        assertTrue(match("Pop Indonesia",t)>=0);
        assertTrue(match("Lagu Indonesia",t)>=0);
        assertTrue(VeloraSearchEdition.permitsDisplayTrack(VeloraSearchEdition.parse("Pop Indonesia"),"Pop Indonesia",t));
        assertTrue(match("DJ Indonesia",t)<0);
        assertTrue(match("Tabola Bale",t)<0);
        assertTrue(match("Lagu Korea",t)<0);
        assertTrue(match("Lagu viral Indonesia",t)<0);
        assertEquals(t.discoveryEvidence,MusicTrack.fromJson(t.toJson()).discoveryEvidence);
        item.getJSONObject("user").put("is_verified",false);
        assertEquals("",AudiusSource.discoveryEvidence(item));
    }
    @Test public void regionAndDjStyleAreSeparateFromExactTitleMatching() {
        MusicTrack remix=track("Sunrise (Club Remix)","DJ Example","indonesian electronic");
        assertTrue(match("DJ Indonesia",remix)>=0);
        assertTrue(match("Lagu Indonesia",remix)<0);
        assertTrue(match("DJ Korea",remix)<0);
        assertTrue(match("DJ Different Song",remix)<0);
        assertTrue(match("DJ Koplo",track("Bunga (Koplo Remix)","Example",""))>=0);
        assertTrue(match("DJ Koplo",track("Bunga (Breakbeat Remix)","Example",""))<0);
        assertTrue(match("DJ Koplo",track("DJ Bunga Koplo Remix 2024","Example",""))>=0);
    }
    @Test public void explicitNonLatinRemixMarkersKeepOriginalSeparate() {
        assertTrue(match("夜の歌 リミックス",track("夜の歌 (リミックス)","アーティスト",""))>=0);
        assertTrue(match("夜の歌",track("夜の歌 (リミックス)","アーティスト",""))<0);
        assertTrue(match("歌曲混音版",track("歌曲 (混音版)","歌手",""))>=0);
        assertTrue(match("أغنية ريمكس",track("أغنية (ريمكس)","فنان",""))>=0);
        assertTrue(match("गीत रीमिक्स",track("गीत (रीमिक्स)","कलाकार",""))>=0);
        assertTrue(match("गीत",track("गीत (रीमिक्स)","कलाकार",""))<0);
    }
}