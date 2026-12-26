package br.com.atlas.provas;

import android.annotation.TargetApi;
import android.content.Context;
import android.os.Build;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Cores do estilo Material 3. No Android 12 ou mais novo vêm do papel de parede do aparelho; nos outros, são as de
 * src/styles/material.css. As páginas recebem as mesmas cores pela ponte (WebActivity.Bridge.palette).
 */
final class Palette {
    /** Os papéis de cor de theme.js (WALLPAPER_ROLES), na mesma ordem. */
    static final String[] ROLES = {
        "primary", "on-primary", "primary-container", "on-primary-container", "secondary-container", "on-secondary-container",
        "tertiary-container", "on-tertiary-container", "surface", "surface-low", "surface-container", "surface-high",
        "on-surface", "on-surface-variant", "outline", "outline-variant"};
    private static final int PRIMARY = 0, ON_PRIMARY = 1, SURFACE = 8, SURFACE_LOW = 9, ON_SURFACE = 12, ON_SURFACE_VARIANT = 13, OUTLINE = 14, OUTLINE_VARIANT = 15;
    static final int[] LIGHT = {0xFF1159AD, 0xFFFFFFFF, 0xFFD1E5FE, 0xFF001B3F, 0xFFBAD7FF, 0xFF00254F, 0xFFFAD8FD, 0xFF28132E, 0xFFE6F0FC, 0xFFFCFDFF, 0xFFEFF5FD, 0xFFD2E1F4, 0xFF171C22, 0xFF3F4854, 0xFF6D7784, 0xFFB9CBE2};
    static final int[] DARK = {0xFFA5CAFF, 0xFF00305F, 0xFF1D4373, 0xFFD5E6FF, 0xFF28548C, 0xFFDBE9FF, 0xFF573E5C, 0xFFFAD8FD, 0xFF0B131E, 0xFF152131, 0xFF1B2A3D, 0xFF24374F, 0xFFE2E7EE, 0xFFBDC8D6, 0xFF8794A4, 0xFF33475F};

    private Palette() { }

    static boolean material(Context context) {
        return "material".equals(Appearance.text(Appearance.read(context), Appearance.STYLE, "glass"));
    }

    static int[] of(Context context, boolean dark) {
        if (Build.VERSION.SDK_INT >= 34) return system(context, dark);
        if (Build.VERSION.SDK_INT >= 31) return wallpaper(context, dark);
        return dark ? DARK : LIGHT;
    }

    /** Cor do Material 3 para uma cor das telas do app, ou a própria cor quando não há equivalente. */
    static int swap(int[] colors, int id, int system) {
        if (id == R.color.atlas_tint || id == R.color.atlas_tint_fill || id == R.color.atlas_green) return colors[PRIMARY];
        if (id == R.color.atlas_on_tint) return colors[ON_PRIMARY];
        if (id == R.color.atlas_grouped) return colors[SURFACE];
        if (id == R.color.atlas_cell) return colors[SURFACE_LOW];
        if (id == R.color.atlas_bar) return colors[SURFACE_LOW];
        if (id == R.color.atlas_label) return colors[ON_SURFACE];
        if (id == R.color.atlas_label_2 || id == R.color.atlas_label_3) return colors[ON_SURFACE_VARIANT];
        if (id == R.color.atlas_placeholder) return colors[OUTLINE];
        if (id == R.color.atlas_separator) return colors[OUTLINE_VARIANT];
        return system;
    }

    /** As cores do papel de parede em JSON, para as páginas; vazio quando o aparelho não tem (a página usa as dela). */
    static String json(Context context) {
        if (Build.VERSION.SDK_INT < 31) return "{}";
        try {
            return new JSONObject().put("light", roles(of(context, false))).put("dark", roles(of(context, true))).toString();
        } catch (JSONException error) {
            return "{}";
        }
    }

    static JSONObject roles(int[] colors) throws JSONException {
        JSONObject out = new JSONObject();
        for (int i = 0; i < ROLES.length; i++) out.put(ROLES[i], String.format(Locale.ROOT, "#%06x", colors[i] & 0xFFFFFF));
        return out;
    }

    /** Mistura duas cores: o aparelho só dá alguns tons, e as superfícies do Material 3 ficam entre eles. */
    static int mix(int from, int to, float amount) {
        int out = 0xFF;
        for (int shift = 16; shift >= 0; shift -= 8) {
            int a = (from >> shift) & 0xFF;
            int b = (to >> shift) & 0xFF;
            out = (out << 8) | Math.round(a + (b - a) * amount);
        }
        return out;
    }

