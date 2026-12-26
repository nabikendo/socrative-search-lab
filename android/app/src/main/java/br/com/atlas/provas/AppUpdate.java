package br.com.atlas.provas;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.Set;

/**
 * Atualiza o Atlas dentro do próprio Atlas: procura a versão nova, baixa com andamento na tela, confere o arquivo e
 * chama o instalador do Android, que sempre pede a confirmação da pessoa. Nada passa pelo navegador.
 *
 * O arquivo só é aceito se veio inteiro (tamanho e SHA-256 da página de versões), é deste app, é mais novo e tem a
 * mesma assinatura. O Android confere a assinatura de novo ao instalar.
 */
final class AppUpdate {
    enum Phase { IDLE, CHECKING, DOWNLOADING, READY, FAILED }

    private static final String TAG = "AtlasUpdate";
    private static final String KEY_VERSION = "update_version";
    private static final String KEY_BYTES = "update_bytes";
    private static final String KEY_SHA = "update_sha256";
    private static final String KEY_SUCCESS = "update_success";
    private static final String KEY_TRY = "update_try";
    /** A pessoa foi à tela de permissão do Android: ao voltar, a instalação continua. Fica guardado, porque o Android fecha o app ao dar essa permissão. */
    private static final String KEY_ASKED = "update_asked";
    private static final long ASKED_MS = 10 * 60_000L;
    private static final long MAX_BYTES = 300_000_000L;
    /** Trocados só pelo teste automático, no app de teste. */
    static volatile String api = UpdateCheck.API;
    static volatile String testFile;

    private static volatile Phase phase = Phase.IDLE;
    private static volatile int percent;
    private static volatile String message = "";
    private static volatile boolean canceled;
    private static volatile Runnable watcher;
    private static final Handler main = new Handler(Looper.getMainLooper());

    private AppUpdate() { }

    static Phase phase() { return phase; }
    static int percent() { return percent; }
    /** Resposta para mostrar: o motivo de uma falha ou o resultado de uma busca. */
    static String message() { return message; }

    /** A tela à vista que quer saber das mudanças. */
    static void watch(Runnable listener) { watcher = listener; }
    static void unwatch(Runnable listener) { if (watcher == listener) watcher = null; }

    private static void set(Phase next, String text) {
        phase = next;
        message = text;
        changed();
    }

    private static void changed() {
        main.post(() -> { Runnable listener = watcher; if (listener != null) listener.run(); });
    }

    private static SharedPreferences prefs(Context context) { return context.getSharedPreferences(HigActivity.PREFS, Context.MODE_PRIVATE); }

    static String installed(Context context) {
        try {
            String name = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
            return name == null ? "" : name;
        } catch (PackageManager.NameNotFoundException error) {
            return "";
        }
    }

    /** A última versão encontrada, se for mais nova que a instalada. Fica guardada: o aviso aparece também sem Internet. */
    static UpdateCheck.Release pending(Context context) {
        SharedPreferences prefs = prefs(context);
        String version = prefs.getString(KEY_VERSION, "");
        if (!UpdateCheck.newer(version, installed(context))) return null;
        return new UpdateCheck.Release(version, UpdateCheck.address(version), prefs.getLong(KEY_BYTES, 0), prefs.getString(KEY_SHA, ""));
    }

    private static File folder(Context context) { return new File(context.getFilesDir(), "atualizacao"); }

    /** O arquivo já conferido da versão nova, ou null. */
    static File ready(Context context) {
        UpdateCheck.Release update = pending(context);
        if (update == null) return null;
        File file = new File(folder(context), "Atlas-Android-" + update.version + ".apk");
        return file.isFile() ? file : null;
    }

    /** Ao abrir o app: apaga o que sobrou de uma atualização feita e retoma a que ficou pronta. */
    static void restore(Context context) {
        if (phase == Phase.DOWNLOADING) return;
        File ready = ready(context);
        File[] files = folder(context).listFiles();
        if (files != null) for (File file : files) {
            //noinspection ResultOfMethodCallIgnored
            if (!file.equals(ready)) file.delete();
        }
        if (ready != null && phase == Phase.IDLE) set(Phase.READY, "");
    }

