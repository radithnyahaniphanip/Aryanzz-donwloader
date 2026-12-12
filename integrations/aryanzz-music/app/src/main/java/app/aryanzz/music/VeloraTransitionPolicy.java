package app.aryanzz.music;

/** Pure transition policy. Linear gain preserves peak headroom for correlated signals. */
final class VeloraTransitionPolicy {
    static final String KEY="velora_crossfade_seconds";
    static final String KEEP_ALBUM="velora_keep_album_continuous";
    static boolean preserveAlbum(boolean enabled,CharSequence firstAlbum,CharSequence secondAlbum,CharSequence firstArtist,CharSequence secondArtist){
        if(!enabled)return false;
        String album=normalize(firstAlbum),artist=normalize(firstArtist);
        return !album.isEmpty()&&!artist.isEmpty()&&album.equals(normalize(secondAlbum))&&artist.equals(normalize(secondArtist));
    }
    private static String normalize(CharSequence value){return value==null?"":value.toString().trim().toLowerCase(java.util.Locale.ROOT);}
    static int seconds(int value){return Math.max(0,Math.min(10,value));}
    static boolean eligible(long duration,long nextDuration,int seconds){
        long fade=seconds(seconds)*1000L;
        return fade>0 && duration>=fade*2+1000 && nextDuration>=fade*2+1000;
    }
    static float fraction(long position,long start,long duration){
        if(duration<=0)return 1f;
        return Math.max(0f,Math.min(1f,(position-start)/(float)duration));
    }
    static float outgoing(float volume,float fraction){return volume*(1f-fraction);}
    static float incoming(float volume,float fraction){return volume*fraction;}
}
