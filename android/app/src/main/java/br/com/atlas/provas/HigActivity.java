package br.com.atlas.provas;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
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
    /** Telas do app à vista; zero quer dizer que a pessoa saiu dele. */
    private static int visible;
    private String shownAppearance;
    /** Cores do Material 3, ou null no estilo Liquid Glass. */
    private int[] palette;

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
        palette = Palette.material(this) ? Palette.of(this, Appearance.night(getResources().getConfiguration())) : null;
        getWindow().setStatusBarColor(color(R.color.atlas_wash_top));
        getWindow().setNavigationBarColor(color(R.color.atlas_wash_bottom));
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible++;
    }

    /** Ao sair do app por estas telas, troca o ícone da tela inicial, se outro foi escolhido. */
    @Override
    protected void onStop() {
        super.onStop();
        visible--;
        if (visible == 0 && !isChangingConfigurations()) AppIcon.apply(this);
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
        return "light".equals(theme) ? "Claro" : "dark".equals(theme) ? "Escuro" : "Automático";
    }

    /** Só no app de teste (debug) os testes automáticos podem mandar no app. */
    boolean debuggable() {
        return (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    /** Liga o Atlas neste celular; o aviso fixo mostra o endereço dos alunos e o botão Desligar. */
    void startServer() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 1);
        }
        AtlasServer.start(this);
    }

    void openPage(String url, boolean student) {
        Intent intent = new Intent(this, WebActivity.class);
        intent.putExtra(WebActivity.EXTRA_URL, url);
        intent.putExtra(WebActivity.EXTRA_STUDENT, student);
        startActivity(intent);
    }

    static final String LOCAL = "http://127.0.0.1:" + AtlasServer.PORT;

    int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    int color(int id) {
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

    /** Título grande da tela: negrito no padrão Apple, peso normal no Material 3. */
    TextView title(String value) {
        TextView view = text(value, material() ? 32 : 34, R.color.atlas_label, !material());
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
        view.setOnClickListener(listener);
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
        // o mesmo fundo suave das páginas (--hig-wash em hig.css); no Material 3 as três cores são a da superfície
        scroll.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] {color(R.color.atlas_wash_top), color(R.color.atlas_wash_middle), color(R.color.atlas_wash_bottom)}));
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
        line.setOnClickListener(listener);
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
        view.setThumbDrawable(knob);
        StateListDrawable track = new StateListDrawable();
        track.addState(new int[] {android.R.attr.state_checked}, rounded(color(R.color.atlas_green), 16));
        track.addState(new int[] {}, rounded(color(R.color.atlas_separator), 16));
        view.setTrackDrawable(track);
        view.setShowText(false);
        view.setBackground(pressable());
        view.setChecked(on);
        view.setOnCheckedChangeListener(listener);
        return view;
    }

    void message(String title, String text) {
        new AlertDialog.Builder(this).setTitle(title).setMessage(text).setPositiveButton("OK", null).show();
    }
}
