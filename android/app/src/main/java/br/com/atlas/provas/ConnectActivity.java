package br.com.atlas.provas;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.Locale;

/**
 * Entra no Atlas de outro aparelho da rede, quase sempre o computador do professor: abre o painel completo (com o PIN)
 * ou a prova, como aluno. Quem usa o Atlas do próprio celular não passa por aqui: o app já abre nele (AppActivity).
 */
public class ConnectActivity extends HigActivity {
    private EditText addressField;
    private TextView status;
    private TextView scanRow;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // boas-vindas uma única vez; vindo de atalho de prova, nunca aparecem no caminho do aluno
        boolean fromExamShortcut = getIntent() != null && getIntent().getBooleanExtra("atalho_prova", false);
        if (savedInstanceState == null && !fromExamShortcut && !WelcomeActivity.seen(this)) {
            startActivity(new Intent(this, WelcomeActivity.class));
        }
        LinearLayout column = column();

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = text(AtlasServer.supported(this) ? "‹ Início" : "Atlas", 17, R.color.atlas_tint, false);
        if (AtlasServer.supported(this)) {
            back.setContentDescription("Voltar para o Início");
            back.setGravity(Gravity.CENTER_VERTICAL);
            back.setMinHeight(dp(44));
            back.setClickable(true);
            back.setFocusable(true);
            back.setOnClickListener(view -> finish());
        }
        back.setPadding(dp(4), 0, dp(16), 0);
        bar.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bar.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        ImageView gear = new ImageView(this);
        gear.setImageResource(R.drawable.ic_ajustes);
        gear.setImageTintList(ColorStateList.valueOf(color(material() ? R.color.atlas_label_2 : R.color.atlas_tint)));
        gear.setScaleType(ImageView.ScaleType.CENTER);
        gear.setContentDescription("Ajustes");
        gear.setBackground(new RippleDrawable(ColorStateList.valueOf(color(R.color.atlas_fill)), rounded(material() ? 0 : color(R.color.atlas_cell), 22), rounded(0xFFFFFFFF, 22)));
        gear.setClickable(true);
        gear.setFocusable(true);
        gear.setOnClickListener(view -> startActivity(new Intent(this, SettingsActivity.class)));
        bar.addView(gear, new LinearLayout.LayoutParams(dp(44), dp(44)));
        column.addView(bar, fill());

        TextView title = title("Conectar ao computador");
        title.setPadding(dp(4), dp(8), dp(4), 0);
        column.addView(title);
        TextView lead = text("Acompanhe por aqui o Atlas que está aberto no computador. Os dois precisam estar no mesmo Wi‑Fi.", 17, R.color.atlas_label_2, false);
        lead.setPadding(dp(4), dp(8), dp(4), 0);
        lead.setLineSpacing(0, 1.1f);
        column.addView(lead);

        column.addView(header("Endereço do computador"));
        LinearLayout address = group();
        addressField = new EditText(this);
        addressField.setId(R.id.endereco);
        addressField.setHint("Ex.: 192.168.0.25");
        addressField.setSingleLine(true);
        addressField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        addressField.setImeOptions(EditorInfo.IME_ACTION_GO);
        addressField.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        addressField.setTextColor(color(R.color.atlas_label));
        addressField.setHintTextColor(color(R.color.atlas_placeholder));
        addressField.setBackground(null);
        addressField.setMinHeight(dp(50));
        addressField.setPadding(dp(16), dp(12), dp(16), dp(12));
        addressField.setText(getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_HOST, ""));
        addressField.setContentDescription("Endereço do computador do professor");
        addressField.setOnEditorActionListener((view, actionId, event) -> {
            if (actionId != EditorInfo.IME_ACTION_GO) return false;
            open("/professor", false);
            return true;
        });
        address.addView(addressField, fill());
        address.addView(separator());
        scanRow = row("Procurar na rede", false, true, view -> scan());
        address.addView(scanRow, fill());
        column.addView(address, fill());
        status = footer("O endereço aparece no painel do computador. O PIN fica no menu Atlas › Mostrar PIN.");
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(status);

        LinearLayout.LayoutParams main = fill();
        main.topMargin = dp(24);
        column.addView(prominent("Abrir o painel do professor", view -> open("/professor", false)), main);

        LinearLayout others = group();
        others.addView(row("Entrar na prova como aluno", true, false, view -> open("/prova", true)), fill());
        others.addView(separator());
        others.addView(row("Testar a conexão", true, false, view -> open("/teste", false)), fill());
        LinearLayout.LayoutParams below = fill();
        below.topMargin = dp(16);
        column.addView(others, below);
    }

    /** Aceita "192.168.0.25", "192.168.0.25:8080" ou "http://…/prova"; devolve só host[:porta] ou null. */
    static String normalize(String raw) {
        if (raw == null) return null;
        String value = raw.trim().toLowerCase(Locale.ROOT).replaceFirst("^https?://", "");
        int slash = value.indexOf('/');
        if (slash >= 0) value = value.substring(0, slash);
        return value.matches("[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?") ? value : null;
    }

    private void open(String path, boolean student) {
        String host = normalize(addressField.getText().toString());
        if (host == null) {
            status.setText("Digite o endereço mostrado na tela do professor, ou toque em Procurar na rede.");
            status.setTextColor(color(R.color.atlas_red));
            addressField.requestFocus();
            return;
        }
        status.setTextColor(color(R.color.atlas_label_3));
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_HOST, host).apply();
        openPage("http://" + host + path, student);
    }

    private void scan() {
        scanRow.setEnabled(false);
        scanRow.setText("Procurando o Atlas na rede…");
        status.setTextColor(color(R.color.atlas_label_3));
        new Thread(() -> {
            final List<String> found = NetworkScanner.find();
            runOnUiThread(() -> onFound(found));
        }).start();
    }

    private void onFound(final List<String> found) {
        scanRow.setEnabled(true);
        scanRow.setText("Procurar na rede");
        if (found.isEmpty()) {
            status.setText("Não encontrei o Atlas. Confira se este aparelho está no mesmo Wi‑Fi do professor e se o Atlas está aberto, ou digite o endereço.");
        } else if (found.size() == 1) {
            addressField.setText(found.get(0));
            status.setText("Atlas encontrado: " + found.get(0));
        } else {
            status.setText("Encontrei mais de um Atlas. Escolha o do seu professor.");
            new AlertDialog.Builder(this)
                .setTitle("Escolha o professor")
                .setItems(found.toArray(new String[0]), (dialog, which) -> {
                    addressField.setText(found.get(which));
                    status.setText("Atlas selecionado: " + found.get(which));
                })
                .show();
        }
    }
}
