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
            drawOriginal(canvas,track,seed,paint);
            canvas.restore(); return bitmap;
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

    /** Original textured illustrations; not album art from other recordings. */
    private static void drawOriginal(Canvas c,MusicTrack track,int seed,Paint p){
        VeloraCoverTheme.Theme theme=VeloraCoverTheme.choose(track.title,track.key());
        java.util.Random r=new java.util.Random(seed);
        float varied=Math.floorMod(seed,35)-17f;
        float hue;
        switch(theme){
            case BOTANICAL:hue=133;break;
            case NIGHT:hue=235;break;
            case DAYBREAK:hue=29;break;
            case WATER:hue=190;break;
            case FLORAL:hue=323;break;
            case HEART:hue=345;break;
            case FIRE:hue=16;break;
            case CITY:hue=213;break;
            default:hue=Math.floorMod(seed,360);break;
        }
        hue=(hue+varied+360)%360;
        int deep=Color.HSVToColor(new float[]{hue,.78f,.14f});
        int rich=Color.HSVToColor(new float[]{hue,.72f,.46f});
        int light=Color.HSVToColor(new float[]{(hue+24)%360,.43f,.97f});
        int contrast=Color.HSVToColor(new float[]{(hue+87)%360,.64f,.86f});
        p.setShader(new LinearGradient(0,384,384,0,new int[]{deep,rich,deep},null,Shader.TileMode.CLAMP));
        c.drawRect(0,0,384,384,p);p.setShader(null);
        float cx=192+r.nextInt(55)-27,cy=145+r.nextInt(58)-29;
        p.setShader(new android.graphics.RadialGradient(cx,cy,245,new int[]{withAlpha(light,115),Color.TRANSPARENT},null,Shader.TileMode.CLAMP));
        c.drawRect(0,0,384,384,p);p.setShader(null);
        switch(theme){
            case BOTANICAL:
                for(int i=0;i<13;i++){float x=cx+(i-6)*22,y=345-r.nextInt(115);c.save();c.rotate((i-6)*11f,x,y);
                    p.setColor(withAlpha(i%3==0?contrast:light,90+i*10));
                    Path leaf=new Path();leaf.moveTo(x,y);leaf.cubicTo(x-85,y-105,x-25,y-188,x+4,y-253);leaf.cubicTo(x+60,y-173,x+60,y-82,x,y);c.drawPath(leaf,p);
                    p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(2);p.setColor(withAlpha(deep,165));c.drawLine(x,y,x+4,y-218,p);p.setStyle(Paint.Style.FILL);c.restore();}
                break;
            case NIGHT: case ORBIT:
                for(int i=0;i<80;i++){p.setColor(withAlpha(light,70+r.nextInt(145)));c.drawCircle(r.nextInt(384),r.nextInt(384),.6f+r.nextFloat()*1.8f,p);}
                p.setShader(new android.graphics.RadialGradient(cx-27,cy-30,115,new int[]{light,rich,deep},null,Shader.TileMode.CLAMP));
                c.drawCircle(cx,cy,106,p);p.setShader(null);
                p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(4);p.setColor(withAlpha(contrast,160));c.save();c.rotate(-28f,cx,cy);c.drawOval(new RectF(cx-165,cy-38,cx+165,cy+38),p);c.restore();p.setStyle(Paint.Style.FILL);
                break;
            case DAYBREAK: case MOUNTAIN:
                p.setColor(light);c.drawCircle(cx,cy,70,p);
                for(int i=0;i<5;i++){
                    float y=195+i*36;Path ridge=new Path();ridge.moveTo(0,384);ridge.lineTo(0,y);
                    for(int x=0;x<=420;x+=42)ridge.lineTo(x,y-r.nextInt(72));
                    ridge.lineTo(384,384);ridge.close();p.setColor(Color.HSVToColor(new float[]{(hue+8*i)%360,.62f,.43f-i*.067f}));c.drawPath(ridge,p);}
                break;
            case WATER:
                for(int i=0;i<12;i++){float y=65+i*28;Path wave=new Path();wave.moveTo(-30,y);
                    for(int x=-30;x<450;x+=90)wave.cubicTo(x+25,y-38,x+63,y+39,x+90,y);
                    wave.lineTo(450,384);wave.lineTo(-30,384);wave.close();p.setColor(withAlpha(i%3==0?contrast:light,23+i*10));c.drawPath(wave,p);}
                for(int i=0;i<26;i++){p.setColor(withAlpha(light,45+r.nextInt(65)));c.drawCircle(r.nextInt(384),r.nextInt(384),1+r.nextFloat()*3,p);}
                break;
            case FLORAL:
                for(int petal=0;petal<17;petal++){c.save();c.rotate(petal*360f/17,cx,cy);p.setShader(new LinearGradient(cx,cy-154,cx,cy,contrast,rich,Shader.TileMode.CLAMP));c.drawOval(new RectF(cx-34,cy-154,cx+35,cy+22),p);p.setShader(null);c.restore();}
                p.setShader(new android.graphics.RadialGradient(cx,cy,53,new int[]{light,deep},null,Shader.TileMode.CLAMP));c.drawCircle(cx,cy,53,p);p.setShader(null);break;
            case HEART:
                c.save();c.translate(cx-192,cy-150);
                for(int i=5;i>=0;i--){c.save();c.scale(1+i*.095f,1+i*.095f,192,182);Path heart=new Path();heart.moveTo(192,292);heart.cubicTo(147,258,47,192,64,128);heart.cubicTo(76,70,145,66,192,127);heart.cubicTo(238,66,307,70,320,128);heart.cubicTo(337,192,237,258,192,292);heart.close();p.setColor(withAlpha(i==0?light:contrast,i==0?240:38));c.drawPath(heart,p);c.restore();}c.restore();break;
            case DJ:
                for(int i=0;i<28;i++){float h=20+r.nextFloat()*165;p.setColor(withAlpha(i%4==0?contrast:light,60+i*5));float x=i*14-3;c.drawRoundRect(new RectF(x,235-h/2,x+8,235+h/2),4,4,p);}
                for(int i=0;i<7;i++){p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(3);p.setColor(withAlpha(contrast,100-i*10));c.drawCircle(cx,cy,25+i*22,p);}p.setStyle(Paint.Style.FILL);break;
            case FIRE:
                for(int i=0;i<19;i++){float x=r.nextInt(440)-30,y=100+r.nextInt(190);Path flame=new Path();flame.moveTo(x-35,384);flame.cubicTo(x-110,y+95,x+60,y+50,x,y);flame.cubicTo(x+110,y+80,x+60,y+154,x+38,384);flame.close();p.setColor(withAlpha(i%2==0?light:contrast,37+i*9));c.drawPath(flame,p);}break;
            case CITY:
                for(int layer=0;layer<3;layer++)for(int x=0;x<384;){int w=30+r.nextInt(36),h=60+r.nextInt(155);float top=384-h-layer*42;p.setColor(withAlpha(deep,160+layer*40));c.drawRect(x,top,x+w-5,384,p);for(int yy=(int)top+10;yy<360;yy+=15){p.setColor(withAlpha(light,r.nextInt(120)+20));c.drawRect(x+6,yy,x+12,yy+6,p);}x+=w;}break;
            default:
                for(int i=0;i<15;i++){c.save();c.rotate(i*15f+r.nextInt(26),cx,cy);p.setShader(new LinearGradient(30,20,350,330,new int[]{Color.TRANSPARENT,withAlpha(i%2==0?light:contrast,100+i*6),Color.TRANSPARENT},null,Shader.TileMode.CLAMP));c.drawRoundRect(new RectF(30,cy-16-i*2,354,cy+15+i*2),35,35,p);p.setShader(null);c.restore();}
        }
        // Fine grain and a vignette make each motif a textured, unique illustration.
        for(int i=0;i<180;i++){int alpha=8+r.nextInt(21);p.setColor(withAlpha(i%3==0?Color.BLACK:Color.WHITE,alpha));c.drawCircle(r.nextInt(384),r.nextInt(384),.6f+r.nextFloat()*1.3f,p);}
        p.setShader(new android.graphics.RadialGradient(192,192,275,new int[]{Color.TRANSPARENT,Color.argb(115,0,0,0)},new float[]{.43f,1f},Shader.TileMode.CLAMP));c.drawRect(0,0,384,384,p);p.setShader(null);
    }
    private static int withAlpha(int color,int alpha){return (color&0x00ffffff)|(Math.max(0,Math.min(255,alpha))<<24);}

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
