package br.com.atlas.provas;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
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

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Tela inicial no padrão Apple: título grande, listas agrupadas e um botão principal.
 * Acha o computador do professor e abre a prova (aluno) ou o painel completo (professor), o mesmo do computador.
 */
public class MainActivity extends HigActivity {
    private EditText addressField;
    private TextView status;
    private TextView scanRow;
    private TextView serverRow;
    private TextView serverPanelRow;
    private View serverPanelLine;
    private TextView serverInfo;
    private AtlasServer.State shownState;
    private Updater updater;
    private final Handler poll = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            showServer();
            poll.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout column = column();

        // marca do Atlas (o mesmo degradê do ícone) + título grande
        LinearLayout brand = new LinearLayout(this);
        brand.setOrientation(LinearLayout.HORIZONTAL);
        brand.setGravity(Gravity.CENTER_VERTICAL);
        brand.setPadding(dp(4), dp(24), dp(4), 0);
        TextView mark = text("◇", 22, R.color.atlas_label, true);
        mark.setTextColor(0xFFFFFFFF);
        mark.setGravity(Gravity.CENTER);
        GradientDrawable icon = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {color(R.color.ic_launcher_gradient_start), color(R.color.ic_launcher_gradient_end)});
        icon.setCornerRadius(dp(9));
        mark.setBackground(icon);
        mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        brand.addView(mark, new LinearLayout.LayoutParams(dp(40), dp(40)));
        TextView title = text("Atlas", 34, R.color.atlas_label, true);
        title.setPadding(dp(12), 0, 0, 0);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        brand.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        // engrenagem no alto: os ajustes ficam à vista sem rolar a tela
        ImageView gear = new ImageView(this);
        gear.setImageResource(R.drawable.ic_ajustes);
        gear.setScaleType(ImageView.ScaleType.CENTER);
        gear.setContentDescription("Ajustes");
        gear.setBackground(new RippleDrawable(ColorStateList.valueOf(color(R.color.atlas_fill)), rounded(color(R.color.atlas_cell), 22), null));
        gear.setClickable(true);
        gear.setFocusable(true);
        gear.setOnClickListener(view -> startActivity(new Intent(this, SettingsActivity.class)));
        brand.addView(gear, new LinearLayout.LayoutParams(dp(44), dp(44)));
        column.addView(brand);
        TextView lead = text("Provas na rede da sala, sem Internet. Conecte este aparelho ao Wi‑Fi do professor.", 17, R.color.atlas_label_2, false);
        lead.setPadding(dp(4), dp(8), dp(4), 0);
        lead.setLineSpacing(0, 1.1f);
        column.addView(lead);

        // Versão nova: só aparece quando existe uma
        LinearLayout updateGroup = group();
        TextView updateRow = row("", true, true, null);
        updateGroup.addView(updateRow, fill());
        LinearLayout.LayoutParams updateParams = fill();
        updateParams.topMargin = dp(20);
        updateGroup.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        updateGroup.setVisibility(View.GONE);
        column.addView(updateGroup, updateParams);

        // Este celular: roda o Atlas aqui mesmo, sem computador
        if (AtlasServer.supported(this)) {
            column.addView(header("Este celular"));
            LinearLayout phone = group();
            serverRow = row("Ligar o Atlas neste celular", false, true, view -> toggleServer());
            phone.addView(serverRow, fill());
            serverPanelLine = separator();
            phone.addView(serverPanelLine);
            serverPanelRow = row("Abrir o painel do professor", true, false, view -> openLocal());
            phone.addView(serverPanelRow, fill());
            column.addView(phone, fill());
            serverInfo = footer("");
            serverInfo.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            serverInfo.setTextIsSelectable(true);
            column.addView(serverInfo);
        }

        // Computador do professor
        column.addView(header("Computador do professor"));
        LinearLayout address = group();
        addressField = new EditText(this);
        addressField.setId(R.id.endereco);
        addressField.setHint("Endereço, ex.: 192.168.0.25");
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
            open("/prova", true);
            return true;
        });
        address.addView(addressField, fill());
        address.addView(separator());
        scanRow = row("Procurar na rede", false, true, view -> scan());
        address.addView(scanRow, fill());
        column.addView(address, fill());
        status = footer("O Atlas precisa estar aberto no computador do professor.");
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(status);

        // Aluno
        column.addView(header("Aluno"));
        column.addView(prominent("Entrar na prova", view -> open("/prova", true)), fill());

        // Professor
        column.addView(header("Professor"));
        LinearLayout teacher = group();
        teacher.addView(row("Painel do professor", true, false, view -> open("/professor", false)), fill());
        teacher.addView(separator());
        teacher.addView(row("Testar a conexão", true, false, view -> open("/teste", false)), fill());
        column.addView(teacher, fill());
        column.addView(footer("O painel é o mesmo do computador: turmas, provas, banco de questões, ENEM, resultados, planilhas e impressão. Ele pede o PIN, que aparece no menu Atlas do computador."));

        // Ajustes que não precisam do Atlas ligado; o resto fica em "Todos os ajustes"
        column.addView(header("Ajustes"));
        LinearLayout settings = group();
        settings.addView(valueRow("Aparência", themeName(Appearance.text(Appearance.read(this), Appearance.THEME, "auto")), view -> chooseTheme()), fill());
        settings.addView(separator());
        TextView checkRow = row("Buscar atualização", false, true, null);
        settings.addView(checkRow, fill());
        settings.addView(separator());
        settings.addView(row("Todos os ajustes", true, false, view -> startActivity(new Intent(this, SettingsActivity.class))), fill());
        column.addView(settings, fill());
        TextView checkInfo = footer("");
        checkInfo.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(checkInfo);

        updater = new Updater(this, updateGroup, updateRow, checkRow, checkInfo);
        // ao refazer a tela (tema novo, aparelho girado), não repete o comando do teste
        if (savedInstanceState == null) testHook(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        testHook(intent);
    }

    /** Só no app de teste (debug): o teste automático liga e desliga o Atlas sem tocar na tela. */
    private void testHook(Intent intent) {
        if (intent == null || !debuggable()) return;
        if (intent.hasExtra("atlas_versoes")) Updater.api = intent.getStringExtra("atlas_versoes");
        if (intent.getBooleanExtra("atlas_ligar", false)) AtlasServer.start(this);
        if (intent.getBooleanExtra("atlas_desligar", false)) AtlasServer.stop(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (serverRow != null) poll.post(refresh);
        updater.resume();
    }

    @Override
    protected void onPause() {
        poll.removeCallbacks(refresh);
        super.onPause();
    }

    private void chooseTheme() {
        int current = Arrays.asList(Appearance.THEMES).indexOf(Appearance.text(Appearance.read(this), Appearance.THEME, "auto"));
        String[] names = new String[Appearance.THEMES.length];
        for (int i = 0; i < names.length; i++) names[i] = themeName(Appearance.THEMES[i]);
        new AlertDialog.Builder(this)
            .setTitle("Aparência")
            .setSingleChoiceItems(names, current, (dialog, which) -> { dialog.dismiss(); choose(Appearance.THEME, Appearance.THEMES[which]); })
            .setNegativeButton("Cancelar", null)
            .show();
    }

    private void toggleServer() {
        AtlasServer.State current = AtlasServer.state();
        if (current == AtlasServer.State.RUNNING || current == AtlasServer.State.STARTING) {
            new AlertDialog.Builder(this)
                .setTitle("Desligar o Atlas neste celular?")
                .setMessage("Os alunos que estiverem fazendo prova perdem a conexão até você ligar de novo. As respostas já enviadas ficam salvas.")
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Desligar", (dialog, which) -> { AtlasServer.stop(this); showServer(); })
                .show();
            return;
        }
        startServer();
        showServer();
    }

    private void openLocal() {
        openPage(LOCAL + "/professor", false);
    }

    private void showServer() {
        if (serverRow == null) return;
        AtlasServer.State current = AtlasServer.state();
        boolean on = current == AtlasServer.State.RUNNING;
        serverPanelRow.setVisibility(on ? View.VISIBLE : View.GONE);
        serverPanelLine.setVisibility(on ? View.VISIBLE : View.GONE);
        serverInfo.setTextColor(color(current == AtlasServer.State.FAILED ? R.color.atlas_red : R.color.atlas_label_3));
        switch (current) {
            case STARTING:
                serverRow.setText("Ligando o Atlas…");
                serverInfo.setText("Na primeira vez leva alguns segundos.");
                break;
            case RUNNING: {
                serverRow.setText("Desligar o Atlas neste celular");
                serverRow.setTextColor(color(R.color.atlas_red));
                List<String> ips = AtlasServer.addresses();
                String pin = AtlasServer.pin(this);
                StringBuilder info = new StringBuilder();
                if (ips.isEmpty()) {
                    info.append("Conecte este celular ao Wi‑Fi da sala, ou ligue o roteador do celular, para os alunos entrarem.");
                } else {
                    info.append("Alunos: http://").append(ips.get(0)).append(":").append(AtlasServer.PORT).append("/prova");
                    info.append("\nO painel mostra o código da prova e o QR Code. O roteador do celular aceita poucos aparelhos; para a turma toda, use o Wi‑Fi da sala.");
                }
                if (!pin.isEmpty()) info.append("\nPIN do professor para outro aparelho: ").append(pin);
                serverInfo.setText(info);
                break;
            }
            case FAILED:
                serverRow.setText("Ligar o Atlas neste celular");
                serverRow.setTextColor(color(R.color.atlas_tint));
                serverInfo.setText(AtlasServer.problem());
                break;
            default:
                serverRow.setText("Ligar o Atlas neste celular");
                serverRow.setTextColor(color(R.color.atlas_tint));
                serverInfo.setText("Aplique a prova sem computador: este celular guarda as provas, as turmas e as respostas.");
        }
        if (current != shownState && current == AtlasServer.State.RUNNING && shownState == AtlasServer.State.STARTING) openLocal();
        shownState = current;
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