    /**
     * Do Android 14 em diante o aparelho dá os papéis prontos: são os mesmos que o EducLib usa, e os dois apps ficam
     * iguais no mesmo celular. Botões usam o tom claro ("secondary"), destaques e ícones o mais forte ("primary").
     */
    @TargetApi(34)
    private static int[] system(Context c, boolean dark) {
        int[] ids = dark ? new int[] {
            android.R.color.system_primary_dark, android.R.color.system_on_primary_dark,
            android.R.color.system_secondary_container_dark, android.R.color.system_on_secondary_container_dark,
            android.R.color.system_primary_container_dark, android.R.color.system_on_primary_container_dark,
            android.R.color.system_tertiary_container_dark, android.R.color.system_on_tertiary_container_dark,
            android.R.color.system_surface_container_lowest_dark, android.R.color.system_surface_container_dark,
            android.R.color.system_surface_container_high_dark, android.R.color.system_surface_container_highest_dark,
            android.R.color.system_on_surface_dark, android.R.color.system_on_surface_variant_dark,
            android.R.color.system_outline_dark, android.R.color.system_outline_variant_dark
        } : new int[] {
            android.R.color.system_primary_light, android.R.color.system_on_primary_light,
            android.R.color.system_secondary_container_light, android.R.color.system_on_secondary_container_light,
            android.R.color.system_primary_container_light, android.R.color.system_on_primary_container_light,
            android.R.color.system_tertiary_container_light, android.R.color.system_on_tertiary_container_light,
            android.R.color.system_surface_container_light, android.R.color.system_surface_container_lowest_light,
            android.R.color.system_surface_container_low_light, android.R.color.system_surface_container_highest_light,
            android.R.color.system_on_surface_light, android.R.color.system_on_surface_variant_light,
            android.R.color.system_outline_light, android.R.color.system_outline_variant_light};
        int[] colors = new int[ids.length];
        for (int i = 0; i < ids.length; i++) colors[i] = c.getColor(ids[i]);
        return colors;
    }

    @TargetApi(31)
    private static int[] wallpaper(Context c, boolean dark) {
        if (dark) {
            // fundo quase preto e cartões um pouco acima, os dois puxados para a cor do papel de parede
            int base = c.getColor(android.R.color.system_neutral1_900);
            int above = c.getColor(android.R.color.system_neutral1_800);
            int tint = c.getColor(android.R.color.system_accent1_800);
            return new int[] {
                c.getColor(android.R.color.system_accent1_200), c.getColor(android.R.color.system_accent1_800),
                c.getColor(android.R.color.system_accent1_700), c.getColor(android.R.color.system_accent1_100),
                mix(c.getColor(android.R.color.system_accent1_700), c.getColor(android.R.color.system_accent1_600), 0.5f), c.getColor(android.R.color.system_accent1_100),
                c.getColor(android.R.color.system_accent3_700), c.getColor(android.R.color.system_accent3_100),
                mix(mix(base, c.getColor(android.R.color.system_neutral1_1000), 0.55f), tint, 0.08f), mix(base, tint, 0.1f), mix(mix(base, above, 0.35f), tint, 0.1f), mix(above, tint, 0.15f),
                c.getColor(android.R.color.system_neutral1_100), c.getColor(android.R.color.system_neutral2_200),
                c.getColor(android.R.color.system_neutral2_400), c.getColor(android.R.color.system_neutral2_700)};
        }
        // fundo claro com a cor do papel de parede e cartões quase brancos por cima
        int top = c.getColor(android.R.color.system_neutral1_10);
        int base = c.getColor(android.R.color.system_neutral1_50);
        int tint = c.getColor(android.R.color.system_accent1_100);
        return new int[] {
            c.getColor(android.R.color.system_accent1_600), c.getColor(android.R.color.system_accent1_0),
            c.getColor(android.R.color.system_accent1_100), c.getColor(android.R.color.system_accent1_900),
            mix(tint, c.getColor(android.R.color.system_accent1_200), 0.4f), c.getColor(android.R.color.system_accent1_900),
            c.getColor(android.R.color.system_accent3_100), c.getColor(android.R.color.system_accent3_900),
            mix(base, tint, 0.25f), mix(top, c.getColor(android.R.color.system_neutral1_0), 0.5f), mix(top, base, 0.6f), mix(c.getColor(android.R.color.system_neutral1_100), tint, 0.35f),
            c.getColor(android.R.color.system_neutral1_900), c.getColor(android.R.color.system_neutral2_700),
            c.getColor(android.R.color.system_neutral2_500), c.getColor(android.R.color.system_neutral2_200)};
    }
}
