package br.com.atlas.provas;

import android.os.Bundle;
import android.widget.LinearLayout;

/** Privacidade em texto simples: os dados ficam no aparelho e na rede local da sala, sem nuvem. */
public class PrivacyActivity extends HigActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout column = column();
        backTitle(column, tr("Privacidade"));

        LinearLayout box = group();
        String[][] items = {
            {"Os dados ficam neste aparelho",
             "Provas, turmas, respostas e resultados ficam guardados no aparelho do professor. O Atlas não manda nada para a nuvem."},
            {"A rede é a da sala",
             "Os alunos entram pelo Wi-Fi local. Sem Internet, a prova continua funcionando."},
            {"Sem contas e sem rastreamento",
             "O Atlas não pede conta, não mostra anúncios e não acompanha o uso do app."},
            {"O que sai do aparelho",
             "Só o que você compartilhar de propósito: diagnóstico e feedback trazem versão e aparelho, nunca PIN, endereço da rede, nome de aluno ou gabarito. O backup das configurações traz só as escolhas do app."},
            {"Atualização",
             "Com Internet, o app procura versão nova no GitHub. Nada das provas vai junto."},
        };
        for (int i = 0; i < items.length; i++) {
            if (i > 0) box.addView(separator());
            box.addView(infoRow(items[i][0], items[i][1]), fill());
        }
        column.addView(box, fill());
    }
}
