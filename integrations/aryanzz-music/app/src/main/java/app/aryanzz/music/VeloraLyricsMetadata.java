package app.aryanzz.music;

/** Removes a duplicated artist prefix only when the known credit independently agrees. */
final class VeloraLyricsMetadata {
    private VeloraLyricsMetadata() {}
    static String[] lookup(String title,String artist){
        String clean=title==null?"":title.trim(), credit=artist==null?"":artist.trim();
        if(clean.isEmpty()||credit.isEmpty())return new String[]{clean,credit};
        String[] split=clean.split("\\s+[-–—]\\s+",2);
        if(split.length==2&&!split[1].trim().isEmpty()){
            String a=compact(credit),b=compact(split[0]);
            if(!a.isEmpty()&&a.equals(b))return new String[]{split[1].trim(),split[0].trim()};
        }
        return new String[]{clean,credit};
    }
    private static String compact(String text){return MusicSearchRelevance.normalize(text).replace(" ","");}
}
