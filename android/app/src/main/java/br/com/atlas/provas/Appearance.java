package br.com.atlas.provas;

import android.content.Context;
import android.content.res.Configuration;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Aparência escolhida neste aparelho (estilo, ícone, tema, letra, contraste e modo compacto). Fica no app, não no servidor: vale com o
 * Atlas desligado, e o painel e a prova abertos pelo app usam a mesma escolha (ver src/lib/theme.js).
 * O texto guardado só tem o que a pessoa escolheu; o resto segue o padrão da página.
 */
final class Appearance {
    static final String STYLE = "style";
    static final String ICON = "icon";
    static final String THEME = "theme";
    static final String FONT = "fontSize";
    static final String CONTRAST = "highContrast";
    static final String COMPACT = "compact";
    static final String[] STYLES = {"glass", "material"};
    static final String[] ICONS = {"prova", "globo", "aurora", "lupa", "coruja", "tsuru"};
    static final String[] THEMES = {"auto", "light", "dark"};
    static final String[] FONTS = {"small", "medium", "large"};
    private static final String PREFS = "atlas";
    private static final String KEY = "appearance";

    private Appearance() { }

    /** Junta a mudança ao que já estava guardado. Só aceita valores conhecidos: a página aberta também chama isto. */
    static String merge(String stored, String change) {
        JSONObject out = new JSONObject();
        for (String text : new String[] {stored, change}) {
            JSONObject from;
            try { from = new JSONObject(text == null ? "" : text); } catch (JSONException error) { continue; }
            try {
                keep(out, from, STYLE, STYLES);
                keep(out, from, ICON, ICONS);
                keep(out, from, THEME, THEMES);
                keep(out, from, FONT, FONTS);
                for (String key : new String[] {CONTRAST, COMPACT}) if (from.opt(key) instanceof Boolean) out.put(key, from.opt(key));
            } catch (JSONException error) {
                // só aconteceria com chave nula
            }
        }
        return out.toString();
    }

    private static void keep(JSONObject out, JSONObject from, String key, String[] allowed) throws JSONException {
        for (String value : allowed) if (value.equals(from.opt(key))) out.put(key, value);
    }

    static String text(String json, String key, String fallback) {
        try { return new JSONObject(json).optString(key, fallback); } catch (JSONException error) { return fallback; }
    }

    static boolean flag(String json, String key) {
        try { return new JSONObject(json).optBoolean(key, false); } catch (JSONException error) { return false; }
    }

    /** As mesmas proporções de --font-scale em src/styles/base.css. */
    static float scale(String json) {
        String size = text(json, FONT, "medium");
        return "small".equals(size) ? 0.9f : "large".equals(size) ? 1.22f : 1f;
    }

    static String read(Context context) {
        return merge(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, ""), "");
    }

    static void save(Context context, String change) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, merge(read(context), change)).apply();
    }

    static void save(Context context, String key, Object value) {
        try { save(context, new JSONObject().put(key, value).toString()); } catch (JSONException error) { throw new IllegalArgumentException(error); }
    }

    static boolean night(Configuration config) {
        return (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** O tema do sistema, mesmo quando a tela atual está com outro tema escolhido no app. */
    static boolean systemNight(Context context) {
        return night(context.getApplicationContext().getResources().getConfiguration());
    }

    /**
     * O que muda na configuração da tela, ou null se ela segue o sistema. As páginas da prova e do painel aumentam a
     * letra por conta própria: nelas, withFont fica falso para não aumentar duas vezes.
     */
    static Configuration override(Context base, boolean withFont) {
        String json = read(base);
        String theme = text(json, THEME, "auto");
        float scale = withFont ? scale(json) : 1f;
        if ("auto".equals(theme) && scale == 1f) return null;
        Configuration current = base.getResources().getConfiguration();
        Configuration changes = new Configuration();
        changes.fontScale = current.fontScale * scale;
        if (!"auto".equals(theme)) {
            changes.uiMode = (current.uiMode & ~Configuration.UI_MODE_NIGHT_MASK)
                | ("dark".equals(theme) ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        }
        return changes;
    }
}
