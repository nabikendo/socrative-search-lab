package br.com.atlas.provas;

import android.os.Bundle;
import android.widget.LinearLayout;

/** Sobre o app: versão real, agradecimentos e licenças reais do que o Atlas usa (package.json). */
public class AboutActivity extends HigActivity {
    static final String GITHUB = "https://github.com/nabikendo/socrative-search-lab";
    static final String RELEASES = GITHUB + "/releases";
    static final String ISSUES = GITHUB + "/issues";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout column = column();
        backTitle(column, tr("Sobre"));

        column.addView(header("Atlas"));
        LinearLayout app = group();
        app.addView(infoRow(tr("Versão") + " " + versionName(), "Atlas Provas — provas em rede local, sem Internet durante a aula."), fill());
        app.addView(separator());
        app.addView(row(tr("Código e versões no GitHub"), true, false, view -> openUrl(GITHUB)), fill());
        app.addView(separator());
        app.addView(row(tr("Versões para baixar"), true, false, view -> openUrl(RELEASES)), fill());
        column.addView(app, fill());

        column.addView(header(tr("Agradecimentos")));
        LinearLayout thanks = group();
        thanks.addView(infoRow("Professores e alunos",
            "A quem usa o Atlas em sala de aula e conta o que funciona e o que atrapalha: é daí que vêm as melhorias."), fill());
        thanks.addView(separator());
        thanks.addView(infoRow("Projetos de código aberto",
            "O Atlas só existe porque muita gente publica o trabalho para os outros usarem. As licenças estão logo abaixo."), fill());
        column.addView(thanks, fill());

        column.addView(header(tr("Licenças")));
        LinearLayout licenses = group();
        String[][] items = {
            {"Atlas", "GPL-3.0-or-later"},
            {"Node.js", "MIT"},
            {"Electron", "MIT"},
            {"electron-builder", "MIT"},
            {"electron-updater", "MIT"},
            {"Vite", "MIT"},
            {"KaTeX", "MIT"},
            {"PDF.js (pdfjs-dist)", "Apache-2.0"},
            {"JSZip", "MIT"},
            {"Mammoth", "BSD-2-Clause"},
            {"sanitize-html", "MIT"},
            {"qrcode-generator", "MIT"},
            {"selfsigned", "MIT"},
            {"read-excel-file", "MIT"},
            {"ESLint", "MIT"},
            {"globals", "MIT"},
        };
        for (int i = 0; i < items.length; i++) {
            if (i > 0) licenses.addView(separator());
            licenses.addView(infoRow(items[i][0], items[i][1]), fill());
        }
        column.addView(licenses, fill());
        column.addView(footer("O aplicativo Android é Java nativo, sem bibliotecas externas."));
    }
}
