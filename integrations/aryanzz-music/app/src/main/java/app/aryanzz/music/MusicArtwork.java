package app.aryanzz.music;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Creates a unique local fallback cover when a provider has no artwork image. */
public final class MusicArtwork {
    private MusicArtwork() {}

    public static Bitmap create(MusicTrack track, int requestedSize) {
        if (track == null) return null;
        int size = Math.max(160, Math.min(768, requestedSize));
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.save();
        canvas.scale(size / 384f, size / 384f);

        int seed = (track.key() + "|" + track.title + "|" + track.artist).hashCode();
        float hue = Math.floorMod(seed, 360);
        int first = Color.HSVToColor(new float[]{hue, 0.72f, 0.40f});
        int second = Color.HSVToColor(new float[]{(hue + 74f) % 360f, 0.78f, 0.18f});
        int accent = Color.HSVToColor(new float[]{(hue + 158f) % 360f, 0.48f, 1.0f});

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        if (BuildConfig.VELORA_STANDALONE) {
            // Neutral album-art placeholder, deliberately not presented as an actual cover.
            paint.setShader(new LinearGradient(0,0,384,384,Color.rgb(24,25,31),Color.rgb(45,43,55),Shader.TileMode.CLAMP));
            canvas.drawRect(0,0,384,384,paint); paint.setShader(null);
            paint.setColor(Color.argb(140,190,187,205)); paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(5); canvas.drawCircle(192,192,91,paint); paint.setStyle(Paint.Style.FILL);
            paint.setTypeface(Typeface.create("sans-serif",Typeface.NORMAL)); paint.setTextAlign(Paint.Align.CENTER); paint.setTextSize(106);
            canvas.drawText("♫",192,229,paint); canvas.restore(); return bitmap;
        }

        paint.setShader(new LinearGradient(0, 0, 384, 384, first, second, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, 384, 384, paint);
        paint.setShader(null);
        paint.setShader(new LinearGradient(0, 0, 384, 0,
                new int[]{Color.argb(65, 255, 255, 255), Color.TRANSPARENT,
                        Color.argb(38, 255, 255, 255)}, null, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, 384, 384, paint);
        paint.setShader(null);

        paint.setColor(Color.argb(38, 255, 255, 255));
        canvas.drawCircle(300, 84, 104, paint);
        paint.setColor(Color.argb(22, 255, 255, 255));
        canvas.drawCircle(42, 310, 138, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1.2f);
        paint.setColor(Color.argb(74, 255, 255, 255));
        for (int i = 0; i < 5; i++) {
            float inset = 24 + (i * 11);
            canvas.drawRoundRect(new RectF(inset, inset, 384 - inset, 384 - inset),
                    24, 24, paint);
        }
        paint.setStyle(Paint.Style.FILL);

        paint.setColor(Color.argb(220, 255, 255, 255));
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        paint.setTextSize(11);
        if (!BuildConfig.VELORA_STANDALONE) canvas.drawText("ARYANZZ  /  MUSIC", 28, 38, paint);

        paint.setColor(Color.argb(210, 255, 255, 255));
        paint.setStrokeWidth(3.2f);
        paint.setStyle(Paint.Style.STROKE);
        Path wave = new Path();
        wave.moveTo(28, 178);
        wave.cubicTo(70, 126, 92, 218, 128, 164);
        wave.cubicTo(162, 112, 188, 214, 220, 158);
        wave.cubicTo(252, 112, 288, 194, 354, 132);
        canvas.drawPath(wave, paint);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(accent);
        canvas.drawCircle(326, 56, 5, paint);
        canvas.drawCircle(344, 56, 3, paint);
        canvas.drawCircle(358, 56, 2, paint);

        Paint titlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        titlePaint.setColor(Color.WHITE);
        titlePaint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        titlePaint.setTextSize(30);
        List<String> titleLines = wrap(titlePaint, track.title.toUpperCase(Locale.ROOT), 328, 3);
        float titleY = 246 - ((titleLines.size() - 1) * 34);
        for (String line : titleLines) {
            if (!BuildConfig.VELORA_STANDALONE) canvas.drawText(line, 28, titleY, titlePaint);
            titleY += 34;
        }

        Paint artistPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        artistPaint.setColor(Color.argb(215, 238, 245, 255));
        artistPaint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        artistPaint.setTextSize(15);
        if (!BuildConfig.VELORA_STANDALONE) canvas.drawText(fit(artistPaint, track.artist, 328), 28, 345, artistPaint);

        paint.setColor(Color.argb(180, 255, 255, 255));
        float[] bars = {9, 18, 28, 14, 34, 20, 12, 26, 38, 18, 11, 24, 32, 15, 9};
        float x = 28;
        for (int i = 0; i < bars.length; i++) {
            float height = bars[(i + Math.floorMod(seed, bars.length)) % bars.length];
            canvas.drawRoundRect(new RectF(x, 365 - height, x + 4, 365), 2, 2, paint);
            x += 7;
        }
        canvas.restore();
        return bitmap;
    }

    private static List<String> wrap(Paint paint, String value, float width, int maxLines) {
        List<String> lines = new ArrayList<>();
        String clean = value == null || value.trim().isEmpty() ? "UNTITLED" : value.trim();
        String[] words = clean.split("\\s+");
        StringBuilder line = new StringBuilder();
        for (String word : words) {
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (paint.measureText(candidate) <= width || line.length() == 0) {
                line.setLength(0);
                line.append(candidate);
            } else {
                lines.add(fit(paint, line.toString(), width));
                line.setLength(0);
                line.append(word);
                if (lines.size() >= maxLines) break;
            }
        }
        if (lines.size() < maxLines && line.length() > 0) lines.add(fit(paint, line.toString(), width));
        return lines;
    }

    private static String fit(Paint paint, String value, float width) {
        String clean = value == null ? "" : value.trim();
        if (paint.measureText(clean) <= width) return clean;
        while (!clean.isEmpty() && paint.measureText(clean + "…") > width) {
            clean = clean.substring(0, clean.length() - 1).trim();
        }
        return clean.isEmpty() ? "…" : clean + "…";
    }
}
