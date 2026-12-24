package br.com.atlas.provas;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;

/** Sinal "✓" da opção escolhida numa lista (como nas listas do iPhone). */
final class CheckDrawable extends Drawable {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int size;

    CheckDrawable(int color, int size, int stroke) {
        this.size = size;
        paint.setColor(color);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(stroke);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
    }

    @Override public void draw(Canvas canvas) {
        Rect b = getBounds();
        Path path = new Path();
        path.moveTo(b.left + b.width() * 0.12f, b.top + b.height() * 0.55f);
        path.lineTo(b.left + b.width() * 0.38f, b.top + b.height() * 0.82f);
        path.lineTo(b.left + b.width() * 0.88f, b.top + b.height() * 0.18f);
        canvas.drawPath(path, paint);
    }

    @Override public int getIntrinsicWidth() { return size; }
    @Override public int getIntrinsicHeight() { return size; }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
