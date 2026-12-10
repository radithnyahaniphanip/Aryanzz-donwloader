package app.aryanzz.music;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.View;
import android.widget.SeekBar;

/** A light travelling accent over the actual played segment; never a fake audio waveform. */
final class VeloraProgressSeekBar extends SeekBar {
    private static final long SWEEP_MS = 1440L;
    private static final long FRAME_DELAY_MS = 33L;
    private final Paint accent = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float density;
    private final int lightColor;
    private boolean motionActive;
    private long startedAt;

    VeloraProgressSeekBar(Context context, int tone) {
        super(context);
        density = context.getResources().getDisplayMetrics().density;
        lightColor = Color.rgb((Color.red(tone) + 3 * 255) / 4,
                (Color.green(tone) + 3 * 255) / 4, (Color.blue(tone) + 3 * 255) / 4);
        accent.setStrokeCap(Paint.Cap.ROUND);
    }

    void setMotionActive(boolean active) {
        if (motionActive == active) return;
        motionActive = active;
        if (active) startedAt = SystemClock.uptimeMillis();
        invalidate();
    }

    boolean isAccentRunningForDisplay() {
        return motionActive && isAttachedToWindow() && isShown() && getWindowVisibility() == View.VISIBLE;
    }

    @Override protected synchronized void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (!isAccentRunningForDisplay() || getMax() <= 0) return;
        // Respect the native effective layout direction and never paint over the thumb.
        final boolean rtl = getLayoutDirection() == View.LAYOUT_DIRECTION_RTL;
        float left = getPaddingLeft(), right = getWidth() - getPaddingRight();
        float available = Math.max(0f, right - left);
        float played = available * getProgress() / getMax();
        float usable = Math.max(0f, played - 8f * density);
        float y = (getPaddingTop() + getHeight() - getPaddingBottom()) / 2f;
        float phase = ((SystemClock.uptimeMillis() - startedAt) % SWEEP_MS) / (float) SWEEP_MS;
        float fade = (float) Math.sin(phase * Math.PI);
        // A quiet halo makes playback visible even at the start, before a trail fits.
        float thumbX = rtl ? right - played : left + played;
        accent.setColor(lightColor);
        accent.setAlpha(Math.round(40f + 28f * fade));
        accent.setStrokeWidth(density);
        accent.setStyle(Paint.Style.STROKE);
        canvas.drawCircle(thumbX, y, (8.5f + 1.5f * fade) * density, accent);
        accent.setStyle(Paint.Style.FILL);
        if (usable >= 3f * density) {
            float band = Math.min(usable, 75f * density);
            float head = usable - band + band * phase;
            int checkpoint = canvas.save();
            if (rtl) {
                canvas.translate(right, 0f);
                canvas.scale(-1f, 1f);
            } else canvas.translate(left, 0f);
            canvas.clipRect(0f, y - 4f * density, usable, y + 4f * density);
            accent.setColor(lightColor);
            accent.setAlpha(Math.round(46f * fade));
            accent.setStrokeWidth(5f * density);
            canvas.drawLine(head - 13f * density, y, head, y, accent);
            accent.setAlpha(Math.round(185f * fade));
            accent.setStrokeWidth(1.5f * density);
            canvas.drawLine(head - 9f * density, y, head, y, accent);
            canvas.restoreToCount(checkpoint);
        }
        postInvalidateDelayed(FRAME_DELAY_MS);
    }
}
