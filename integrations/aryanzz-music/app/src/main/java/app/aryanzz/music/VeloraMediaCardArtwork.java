package app.aryanzz.music;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.util.BitmapLoader;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DataSourceBitmapLoader;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.session.CacheBitmapLoader;

import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.common.util.concurrent.MoreExecutors;

/** Keeps the Android media card identifiable when the selected record has no decodable cover. */
@UnstableApi
final class VeloraMediaCardArtwork implements BitmapLoader {
    private final BitmapLoader delegate;
    private final Bitmap logo;
    private final Context app;

    VeloraMediaCardArtwork(Context context) {
        app = context.getApplicationContext();
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setConnectTimeoutMs(6500).setReadTimeoutMs(12000);
        delegate = new CacheBitmapLoader(new DataSourceBitmapLoader(
                DataSourceBitmapLoader.DEFAULT_EXECUTOR_SERVICE.get(),
                new DefaultDataSource.Factory(context, http), null, 384));
        logo = renderLogo(context);
    }

    @Override public boolean supportsMimeType(String mimeType) {
        return delegate.supportsMimeType(mimeType);
    }

    @Override public ListenableFuture<Bitmap> decodeBitmap(byte[] data) {
        return withLogo(delegate.decodeBitmap(data));
    }

    static Uri originalUri(MusicTrack track) {
        return new Uri.Builder().scheme("velora-cover").authority("original")
            .appendQueryParameter("source",track.source).appendQueryParameter("id",track.id)
            .appendQueryParameter("title",track.title).appendQueryParameter("artist",track.artist).build();
    }

    private ListenableFuture<Bitmap> originalArtwork(Uri uri) {
        return Futures.submit(()->{
            String source=uri.getQueryParameter("source"),id=uri.getQueryParameter("id");
            String title=uri.getQueryParameter("title"),artist=uri.getQueryParameter("artist");
            MusicTrack track=new MusicTrack(id,title,artist,"","","",source,"",0,false);
            Bitmap art=MusicArtwork.create(track,384);
            if(art==null)return logo;
            Log.i("VeloraMediaCard","Rendered original cover mediaId="+track.key()+" size="+art.getWidth());
            return art;
        },DataSourceBitmapLoader.DEFAULT_EXECUTOR_SERVICE.get());
    }

    @Override public ListenableFuture<Bitmap> loadBitmap(Uri uri) {
        if ("velora-cover".equals(uri.getScheme()) && "original".equals(uri.getAuthority()))
            return withLogo(originalArtwork(uri));
        String address=uri.toString();
        boolean provider=AudiusSource.isSafeArtwork(address) || address.matches("https://api\\.openverse\\.org/v1/audio/[0-9a-f-]{36}/thumb/");
        if(!provider) return withLogo(delegate.loadBitmap(uri));
        ListenableFuture<Bitmap> cached=Futures.submit(()->VeloraCoverCache.read(app.getCacheDir(),address),
                DataSourceBitmapLoader.DEFAULT_EXECUTOR_SERVICE.get());
        ListenableFuture<Bitmap> actual=Futures.transformAsync(cached, bitmap->{
            if(bitmap!=null)return Futures.immediateFuture(bitmap);
            return Futures.transform(delegate.loadBitmap(uri), image->{
                if(image!=null)VeloraCoverCache.write(app.getCacheDir(),address,image);
                return image;
            }, DataSourceBitmapLoader.DEFAULT_EXECUTOR_SERVICE.get());
        },MoreExecutors.directExecutor());
        return withLogo(actual);
    }

    @Override public ListenableFuture<Bitmap> loadBitmapFromMetadata(MediaMetadata metadata) {
        @Nullable ListenableFuture<Bitmap> result = BitmapLoader.super.loadBitmapFromMetadata(metadata);
        if(result!=null)return result;
        String title=metadata.title==null?"":metadata.title.toString();
        if(!title.isEmpty())return withLogo(originalArtwork(originalUri(new MusicTrack(
            title,String.valueOf(metadata.title),String.valueOf(metadata.artist),"","","","local","",0,false))));
        return Futures.immediateFuture(logo);
    }

    private ListenableFuture<Bitmap> withLogo(ListenableFuture<Bitmap> result) {
        return Futures.catching(result, Exception.class, ignored -> logo, MoreExecutors.directExecutor());
    }

    private static Bitmap renderLogo(Context context) {
        Bitmap result = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(result);
        canvas.drawColor(0xff211a21);
        Drawable drawable = context.getDrawable(R.drawable.ic_velora);
        if (drawable != null) {
            drawable.setBounds(16, 16, 240, 240);
            drawable.draw(canvas);
        }
        return result;
    }
}
