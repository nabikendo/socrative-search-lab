package br.com.atlas.provas;

import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Ajustes do app para quem entra no Atlas de outro aparelho: aparência, taxa da tela, privacidade, idioma,
 * backup das configurações, diagnóstico, atualização e versão. Tudo o que é das provas e das turmas fica em
 * Ajustes, no painel. Alunos também usam esta tela: ela não mostra nenhum dado do professor.
 *
 * A biometria (opt-in) protege só esta tela, uma vez por abertura; nunca a prova nem o painel.
 */
public class SettingsActivity extends HigActivity {
    private static final int REQUEST_CREDENTIAL = 41;
    private static final int REQUEST_EXPORT = 51;
    private static final int REQUEST_IMPORT = 52;
    private static final String KEY_LAST_SEEN = "last_seen_version_code";
    /** Seção para rolar até ela ao abrir (busca no app). */
    static final String EXTRA_SECTION = "secao";
    /** Já autenticou nesta abertura (sobrevive ao recreate de trocar tema/idioma; some ao fechar a tela). */
    private static boolean unlocked;
    private Updater updater;
    private Runnable pendingAuth;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Appearance.flag(Appearance.read(this), Appearance.BIOMETRIC) && !unlocked) {
            lockScreen();
            getWindow().getDecorView().post(() -> authenticate(this::enter));
        } else {
            unlocked = true;
            build();
        }
    }

    private void enter() {
        unlocked = true;
        build();
    }

    private void lockScreen() {
        LinearLayout column = column();
        backTitle(column, tr("Ajustes"));
        column.addView(header(tr("Ajustes protegidos")));
        LinearLayout box = group();
        box.addView(infoRow(tr("Confirme que é você para abrir os Ajustes."), ""), fill());
        column.addView(box, fill());
        LinearLayout.LayoutParams top = fill();
        top.topMargin = dp(16);
        column.addView(prominent(tr("Autenticar"), view -> authenticate(this::enter)), top);
    }

    private void build() {
        final String look = Appearance.read(this);
        LinearLayout column = column();
        backTitle(column, tr("Ajustes"));

        // Buscar no app
        LinearLayout search = group();
        search.addView(row(tr("Buscar no app"), true, false,
            view -> startActivity(new Intent(this, SearchActivity.class))), fill());
        LinearLayout.LayoutParams searchTop = fill();
        searchTop.topMargin = dp(16);
        column.addView(search, searchTop);

        // Aparência
        column.addView(header(tr("Estilo")));
        String style = Appearance.text(look, Appearance.STYLE, Appearance.STYLES[0]);
        LinearLayout styles = group();
        styles.addView(option("Liquid Glass", "glass".equals(style), view -> choose(Appearance.STYLE, "glass")), fill());
        styles.addView(separator());
        styles.addView(option("Material 3", "material".equals(style), view -> choose(Appearance.STYLE, "material")), fill());
        column.addView(styles, fill());
        column.addView(footer(tr(Build.VERSION.SDK_INT >= 31 ? "Liquid Glass é o visual da Apple. Material 3 é o do Android, com as cores do seu papel de parede." : "Liquid Glass é o visual da Apple. Material 3 é o do Android.")));

        column.addView(header(tr("Ícone do app")));
        column.addView(icons(), fill());
        column.addView(footer(tr("O ícone da tela inicial muda quando você sai do app. Se o atalho sumir de lá, arraste o Atlas de novo da lista de apps.")));

        column.addView(header(tr("Tema")));
        String theme = Appearance.text(look, Appearance.THEME, "auto");
        LinearLayout themes = group();
        for (String value : Appearance.THEMES) {
            if (themes.getChildCount() > 0) themes.addView(separator());
            themes.addView(option(tr(themeName(value)), value.equals(theme), view -> choose(Appearance.THEME, value)), fill());
        }
        column.addView(themes, fill());
        column.addView(footer(tr("Automático acompanha o tema do aparelho. AMOLED é preto puro nas telas do app; no painel e na prova ele aparece como Escuro.")));

        column.addView(header(tr("Letra e contraste")));
        String font = Appearance.text(look, Appearance.FONT, "medium");
        String[] fontNames = {"Letra pequena", "Letra média", "Letra grande"};
        LinearLayout reading = group();
        for (int i = 0; i < Appearance.FONTS.length; i++) {
            String value = Appearance.FONTS[i];
            reading.addView(option(tr(fontNames[i]), value.equals(font), view -> choose(Appearance.FONT, value)), fill());
            reading.addView(separator());
        }
        reading.addView(toggle(tr("Alto contraste"), Appearance.flag(look, Appearance.CONTRAST), (view, on) -> remember(Appearance.CONTRAST, on)), fill());
        reading.addView(separator());
        reading.addView(toggle(tr("Modo compacto"), Appearance.flag(look, Appearance.COMPACT), (view, on) -> remember(Appearance.COMPACT, on)), fill());
        column.addView(reading, fill());
        column.addView(footer(tr("Vale neste aparelho, também na prova e no painel abertos por aqui. O alto contraste e o modo compacto aparecem só nessas páginas.")));

        // Taxa de atualização: só os modos reais deste aparelho
        column.addView(header(tr("Taxa de atualização")));
        String rate = Appearance.text(look, Appearance.REFRESH_RATE, "auto");
        LinearLayout rates = group();
        rates.addView(option(tr("Automática"), "auto".equals(rate), view -> choose(Appearance.REFRESH_RATE, "auto")), fill());
        for (int hertz : RefreshRate.rates(RefreshRate.modes(this))) {
            if (hertz < 50) continue; // modos muito baixos não são escolha útil aqui
            String value = String.valueOf(hertz);
            rates.addView(separator());
            rates.addView(option(hertz + " Hz", value.equals(rate), view -> choose(Appearance.REFRESH_RATE, value)), fill());
        }
        column.addView(rates, fill());
        column.addView(footer(tr("Só aparecem as taxas que este aparelho tem. Com o modo economia ligado, a tela fica em 60 Hz.")));

        column.addView(header(tr("Economia e movimento")));
        LinearLayout economy = group();
        economy.addView(toggle(tr("Modo economia"), Appearance.flag(look, Appearance.ECONOMY), (view, on) -> {
            remember(Appearance.ECONOMY, on);
            RefreshRate.apply(this);
        }), fill());
        economy.addView(separator());
        economy.addView(toggle(tr("Reduzir animações"), Appearance.flag(look, Appearance.REDUCE_MOTION),
            (view, on) -> remember(Appearance.REDUCE_MOTION, on)), fill());
        column.addView(economy, fill());
        column.addView(footer(tr("Economia força 60 Hz. Reduzir animações tira a animação de abertura do app.")));

        column.addView(header(tr("Privacidade e segurança")));
        LinearLayout privacy = group();
        privacy.addView(toggle(tr("Privacidade na tela"), Appearance.flag(look, Appearance.SCREEN_PRIVACY), (view, on) -> {
            remember(Appearance.SCREEN_PRIVACY, on);
            applyScreenPrivacy();
        }), fill());
        privacy.addView(separator());
        privacy.addView(toggle(tr("Biometria nos Ajustes"), Appearance.flag(look, Appearance.BIOMETRIC),
            (view, on) -> setBiometric(on)), fill());
        column.addView(privacy, fill());
        column.addView(footer(tr("Privacidade na tela bloqueia captura de tela e esconde o app nos recentes. A biometria protege só esta tela de Ajustes, nunca a prova nem o painel.")));

        column.addView(header(tr("Sons e vibração")));
        LinearLayout feedback = group();
        feedback.addView(toggle(tr("Sons"), Appearance.flag(look, Appearance.SOUNDS), (view, on) -> {
            remember(Appearance.SOUNDS, on);
            if (on) demoSound();
        }), fill());
        feedback.addView(separator());
        feedback.addView(toggle(tr("Vibração"), Appearance.flag(look, Appearance.VIBRATION), (view, on) -> {
            remember(Appearance.VIBRATION, on);
            if (on) vibrate(60);
        }), fill());
        column.addView(feedback, fill());
        column.addView(footer(tr("Ao ligar, o app mostra um toque curto de demonstração. Vale nas interações dos Ajustes.")));

        column.addView(header(tr("Idioma")));
        String language = Appearance.text(look, Appearance.LANGUAGE, "auto");
        String[][] languages = {{"auto", "Automático"}, {"pt", "Português"}, {"en", "English"}};
        LinearLayout languageBox = group();
        for (int i = 0; i < languages.length; i++) {
            String value = languages[i][0];
            if (i > 0) languageBox.addView(separator());
            languageBox.addView(option(tr(languages[i][1]), value.equals(language),
                view -> choose(Appearance.LANGUAGE, value)), fill());
        }
        column.addView(languageBox, fill());
        column.addView(footer(tr("Vale para as telas do app. O painel e a prova continuam em português.")));

        column.addView(header(tr("Configurações do app")));
        LinearLayout backup = group();
        backup.addView(row(tr("Exportar configurações"), true, false, view -> exportSettings()), fill());
        backup.addView(separator());
        backup.addView(row(tr("Importar configurações"), true, false, view -> importSettings()), fill());
        column.addView(backup, fill());
        column.addView(footer(tr("Só as escolhas do app (tema, taxa, idioma…). Nunca dados de aluno, PIN ou endereço da rede.")));

        column.addView(header(tr("Diagnóstico")));
        LinearLayout support = group();
        support.addView(row(tr("Compartilhar diagnóstico"), true, false, view -> shareText(diagnosticText())), fill());
        support.addView(separator());
        support.addView(row(tr("Enviar feedback"), true, false, view -> shareText(feedbackText())), fill());
        support.addView(separator());
        support.addView(row(tr("Enviar feedback por e-mail"), true, false, view -> emailFeedback()), fill());
        support.addView(separator());
        support.addView(row(tr("Abrir issues no GitHub"), true, false, view -> openUrl(AboutActivity.ISSUES)), fill());
        support.addView(separator());
        support.addView(row(tr("Compartilhar o app"), true, false, view -> shareText(
            "Atlas Provas — provas em rede local, sem Internet durante a aula.\n" + AboutActivity.RELEASES)), fill());
        column.addView(support, fill());
        column.addView(footer(tr("O diagnóstico traz versão, aparelho, taxa da tela, tema e permissões. Nunca PIN, endereço, aluno ou gabarito.")));

        // Atualização e versão
        column.addView(header(tr("Aplicativo")));
        LinearLayout app = group();
        LinearLayout updateBox = new LinearLayout(this);
        updateBox.setOrientation(LinearLayout.VERTICAL);
        TextView updateRow = row("", true, true, null);
        updateBox.addView(updateRow, fill());
        updateBox.addView(separator());
        app.addView(updateBox, fill());
        TextView checkRow = row(tr("Buscar atualização"), false, true, null);
        app.addView(checkRow, fill());
        app.addView(separator());
        app.addView(row(tr("Novidades das versões"), true, false, view -> openUrl(AboutActivity.RELEASES)), fill());
        app.addView(separator());
        app.addView(row(tr("Sobre e agradecimentos"), true, false,
            view -> startActivity(new Intent(this, AboutActivity.class))), fill());
        app.addView(separator());
        app.addView(row(tr("Privacidade"), true, false,
            view -> startActivity(new Intent(this, PrivacyActivity.class))), fill());
        app.addView(separator());
        app.addView(row(tr("Permissões"), true, false,
            view -> startActivity(new Intent(this, PermissionsActivity.class))), fill());
        app.addView(separator());
        app.addView(row(tr("Rever boas-vindas"), true, false,
            view -> startActivity(new Intent(this, WelcomeActivity.class))), fill());
        column.addView(app, fill());
        TextView checkInfo = footer("");
        checkInfo.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(checkInfo);
        updater = new Updater(this, updateBox, updateRow, checkRow, checkInfo);
        scrollToSection(column);
        whatsNew();
    }

    /** Vindo da busca: rola até o cabeçalho da seção (ou até a linha com esse nome). */
    private void scrollToSection(LinearLayout column) {
        String section = getIntent() == null ? null : getIntent().getStringExtra(EXTRA_SECTION);
        if (section == null) return;
        column.post(() -> {
            for (int i = 0; i < column.getChildCount(); i++) {
                View child = column.getChildAt(i);
                if (child instanceof TextView) {
                    String text = ((TextView) child).getText().toString();
                    if (text.equals(section) || text.equals(tr(section))) {
                        child.requestRectangleOnScreen(new android.graphics.Rect(0, 0, child.getWidth(), child.getHeight()), true);
                        return;
                    }
                }
            }
        });
    }

    /** Novidades uma vez ao atualizar; na primeira instalação só guarda a versão. */
    private void whatsNew() {
        long current = versionCode();
        long last = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(KEY_LAST_SEEN, 0);
        getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KEY_LAST_SEEN, current).apply();
        if (!VersionNews.shouldShow(last, current)) return;
        new AlertDialog.Builder(this)
            .setTitle(tr("Novidades das versões"))
            .setMessage("O Atlas foi atualizado para a versão " + versionName() + ".")
            .setNegativeButton("OK", null)
            .setPositiveButton(tr("Novidades das versões"), (dialog, which) -> openUrl(AboutActivity.RELEASES))
            .show();
    }

    // ---------- biometria (só esta tela, opt-in) ----------

    private void setBiometric(boolean on) {
        if (!on) {
            remember(Appearance.BIOMETRIC, false);
            return;
        }
        if (!biometricEnrolled()) {
            message(tr("Biometria nos Ajustes"),
                "Este aparelho não tem biometria cadastrada (ou o Android é antigo demais). Cadastre a digital ou o rosto nas configurações do Android e tente de novo. A opção continua desligada.");
            recreate();
            return;
        }
        // autentica antes de ligar: ninguém fica trancado fora dos próprios Ajustes
        authenticate(() -> remember(Appearance.BIOMETRIC, true));
    }

    private boolean biometricEnrolled() {
        if (Build.VERSION.SDK_INT >= 30) {
            BiometricManager manager = (BiometricManager) getSystemService(Context.BIOMETRIC_SERVICE);
            return manager != null && manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                == BiometricManager.BIOMETRIC_SUCCESS;
        }
        if (Build.VERSION.SDK_INT == 29) {
            BiometricManager manager = (BiometricManager) getSystemService(Context.BIOMETRIC_SERVICE);
            return manager != null && manager.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
        }
        if (Build.VERSION.SDK_INT == 28) {
            // Android 9 não tem BiometricManager: o prompt avisa se não houver biometria cadastrada
            KeyguardManager keyguard = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            return keyguard != null && keyguard.isDeviceSecure();
        }
        return false;
    }

    private void authenticate(Runnable success) {
        if (Build.VERSION.SDK_INT < 28) {
            message(tr("Biometria nos Ajustes"), "A biometria dos Ajustes precisa do Android 9 ou mais novo.");
            if (Appearance.flag(Appearance.read(this), Appearance.BIOMETRIC)) {
                // aparelho antigo com a opção ligada por backup: desliga para não trancar a tela
                remember(Appearance.BIOMETRIC, false);
                enter();
            }
            return;
        }
        pendingAuth = success;
        BiometricPrompt.Builder builder = new BiometricPrompt.Builder(this)
            .setTitle(tr("Ajustes protegidos"))
            .setSubtitle(tr("Confirme que é você para abrir os Ajustes."));
        if (Build.VERSION.SDK_INT >= 30) {
            builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        } else if (Build.VERSION.SDK_INT == 29) {
            builder.setDeviceCredentialAllowed(true);
        } else {
            // Android 9: o PIN/senha do aparelho entra pelo botão, na tela do próprio Android
            builder.setNegativeButton(tr("Usar PIN do aparelho"), getMainExecutor(), (dialog, which) -> {
                KeyguardManager keyguard = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                Intent confirm = keyguard == null ? null
                    : keyguard.createConfirmDeviceCredentialIntent(tr("Ajustes protegidos"), null);
                if (confirm != null) startActivityForResult(confirm, REQUEST_CREDENTIAL);
                else authFailed();
            });
        }
        builder.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                Runnable done = pendingAuth;
                pendingAuth = null;
                if (done != null) done.run();
            }

            @Override public void onAuthenticationError(int errorCode, CharSequence errorMessage) {
                if (errorCode == 13) return; // botão negativo (PIN do aparelho a caminho); o Android não expõe a constante
                if (errorCode == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS) {
                    message(tr("Biometria nos Ajustes"),
                        "Este aparelho não tem biometria cadastrada. Cadastre a digital ou o rosto nas configurações do Android e tente de novo. A opção continua desligada.");
                }
                authFailed();
            }
        });
    }

    private void authFailed() {
        boolean wasEnabling = pendingAuth != null && unlocked;
        pendingAuth = null;
        if (wasEnabling) recreate(); // a chave volta para desligada
    }

    // ---------- backup das configurações (SAF) ----------

    private void exportSettings() {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, "atlas-configuracoes.json");
        try {
            startActivityForResult(intent, REQUEST_EXPORT);
        } catch (ActivityNotFoundException error) {
            message(tr("Exportar configurações"), "Nenhum aplicativo de arquivos encontrado neste aparelho.");
        }
    }

    private void importSettings() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*");
        try {
            startActivityForResult(intent, REQUEST_IMPORT);
        } catch (ActivityNotFoundException error) {
            message(tr("Importar configurações"), "Nenhum aplicativo de arquivos encontrado neste aparelho.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_CREDENTIAL) {
            if (resultCode == RESULT_OK && pendingAuth != null) {
                Runnable done = pendingAuth;
                pendingAuth = null;
                done.run();
            } else {
                authFailed();
            }
            return;
        }
        if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (requestCode == REQUEST_EXPORT) {
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                out.write((Appearance.backupJson(Appearance.read(this)) + "\n").getBytes(StandardCharsets.UTF_8));
                message(tr("Exportar configurações"), "Configurações exportadas. O arquivo traz só as escolhas do app.");
            } catch (Exception error) {
                message(tr("Exportar configurações"), "Não foi possível salvar o arquivo.");
            }
        } else if (requestCode == REQUEST_IMPORT) {
            try {
                String text;
                try (InputStream in = getContentResolver().openInputStream(uri)) {
                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    byte[] chunk = new byte[4096];
                    int read;
                    while ((read = in.read(chunk)) > 0) {
                        buffer.write(chunk, 0, read);
                        if (buffer.size() > 65536) throw new IllegalStateException("arquivo grande demais");
                    }
                    text = new String(buffer.toByteArray(), StandardCharsets.UTF_8);
                }
                String clean = Appearance.importJson(text);
                if (clean == null) {
                    message(tr("Importar configurações"), "Esse arquivo não tem configurações do Atlas.");
                    return;
                }
                // biometria de outro aparelho não tranca este: sem biometria cadastrada aqui, ela não entra
                boolean droppedBiometric = false;
                if (Appearance.flag(clean, Appearance.BIOMETRIC) && !biometricEnrolled()) {
                    clean = new JSONObject(clean).put(Appearance.BIOMETRIC, false).toString();
                    droppedBiometric = true;
                }
                Appearance.replace(this, clean);
                android.widget.Toast.makeText(this, droppedBiometric
                    ? "Configurações importadas. A biometria não entrou: este aparelho não tem biometria cadastrada."
                    : "Configurações importadas.", android.widget.Toast.LENGTH_LONG).show();
                recreate();
            } catch (Exception error) {
                message(tr("Importar configurações"), "Não foi possível ler esse arquivo.");
            }
        }
    }

    // ---------- diagnóstico, feedback e compartilhar ----------

    private String diagnosticText() {
        StringBuilder permissions = new StringBuilder();
        for (String[] item : PermissionsActivity.PERMISSIONS) {
            if (permissions.length() > 0) permissions.append("; ");
            permissions.append(item[1]).append(": ")
                .append(checkSelfPermission(item[0]) == PackageManager.PERMISSION_GRANTED ? "sim" : "não");
        }
        String theme = Appearance.text(Appearance.read(this), Appearance.THEME, "auto");
        return Diagnostics.text(versionName(), versionCode(), Build.VERSION.RELEASE, Build.VERSION.SDK_INT,
            Build.MANUFACTURER + " " + Build.MODEL, RefreshRate.current(this), themeName(theme),
            AtlasServer.state() == AtlasServer.State.RUNNING, permissions.toString());
    }

    private String feedbackText() {
        return "Feedback do Atlas\n\nDescreva o problema ou a sugestão:\n\n\n"
            + diagnosticText() + "\nIssues: " + AboutActivity.ISSUES + "\n";
    }

    private void emailFeedback() {
        Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))
            .putExtra(Intent.EXTRA_SUBJECT, "Feedback do Atlas " + versionName())
            .putExtra(Intent.EXTRA_TEXT, feedbackText());
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException error) {
            message(tr("Enviar feedback por e-mail"), "Nenhum aplicativo de e-mail neste aparelho. Use Enviar feedback para compartilhar.");
        }
    }

    private void shareText(String text) {
        Intent intent = new Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, text);
        try {
            startActivity(Intent.createChooser(intent, tr("Compartilhar o app")));
        } catch (ActivityNotFoundException error) {
            message(tr("Compartilhar o app"), "Nenhum aplicativo para compartilhar neste aparelho.");
        }
    }

    /** Os ícones em duas linhas de três, com o escolhido marcado. */
    private LinearLayout icons() {
        LinearLayout box = group();
        box.setPadding(dp(8), dp(8), dp(8), dp(8));
        int chosen = AppIcon.chosen(this);
        LinearLayout line = null;
        for (int i = 0; i < AppIcon.NAMES.length; i++) {
            if (i % 3 == 0) {
                line = new LinearLayout(this);
                box.addView(line, fill());
            }
            String id = Appearance.ICONS[i];
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER_HORIZONTAL);
            cell.setPadding(dp(4), dp(12), dp(4), dp(10));
            ImageView image = new ImageView(this);
            image.setImageResource(AppIcon.drawable(i));
            cell.addView(image, new LinearLayout.LayoutParams(dp(56), dp(56)));
            TextView name = text(AppIcon.NAMES[i], 13, R.color.atlas_label, i == chosen);
            name.setPadding(0, dp(6), 0, 0);
            cell.addView(name, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            GradientDrawable mark = rounded(i == chosen ? color(R.color.atlas_fill) : Color.TRANSPARENT, 16);
            if (i == chosen) mark.setStroke(dp(2), color(R.color.atlas_tint));
            cell.setBackground(new RippleDrawable(ColorStateList.valueOf(color(R.color.atlas_fill)), mark, rounded(Color.WHITE, 16)));
            cell.setClickable(true);
            cell.setFocusable(true);
            cell.setSelected(i == chosen);
            cell.setContentDescription("Ícone " + AppIcon.NAMES[i]);
            cell.setOnClickListener(view -> choose(Appearance.ICON, id));
            line.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        }
        return box;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (updater != null) updater.resume();
    }

    @Override
    protected void onPause() {
        if (updater != null) updater.pause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (isFinishing()) unlocked = false;
        super.onDestroy();
    }
}