    /** Sozinho, consulta no máximo uma vez por dia e não diz nada se falhar; pelo botão, sempre consulta e responde. */
    static void check(Context screen, boolean manual) {
        final Context context = screen.getApplicationContext();
        final SharedPreferences prefs = prefs(context);
        final long now = System.currentTimeMillis();
        if (phase == Phase.CHECKING || phase == Phase.DOWNLOADING) return;
        if (!manual && !UpdateCheck.due(now, prefs.getLong(KEY_SUCCESS, 0), prefs.getLong(KEY_TRY, 0))) return;
        prefs.edit().putLong(KEY_TRY, now).apply();
        final Phase before = phase;
        if (manual) set(Phase.CHECKING, "");
        final String source = api;
        new Thread(() -> {
            boolean reached = false;
            try {
                UpdateCheck.Release found = UpdateCheck.fetch(source);
                // release ainda sem o APK: não avisa, e consulta de novo em uma hora
                if (found != null) {
                    prefs.edit().putLong(KEY_SUCCESS, now).putString(KEY_VERSION, found.version).putLong(KEY_BYTES, found.bytes).putString(KEY_SHA, found.sha256).apply();
                }
                reached = true;
            } catch (Exception ignored) {
                // sem Internet é o normal na sala de aula
            }
            if (!manual) {
                if (before == Phase.READY && ready(context) == null) set(Phase.IDLE, ""); else changed();
                return;
            }
            set(ready(context) != null ? Phase.READY : Phase.IDLE, !reached ? "Não foi possível buscar agora. Conecte o aparelho à Internet e tente de novo."
                : pending(context) == null ? "Você já tem a versão mais nova (" + installed(context) + ")." : "");
        }, "atlas-versao").start();
    }

    /** Instalar fecha o app: com alunos na prova, eles perderiam a conexão. */
    static boolean blocked() { return AtlasServer.busy(); }

    /** Baixa e, com o app à vista, já chama o instalador. */
    static void download(Context screen) {
        final Context context = screen.getApplicationContext();
        final UpdateCheck.Release update = pending(context);
        if (update == null || phase == Phase.DOWNLOADING || phase == Phase.CHECKING || blocked()) return;
        canceled = false;
        percent = 0;
        set(Phase.DOWNLOADING, "");
        new Thread(() -> {
            try {
                fetch(context, update);
                set(Phase.READY, "");
            } catch (Refused refused) {
                Log.w(TAG, refused);
                set(Phase.FAILED, refused.getMessage());
            } catch (Exception error) {
                Log.w(TAG, "baixar", error);
                if (canceled) set(Phase.IDLE, "");
                else set(Phase.FAILED, "O download parou. Confira a Internet e tente de novo.");
            }
        }, "atlas-baixar").start();
    }

    static void cancel() { canceled = true; }

    /** Falha com explicação para a pessoa. */
    static final class Refused extends IOException {
        Refused(String text) { super(text); }
    }

