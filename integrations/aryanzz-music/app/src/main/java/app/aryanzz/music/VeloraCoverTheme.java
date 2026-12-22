package app.aryanzz.music;

import java.util.Locale;
import java.text.Normalizer;

/** Selects a visual motif from the recording's own title, never another artist's artwork. */
final class VeloraCoverTheme {
    enum Theme { BOTANICAL, NIGHT, DAYBREAK, WATER, FLORAL, HEART, DJ, FIRE, CITY, ORBIT, MOUNTAIN, RIBBON }
    private VeloraCoverTheme() {}
    static Theme choose(String title, String key) {
        String t=Normalizer.normalize(title==null?"":title,Normalizer.Form.NFKD)
            .toLowerCase(Locale.ROOT).replaceAll("\\p{M}","").replaceAll("[^\\p{L}\\p{N}]+"," ").trim();
        if (has(t,"dj","remix","jedag","breakbeat","dubstep","techno","bass","trance","funkot","hardstyle","mashup")) return Theme.DJ;
        if (has(t,"teh","tea","leaf","green","hijau","forest","hutan","garden","jungle","bamboo","bambu")) return Theme.BOTANICAL;
        if (has(t,"night","malam","moon","bulan","midnight","stars","bintang","dark","gelap","luna","noche") || t.contains("月")||t.contains("夜")) return Theme.NIGHT;
        if (has(t,"sun","matahari","pagi","senja","sunrise","sunset","dawn","morning","amanecer")) return Theme.DAYBREAK;
        if (has(t,"rain","hujan","sea","laut","ocean","ombak","wave","water","air","river","sungai","mar","lluvia")||t.contains("雨")||t.contains("海")) return Theme.WATER;
        if (has(t,"flower","bunga","rose","mawar","sakura","blossom","flor","petal")) return Theme.FLORAL;
        if (has(t,"love","cinta","heart","broken","hati","rindu","sayang","alone","lonely","patah","sad","amor","miss")||t.contains("爱")||t.contains("愛")) return Theme.HEART;
        if (has(t,"fire","api","burn","flame","panas","fuego","inferno")) return Theme.FIRE;
        if (has(t,"city","kota","street","jalan","jakarta","tokyo","paris","london","urban")) return Theme.CITY;
        if (has(t,"mountain","gunung","hill","bukit","peak","valley","山")) return Theme.MOUNTAIN;
        if (has(t,"space","galaxy","planet","cosmic","orbit","semesta","universe")) return Theme.ORBIT;
        Theme[] abstractThemes={Theme.RIBBON,Theme.ORBIT,Theme.MOUNTAIN,Theme.DAYBREAK,Theme.CITY};
        return abstractThemes[Math.floorMod((t+"|"+key).hashCode(),abstractThemes.length)];
    }
    private static boolean has(String t,String... words){
        String padded=" "+t+" ";
        for(String w:words) if(padded.contains(" "+w+" ")) return true;
        return false;
    }
}
