package br.com.atlas.provas;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Rect;
import android.net.Uri;
import android.view.View;
import android.widget.TextView;

/** Atualização do app nas telas (a inicial e os Ajustes): avisa, busca na hora e oferece baixar. Não precisa do Atlas ligado. */
final class Updater {
    private static final String KEY_UPDATE_VERSION = "update_version";
    private static final String KEY_UPDATE_URL = "update_url";
    private static final String KEY_UPDATE_BYTES = "update_bytes";
    private static final String KEY_UPDATE_SUCCESS = "update_success";
    private static final String KEY_UPDATE_TRY = "update_try";
    /** Trocado só pelo teste automático, no app de teste. */
    static volatile String api = UpdateCheck.API;

    private final Activity activity;
    private final View updateBox;
    private final TextView updateRow;
    private final TextView checkRow;
    private final TextView checkInfo;
    private boolean checking;

    /** updateBox aparece só quando existe versão nova; checkRow é o botão de buscar e checkInfo, a resposta. */
    Updater(Activity activity, View updateBox, TextView updateRow, TextView checkRow, TextView checkInfo) {
        this.activity = activity;
        this.updateBox = updateBox;
        this.updateRow = updateRow;
        this.checkRow = checkRow;
        this.checkInfo = checkInfo;
        updateRow.setOnClickListener(view -> offerUpdate());
        checkRow.setOnClickListener(view -> checkUpdate(true));
        checkInfo.setText("Versão instalada: " + installedVersion());
    }

    void resume() {
        showUpdate();
        checkUpdate(false);
    }

    private String installedVersion() {
        try {
            String name = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
            return name == null ? "" : name;
        } catch (PackageManager.NameNotFoundException error) {
            return "";
        }
    }

    /** A última versão encontrada, se for mais nova que a instalada. Fica guardada: o aviso aparece também sem Internet. */
    private UpdateCheck.Release pendingUpdate() {
        SharedPreferences prefs = activity.getSharedPreferences(HigActivity.PREFS, Context.MODE_PRIVATE);
        String version = prefs.getString(KEY_UPDATE_VERSION, "");
        String url = prefs.getString(KEY_UPDATE_URL, "");
        if (!url.startsWith(UpdateCheck.DOWNLOADS) || !UpdateCheck.newer(version, installedVersion())) return null;
        return new UpdateCheck.Release(version, url, prefs.getLong(KEY_UPDATE_BYTES, 0));
    }

    private void showUpdate() {
        UpdateCheck.Release update = pendingUpdate();
        updateBox.setVisibility(update == null ? View.GONE : View.VISIBLE);
        if (update != null) updateRow.setText("Atlas " + update.version + " disponível: atualizar");
    }

    /** Sozinho, consulta no máximo uma vez por dia e não diz nada se falhar; pelo botão, sempre consulta e responde. */
    private void checkUpdate(boolean manual) {
        final SharedPreferences prefs = activity.getSharedPreferences(HigActivity.PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (checking || (!manual && !UpdateCheck.due(now, prefs.getLong(KEY_UPDATE_SUCCESS, 0), prefs.getLong(KEY_UPDATE_TRY, 0)))) return;
        checking = true;
        prefs.edit().putLong(KEY_UPDATE_TRY, now).apply();
        if (manual) { checkRow.setEnabled(false); checkRow.setText("Buscando…"); }
        final String source = api;
        new Thread(() -> {
            boolean reached = false;
            try {
                UpdateCheck.Release found = UpdateCheck.fetch(source);
                // release ainda sem o APK: não avisa, e consulta de novo em uma hora
                if (found != null) {
                    prefs.edit().putLong(KEY_UPDATE_SUCCESS, now).putString(KEY_UPDATE_VERSION, found.version)
                        .putString(KEY_UPDATE_URL, found.url).putLong(KEY_UPDATE_BYTES, found.bytes).apply();
                }
                reached = true;
            } catch (Exception ignored) {
                // sem Internet é o normal na sala de aula
            }
            final boolean ok = reached;
            activity.runOnUiThread(() -> onChecked(manual, ok));
        }, "atlas-versao").start();
    }

    private void onChecked(boolean manual, boolean ok) {
        checking = false;
        checkRow.setEnabled(true);
        checkRow.setText("Buscar atualização");
        if (activity.isFinishing() || activity.isDestroyed()) return;
        showUpdate();
        if (!manual) return;
        if (!ok) checkInfo.setText("Não foi possível buscar agora. Conecte o aparelho à Internet e tente de novo.");
        else if (pendingUpdate() == null) checkInfo.setText("Nenhuma versão nova. Versão instalada: " + installedVersion());
        else offerUpdate();
        // com o botão na beirada da tela, a resposta ficaria escondida logo abaixo: rola até ela
        checkInfo.post(() -> checkInfo.requestRectangleOnScreen(new Rect(0, 0, checkInfo.getWidth(), checkInfo.getHeight())));
    }

    private void offerUpdate() {
        final UpdateCheck.Release update = pendingUpdate();
        if (update == null) { showUpdate(); return; }
        AtlasServer.State current = AtlasServer.state();
        // instalar fecha o app: com o Atlas ligado aqui, os alunos perderiam a conexão no meio da prova
        if (current == AtlasServer.State.RUNNING || current == AtlasServer.State.STARTING) {
            new AlertDialog.Builder(activity)
                .setTitle("Atlas " + update.version + " disponível")
                .setMessage("O Atlas está ligado neste celular, e atualizar derruba os alunos. Termine a prova, desligue o Atlas e toque em atualizar de novo.")
                .setPositiveButton("OK", null)
                .show();
            return;
        }
        String size = update.bytes > 0 ? " (" + Math.max(1, Math.round(update.bytes / 1_000_000.0)) + " MB)" : "";
        new AlertDialog.Builder(activity)
            .setTitle("Atlas " + update.version + " disponível")
            .setMessage("O navegador vai baixar o arquivo" + size + ". Quando terminar, abra o arquivo e confirme a instalação.\n\nInstale por cima, sem apagar o app: as provas, turmas e respostas deste celular continuam aqui.")
            .setNegativeButton("Depois", null)
            .setPositiveButton("Baixar", (dialog, which) -> {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(update.url)).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException error) {
                    checkInfo.setText("Nenhum navegador encontrado para baixar a versão nova.");
                }
            })
            .show();
    }
}