    private static void fetch(Context context, UpdateCheck.Release update) throws IOException {
        File folder = folder(context);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new Refused("Não consegui guardar o arquivo neste aparelho.");
        // o Android precisa de espaço para o arquivo e para a versão instalada
        if (folder.getUsableSpace() < Math.max(update.bytes, 50_000_000L) * 3) throw new Refused("Falta espaço no aparelho para atualizar. Libere cerca de " + Math.max(1, Math.round(update.bytes * 3 / 1_000_000.0)) + " MB e tente de novo.");
        File part = new File(folder, "baixando");
        String address = testFile != null && debuggable(context) ? testFile : update.url;
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("User-Agent", "Atlas-Android");
        try {
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            if (!"https".equals(connection.getURL().getProtocol()) && !debuggable(context)) throw new IOException("sem HTTPS");
            long total = update.bytes > 0 ? update.bytes : connection.getContentLengthLong();
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long done = 0;
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(part)) {
                byte[] buffer = new byte[64 * 1024];
                for (int read; (read = input.read(buffer)) > 0; ) {
                    if (canceled) throw new IOException("cancelado");
                    done += read;
                    if (done > MAX_BYTES) throw new IOException("arquivo grande demais");
                    output.write(buffer, 0, read);
                    digest.update(buffer, 0, read);
                    int now = total > 0 ? (int) Math.min(100, done * 100 / total) : 0;
                    if (now != percent) { percent = now; changed(); }
                }
                output.getFD().sync();
            }
            if (update.bytes > 0 && done != update.bytes) throw new IOException("veio incompleto: " + done + " de " + update.bytes);
            boolean checked = !update.sha256.isEmpty();
            if (checked && !update.sha256.equals(hex(digest.digest()))) throw new Refused("O arquivo chegou danificado. Tente de novo.");
            verify(context, part, update.version, checked);
            File target = new File(folder, "Atlas-Android-" + update.version + ".apk");
            if (!part.renameTo(target)) throw new Refused("Não consegui guardar o arquivo neste aparelho.");
        } catch (NoSuchAlgorithmException impossible) {
            throw new IOException(impossible);
        } finally {
            connection.disconnect();
            //noinspection ResultOfMethodCallIgnored
            part.delete();
        }
    }

    /** É o Atlas, é mais novo e foi assinado com a mesma chave? */
    private static void verify(Context context, File file, String version, boolean checked) throws Refused {
        PackageManager manager = context.getPackageManager();
        PackageInfo fresh = manager.getPackageArchiveInfo(file.getAbsolutePath(), 0);
        PackageInfo mine;
        try { mine = manager.getPackageInfo(context.getPackageName(), 0); }
        catch (PackageManager.NameNotFoundException impossible) { throw new Refused("Não consegui conferir a versão nova."); }
        if (fresh == null || !context.getPackageName().equals(fresh.packageName)) throw new Refused("O arquivo baixado não é o Atlas.");
        if (!version.equals(fresh.versionName) || code(fresh) <= code(mine)) throw new Refused("O arquivo baixado não é uma versão mais nova.");
        Set<String> theirs = signers(manager.getPackageArchiveInfo(file.getAbsolutePath(), signatureFlag()));
        Set<String> ours = new HashSet<>();
        try { ours = signers(manager.getPackageInfo(context.getPackageName(), signatureFlag())); } catch (PackageManager.NameNotFoundException impossible) { /* vazio: recusa abaixo */ }
        // alguns aparelhos não deixam ler a assinatura de um arquivo; aí valem o SHA-256 e a conferência do Android ao instalar
        if (theirs.isEmpty() ? !checked : !theirs.equals(ours)) throw new Refused("A assinatura da versão nova não confere com a deste Atlas.");
    }

    private static long code(PackageInfo info) { return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode; }

    private static int signatureFlag() { return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES; }

    private static Set<String> signers(PackageInfo info) {
        Set<String> found = new HashSet<>();
        if (info == null) return found;
        Signature[] signatures = Build.VERSION.SDK_INT >= 28 ? (info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners()) : info.signatures;
        if (signatures != null) for (Signature signature : signatures) found.add(signature.toCharsString());
        return found;
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte value : bytes) text.append(String.format("%02x", value));
        return text.toString();
    }

    private static boolean debuggable(Context context) { return (context.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0; }

    static boolean allowed(Context context) { return context.getPackageManager().canRequestPackageInstalls(); }

    /** Abre o instalador do Android. Na primeira vez, passa antes pela permissão de instalar, que é do Android. */
    static void install(Activity screen) {
        File ready = ready(screen);
        if (ready == null || blocked()) return;
        String version = pending(screen).version;
        try {
            if (!allowed(screen)) {
                prefs(screen).edit().putLong(KEY_ASKED, System.currentTimeMillis()).commit();
                screen.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + screen.getPackageName())));
                return;
            }
            // numa tarefa só dele: ao trocar a versão, o Android fecha a tela do Atlas, e o ícone voltaria para o instalador
            Intent open = new Intent(Intent.ACTION_INSTALL_PACKAGE).setDataAndType(UpdateFile.uri(version), UpdateFile.TYPE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            try { screen.startActivity(open); }
            catch (ActivityNotFoundException older) { screen.startActivity(open.setAction(Intent.ACTION_VIEW)); }
        } catch (ActivityNotFoundException error) {
            set(Phase.FAILED, "Este aparelho não deixou abrir o instalador do Android.");
        }
    }

    /** A tela voltou: se a permissão foi dada, segue de onde parou. */
    static void resumed(Activity screen) {
        long asked = prefs(screen).getLong(KEY_ASKED, 0);
        if (asked == 0) return;
        prefs(screen).edit().remove(KEY_ASKED).apply();
        if (allowed(screen) && Math.abs(System.currentTimeMillis() - asked) < ASKED_MS) install(screen);
        else changed();
    }

    /** Tudo o que a página precisa para mostrar a atualização; null quando não há nada a dizer. */
    static JSONObject json(Context context) throws JSONException {
        UpdateCheck.Release update = pending(context);
        return new JSONObject().put("installed", installed(context)).put("version", update == null ? "" : update.version)
            .put("megabytes", update == null || update.bytes <= 0 ? 0 : Math.max(1, Math.round(update.bytes / 1_000_000.0)))
            .put("phase", phase.name().toLowerCase(java.util.Locale.ROOT)).put("percent", percent).put("message", message).put("allowed", allowed(context));
    }
}
