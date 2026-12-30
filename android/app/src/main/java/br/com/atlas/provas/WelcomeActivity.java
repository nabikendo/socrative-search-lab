package br.com.atlas.provas;

import android.content.Context;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Boas-vindas do app: três telas curtas, mostradas uma vez ao abrir "Conectar ao computador" pela primeira vez
 * e revistas pelos Ajustes. Tem Pular e nunca fica no caminho de entrar na prova.
 */
public class WelcomeActivity extends HigActivity {
    static final String KEY_SEEN = "welcome_seen";
    private static final String[][] PAGES = {
        {"Provas sem Internet", "O Atlas aplica provas na rede local da sala: o computador ou o celular do professor é o servidor, e os alunos entram pelo navegador."},
        {"Conectar ao computador", "Com o Atlas aberto no computador, toque em Procurar na rede ou digite o endereço mostrado no painel. O painel pede o PIN; a prova, como aluno, não."},
        {"Ajustes do aparelho", "Tema (inclusive AMOLED), taxa da tela, idioma e privacidade ficam nos Ajustes do app, na engrenagem. Nada disso bloqueia a prova."},
    };
    private int page;
    private LinearLayout column;

    static boolean seen(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SEEN, false);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // já conta como vista: fechar no meio não faz as boas-vindas voltarem sozinhas
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_SEEN, true).apply();
        column = column();
        show();
    }

    private void show() {
        column.removeAllViews();
        TextView skip = text(tr("Pular"), 17, R.color.atlas_tint, false);
        skip.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
        skip.setMinHeight(dp(44));
        skip.setPadding(dp(16), 0, dp(4), 0);
        skip.setClickable(true);
        skip.setFocusable(true);
        skip.setOnClickListener(view -> finish());
        column.addView(skip, fill());

        TextView heading = title(PAGES[page][0]);
        heading.setPadding(dp(4), dp(24), dp(4), 0);
        column.addView(heading);
        TextView body = text(PAGES[page][1], 17, R.color.atlas_label_2, false);
        body.setPadding(dp(4), dp(12), dp(4), 0);
        body.setLineSpacing(0, 1.2f);
        column.addView(body);

        StringBuilder dots = new StringBuilder();
        for (int i = 0; i < PAGES.length; i++) dots.append(i == page ? "● " : "○ ");
        TextView marks = text(dots.toString().trim(), 15, R.color.atlas_label_3, false);
        marks.setGravity(Gravity.CENTER);
        marks.setPadding(0, dp(32), 0, dp(16));
        marks.setContentDescription("Tela " + (page + 1) + " de " + PAGES.length);
        column.addView(marks, fill());

        boolean last = page == PAGES.length - 1;
        column.addView(prominent(tr(last ? "Começar" : "Continuar"), view -> {
            if (last) finish();
            else { page++; show(); }
        }), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }
}
