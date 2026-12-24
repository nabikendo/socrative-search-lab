package br.com.atlas.provas;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.RelativeSizeSpan;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Ajustes do app, com o Atlas ligado ou não. Aparência, atualização e versão ficam aqui; os ajustes guardados com as
 * provas e as turmas só existem com o Atlas ligado, então cada linha explica isso e leva até lá.
 * Alunos também usam o app: esta tela não mostra nenhum dado do professor. Quem confere o PIN é o painel.
 */
public class SettingsActivity extends HigActivity {
    private static final String RELEASES = "https://github.com/nabikendo/socrative-search-lab/releases";
    private static final String KEY_PENDING = "secao";
    // [seção do painel (src/professor/settings.js), título, descrição]
    private static final String[][] PANEL = {
        {"exams", "Provas", "Tempo padrão, embaralhar e gabarito"},
        {"ai", "Inteligência artificial", "Provedores, modelos e chaves"},
        {"security", "Segurança", "PIN, modo da rede e HTTPS"},
        {"about", "Rede", "Endereço dos alunos"},
        {"backup", "Backup e privacidade", "Cópias, restauração e histórico"},
        {"data", "Limpeza", "Apagar ou redefinir dados"},
        {"test", "Modo de teste", "Ensaiar com dados fictícios"},
        {"profiles", "Perfis", "Só no Atlas do computador"},
    };

