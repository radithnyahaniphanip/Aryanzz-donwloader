package app.aryanzz.music;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.UUID;

/** Creates a 4:5 share card in app cache; the caller shares it through FileProvider. */
public final class LyricsShareCardRenderer {
    public static final int THEME_MIDNIGHT = 0;
    public static final int THEME_AMBER = 1;
    public static final int THEME_PAPER = 2;

    private static final int WIDTH = 1080;
    private static final int HEIGHT = 1350;

    private LyricsShareCardRenderer() {}

    public static File render(Context context, String title, String artist,
                              List<String> lyrics, String source,
                              int userAccent, int theme) throws IOException {
        return render(context,title,artist,lyrics,source,userAccent,theme,false);
    }

    public static File render(Context context,String title,String artist,List<String> lyrics,String source,int userAccent,int theme,boolean story) throws IOException {
        final int height=story?1920:HEIGHT;
        int background;
        int surface;
        int foreground;
        int muted;
        int accent;
        if (theme == THEME_PAPER) {
            background = Color.rgb(239, 229, 212);
            surface = Color.rgb(251, 246, 235);
            foreground = Color.rgb(45, 34, 27);
            muted = Color.rgb(113, 94, 78);
            accent = Color.rgb(164, 78, 38);
        } else if (theme == THEME_AMBER) {
            background = Color.rgb(38, 23, 14);
            surface = Color.rgb(59, 36, 22);
            foreground = Color.rgb(255, 240, 218);
            muted = Color.rgb(198, 168, 139);
            accent = Color.rgb(232, 145, 65);
        } else {
            background = Color.rgb(17, 16, 15);
            surface = Color.rgb(32, 28, 25);
            foreground = Color.rgb(246, 235, 220);
            muted = Color.rgb(173, 159, 145);
            accent = userAccent == Color.TRANSPARENT ? Color.rgb(218, 137, 74) : userAccent;
        }

        Bitmap bitmap = Bitmap.createBitmap(WIDTH, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        if(story){canvas.drawColor(background);canvas.translate(0,(height-HEIGHT)/2f);}
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setShader(new LinearGradient(0, 0, WIDTH, HEIGHT,
                background, surface, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, WIDTH, HEIGHT, paint);
        paint.setShader(null);

        paint.setColor(Color.argb(24, Color.red(accent), Color.green(accent), Color.blue(accent)));
        canvas.drawCircle(1010, 170, 330, paint);
        canvas.drawCircle(40, 1240, 250, paint);

        RectF card = new RectF(54, 54, WIDTH - 54, HEIGHT - 54);
        paint.setColor(Color.argb(theme == THEME_PAPER ? 120 : 90,
                Color.red(surface), Color.green(surface), Color.blue(surface)));
        canvas.drawRoundRect(card, 42, 42, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(2f);
        paint.setColor(Color.argb(90, Color.red(accent), Color.green(accent), Color.blue(accent)));
        canvas.drawRoundRect(card, 42, 42, paint);
        paint.setStyle(Paint.Style.FILL);

        paint.setColor(accent);
        paint.setTextSize(24);
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        paint.setLetterSpacing(0.18f);
        canvas.drawText(BuildConfig.VELORA_STANDALONE ? "VELORA  /  LYRICS" : "ARYANZZ MUSIC  /  LYRICS", 108, 150, paint);

        paint.setColor(foreground);
        paint.setTextSize(62);
        paint.setLetterSpacing(0f);
        paint.setTypeface(Typeface.create("serif", Typeface.BOLD));
        float titleBottom = drawWrapped(canvas, safe(title, "Untitled"), paint,
                108, 264, 820, 76, 2);

        paint.setColor(muted);
        paint.setTextSize(30);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        float artistBottom = drawWrapped(canvas, safe(artist, "Unknown artist"), paint,
                108, titleBottom + 12, 820, 42, 2);

        paint.setColor(accent);
        paint.setStrokeWidth(4f);
        canvas.drawLine(108, artistBottom + 34, 300, artistBottom + 34, paint);

        paint.setColor(foreground);
        paint.setTextSize(35);
        paint.setTypeface(Typeface.create("serif", Typeface.NORMAL));
        float y = artistBottom + 112;
        int renderedLines = 0;
        if (lyrics != null) {
            for (String raw : lyrics) {
                String line = raw == null ? "" : raw.trim();
                if (line.isEmpty()) continue;
                y = drawWrapped(canvas, line, paint, 108, y, 820, 50, 2) + 14;
                renderedLines++;
                if (renderedLines >= (story?4:11) || y > 1110) break;
            }
        }
        if (renderedLines == 0) {
            paint.setColor(muted);
            canvas.drawText("Lirik belum tersedia", 108, y, paint);
        } else if (lyrics != null && lyrics.size() > renderedLines) {
            paint.setColor(muted);
            paint.setTextSize(26);
            canvas.drawText("…", 108, Math.min(y + 4, 1145), paint);
        }

        paint.setColor(muted);
        paint.setTextSize(22);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        paint.setLetterSpacing(0f);
        String sourceLabel = source == null || source.trim().isEmpty()
                ? "Lyrics" : source.trim();
        canvas.drawText(ellipsize(sourceLabel, paint, 560), 108, 1210, paint);
        paint.setColor(accent);
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        canvas.drawText("LISTEN  •  FEEL  •  REPEAT", 108, 1260, paint);

        File directory = new File(context.getCacheDir(), "lyrics-share");
        if (!directory.exists() && !directory.mkdirs()) {
            bitmap.recycle();
            throw new IOException("Folder kartu lirik tidak dapat dibuat.");
        }
        prune(directory);
        File output = new File(directory, "lyrics-" + UUID.randomUUID() + ".png");
        try (FileOutputStream stream = new FileOutputStream(output)) {
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)) {
                throw new IOException("Kartu lirik gagal disimpan.");
            }
            stream.flush();
        } catch (IOException error) {
            //noinspection ResultOfMethodCallIgnored
            output.delete();
            throw error;
        } finally {
            bitmap.recycle();
        }
        return output;
    }

    private static float drawWrapped(Canvas canvas, String text, Paint paint,
                                     float x, float y, float maxWidth,
                                     float lineHeight, int maxLines) {
        String[] words = text.trim().split("\\s+");
        StringBuilder line = new StringBuilder();
        int count = 0;
        for (String word : words) {
            String candidate = line.length() == 0 ? word : line + " " + word;
            if (line.length() > 0 && paint.measureText(candidate) > maxWidth) {
                canvas.drawText(line.toString(), x, y, paint);
                y += lineHeight;
                count++;
                if (count >= maxLines) return y;
                line.setLength(0);
                line.append(word);
            } else {
                if (line.length() > 0) line.append(' ');
                line.append(word);
            }
        }
        if (line.length() > 0 && count < maxLines) {
            canvas.drawText(line.toString(), x, y, paint);
            y += lineHeight;
        }
        return y;
    }

    private static String ellipsize(String value, Paint paint, float maxWidth) {
        String text = value;
        while (text.length() > 3 && paint.measureText(text) > maxWidth) {
            text = text.substring(0, text.length() - 2) + "…";
        }
        return text;
    }

    private static String safe(String value, String fallback) {
        return value == null || value.trim().isEmpty() ? fallback : value.trim();
    }

    private static void prune(File directory) {
        File[] files = directory.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - 7L * 24L * 60L * 60L * 1000L;
        for (File file : files) {
            if (file.isFile() && file.lastModified() < cutoff) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }
}
