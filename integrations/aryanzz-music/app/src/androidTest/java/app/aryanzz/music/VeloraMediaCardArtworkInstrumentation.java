package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;

import androidx.media3.common.MediaMetadata;
import java.io.ByteArrayOutputStream;
import java.util.concurrent.TimeUnit;

/** Exercises Media3's artwork loading contract, with real Android drawables and image bytes. */
public final class VeloraMediaCardArtworkInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle b = new Bundle();
        try {
            VeloraMediaCardArtwork loader = new VeloraMediaCardArtwork(getTargetContext());
            MediaMetadata absent = new MediaMetadata.Builder().setTitle("Track with no artwork").build();
            Bitmap logo = loader.loadBitmapFromMetadata(absent).get(5, TimeUnit.SECONDS);
            require(logo.getWidth() == 256 && logo.getHeight() == 256, "No square Velora logo generated");
            require(logo.getPixel(0, 0) != logo.getPixel(128, 128), "Logo expected instead of a blank square");
            Bitmap cover = Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888);
            cover.eraseColor(Color.rgb(235, 54, 89));
            ByteArrayOutputStream png = new ByteArrayOutputStream();
            require(cover.compress(Bitmap.CompressFormat.PNG, 100, png), "PNG encoding failed");
            MediaMetadata exact = new MediaMetadata.Builder().setTitle("Track with valid cover")
                    .setArtworkData(png.toByteArray(), MediaMetadata.PICTURE_TYPE_FRONT_COVER).build();
            Bitmap chosen = loader.loadBitmapFromMetadata(exact).get(5, TimeUnit.SECONDS);
            require(chosen.getWidth() == 40 && chosen.getPixel(5, 5) == cover.getPixel(5, 5),
                    "A real cover must win over the logo");
            MediaMetadata invalid = new MediaMetadata.Builder().setArtworkData(new byte[]{3, 2, 1},
                    MediaMetadata.PICTURE_TYPE_FRONT_COVER).build();
            require(loader.loadBitmapFromMetadata(invalid).get(5, TimeUnit.SECONDS) == logo,
                    "Invalid cover bytes must use the Velora logo");
            MediaMetadata missingFile = new MediaMetadata.Builder().setArtworkUri(Uri.fromFile(
                    new java.io.File(getTargetContext().getCacheDir(), "no-such-media-card-cover.png"))).build();
            require(loader.loadBitmapFromMetadata(missingFile).get(5, TimeUnit.SECONDS) == logo,
                    "Missing cover URI must use the Velora logo");
            b.putString("stream", "PASS Velora media card artwork: decodable cover retained; absent, invalid and missing URI use the rendered Velora logo.\n");
            finish(Activity.RESULT_OK, b);
        } catch (Throwable t) {
            b.putString("stream", android.util.Log.getStackTraceString(t));
            finish(Activity.RESULT_CANCELED, b);
        }
    }

    private static void require(boolean condition, String description) {
        if (!condition) throw new AssertionError(description);
    }
}
