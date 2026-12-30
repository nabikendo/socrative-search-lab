package br.com.atlas.provas;

import android.content.Intent;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;


/**
 * Busca nas telas e ajustes do app: digitar filtra a lista e tocar abre o destino de verdade.
 * Não busca prova, turma nem aluno — isso é do painel, com PIN.
 */
public class SearchActivity extends HigActivity {
    /** Título, palavras de busca e tela de destino. */
    private static final Object[][] ENTRIES = {
        {"Conectar ao computador", "conectar computador painel prova aluno rede endereco", ConnectActivity.class},
        {"Ajustes", "ajustes configuracoes preferencias", SettingsActivity.class},
        {"Tema", "tema claro escuro amoled automatico aparencia", SettingsActivity.class},
        {"Taxa de atualização", "taxa atualizacao fps hz 60 90 120 tela", SettingsActivity.class},
        {"Modo economia", "economia bateria hz", SettingsActivity.class},
        {"Reduzir animações", "animacao movimento reduzir", SettingsActivity.class},
        {"Privacidade na tela", "privacidade tela captura recentes seguro", SettingsActivity.class},
        {"Biometria nos Ajustes", "biometria digital rosto pin seguranca", SettingsActivity.class},
        {"Sons e vibração", "som vibracao toque", SettingsActivity.class},
        {"Idioma", "idioma portugues english lingua", SettingsActivity.class},
        {"Exportar configurações", "backup exportar configuracoes salvar", SettingsActivity.class},
        {"Importar configurações", "backup importar configuracoes restaurar", SettingsActivity.class},
        {"Diagnóstico", "diagnostico compartilhar problema", SettingsActivity.class},
        {"Feedback", "feedback sugestao problema erro", SettingsActivity.class},
        {"Compartilhar o app", "compartilhar enviar app link", SettingsActivity.class},
        {"Buscar atualização", "atualizacao versao nova atualizar", SettingsActivity.class},
        {"Sobre e agradecimentos", "sobre agradecimentos licenca versao creditos", AboutActivity.class},
        {"Privacidade", "privacidade dados nuvem", PrivacyActivity.class},
        {"Permissões", "permissoes acesso concedida", PermissionsActivity.class},
        {"Rever boas-vindas", "boas vindas ajuda comecar", WelcomeActivity.class},
    };

    private LinearLayout results;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout column = column();
        backTitle(column, tr("Buscar no app"));

        LinearLayout box = group();
        EditText field = new EditText(this);
        field.setHint(tr("Buscar"));
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_TEXT);
        field.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        field.setTextColor(color(R.color.atlas_label));
        field.setHintTextColor(color(R.color.atlas_placeholder));
        field.setBackground(null);
        field.setMinHeight(dp(50));
        field.setPadding(dp(16), dp(12), dp(16), dp(12));
        field.setContentDescription(tr("Buscar no app"));
        box.addView(field, fill());
        LinearLayout.LayoutParams top = fill();
        top.topMargin = dp(16);
        column.addView(box, top);

        results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams below = fill();
        below.topMargin = dp(16);
        column.addView(results, below);
        show("");

        field.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence text, int start, int before, int count) { show(text.toString()); }
            @Override public void afterTextChanged(Editable text) { }
        });
    }

    private void show(String query) {
        results.removeAllViews();
        String wanted = Texts.plain(query);
        LinearLayout box = group();
        int found = 0;
        for (Object[] entry : ENTRIES) {
            String title = (String) entry[0];
            if (!wanted.isEmpty() && !Texts.plain(title + " " + entry[1]).contains(wanted)) continue;
            if (found > 0) box.addView(separator());
            Class<?> target = (Class<?>) entry[2];
            box.addView(row(tr(title), true, false, view -> {
                Intent intent = new Intent(this, target);
                // nos Ajustes, já rola até a seção procurada
                if (target == SettingsActivity.class) intent.putExtra(SettingsActivity.EXTRA_SECTION, title);
                startActivity(intent);
            }), fill());
            found++;
        }
        if (found == 0) {
            TextView none = text("Nada encontrado no app com esse nome.", 17, R.color.atlas_label_2, false);
            none.setGravity(Gravity.CENTER_VERTICAL);
            none.setPadding(dp(16), dp(14), dp(16), dp(14));
            box.addView(none, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        results.addView(box, fill());
    }

}
