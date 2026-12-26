package br.com.atlas.provas;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Porta dos ícones da lista de apps: abre a tela inicial na tarefa dela e some, sem aparecer.
 * Ao desligar uma entrada, o Android fecha, segundos depois, a tarefa aberta por ela. Como a tarefa do Atlas
 * começa em AppActivity, trocar o ícone não fecha nada: quem volta encontra a tela em que estava.
 */
public class EntryActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent entry = getIntent();
        // sempre o mesmo pedido: com o Atlas já aberto, só traz para a frente
        Intent open = new Intent(this, AppActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | (entry.getFlags() & Intent.FLAG_ACTIVITY_CLEAR_TOP));
        if (entry.getExtras() != null) open.putExtras(entry.getExtras()); // comandos do teste automático (MainActivity.testHook)
        startActivity(open);
        finish();
    }
}
