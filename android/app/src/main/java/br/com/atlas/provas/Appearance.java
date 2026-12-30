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
    static final String REFRESH_RATE = "refreshRate";
    static final String LANGUAGE = "language";
    static final String ECONOMY = "economy";
    static final String REDUCE_MOTION = "reduceMotion";
    static final String SCREEN_PRIVACY = "screenPrivacy";
    static final String BIOMETRIC = "biometric";
    static final String SOUNDS = "sounds";
    static final String VIBRATION = "vibration";
    static final String[] STYLES = {"glass", "material"};
    static final String[] ICONS = {"prova", "globo", "aurora", "lupa", "coruja", "tsuru"};
    static final String[] THEMES = {"auto", "light", "dark", "amoled"};
    static final String[] REFRESH_RATES = {"auto", "60", "90", "120"};
    static final String[] LANGUAGES = {"auto", "pt", "en"};
    /** Chaves liga/desliga das telas do app; todas desligadas por padrão (sensível é opt-in). */
    static final String[] FLAGS = {CONTRAST, COMPACT, ECONOMY, REDUCE_MOTION, SCREEN_PRIVACY, BIOMETRIC, SOUNDS, VIBRATION};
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
                keep(out, from, REFRESH_RATE, REFRESH_RATES);
                keep(out, from, LANGUAGE, LANGUAGES);
                for (String key : FLAGS) if (from.opt(key) instanceof Boolean) out.put(key, from.opt(key));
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

    /**
     * O que a página (painel/prova) pode ver: só a aparência dela. AMOLED vira "dark" (o painel continua escuro,
     * não preto puro) e as escolhas só do app (biometria, economia, idioma…) não vazam para o servidor da rede.
     */
    static String webJson(String json) {
        JSONObject out = new JSONObject();
        try {
            JSONObject from = new JSONObject(json == null ? "" : json);
            keep(out, from, STYLE, STYLES);
            keep(out, from, ICON, ICONS);
            keep(out, from, FONT, FONTS);
            String theme = text(json, THEME, "");
            if ("amoled".equals(theme)) out.put(THEME, "dark");
            else keep(out, from, THEME, new String[] {"auto", "light", "dark"});
            for (String key : new String[] {CONTRAST, COMPACT}) if (from.opt(key) instanceof Boolean) out.put(key, from.opt(key));
        } catch (JSONException error) {
            // JSON estranho: a página segue com o padrão dela
        }
        return out.toString();
    }

    /**
     * Mudança vinda da página: só as chaves da página entram. Se o tema é AMOLED e a página manda "dark" (ela já
     * estava escura), o AMOLED fica; "auto"/"light" da página valem como escolha nova.
     */
    static String mergeFromWeb(String stored, String change) {
        String clean = webJson(merge("", change));
        if ("amoled".equals(text(stored, THEME, "")) && "dark".equals(text(clean, THEME, ""))) {
            try { clean = new JSONObject(clean).put(THEME, "amoled").toString(); } catch (JSONException ignored) { }
        }
        return merge(stored, clean);
    }

    /** Backup das configurações: só as escolhas conhecidas do app; PIN, endereço e dados de aluno nunca entram. */
    static String backupJson(String json) { return merge("", json); }

    /** Importação do backup: devolve as escolhas válidas do arquivo, ou null se não houver nenhuma. */
    static String importJson(String text) {
        String clean = merge("", text);
        return "{}".equals(clean) ? null : clean;
    }

    static String read(Context context) {
        return merge(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, ""), "");
    }

    static void save(Context context, String change) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, merge(read(context), change)).apply();
    }

    /** Troca todas as escolhas pelas do backup importado (já filtradas pela whitelist). */
    static void replace(Context context, String json) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, merge("", json)).apply();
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
                | ("dark".equals(theme) || "amoled".equals(theme) ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        }
        return changes;
    }
}
