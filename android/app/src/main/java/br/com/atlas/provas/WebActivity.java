package br.com.atlas.provas;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Mostra a prova (aluno) ou o painel do professor dentro do aplicativo, só no endereço do professor. A tela inicial do
 * app (AppActivity) é esta mesma janela, com o Atlas que roda no celular.
 * O painel funciona como no computador: planilhas, PDFs e backup vão para Downloads/Atlas, "Imprimir" abre a
 * impressão do Android e os links oficiais (INEP) abrem no navegador.
 */
public class WebActivity extends Activity {
    static final String EXTRA_URL = "url";
    static final String EXTRA_STUDENT = "student";
    private static final int REQUEST_FILE = 1;
    private static final int REQUEST_STORAGE = 2;

    WebView web;
    private String startUrl;
    private String authority;
    private boolean student;
    private ValueCallback<Uri[]> chooser;
    private String pendingDownload;
    /** A página já leu a aparência do app; as de um Atlas mais antigo no computador não leem. */
    private volatile boolean pageAdopted;

    /** Abre no tema escolhido no app. A letra fica com a página, que aumenta a dela. */
    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(base);
        Configuration changes = Appearance.override(base, false);
        if (changes != null) applyOverrideConfiguration(changes);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // a tela não apaga durante a prova nem enquanto o professor acompanha a turma
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        RefreshRate.apply(this);
        // privacidade na tela (opt-in nos Ajustes): bloqueia captura/recents, nunca a entrada na prova
        if (Appearance.flag(Appearance.read(this), Appearance.SCREEN_PRIVACY)) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }

        startUrl = address();
        if (startUrl == null) { finish(); return; }
        authority = Uri.parse(startUrl).getAuthority();
        student = getIntent().getBooleanExtra(EXTRA_STUDENT, startUrl.contains("/prova"));

        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.atlas_grouped, getTheme())); // enquanto a página não pinta
        paintBars();
        setContentView(web);
        prepare(web);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // as respostas ficam guardadas no aparelho se o Wi‑Fi cair
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);
        // a página sabe que está no app; o tema chega pelo prefers-color-scheme e pela ponte (Bridge.appearance)
        settings.setUserAgentString(settings.getUserAgentString() + " AtlasAndroid");
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Bridge(), "AtlasApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (sameServer(uri)) return false;
                openOutside(uri);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) { pageAdopted = false; }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!pageAdopted && sameServer(Uri.parse(url))) view.evaluateJavascript(adoptScript(), null);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || onUnreachable()) return;
                view.loadDataWithBaseURL(null, offlinePage(), "text/html", "UTF-8", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                try {
                    startActivityForResult(params.createIntent(), REQUEST_FILE);
                } catch (Exception error) {
                    chooser = null;
                    return false;
                }
                return true;
            }
        });

        // links diretos de download (sem passar pelo painel): mesmo caminho dos botões do Atlas
        web.setDownloadListener((url, userAgent, contentDisposition, mimeType, length) -> {
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                Toast.makeText(this, "Use o botão de download do Atlas para salvar este arquivo.", Toast.LENGTH_LONG).show();
                return;
            }
            download(url);
        });

        if (loadsAtOnce()) web.loadUrl(startUrl);
    }

    @Override
    protected void onStart() {
        super.onStart();
        Screens.started();
    }

    @Override
    protected void onStop() {
        super.onStop();
        Screens.stopped(this);
    }

    /** O sistema trocou de claro para escuro com a tela aberta: a página acompanha, sem recarregar. */
    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        paintBars();
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('atlas:system-theme'))", null);
    }

    // O que muda na tela inicial (AppActivity), que é esta mesma janela com o Atlas do próprio celular.
    String address() { return getIntent().getStringExtra(EXTRA_URL); }
    boolean loadsAtOnce() { return true; }
    void prepare(WebView view) { }
    /** A página não abriu; devolve true se a tela já cuidou disso. */
    boolean onUnreachable() { return false; }
    /** Voltar, quando a página não tem nada para fechar. */
    void leave() {
        new AlertDialog.Builder(this)
            .setMessage(student ? "Sair da prova? As respostas já salvas continuam guardadas." : "Sair do Atlas do computador?")
            .setNegativeButton(student ? "Ficar" : "Cancelar", null)
            .setPositiveButton(student ? "Sair" : "Voltar", (dialog, which) -> finish())
            .show();
    }

    boolean darkMode() {
        return Appearance.night(getResources().getConfiguration());
    }

    /** O mesmo que src/lib/theme.js faz ao abrir, para o Atlas do computador de uma versão que ainda não conhece o app. */
    private String adoptScript() {
        return "(function(a){var k={theme:'atlas.theme',fontSize:'atlas.fontsize',highContrast:'atlas.highcontrast',compact:'atlas.compact',style:'atlas.style',icon:'atlas.icon'},r=document.documentElement;"
            + "for(var n in a)try{localStorage.setItem(k[n],String(a[n]))}catch(e){}"
            + "if(a.theme==='auto')r.removeAttribute('data-theme');else if(a.theme)r.setAttribute('data-theme',a.theme);"
            + "if(a.fontSize)r.setAttribute('data-font-size',a.fontSize);"
            + "if('highContrast' in a)r.toggleAttribute('data-high-contrast',a.highContrast);"
            + "if('compact' in a)r.toggleAttribute('data-compact',a.compact);"
            + "})(" + Appearance.webJson(Appearance.read(this)) + ")"; // AMOLED vira dark: o painel continua escuro, não preto
    }

    /** O tema mudou dentro da página: as barras do sistema acompanham na hora, sem recarregar a prova. */
    void paintBars() {
        if (isFinishing() || isDestroyed()) return;
        String theme = Appearance.text(Appearance.read(this), Appearance.THEME, "auto");
        boolean amoled = "amoled".equals(theme);
        boolean dark = "auto".equals(theme) ? Appearance.systemNight(this) : "dark".equals(theme) || amoled;
        Configuration config = new Configuration();
        config.uiMode = (getResources().getConfiguration().uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | (dark ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        config.fontScale = getResources().getConfiguration().fontScale;
        Context look = createConfigurationContext(config);
        int[] palette = Palette.material(this) ? Palette.of(this, dark) : null;
        // AMOLED: barras pretas puras em volta da página escura
        getWindow().setStatusBarColor(amoled ? 0xFF000000 : barColor(look, palette, R.color.atlas_grouped));
        getWindow().setNavigationBarColor(amoled ? 0xFF000000 : barColor(look, palette, palette == null ? R.color.atlas_grouped : R.color.atlas_bar));
        int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(dark ? decor.getSystemUiVisibility() & ~light : decor.getSystemUiVisibility() | light);
        if (web != null) web.setBackgroundColor(amoled ? 0xFF000000 : barColor(look, palette, R.color.atlas_grouped));
    }

    static int barColor(Context look, int[] palette, int id) {
        int system = look.getColor(id);
        return palette == null ? system : Palette.swap(palette, id, system);
    }

    /** Página sem conexão, no mesmo visual do Atlas (claro ou escuro). */
    private String offlinePage() {
        boolean dark = darkMode();
        String bg = dark ? "#08090D" : "#F2F4F7";
        String cell = dark ? "#1C1C1E" : "#FFF";
        String label = dark ? "#FFF" : "#000";
        String label2 = dark ? "#AEAEB2" : "#636366";
        String tint = dark ? "#0A84FF" : "#0068D6";
        String where = student ? "Confira se o celular está no Wi‑Fi da sala e se o Atlas está aberto no computador do professor."
            : "Confira se este aparelho está no mesmo Wi‑Fi do computador e se o Atlas está aberto nele.";
        return "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='color-scheme' content='light dark'></head>"
            + "<body style='margin:0;font-family:-apple-system,Roboto,sans-serif;background:" + bg + ";color:" + label + "'>"
            + "<div style='max-width:520px;margin:0 auto;padding:56px 16px'>"
            + "<h1 style='font-size:28px;margin:0 0 8px;letter-spacing:-0.02em'>Sem conexão com o Atlas</h1>"
            + "<p style='font-size:17px;line-height:1.4;color:" + label2 + ";margin:0 0 24px'>" + where + "</p>"
            + "<a href='" + startUrl + "' style='display:block;text-align:center;padding:15px;border-radius:999px;background:" + tint
            + ";color:#fff;font-size:17px;font-weight:600;text-decoration:none'>Tentar de novo</a>"
            + "<div style='height:12px'></div>"
            + "<div style='background:" + cell + ";border-radius:12px;padding:14px 16px;font-size:15px;color:" + label2 + "'>"
            + "Endereço: " + authority + "</div></div></body></html>";
    }

    private boolean sameServer(Uri uri) {
        String scheme = uri.getScheme();
        return ("http".equals(scheme) || "https".equals(scheme)) && authority != null && authority.equalsIgnoreCase(uri.getAuthority());
    }

    /** Links de fora do Atlas (como os PDFs oficiais do INEP) abrem no navegador; a prova do aluno não sai do app. */
    private void openOutside(Uri uri) {
        String scheme = uri.getScheme();
        if (student || !("https".equals(scheme) || "http".equals(scheme))) {
            Toast.makeText(this, "Só é possível abrir páginas do Atlas.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "Nenhum navegador encontrado para abrir o link.", Toast.LENGTH_LONG).show();
        }
    }

    /** Ponte com o painel: o JavaScript do Atlas chama AtlasApp.download(url) e AtlasApp.print(título). */
    private final class Bridge {
        @JavascriptInterface
        public boolean download(String url) {
            Uri uri = Uri.parse(url);
            if (!sameServer(uri) || uri.getPath() == null || !uri.getPath().startsWith("/api/")) return false;
            runOnUiThread(() -> WebActivity.this.download(url));
            return true;
        }

        /** O que foi escolhido neste aparelho, em JSON: {"theme":"dark"}. Só aparência, nada da prova ou do professor. */
        @JavascriptInterface
        public String appearance() {
            pageAdopted = true;
            // só a aparência da página (AMOLED vira dark); escolhas só do app não vão para o servidor
            return Appearance.webJson(Appearance.read(WebActivity.this));
        }

        /** Tema mudado na prova ou no painel: fica guardado também no app. */
        @JavascriptInterface
        public void setAppearance(String change) {
            Appearance.replace(WebActivity.this, Appearance.mergeFromWeb(Appearance.read(WebActivity.this), change));
            runOnUiThread(WebActivity.this::paintBars);
        }

        /** Cores do papel de parede para o estilo Material 3, em JSON; vazio antes do Android 12. */
        @JavascriptInterface
        public String palette() { return Palette.json(WebActivity.this); }

        /** O tema do sistema agora: o prefers-color-scheme fica com o de quando a tela abriu. */
        @JavascriptInterface
        public String systemTheme() { return Appearance.systemNight(WebActivity.this) ? "dark" : "light"; }

        @JavascriptInterface
        public void print(String title) {
            runOnUiThread(() -> printPage(title));
        }
    }

    private void printPage(String title) {
        if (web == null) return;
        String name = (title == null || title.trim().isEmpty()) ? "Atlas" : title.trim();
        PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
        manager.print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
    }

    private void download(String url) {
        if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            pendingDownload = url;
            requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQUEST_STORAGE);
            return;
        }
        Toast.makeText(this, "Baixando…", Toast.LENGTH_SHORT).show();
        final String cookie = CookieManager.getInstance().getCookie(url);
        final String agent = web.getSettings().getUserAgentString();
        new Thread(() -> {
            try {
                final Saved saved = fetchAndSave(url, cookie, agent);
                runOnUiThread(() -> showSaved(saved));
            } catch (Exception error) {
                runOnUiThread(() -> Toast.makeText(this, "Não foi possível baixar o arquivo. Confira a conexão com o computador.", Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private static final class Saved {
        final String name; final String mime; final Uri uri;
        Saved(String name, String mime, Uri uri) { this.name = name; this.mime = mime; this.uri = uri; }
    }

    /** Baixa com o login do painel e guarda em Downloads/Atlas (sem precisar de outro aplicativo). */
    private Saved fetchAndSave(String url, String cookie, String agent) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(60000);
        if (cookie != null) connection.setRequestProperty("Cookie", cookie);
        connection.setRequestProperty("User-Agent", agent);
        try {
            if (connection.getResponseCode() != 200) throw new IllegalStateException("HTTP " + connection.getResponseCode());
            String mime = connection.getContentType() == null ? "application/octet-stream" : connection.getContentType().split(";")[0].trim();
            String name = fileName(connection.getHeaderField("Content-Disposition"), url, mime);
            try (InputStream input = connection.getInputStream()) {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Atlas");
                    Uri target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (target == null) throw new IllegalStateException("sem destino");
                    try (OutputStream output = resolver.openOutputStream(target)) { copy(input, output); }
                    return new Saved(name, mime, target);
                }
                File folder = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Atlas");
                if (!folder.isDirectory() && !folder.mkdirs()) throw new IllegalStateException("sem pasta");
                File file = unique(folder, name);
                try (OutputStream output = new FileOutputStream(file)) { copy(input, output); }
                final Uri[] scanned = new Uri[1];
                final Object lock = new Object();
                MediaScannerConnection.scanFile(this, new String[] {file.getAbsolutePath()}, new String[] {mime}, (path, uri) -> {
                    synchronized (lock) { scanned[0] = uri; lock.notifyAll(); }
                });
                synchronized (lock) { if (scanned[0] == null) lock.wait(3000); }
                return new Saved(file.getName(), mime, scanned[0]);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String fileName(String disposition, String url, String mime) {
        if (disposition != null) {
            java.util.regex.Matcher utf8 = java.util.regex.Pattern.compile("filename\\*=UTF-8''([^;]+)", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(disposition);
            if (utf8.find()) {
                try { return safe(java.net.URLDecoder.decode(utf8.group(1), "UTF-8")); } catch (Exception ignored) { /* cai no nome simples */ }
            }
        }
        return safe(URLUtil.guessFileName(url, disposition, mime));
    }

    private static String safe(String name) {
        String clean = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        return clean.isEmpty() ? "arquivo" : clean;
    }

    private static File unique(File folder, String name) {
        File file = new File(folder, name);
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        for (int i = 2; file.exists(); i++) file = new File(folder, stem + " (" + i + ")" + ext);
        return file;
    }

    private static void copy(InputStream input, OutputStream output) throws java.io.IOException {
        byte[] buffer = new byte[16384];
        for (int read; (read = input.read(buffer)) > 0; ) output.write(buffer, 0, read);
    }

    private void showSaved(Saved saved) {
        if (isFinishing()) return;
        AlertDialog.Builder dialog = new AlertDialog.Builder(this)
            .setTitle("Arquivo salvo")
            .setMessage(saved.name + "\n\nEstá na pasta Downloads › Atlas.")
            .setPositiveButton("OK", null);
        if (saved.uri != null) {
            dialog.setNeutralButton("Abrir", (d, which) -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(saved.uri, saved.mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                } catch (ActivityNotFoundException error) {
                    Toast.makeText(this, "Nenhum aplicativo abre este tipo de arquivo. Ele está em Downloads › Atlas.", Toast.LENGTH_LONG).show();
                }
            });
        }
        dialog.show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_STORAGE || pendingDownload == null) return;
        String url = pendingDownload;
        pendingDownload = null;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) download(url);
        else Toast.makeText(this, "Sem permissão para salvar o arquivo.", Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_FILE && chooser != null) {
            chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
            chooser = null;
        }
    }

    /** Primeiro a página: fecha a janela aberta ou volta para o Início dela (src/professor/main.js). */
    @Override
    public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("!!(window.atlasBack && window.atlasBack())", handled -> {
            if (web == null || "true".equals(handled)) return;
            if (web.canGoBack()) web.goBack();
            else leave();
        });
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