    private Updater updater;
    private TextView panelInfo;
    /** Seção pedida enquanto o Atlas liga; abre assim que ele responder. */
    private String pending;
    private final Handler poll = new Handler(Looper.getMainLooper());
    private final Runnable watch = new Runnable() {
        @Override public void run() {
            showServer();
            poll.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState != null) pending = savedInstanceState.getString(KEY_PENDING);
        final String look = Appearance.read(this);
        LinearLayout column = column();

        TextView back = text("‹ Atlas", 17, R.color.atlas_tint, false);
        back.setContentDescription("Voltar para a tela inicial");
        back.setGravity(Gravity.CENTER_VERTICAL);
        back.setMinHeight(dp(44));
        back.setPadding(dp(4), 0, dp(16), 0);
        back.setClickable(true);
        back.setFocusable(true);
        back.setOnClickListener(view -> finish());
        column.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView title = text("Ajustes", 34, R.color.atlas_label, true);
        title.setPadding(dp(4), 0, dp(4), 0);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        column.addView(title);

        // Aparência
        column.addView(header("Tema"));
        String theme = Appearance.text(look, Appearance.THEME, "auto");
        LinearLayout themes = group();
        for (String value : Appearance.THEMES) {
            if (themes.getChildCount() > 0) themes.addView(separator());
            themes.addView(option(themeName(value), value.equals(theme), view -> choose(Appearance.THEME, value)), fill());
        }
        column.addView(themes, fill());
        column.addView(footer("Automático acompanha o tema do aparelho."));

        column.addView(header("Letra e contraste"));
        String font = Appearance.text(look, Appearance.FONT, "medium");
        String[] fontNames = {"Letra pequena", "Letra média", "Letra grande"};
        LinearLayout reading = group();
        for (int i = 0; i < Appearance.FONTS.length; i++) {
            String value = Appearance.FONTS[i];
            reading.addView(option(fontNames[i], value.equals(font), view -> choose(Appearance.FONT, value)), fill());
            reading.addView(separator());
        }
        reading.addView(toggle("Alto contraste", Appearance.flag(look, Appearance.CONTRAST), (view, on) -> remember(Appearance.CONTRAST, on)), fill());
        reading.addView(separator());
        reading.addView(toggle("Modo compacto", Appearance.flag(look, Appearance.COMPACT), (view, on) -> remember(Appearance.COMPACT, on)), fill());
        column.addView(reading, fill());
        column.addView(footer("Vale neste aparelho, também na prova e no painel abertos por aqui. O alto contraste e o modo compacto aparecem só nessas páginas."));

        // Atualização e versão
        column.addView(header("Aplicativo"));
        LinearLayout app = group();
        LinearLayout updateBox = new LinearLayout(this);
        updateBox.setOrientation(LinearLayout.VERTICAL);
        TextView updateRow = row("", true, true, null);
        updateBox.addView(updateRow, fill());
        updateBox.addView(separator());
        app.addView(updateBox, fill());
        TextView checkRow = row("Buscar atualização", false, true, null);
        app.addView(checkRow, fill());
        app.addView(separator());
        app.addView(row("Novidades das versões", true, false, view -> openReleases()), fill());
        column.addView(app, fill());
        TextView checkInfo = footer("");
        checkInfo.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(checkInfo);
        updater = new Updater(this, updateBox, updateRow, checkRow, checkInfo);

        // Ajustes do painel
        column.addView(header("Com o Atlas ligado"));
        LinearLayout panel = group();
        for (String[] section : PANEL) {
            if (panel.getChildCount() > 0) panel.addView(separator());
            TextView line = row("", true, false, view -> openSection(section[0], section[1]));
            SpannableString label = new SpannableString(section[1] + "\n" + section[2]);
            int start = section[1].length() + 1;
            label.setSpan(new RelativeSizeSpan(13f / 17f), start, label.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            label.setSpan(new ForegroundColorSpan(color(R.color.atlas_label_3)), start, label.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            line.setText(label);
            panel.addView(line, fill());
        }
        column.addView(panel, fill());
        panelInfo = footer("");
        panelInfo.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(panelInfo);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString(KEY_PENDING, pending);
    }

    @Override
    protected void onResume() {
        super.onResume();
        updater.resume();
        poll.post(watch);
    }

    @Override
    protected void onPause() {
        poll.removeCallbacks(watch);
        super.onPause();
    }

    /** Mostra o estado e abre a seção pedida quando o Atlas responde. */
    private void showServer() {
        AtlasServer.State current = AtlasServer.state();
        if (current == AtlasServer.State.RUNNING && pending != null) {
            String section = pending;
            pending = null;
            openPanel(LOCAL, section);
        }
        boolean failed = current == AtlasServer.State.FAILED;
        if (failed) pending = null;
        panelInfo.setTextColor(color(failed ? R.color.atlas_red : R.color.atlas_label_3));
        String info = failed ? AtlasServer.problem()
            : current == AtlasServer.State.STARTING ? "Ligando o Atlas… Na primeira vez leva alguns segundos."
            : current == AtlasServer.State.RUNNING ? "O Atlas está ligado neste celular. Estes ajustes abrem no painel do professor."
            : "Estes ajustes ficam guardados com as provas e as turmas. Por isso só abrem com o Atlas ligado, no painel do professor.";
        // só troca quando muda: o leitor de tela anuncia cada troca
        if (!info.contentEquals(panelInfo.getText())) panelInfo.setText(info);
    }

    private void openPanel(String base, String section) {
        openPage(base + "/professor#configuracoes/" + section, false);
    }

    private void openSection(String section, String name) {
        if ("profiles".equals(section)) {
            message(name, "Os perfis separam os dados de cada professor e só existem no Atlas do computador. Lá, abra Configurações › Perfis.");
            return;
        }
        AtlasServer.State current = AtlasServer.state();
        if (current == AtlasServer.State.RUNNING) { openPanel(LOCAL, section); return; }
        if (current == AtlasServer.State.STARTING) { pending = section; return; }
        boolean here = AtlasServer.supported(this);
        String host = MainActivity.normalize(getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_HOST, ""));
        AlertDialog.Builder dialog = new AlertDialog.Builder(this).setTitle(name).setNegativeButton("Cancelar", null);
        StringBuilder text = new StringBuilder("Estes ajustes ficam guardados com as provas e as turmas.");
        if (here) {
            text.append(" Ligue o Atlas neste celular para abrir os ajustes daqui.");
            dialog.setPositiveButton("Ligar o Atlas", (view, which) -> { pending = section; startServer(); });
        }
        if (host != null) {
            text.append(here ? "\n\nSe você usa o Atlas no computador, abra os ajustes de lá" : " Abra os ajustes do computador").append(" (").append(host).append("). O painel pede o PIN do professor.");
            dialog.setNeutralButton("Abrir no computador", (view, which) -> openPanel("http://" + host, section));
        } else {
            text.append(here ? "\n\nSe você usa o Atlas no computador, digite o endereço dele na tela inicial." : " Digite o endereço do computador do professor na tela inicial para abrir os ajustes de lá.");
        }
        dialog.setMessage(text).show();
    }

    private void openReleases() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(RELEASES)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException error) {
            message("Novidades das versões", "Nenhum navegador encontrado para abrir a página.");
        }
    }
}
