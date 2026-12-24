package br.com.atlas.provas;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Roda o Atlas dentro do celular, sem computador: o mesmo servidor do Windows (server.mjs) num Node.js
 * para Android que vem no app (libatlasnode.so). Fica em primeiro plano, com aviso fixo, enquanto o
 * professor aplica a prova; os alunos entram pelo endereço do Wi‑Fi ou do roteador do celular.
 */
public class AtlasServer extends Service {
    public static final int PORT = 8080;
    public static final String ACTION_STOP = "br.com.atlas.provas.PARAR";
    private static final String CHANNEL = "atlas-servidor";
    private static final String NODE = "libatlasnode.so";
    private static final String TAG = "AtlasServer";

    public enum State { STOPPED, STARTING, RUNNING, FAILED }

    private static volatile State state = State.STOPPED;
    private static volatile String problem = "";

    private Process process;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable addressWatch;

    public static State state() { return state; }
    public static String problem() { return problem; }

    /** O app tem o Node para este aparelho? (celulares ARM de 32 ou 64 bits). */
    public static boolean supported(Context context) {
        return new File(context.getApplicationInfo().nativeLibraryDir, NODE).isFile();
    }

    public static void start(Context context) {
        Intent intent = new Intent(context, AtlasServer.class);
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent);
        else context.startService(intent);
    }

    public static void stop(Context context) {
        context.startService(new Intent(context, AtlasServer.class).setAction(ACTION_STOP));
    }

    /** Pasta dos dados (provas, turmas, respostas). Fica só neste aparelho. */
    public static File dataDir(Context context) { return new File(context.getFilesDir(), "dados"); }

    /** PIN do professor (para entrar no painel por outro aparelho). */
    public static String pin(Context context) {
        try {
            return new String(Files.readAllBytes(new File(dataDir(context), "pin.txt").toPath()), StandardCharsets.UTF_8).trim();
        } catch (IOException error) {
            return "";
        }
    }

    /** Endereços IPv4 deste celular na rede local (Wi‑Fi ou roteador do celular), o da rede da sala primeiro. */
    public static List<String> addresses() {
        List<String> found = new ArrayList<>();
        try {
            for (NetworkInterface face : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!face.isUp() || face.isLoopback()) continue;
                String name = face.getName();
                if (name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("dummy") || name.startsWith("tun")) continue; // dados móveis e VPN
                for (InetAddress address : Collections.list(face.getInetAddresses())) {
                    if (address instanceof Inet4Address && address.isSiteLocalAddress()) found.add(address.getHostAddress());
                }
            }
        } catch (Exception ignored) {
            // sem permissão para ler a rede: fica sem endereço
        }
        Collections.sort(found, (a, b) -> Integer.compare(rank(a), rank(b)));
        return found;
    }

    private static int rank(String ip) {
        return ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            shutdown();
            stopSelf();
            return START_NOT_STICKY;
        }
        showNotification("Ligando o Atlas…");
        if (process == null && state != State.STARTING) {
            state = State.STARTING;
            problem = "";
            new Thread(this::launch, "atlas-servidor").start();
        }
        return START_STICKY;
    }

    private void launch() {
        try {
            Log.i(TAG, "ligando");
            if (!supported(this)) throw new IOException("Este aparelho não consegue rodar o Atlas sozinho.");
            Log.i(TAG, "preparando o servidor");
            File app = unpack();
            Log.i(TAG, "servidor em " + app);
            File data = dataDir(this);
            data.mkdirs();
            File ipsFile = new File(getFilesDir(), "enderecos.txt");
            writeAddresses(ipsFile);
            File exports = getExternalFilesDir("Copias");
            File log = new File(getFilesDir(), "atlas-servidor.log");

            ProcessBuilder builder = new ProcessBuilder(
                new File(getApplicationInfo().nativeLibraryDir, NODE).getAbsolutePath(),
                "--disable-warning=ExperimentalWarning",
                new File(app, "server.mjs").getCanonicalPath());
            builder.directory(app);
            builder.redirectErrorStream(true);
            builder.redirectOutput(log);
            builder.environment().put("LD_LIBRARY_PATH", getApplicationInfo().nativeLibraryDir);
            builder.environment().put("HOME", getFilesDir().getAbsolutePath());
            builder.environment().put("TMPDIR", getCacheDir().getAbsolutePath());
            builder.environment().put("PORT", String.valueOf(PORT));
            builder.environment().put("ATLAS_DATA_DIR", data.getAbsolutePath());
            builder.environment().put("ATLAS_LAN_IPS_FILE", ipsFile.getAbsolutePath());
            builder.environment().put("ATLAS_EXPORT_DIR", (exports != null ? exports : new File(getFilesDir(), "copias")).getAbsolutePath());
            builder.environment().put("ATLAS_ANDROID", "1");
            final Process started = builder.start();
            process = started;
            Log.i(TAG, "node iniciado");
            handler.post(() -> { if (process == started) { acquireLocks(); watchAddresses(ipsFile); } });

            // espera o servidor responder (até 60 s na primeira vez, que cria o banco)
            long until = System.currentTimeMillis() + 60_000;
            while (System.currentTimeMillis() < until) {
                if (process != started) return; // o professor desligou enquanto ligava
                if (!started.isAlive()) throw new IOException("O Atlas fechou ao ligar (código " + started.exitValue() + "). " + lastLines(log));
                if (healthy()) {
                    state = State.RUNNING;
                    Log.i(TAG, "servidor no ar");
                    List<String> ips = addresses();
                    showNotification(ips.isEmpty() ? "Ligado. Conecte o celular ao Wi‑Fi da sala ou ligue o roteador do celular." : "Alunos: http://" + ips.get(0) + ":" + PORT + "/prova");
                    int code = started.waitFor();
                    if (process == started) { // fechou sozinho
                        process = null;
                        state = State.FAILED;
                        problem = "O Atlas parou (código " + code + "). " + lastLines(log);
                        Log.w(TAG, problem);
                        handler.post(() -> { releaseLocks(); showNotification("O Atlas parou. Abra o app para ligar de novo."); stopForeground(false); });
                    }
                    return;
                }
                Thread.sleep(400);
            }
            throw new IOException("O Atlas demorou demais para ligar. " + lastLines(log));
        } catch (Exception error) {
            Process failed = process;
            if (failed != null) failed.destroy();
            process = null;
            state = State.FAILED;
            problem = error.getMessage() == null ? "Não foi possível ligar o Atlas." : error.getMessage();
            Log.w(TAG, problem, error);
            handler.post(() -> { releaseLocks(); stopForeground(true); stopSelf(); });
        }
    }

    /** Copia o servidor (assets/atlas-server.zip) para uma pasta do app, uma vez por versão. */
    private File unpack() throws IOException {
        long version;
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            version = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (Exception error) {
            version = 0;
        }
        File root = new File(getFilesDir(), "atlas-app");
        File target = new File(root, "v" + version + "-" + new File(getApplicationInfo().sourceDir).lastModified());
        if (new File(target, "server.mjs").isFile() && new File(target, ".completo").isFile()) return target;
        deleteTree(root);
        target.mkdirs();
        try (InputStream raw = getAssets().open("atlas-server.zip"); ZipInputStream zip = new ZipInputStream(new BufferedInputStream(raw))) {
            byte[] buffer = new byte[64 * 1024];
            ZipEntry entry;
            String base = target.getCanonicalPath() + File.separator;
            while ((entry = zip.getNextEntry()) != null) {
                File out = new File(target, entry.getName());
                if (!out.getCanonicalPath().startsWith(base)) throw new IOException("Pacote do Atlas inválido.");
                if (entry.isDirectory()) { out.mkdirs(); continue; }
                out.getParentFile().mkdirs();
                try (OutputStream file = new FileOutputStream(out)) {
                    int read;
                    while ((read = zip.read(buffer)) > 0) file.write(buffer, 0, read);
                }
            }
        }
        if (!new File(target, ".completo").createNewFile() && !new File(target, ".completo").isFile()) throw new IOException("Sem espaço para o Atlas.");
        return target;
    }

    private static void deleteTree(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    private static boolean healthy() {
        try {
            HttpURLConnection connection = (HttpURLConnection) new URL("http://127.0.0.1:" + PORT + "/api/health").openConnection();
            connection.setConnectTimeout(800);
            connection.setReadTimeout(800);
            int code = connection.getResponseCode();
            connection.disconnect();
            return code == 200;
        } catch (IOException error) {
            return false;
        }
    }

    private static String lastLines(File log) {
        try {
            List<String> lines = Files.readAllLines(log.toPath(), StandardCharsets.UTF_8);
            return String.join(" ", lines.subList(Math.max(0, lines.size() - 3), lines.size())).trim();
        } catch (IOException error) {
            return "";
        }
    }

    private static void writeAddresses(File file) {
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(String.join("\n", addresses()).getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) {
            // o servidor segue com os endereços que ele mesmo achar
        }
    }

    /** O endereço muda quando o professor liga o roteador do celular ou troca de Wi‑Fi. */
    private void watchAddresses(final File file) {
        addressWatch = new Runnable() {
            @Override public void run() {
                writeAddresses(file);
                if (state == State.RUNNING) {
                    List<String> ips = addresses();
                    showNotification(ips.isEmpty() ? "Ligado. Conecte o celular ao Wi‑Fi da sala ou ligue o roteador do celular." : "Alunos: http://" + ips.get(0) + ":" + PORT + "/prova");
                }
                handler.postDelayed(this, 10_000);
            }
        };
        handler.post(addressWatch);
    }

    private void acquireLocks() {
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "atlas:servidor");
        wakeLock.acquire(6 * 60 * 60 * 1000L); // no máximo 6 horas seguidas
        WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
        if (wifi != null) {
            wifiLock = wifi.createWifiLock(Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF, "atlas:servidor");
            wifiLock.acquire();
        }
    }

    private void releaseLocks() {
        if (addressWatch != null) handler.removeCallbacks(addressWatch);
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        wakeLock = null;
        wifiLock = null;
    }

    private void shutdown() {
        Process running = process;
        process = null;
        state = State.STOPPED;
        if (running != null) {
            running.destroy(); // o servidor fecha o banco ao receber o sinal
            try {
                if (Build.VERSION.SDK_INT >= 26 && !running.waitFor(5, java.util.concurrent.TimeUnit.SECONDS)) running.destroyForcibly();
            } catch (InterruptedException ignored) {
                running.destroyForcibly();
            }
        }
        releaseLocks();
        stopForeground(true);
    }

    @Override
    public void onDestroy() {
        if (process != null) shutdown();
        super.onDestroy();
    }

    private void showNotification(String text) {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Atlas neste celular", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Aviso fixo enquanto o Atlas roda neste celular");
            manager.createNotificationChannel(channel);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), flags);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, AtlasServer.class).setAction(ACTION_STOP), flags);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        Notification notification = builder
            .setSmallIcon(R.drawable.ic_stat_atlas)
            .setContentTitle("Atlas ligado neste celular")
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Desligar", stop).build())
            .build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(1, notification);
    }
}
