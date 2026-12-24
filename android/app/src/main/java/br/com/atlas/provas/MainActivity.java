package br.com.atlas.provas;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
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
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;
import java.util.Locale;

/**
 * Tela inicial no padrão Apple: título grande, listas agrupadas e um botão principal.
 * Acha o computador do professor e abre a prova (aluno) ou o painel completo (professor), o mesmo do computador.
 */
public class MainActivity extends Activity {
    private static final String PREFS = "atlas";
    private static final String KEY_HOST = "host";
    private static final String KEY_UPDATE_VERSION = "update_version";
    private static final String KEY_UPDATE_URL = "update_url";
    private static final String KEY_UPDATE_BYTES = "update_bytes";
    private static final String KEY_UPDATE_SUCCESS = "update_success";
    private static final String KEY_UPDATE_TRY = "update_try";

    private EditText addressField;
    private TextView status;
    private TextView scanRow;
    private TextView serverRow;
    private TextView serverPanelRow;
    private View serverPanelLine;
    private TextView serverInfo;
    private AtlasServer.State shownState;
    private LinearLayout updateGroup;
    private TextView updateRow;
    private TextView checkRow;
    private TextView checkInfo;
    private boolean checking;
    private String updateApi = UpdateCheck.API;
    private final Handler poll = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            showServer();
            poll.postDelayed(this, 1000);
        }
    };

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private int color(int id) {
        return getResources().getColor(id, getTheme());
    }

    private GradientDrawable rounded(int fill, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(dp(radiusDp));
        return drawable;
    }

    /** Fundo que escurece ao tocar, como as linhas das listas do iPhone. */
    private RippleDrawable pressable() {
        return new RippleDrawable(ColorStateList.valueOf(color(R.color.atlas_fill)), null, new ColorDrawable(0xFFFFFFFF));
    }

    private TextView text(String value, float sizeSp, int colorId, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        view.setTextColor(color(colorId));
        view.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        view.setLetterSpacing(-0.01f);
        return view;
    }

    /** Cabeçalho de seção: letras pequenas em maiúsculas, acima do grupo. */
    private TextView header(String value) {
        TextView view = text(value.toUpperCase(new Locale("pt", "BR")), 13, R.color.atlas_label_3, false);
        view.setPadding(dp(16), dp(26), dp(16), dp(7));
        if (Build.VERSION.SDK_INT >= 28) view.setAccessibilityHeading(true);
        return view;
    }

    private TextView footer(String value) {
        TextView view = text(value, 13, R.color.atlas_label_3, false);
        view.setPadding(dp(16), dp(7), dp(16), 0);
        view.setLineSpacing(0, 1.15f);
        return view;
    }

    private LinearLayout group() {
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        group.setBackground(rounded(color(R.color.atlas_cell), 12));
        group.setClipToOutline(true);
        return group;
    }

    private View separator() {
        View line = new View(this);
        line.setBackground(new ColorDrawable(color(R.color.atlas_separator)));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(0.5f)));
        params.setMarginStart(dp(16));
        line.setLayoutParams(params);
        return line;
    }

    /** Linha de lista; com seta (›) quando abre outra tela, em azul quando é uma ação. */
    private TextView row(String label, boolean chevron, boolean action, View.OnClickListener listener) {
        TextView view = text(label, 17, action ? R.color.atlas_tint : R.color.atlas_label, false);
        view.setMinHeight(dp(50));
        view.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        view.setPadding(dp(16), dp(12), dp(16), dp(12));
        if (chevron) {
            view.setCompoundDrawablesRelativeWithIntrinsicBounds(null, null, new ChevronDrawable(color(R.color.atlas_placeholder), dp(8), dp(14), dp(2)), null);
        }
        view.setBackground(pressable());
        view.setClickable(true);
        view.setFocusable(true);
        view.setOnClickListener(listener);
        return view;
    }

    /** Botão principal: cápsula azul, texto branco em negrito. */
    private TextView prominent(String label, View.OnClickListener listener) {
        TextView button = text(label, 17, R.color.atlas_label, true);
        button.setTextColor(0xFFFFFFFF);
        button.setGravity(Gravity.CENTER);
        button.setMinHeight(dp(52));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), rounded(color(R.color.atlas_tint), 26), null));
        button.setClickable(true);
        button.setFocusable(true);
        button.setOnClickListener(listener);
        return button;
    }

    private static LinearLayout.LayoutParams fill() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(color(R.color.atlas_grouped));
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(dp(16), dp(20), dp(16), dp(32));
        // em tablet, a coluna não passa de 560 dp (linhas muito largas cansam a leitura)
        LinearLayout frame = new LinearLayout(this);
        frame.setGravity(Gravity.CENTER_HORIZONTAL);
        frame.addView(column, new LinearLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels, dp(560)), ViewGroup.LayoutParams.WRAP_CONTENT));
        scroll.addView(frame);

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
        brand.addView(title);
        column.addView(brand);
        TextView lead = text("Provas na rede da sala, sem Internet. Conecte este aparelho ao Wi‑Fi do professor.", 17, R.color.atlas_label_2, false);
        lead.setPadding(dp(4), dp(8), dp(4), 0);
        lead.setLineSpacing(0, 1.1f);
        column.addView(lead);

        // Versão nova: só aparece quando existe uma
        updateGroup = group();
        updateRow = row("", true, true, view -> offerUpdate());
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

        // Versão do aplicativo
        column.addView(header("Aplicativo"));
        LinearLayout about = group();
        checkRow = row("Buscar atualização", false, true, view -> checkUpdate(true));
        about.addView(checkRow, fill());
        column.addView(about, fill());
        checkInfo = footer("Versão instalada: " + installedVersion());
        checkInfo.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(checkInfo);

        setContentView(scroll);
        testHook(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        testHook(intent);
    }

    /** Só no app de teste (debug): o teste automático liga e desliga o Atlas sem tocar na tela. */
    private void testHook(Intent intent) {
        if (intent == null || (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
        if (intent.hasExtra("atlas_versoes")) updateApi = intent.getStringExtra("atlas_versoes");
        if (intent.getBooleanExtra("atlas_ligar", false)) AtlasServer.start(this);
        if (intent.getBooleanExtra("atlas_desligar", false)) AtlasServer.stop(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (serverRow != null) poll.post(refresh);
        showUpdate();
        checkUpdate(false);
    }

    @Override
    protected void onPause() {
        poll.removeCallbacks(refresh);
        super.onPause();
    }

    private String installedVersion() {
        try {
            String name = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            return name == null ? "" : name;
        } catch (PackageManager.NameNotFoundException error) {
            return "";
        }
    }

    /** A última versão encontrada, se for mais nova que a instalada. Fica guardada: o aviso aparece também sem Internet. */
    private UpdateCheck.Release pendingUpdate() {
        SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String version = prefs.getString(KEY_UPDATE_VERSION, "");
        String url = prefs.getString(KEY_UPDATE_URL, "");
        if (!url.startsWith(UpdateCheck.DOWNLOADS) || !UpdateCheck.newer(version, installedVersion())) return null;
        return new UpdateCheck.Release(version, url, prefs.getLong(KEY_UPDATE_BYTES, 0));
    }

    private void showUpdate() {
        UpdateCheck.Release update = pendingUpdate();
        updateGroup.setVisibility(update == null ? View.GONE : View.VISIBLE);
        if (update != null) updateRow.setText("Atlas " + update.version + " disponível: atualizar");
    }

    /** Sozinho, consulta no máximo uma vez por dia e não diz nada se falhar; pelo botão, sempre consulta e responde. */
    private void checkUpdate(boolean manual) {
        final SharedPreferences prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (checking || (!manual && !UpdateCheck.due(now, prefs.getLong(KEY_UPDATE_SUCCESS, 0), prefs.getLong(KEY_UPDATE_TRY, 0)))) return;
        checking = true;
        prefs.edit().putLong(KEY_UPDATE_TRY, now).apply();
        if (manual) { checkRow.setEnabled(false); checkRow.setText("Buscando…"); }
        final String api = updateApi;
        new Thread(() -> {
            boolean reached = false;
            try {
                UpdateCheck.Release found = UpdateCheck.fetch(api);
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
            runOnUiThread(() -> onChecked(manual, ok));
        }, "atlas-versao").start();
    }

    private void onChecked(boolean manual, boolean ok) {
        checking = false;
        checkRow.setEnabled(true);
        checkRow.setText("Buscar atualização");
        if (isFinishing() || isDestroyed()) return;
        showUpdate();
        if (!manual) return;
        if (!ok) checkInfo.setText("Não foi possível buscar agora. Conecte o aparelho à Internet e tente de novo.");
        else if (pendingUpdate() == null) checkInfo.setText("Nenhuma versão nova. Versão instalada: " + installedVersion());
        else offerUpdate();
    }

    private void offerUpdate() {
        final UpdateCheck.Release update = pendingUpdate();
        if (update == null) { showUpdate(); return; }
        AtlasServer.State current = AtlasServer.state();
        // instalar fecha o app: com o Atlas ligado aqui, os alunos perderiam a conexão no meio da prova
        if (current == AtlasServer.State.RUNNING || current == AtlasServer.State.STARTING) {
            new AlertDialog.Builder(this)
                .setTitle("Atlas " + update.version + " disponível")
                .setMessage("O Atlas está ligado neste celular, e atualizar derruba os alunos. Termine a prova, desligue o Atlas e toque em atualizar de novo.")
                .setPositiveButton("OK", null)
                .show();
            return;
        }
        String size = update.bytes > 0 ? " (" + Math.max(1, Math.round(update.bytes / 1_000_000.0)) + " MB)" : "";
        new AlertDialog.Builder(this)
            .setTitle("Atlas " + update.version + " disponível")
            .setMessage("O navegador vai baixar o arquivo" + size + ". Quando terminar, abra o arquivo e confirme a instalação.\n\nInstale por cima, sem apagar o app: as provas, turmas e respostas deste celular continuam aqui.")
            .setNegativeButton("Depois", null)
            .setPositiveButton("Baixar", (dialog, which) -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(update.url)).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException error) {
                    checkInfo.setText("Nenhum navegador encontrado para baixar a versão nova.");
                }
            })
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
        // o aviso fixo mostra o endereço dos alunos e o botão Desligar
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 1);
        }
        AtlasServer.start(this);
        showServer();
    }

    private void openLocal() {
        Intent intent = new Intent(this, WebActivity.class);
        intent.putExtra(WebActivity.EXTRA_URL, "http://127.0.0.1:" + AtlasServer.PORT + "/professor");
        intent.putExtra(WebActivity.EXTRA_STUDENT, false);
        startActivity(intent);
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
        Intent intent = new Intent(this, WebActivity.class);
        intent.putExtra(WebActivity.EXTRA_URL, "http://" + host + path);
        intent.putExtra(WebActivity.EXTRA_STUDENT, student);
        startActivity(intent);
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
