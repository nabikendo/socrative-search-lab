package br.com.atlas.provas;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;

/** Seta "›" no fim das linhas de lista que abrem outra tela (como nas listas do iPhone). */
final class ChevronDrawable extends Drawable {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int width;
    private final int height;

    ChevronDrawable(int color, int width, int height, int stroke) {
        this.width = width;
        this.height = height;
        paint.setColor(color);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(stroke);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
    }

    @Override public void draw(Canvas canvas) {
        Rect b = getBounds();
        float inset = paint.getStrokeWidth();
        Path path = new Path();
        path.moveTo(b.left + inset, b.top + inset);
        path.lineTo(b.right - inset, b.exactCenterY());
        path.lineTo(b.left + inset, b.bottom - inset);
        canvas.drawPath(path, paint);
    }

    @Override public int getIntrinsicWidth() { return width; }
    @Override public int getIntrinsicHeight() { return height; }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
