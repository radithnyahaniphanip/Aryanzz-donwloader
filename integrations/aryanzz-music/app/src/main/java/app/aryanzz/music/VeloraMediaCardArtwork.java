package app.aryanzz.music;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;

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

    VeloraMediaCardArtwork(Context context) {
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setConnectTimeoutMs(2500).setReadTimeoutMs(3500);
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

    @Override public ListenableFuture<Bitmap> loadBitmap(Uri uri) {
        return withLogo(delegate.loadBitmap(uri));
    }

    @Override public ListenableFuture<Bitmap> loadBitmapFromMetadata(MediaMetadata metadata) {
        @Nullable ListenableFuture<Bitmap> result = BitmapLoader.super.loadBitmapFromMetadata(metadata);
        return result != null ? result : Futures.immediateFuture(logo);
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
