package br.com.atlas.provas;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.SoundEffectConstants;
import android.view.WindowManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

/**
 * Base das telas do app: listas agrupadas no padrão Apple ou, com o estilo Material 3, as cores e formas do Android.
 * Já abre com o estilo, o tema e a letra escolhidos neste aparelho.
 */
abstract class HigActivity extends Activity {
    static final String PREFS = "atlas";
    static final String KEY_HOST = "host";
    private String shownAppearance;
    /** Cores do Material 3, ou null no estilo Liquid Glass. */
    private int[] palette;
    /** Tema AMOLED: preto puro nestas telas (no painel/prova ele vira só Escuro, ver Appearance.webJson). */
    private boolean amoled;

    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(base);
        shownAppearance = Appearance.read(base);
        Configuration changes = Appearance.override(base, true);
        if (changes != null) applyOverrideConfiguration(changes);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        amoled = "amoled".equals(Appearance.text(Appearance.read(this), Appearance.THEME, "auto"));
        palette = Palette.material(this) ? Palette.of(this, Appearance.night(getResources().getConfiguration())) : null;
        getWindow().setStatusBarColor(color(R.color.atlas_grouped));
        getWindow().setNavigationBarColor(color(R.color.atlas_grouped));
        RefreshRate.apply(this);
        applyScreenPrivacy();
    }

    /** Privacidade na tela (opt-in): bloqueia captura e esconde nos recentes. Nunca bloqueia entrar na prova. */
    void applyScreenPrivacy() {
        if (Appearance.flag(Appearance.read(this), Appearance.SCREEN_PRIVACY)) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    boolean amoled() { return amoled; }

    /** Texto no idioma escolhido para as telas do app (Texts.java); sem tradução, fica em português. */
    String tr(String pt) { return Texts.tr(this, pt); }

    String versionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.versionName == null ? "" : info.versionName;
        } catch (Exception error) { return ""; }
    }

    long versionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (Exception error) { return 0; }
    }

    /** Abre um link no navegador; sem navegador, avisa em vez de falhar calado. */
    void openUrl(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException error) {
            message(tr("Nenhum navegador encontrado"), tr("Nenhum navegador encontrado para abrir a página."));
        }
    }

    /** Som/vibração de toque, só se a pessoa ligou nos Ajustes (desligados por padrão). */
    void tapFeedback(View view) {
        String json = Appearance.read(this);
        if (Appearance.flag(json, Appearance.SOUNDS) && view != null) view.playSoundEffect(SoundEffectConstants.CLICK);
        if (Appearance.flag(json, Appearance.VIBRATION)) vibrate(15);
    }

    void vibrate(long millis) {
        Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(VibrationEffect.createOneShot(millis, VibrationEffect.DEFAULT_AMPLITUDE));
        }
    }

    /** Demonstração curta ao ligar Sons nos Ajustes. */
    void demoSound() {
        try {
            final ToneGenerator tone = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 60);
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 120);
            getWindow().getDecorView().postDelayed(tone::release, 300);
        } catch (RuntimeException ignored) {
            // aparelho sem saída de som: a demonstração só não toca
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        Screens.started();
    }

    @Override
    protected void onStop() {
        super.onStop();
        Screens.stopped(this);
    }

    boolean material() { return palette != null; }

    /** A aparência mudou em outra tela (nos Ajustes, na prova ou no painel): refaz esta com a escolha nova. */
    @Override
    protected void onResume() {
        super.onResume();
        if (!Appearance.read(this).equals(shownAppearance)) recreate();
    }

    void choose(String key, Object value) {
        Appearance.save(this, key, value);
        recreate();
    }

    /** Chaves que não mudam estas telas (contraste e modo compacto valem nas páginas): guarda sem refazer a tela. */
    void remember(String key, Object value) {
        Appearance.save(this, key, value);
        shownAppearance = Appearance.read(this);
    }

    static String themeName(String theme) {
        return "light".equals(theme) ? "Claro" : "dark".equals(theme) ? "Escuro" : "amoled".equals(theme) ? "AMOLED" : "Automático";
    }

    /** Só no app de teste (debug) os testes automáticos podem mandar no app. */
    boolean debuggable() {
        return (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    void openPage(String url, boolean student) {
        Intent intent = new Intent(this, WebActivity.class);
        intent.putExtra(WebActivity.EXTRA_URL, url);
        intent.putExtra(WebActivity.EXTRA_STUDENT, student);
        startActivity(intent);
    }

    int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    int color(int id) {
        // AMOLED ganha de qualquer estilo: fundo e barras pretos, cartões cinza bem escuro
        if (amoled) {
            if (id == R.color.atlas_grouped || id == R.color.atlas_bar) return 0xFF000000;
            if (id == R.color.atlas_cell) return 0xFF0A0A0A;
            if (id == R.color.atlas_separator) return 0xFF1F1F1F;
            if (id == R.color.atlas_fill) return 0xFF2A2A2A;
        }
        int system = getResources().getColor(id, getTheme());
        return palette == null ? system : Palette.swap(palette, id, system);
    }

    GradientDrawable rounded(int fill, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(dp(radiusDp));
        return drawable;
    }

    /** Fundo que escurece ao tocar, como as linhas das listas do iPhone. */
    RippleDrawable pressable() {
        return new RippleDrawable(ColorStateList.valueOf(color(R.color.atlas_fill)), null, new ColorDrawable(0xFFFFFFFF));
    }

    TextView text(String value, float sizeSp, int colorId, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        view.setTextColor(color(colorId));
        view.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        view.setLetterSpacing(-0.01f);
        return view;
    }

    /** Título grande da tela, em negrito como o das páginas. */
    TextView title(String value) {
        TextView view = text(value, material() ? 32 : 34, R.color.atlas_label, true);
        if (Build.VERSION.SDK_INT >= 28) view.setAccessibilityHeading(true);
        return view;
    }

    /** Cabeçalho de seção, acima do grupo. */
    TextView header(String value) {
        TextView view = text(value, 13, material() ? R.color.atlas_tint : R.color.atlas_label_2, true);
        view.setPadding(dp(16), dp(26), dp(16), dp(7));
        if (Build.VERSION.SDK_INT >= 28) view.setAccessibilityHeading(true);
        return view;
    }

    TextView footer(String value) {
        TextView view = text(value, 13, R.color.atlas_label_3, false);
        view.setPadding(dp(16), dp(7), dp(16), 0);
        view.setLineSpacing(0, 1.15f);
        return view;
    }

    LinearLayout group() {
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        group.setBackground(rounded(color(R.color.atlas_cell), material() ? 16 : 22));
        group.setClipToOutline(true);
        return group;
    }

    View separator() {
        View line = new View(this);
        line.setBackground(new ColorDrawable(color(R.color.atlas_separator)));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.5f)));
        params.setMarginStart(dp(16));
        line.setLayoutParams(params);
        return line;
    }

    /** Linha de lista; com seta (›) quando abre outra tela, em azul quando é uma ação. */
    TextView row(String label, boolean chevron, boolean action, View.OnClickListener listener) {
        TextView view = text(label, 17, action ? R.color.atlas_tint : R.color.atlas_label, false);
        view.setMinHeight(dp(50));
        view.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        view.setPadding(dp(16), dp(12), dp(16), dp(12));
        if (chevron) {
            view.setCompoundDrawablesRelativeWithIntrinsicBounds(null, null, new ChevronDrawable(color(R.color.atlas_placeholder), dp(8), dp(14), dp(2)), null);
        }
        view.setBackground(pressable());
        view.setClickable(true);
        view.setFocusable(true);
        if (listener != null) view.setOnClickListener(clicked -> { tapFeedback(clicked); listener.onClick(clicked); });
        return view;
    }

    /** Botão principal: cápsula na cor de destaque. */
    TextView prominent(String label, View.OnClickListener listener) {
        TextView button = text(label, 17, R.color.atlas_on_tint, true);
        button.setGravity(Gravity.CENTER);
        button.setMinHeight(dp(52));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), rounded(color(R.color.atlas_tint_fill), 26), null));
        button.setClickable(true);
        button.setFocusable(true);
        button.setOnClickListener(listener);
        return button;
    }

    static LinearLayout.LayoutParams fill() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    /** Coluna rolável das telas; em tablet não passa de 560 dp (linhas muito largas cansam a leitura). */
    LinearLayout column() {
        ScrollView scroll = new ScrollView(this);
        scroll.setId(R.id.tela);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(color(R.color.atlas_grouped)); // o mesmo fundo das páginas (--hig-grouped em hig.css)
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(dp(16), dp(20), dp(16), dp(32));
        LinearLayout frame = new LinearLayout(this);
        frame.setGravity(Gravity.CENTER_HORIZONTAL);
        frame.addView(column, new LinearLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels, dp(560)), ViewGroup.LayoutParams.WRAP_CONTENT));
        scroll.addView(frame);
        setContentView(scroll);
        return column;
    }

    /** Linha com o valor atual à direita, antes da seta: "Aparência    Automático ›". */
    LinearLayout valueRow(String label, String value, View.OnClickListener listener) {
        LinearLayout line = new LinearLayout(this);
        line.setGravity(Gravity.CENTER_VERTICAL);
        line.setMinimumHeight(dp(50));
        line.setPadding(dp(16), dp(12), dp(16), dp(12));
        line.addView(text(label, 17, R.color.atlas_label, false), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView current = text(value, 17, R.color.atlas_label_3, false);
        current.setCompoundDrawablePadding(dp(10));
        current.setCompoundDrawablesRelativeWithIntrinsicBounds(null, null, new ChevronDrawable(color(R.color.atlas_placeholder), dp(8), dp(14), dp(2)), null);
        line.addView(current);
        line.setBackground(pressable());
        line.setClickable(true);
        line.setFocusable(true);
        if (listener != null) line.setOnClickListener(clicked -> { tapFeedback(clicked); listener.onClick(clicked); });
        return line;
    }

    /** Opção de uma lista de escolha única, com ✓ na atual. */
    TextView option(String label, boolean chosen, View.OnClickListener listener) {
        TextView view = row(label, false, false, listener);
        view.setSelected(chosen);
        if (chosen) view.setCompoundDrawablesRelativeWithIntrinsicBounds(null, null, new CheckDrawable(color(R.color.atlas_tint), dp(18), Math.max(2, dp(2.4f))), null);
        return view;
    }

    /** Linha com chave liga/desliga; toda a linha responde ao toque. */
    Switch toggle(String label, boolean on, CompoundButton.OnCheckedChangeListener listener) {
        Switch view = new Switch(this);
        view.setText(label);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        view.setTextColor(color(R.color.atlas_label));
        view.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        view.setLetterSpacing(-0.01f);
        view.setMinHeight(dp(50));
        view.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        view.setPadding(dp(16), dp(9), dp(16), dp(9));
        GradientDrawable knob = new GradientDrawable();
        knob.setShape(GradientDrawable.OVAL);
        knob.setColor(Color.WHITE);
        // a borda transparente deixa o botão menor que o trilho (o Switch desconta a margem de um InsetDrawable)
        knob.setSize(dp(31), dp(31));
        knob.setStroke(dp(4), Color.TRANSPARENT);
        // ligada mostra um ✓ no botão: o estado não depende só da cor
        CheckDrawable check = new CheckDrawable(palette == null ? 0xFF1E7B34 : 0xFF1B2733, dp(12), Math.max(2, dp(2.4f)));
        LayerDrawable marked = new LayerDrawable(new Drawable[] {knob, check});
        marked.setLayerSize(1, dp(12), dp(12));
        marked.setLayerGravity(1, Gravity.CENTER);
        StateListDrawable thumb = new StateListDrawable();
        thumb.addState(new int[] {android.R.attr.state_checked}, marked);
        thumb.addState(new int[] {}, knob);
        view.setThumbDrawable(thumb);
        StateListDrawable track = new StateListDrawable();
        track.addState(new int[] {android.R.attr.state_checked}, rounded(color(R.color.atlas_green), 16));
        track.addState(new int[] {}, rounded(color(R.color.atlas_separator), 16));
        view.setTrackDrawable(track);
        view.setShowText(false);
        view.setBackground(pressable());
        view.setChecked(on);
        if (listener != null) view.setOnCheckedChangeListener((button, checked) -> { tapFeedback(button); listener.onCheckedChanged(button, checked); });
        return view;
    }

    /** Cabeçalho das telas novas: "‹ Voltar" + título grande, igual aos Ajustes. */
    void backTitle(LinearLayout column, String title) {
        TextView back = text(tr("‹ Voltar"), 17, R.color.atlas_tint, false);
        back.setContentDescription(tr("Voltar"));
        back.setGravity(Gravity.CENTER_VERTICAL);
        back.setMinHeight(dp(44));
        back.setPadding(dp(4), 0, dp(16), 0);
        back.setClickable(true);
        back.setFocusable(true);
        back.setOnClickListener(view -> finish());
        column.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView heading = title(title);
        heading.setPadding(dp(4), 0, dp(4), 0);
        column.addView(heading);
    }

    /** Linha de informação: título e, embaixo, a explicação (Sobre, Privacidade, Permissões). */
    LinearLayout infoRow(String title, String detail) {
        LinearLayout line = new LinearLayout(this);
        line.setOrientation(LinearLayout.VERTICAL);
        line.setPadding(dp(16), dp(12), dp(16), dp(12));
        line.addView(text(title, 17, R.color.atlas_label, false));
        if (detail != null && !detail.isEmpty()) {
            TextView below = text(detail, 15, R.color.atlas_label_2, false);
            below.setPadding(0, dp(4), 0, 0);
            below.setLineSpacing(0, 1.15f);
            line.addView(below);
        }
        return line;
    }

    void message(String title, String text) {
        new AlertDialog.Builder(this).setTitle(title).setMessage(text).setPositiveButton("OK", null).show();
    }
}
