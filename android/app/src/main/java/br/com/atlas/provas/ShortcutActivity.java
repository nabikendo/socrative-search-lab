package br.com.atlas.provas;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Porta dos atalhos do ícone (res/xml/shortcuts.xml), no mesmo padrão da EntryActivity: abre o destino na
 * tarefa do app e some. Atalho não pula PIN nem biometria e nunca abre o painel direto: os destinos são
 * Conectar, Ajustes (com a biometria dela, se ligada) e Buscar.
 */
public class ShortcutActivity extends Activity {
    static final String ACTION_CONNECT = "br.com.atlas.provas.ATALHO_CONECTAR";
    static final String ACTION_SETTINGS = "br.com.atlas.provas.ATALHO_AJUSTES";
    static final String ACTION_SEARCH = "br.com.atlas.provas.ATALHO_BUSCAR";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String action = getIntent() == null ? null : getIntent().getAction();
        Class<?> target = ACTION_SETTINGS.equals(action) ? SettingsActivity.class
            : ACTION_SEARCH.equals(action) ? SearchActivity.class
            : ConnectActivity.class;
        startActivity(new Intent(this, target)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
        finish();
    }
}
