package br.com.atlas.provas;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Ajustes do app para quem entra no Atlas de outro aparelho: aparência, atualização e versão. Tudo o que é das provas
 * e das turmas fica em Configurações, no painel. Alunos também usam esta tela: ela não mostra nenhum dado do professor.
 */
public class SettingsActivity extends HigActivity {
    private static final String RELEASES = "https://github.com/nabikendo/socrative-search-lab/releases";
    private Updater updater;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final String look = Appearance.read(this);
        LinearLayout column = column();

        TextView back = text("‹ Voltar", 17, R.color.atlas_tint, false);
        back.setContentDescription("Voltar");
        back.setGravity(Gravity.CENTER_VERTICAL);
        back.setMinHeight(dp(44));
        back.setPadding(dp(4), 0, dp(16), 0);
        back.setClickable(true);
        back.setFocusable(true);
        back.setOnClickListener(view -> finish());
        column.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView title = title("Ajustes");
        title.setPadding(dp(4), 0, dp(4), 0);
        column.addView(title);

        // Aparência
        column.addView(header("Estilo"));
        String style = Appearance.text(look, Appearance.STYLE, Appearance.STYLES[0]);
        LinearLayout styles = group();
        styles.addView(option("Liquid Glass", "glass".equals(style), view -> choose(Appearance.STYLE, "glass")), fill());
        styles.addView(separator());
        styles.addView(option("Material 3", "material".equals(style), view -> choose(Appearance.STYLE, "material")), fill());
        column.addView(styles, fill());
        column.addView(footer(Build.VERSION.SDK_INT >= 31 ? "Liquid Glass é o visual da Apple. Material 3 é o do Android, com as cores do seu papel de parede." : "Liquid Glass é o visual da Apple. Material 3 é o do Android."));

        column.addView(header("Ícone do app"));
        column.addView(icons(), fill());
        column.addView(footer("O ícone da tela inicial muda quando você sai do app. Se o atalho sumir de lá, arraste o Atlas de novo da lista de apps."));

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
    }

    /** Os ícones em duas linhas de três, com o escolhido marcado. */
    private LinearLayout icons() {
        LinearLayout box = group();
        box.setPadding(dp(8), dp(8), dp(8), dp(8));
        int chosen = AppIcon.chosen(this);
        LinearLayout line = null;
        for (int i = 0; i < AppIcon.NAMES.length; i++) {
            if (i % 3 == 0) {
                line = new LinearLayout(this);
                box.addView(line, fill());
            }
            String id = Appearance.ICONS[i];
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            cell.setPadding(dp(4), dp(12), dp(4), dp(10));
            ImageView image = new ImageView(this);
            image.setImageResource(AppIcon.drawable(i));
            cell.addView(image, new LinearLayout.LayoutParams(dp(56), dp(56)));
            TextView name = text(AppIcon.NAMES[i], 13, R.color.atlas_label, i == chosen);
            name.setPadding(0, dp(6), 0, 0);
            cell.addView(name, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            GradientDrawable mark = rounded(i == chosen ? color(R.color.atlas_fill) : Color.TRANSPARENT, 16);
            if (i == chosen) mark.setStroke(dp(2), color(R.color.atlas_tint));
            cell.setBackground(new RippleDrawable(ColorStateList.valueOf(color(R.color.atlas_fill)), mark, rounded(Color.WHITE, 16)));
            cell.setClickable(true);
            cell.setFocusable(true);
            cell.setSelected(i == chosen);
            cell.setContentDescription("Ícone " + AppIcon.NAMES[i]);
            cell.setOnClickListener(view -> choose(Appearance.ICON, id));
            line.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        }
        return box;
    }

    @Override
    protected void onResume() {
        super.onResume();
        updater.resume();
    }

    @Override
    protected void onPause() {
        updater.pause();
        super.onPause();
    }

    private void openReleases() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(RELEASES)).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException error) {
            message("Novidades das versões", "Nenhum navegador encontrado para abrir a página.");
        }
    }
}
