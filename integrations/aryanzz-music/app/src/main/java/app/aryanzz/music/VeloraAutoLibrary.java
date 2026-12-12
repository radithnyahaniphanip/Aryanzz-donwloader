package app.aryanzz.music;

import android.content.Context;
import androidx.annotation.Nullable;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.session.MediaLibraryService;
import androidx.media3.session.MediaLibraryService.MediaLibrarySession;
import androidx.media3.session.MediaLibraryService.LibraryParams;
import androidx.media3.session.LibraryResult;
import androidx.media3.session.MediaSession;
import androidx.media3.session.SessionError;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.*;

/** Read-only local/offline media browsing for trusted automotive clients. */
@UnstableApi
final class VeloraAutoLibrary implements MediaLibrarySession.Callback {
    private static final String ROOT="velora:auto:root", SONGS="velora:auto:songs";
    private final Context context;
    VeloraAutoLibrary(Context context){this.context=context.getApplicationContext();}
    private boolean own(MediaSession.ControllerInfo controller){return controller.getUid()==android.os.Process.myUid();}
    private boolean allowed(MediaSession.ControllerInfo controller){
        return BuildConfig.VELORA_LIRAVA_PREVIEW && !VeloraMusicWidget.pinEnabled(context)
            && VeloraMusicAlarm.prefs(context).getBoolean("velora_auto_enabled",false)
            && (own(controller)||controller.isTrusted());
    }
    private List<MusicTrack> tracks(){return VeloraMusicAlarm.tracks(context,"");}
    private static MediaItem folder(String id,String title){
        return new MediaItem.Builder().setMediaId(id).setMediaMetadata(new MediaMetadata.Builder()
            .setTitle(title).setIsBrowsable(true).setIsPlayable(false)
            .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED).build()).build();
    }
    private static MediaItem browseTrack(MusicTrack track){
        return new MediaItem.Builder().setMediaId(track.key()).setMediaMetadata(new MediaMetadata.Builder()
            .setTitle(track.title).setArtist(track.artist).setAlbumTitle(track.album)
            .setIsBrowsable(false).setIsPlayable(true).setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC).build()).build();
    }
    @Override public ListenableFuture<LibraryResult<MediaItem>> onGetLibraryRoot(MediaLibrarySession session,MediaSession.ControllerInfo browser,@Nullable LibraryParams params){
        return Futures.immediateFuture(LibraryResult.ofItem(folder(ROOT,"Velora"),params));
    }
    @Override public ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> onGetChildren(MediaLibrarySession session,MediaSession.ControllerInfo browser,String parentId,int page,int pageSize,@Nullable LibraryParams params){
        List<MediaItem> items=new ArrayList<>();
        if(allowed(browser)){
            if(ROOT.equals(parentId))items.add(folder(SONGS,"Musik lokal dan unduhan"));
            else if(SONGS.equals(parentId))for(MusicTrack t:tracks())items.add(browseTrack(t));
        }
        int size=Math.max(1,Math.min(500,pageSize));long start=(long)Math.max(0,page)*size;
        List<MediaItem> slice=start>=items.size()?Collections.emptyList():items.subList((int)start,Math.min(items.size(),(int)start+size));
        return Futures.immediateFuture(LibraryResult.ofItemList(slice,params));
    }
    @Override public ListenableFuture<LibraryResult<MediaItem>> onGetItem(MediaLibrarySession session,MediaSession.ControllerInfo browser,String mediaId){
        if(ROOT.equals(mediaId))return Futures.immediateFuture(LibraryResult.ofItem(folder(ROOT,"Velora"),null));
        if(allowed(browser)){
            if(SONGS.equals(mediaId))return Futures.immediateFuture(LibraryResult.ofItem(folder(SONGS,"Musik lokal dan unduhan"),null));
            for(MusicTrack t:tracks())if(t.key().equals(mediaId))return Futures.immediateFuture(LibraryResult.ofItem(browseTrack(t),null));
        }
        return Futures.immediateFuture(LibraryResult.ofError(SessionError.ERROR_BAD_VALUE));
    }
    @Override public ListenableFuture<List<MediaItem>> onAddMediaItems(MediaSession session,MediaSession.ControllerInfo controller,List<MediaItem> items){
        if(own(controller)||!BuildConfig.VELORA_LIRAVA_PREVIEW)return MediaLibrarySession.Callback.super.onAddMediaItems(session,controller,items);
        List<MediaItem> resolved=new ArrayList<>();
        if(allowed(controller)){
            Map<String,MusicTrack> index=new HashMap<>();for(MusicTrack t:tracks())index.put(t.key(),t);
            for(MediaItem item:items){
                MusicTrack track=index.get(item.mediaId);
                if(track!=null)resolved.add(track.toMediaItem());
            }
        }
        return Futures.immediateFuture(resolved);
    }
}
