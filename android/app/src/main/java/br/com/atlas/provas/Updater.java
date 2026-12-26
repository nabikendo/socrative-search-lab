package br.com.atlas.provas;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Rect;
import android.view.View;
import android.widget.TextView;

/** A atualização (AppUpdate) nas linhas dos Ajustes do app. No Início e nas Configurações, quem mostra é a página. */
final class Updater {
    private final Activity activity;
    private final View updateBox;
    private final TextView updateRow;
    private final TextView checkRow;
    private final TextView checkInfo;
    private final Runnable show = this::show;
    private AppUpdate.Phase shown = AppUpdate.Phase.IDLE;

    /** updateBox aparece só quando existe versão nova; checkRow é o botão de buscar e checkInfo, a resposta. */
    Updater(Activity activity, View updateBox, TextView updateRow, TextView checkRow, TextView checkInfo) {
        this.activity = activity;
        this.updateBox = updateBox;
        this.updateRow = updateRow;
        this.checkRow = checkRow;
        this.checkInfo = checkInfo;
        updateRow.setOnClickListener(view -> act());
        checkRow.setOnClickListener(view -> AppUpdate.check(activity, true));
    }

    void resume() {
        AppUpdate.restore(activity);
        AppUpdate.watch(show);
        AppUpdate.resumed(activity);
        AppUpdate.check(activity, false);
        show();
    }

    void pause() { AppUpdate.unwatch(show); }

    private void show() {
        if (activity.isFinishing() || activity.isDestroyed()) return;
        AppUpdate.Phase phase = AppUpdate.phase();
        UpdateCheck.Release update = AppUpdate.pending(activity);
        updateBox.setVisibility(update == null ? View.GONE : View.VISIBLE);
        if (update != null) updateRow.setText(phase == AppUpdate.Phase.DOWNLOADING ? "Baixando o Atlas " + update.version + ": " + AppUpdate.percent() + "%"
            : phase == AppUpdate.Phase.READY ? "Instalar o Atlas " + update.version : "Atlas " + update.version + " disponível: atualizar");
        checkRow.setEnabled(phase != AppUpdate.Phase.CHECKING && phase != AppUpdate.Phase.DOWNLOADING);
        checkRow.setText(phase == AppUpdate.Phase.CHECKING ? "Buscando…" : "Buscar atualização");
        String answer = AppUpdate.message();
        String text = answer.isEmpty() ? "Versão instalada: " + AppUpdate.installed(activity) : answer;
        if (!text.contentEquals(checkInfo.getText())) {
            checkInfo.setText(text);
            // com o botão na beirada da tela, a resposta ficaria escondida logo abaixo: rola até ela
            if (!answer.isEmpty()) checkInfo.post(() -> checkInfo.requestRectangleOnScreen(new Rect(0, 0, checkInfo.getWidth(), checkInfo.getHeight())));
        }
        if (shown == AppUpdate.Phase.DOWNLOADING && phase == AppUpdate.Phase.READY) install();
        shown = phase;
    }

    private void act() {
        UpdateCheck.Release update = AppUpdate.pending(activity);
        if (update == null) { show(); return; }
        if (AppUpdate.blocked()) {
            say("Atlas " + update.version, "O Atlas está ligado para os alunos, e atualizar derruba a prova. Desligue no Início e tente de novo.");
            return;
        }
        if (AppUpdate.phase() == AppUpdate.Phase.DOWNLOADING) { AppUpdate.cancel(); return; }
        if (AppUpdate.phase() == AppUpdate.Phase.READY) install(); else AppUpdate.download(activity);
    }

    private void install() {
        if (AppUpdate.allowed(activity)) { AppUpdate.install(activity); return; }
        new AlertDialog.Builder(activity)
            .setTitle("Falta uma permissão")
            .setMessage("Na primeira vez, o Android pede para você deixar o Atlas instalar a própria atualização. Ligue a chave e volte.")
            .setNegativeButton("Depois", null)
            .setPositiveButton("Abrir a permissão", (dialog, which) -> AppUpdate.install(activity))
            .show();
    }

    private void say(String title, String text) {
        new AlertDialog.Builder(activity).setTitle(title).setMessage(text).setPositiveButton("OK", null).show();
    }
}
