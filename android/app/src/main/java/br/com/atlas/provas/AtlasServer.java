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
 * para Android que vem no app (libatlasnode.so).
 *
 * Tem dois modos. Ao abrir o app, atende só este celular, para o professor preparar provas e turmas. Depois de
 * "Ligar o Atlas", atende também os alunos, pelo endereço do Wi‑Fi ou do roteador do celular (lib/lan-gate.mjs).
 * Nos dois fica em primeiro plano: sem isso, o Android fecharia o servidor ao trocar de app, no meio de uma prova
 * que está sendo escrita.
 */
public class AtlasServer extends Service {
    public static final int PORT = 8080;
    static final String LOCAL = "http://127.0.0.1:" + PORT;
    /** Deixa os alunos entrarem. */
    private static final String ACTION_OPEN = "br.com.atlas.provas.LIGAR";
    /** Volta a atender só este celular. */
    private static final String ACTION_CLOSE = "br.com.atlas.provas.DESLIGAR";
    private static final String CHANNEL = "atlas-servidor";
    private static final String CHANNEL_LOCAL = "atlas-aberto";
    private static final String KEY_OPEN_SEEN = "alunos_ate";
    /** Se o Android fechar o app no meio da prova, ele volta já ligado para os alunos. */
    private static final long REOPEN_MS = 10 * 60_000L;
    /** Fora da tela e sem alunos, o servidor se encerra depois deste tempo. */
    private static final long IDLE_MS = 30 * 60_000L;
    private static final long CLOSED_MS = 2 * 60_000L;
    private static final String NODE = "libatlasnode.so";
    private static final String TAG = "AtlasServer";

    public enum State { STOPPED, STARTING, RUNNING, FAILED }

    private static volatile State state = State.STOPPED;
    private static volatile String problem = "";
    /** O professor quer os alunos entrando; open diz se o servidor já confirmou. */
    private static volatile boolean wanted;
    private static volatile boolean open;
    private static volatile List<String> addresses = Collections.emptyList();
    private static volatile String pin = "";
    private static volatile AtlasServer live;

    private volatile Process process;
    /** Só este app e o servidor dele conhecem: nenhuma página ou outro app consegue ligar ou desligar. */
    private final String key = new java.math.BigInteger(160, new java.security.SecureRandom()).toString(36);
    private final Object gate = new Object();
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable addressWatch;

    public static State state() { return state; }
    public static String problem() { return problem; }
    /** Os alunos já conseguem entrar. */
    public static boolean isOpen() { return open && state == State.RUNNING; }
    /** Ligado ou ligando para os alunos: nada que feche o app deve acontecer agora. */
    public static boolean busy() { return wanted; }
    /** Últimos endereços vistos (atualizados a cada 10 segundos com o servidor no ar). */
    static List<String> lastAddresses() { return addresses; }
    /** PIN do professor, para entrar no painel por outro aparelho. */
    static String lastPin() { return pin; }

    /** O app tem o Node para este aparelho? (celulares ARM de 32 ou 64 bits). */
    public static boolean supported(Context context) {
        return new File(context.getApplicationInfo().nativeLibraryDir, NODE).isFile();
    }

    /** Põe o servidor no ar só para este celular. Com ele já no ar, não muda nada. */
    public static void start(Context context) { send(context, null); }

    /** "Ligar o Atlas": os alunos da rede passam a entrar. */
    public static void open(Context context) { send(context, ACTION_OPEN); }

    /** "Desligar": os alunos deixam de entrar; o painel deste celular continua. */
    public static void close(Context context) {
        if (live != null) send(context, ACTION_CLOSE);
    }

    private static void send(Context context, String action) {
        if (state == State.FAILED) state = State.STOPPED; // nova tentativa: a falha anterior já foi mostrada
        context.startForegroundService(new Intent(context, AtlasServer.class).setAction(action));
    }

    /** O app saiu da tela ou voltou (ver Screens): sem alunos, o servidor não fica ligado à toa. */
    static void onScreens(boolean any) {
        AtlasServer server = live;
        if (server == null) return;
        server.handler.removeCallbacks(server.idle);
        if (!any) server.handler.postDelayed(server.idle, IDLE_MS);
    }

    private final Runnable idle = () -> { if (!wanted && !Screens.any()) end(); };

    private void end() {
        shutdown();
        stopSelf();
    }

    /** Pasta dos dados (provas, turmas, respostas). Fica só neste aparelho. */
    public static File dataDir(Context context) { return new File(context.getFilesDir(), "dados"); }

    private static String pin(Context context) {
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
    public void onCreate() {
        super.onCreate();
        live = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_OPEN.equals(action)) wanted = true;
        else if (ACTION_CLOSE.equals(action)) { wanted = false; seenOpen(0); }
        else if (!wanted && process == null && recentlyOpen()) wanted = true;
        showNotification();
        // o Android religou o serviço sozinho, mas não havia alunos: não precisa ficar no ar
        if (intent == null && !wanted && process == null) { end(); return START_NOT_STICKY; }
        if (process == null && state != State.STARTING) {
            state = State.STARTING;
            problem = "";
            new Thread(this::launch, "atlas-servidor").start();
        } else if (state == State.RUNNING) {
            applyGate();
        }
        // desligado pelo aviso, com o app fora da tela: se ninguém voltar logo, encerra
        if (ACTION_CLOSE.equals(action) && !Screens.any()) {
            handler.removeCallbacks(idle);
            handler.postDelayed(idle, CLOSED_MS);
        }
        return wanted ? START_STICKY : START_NOT_STICKY;
    }

    /** O app foi tirado dos recentes: com alunos, continua; sem alunos, encerra. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (!wanted) end();
    }

    private void seenOpen(long when) {
        getSharedPreferences(HigActivity.PREFS, MODE_PRIVATE).edit().putLong(KEY_OPEN_SEEN, when).apply();
    }

    private boolean recentlyOpen() {
        long gone = System.currentTimeMillis() - getSharedPreferences(HigActivity.PREFS, MODE_PRIVATE).getLong(KEY_OPEN_SEEN, 0);
        return gone >= 0 && gone < REOPEN_MS;
    }

    /** Abre ou fecha a porta dos alunos no servidor. "Ligado" só aparece depois que ele confirma. */
    private void applyGate() {
        new Thread(() -> {
            synchronized (gate) {
                for (int attempt = 0; attempt < 5 && state == State.RUNNING && open != wanted; attempt++) {
                    boolean target = wanted;
                    try {
                        setLan(target);
                        open = target;
                        problem = "";
                        attempt = 0;
                    } catch (IOException error) {
                        Log.w(TAG, "porta dos alunos", error);
                        try { Thread.sleep(400); } catch (InterruptedException stop) { return; }
                    }
                }
                if (state == State.RUNNING && open != wanted) {
                    wanted = open;
                    problem = open ? "Não consegui desligar. Tente de novo." : "Não consegui ligar. Tente de novo.";
                }
            }
            handler.post(() -> {
                if (process == null) return;
                if (open) acquireLocks(); else releaseLocks();
                addresses = addresses();
                pin = pin(this);
                showNotification();
            });
        }, "atlas-porta").start();
    }

    private void setLan(boolean value) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(LOCAL + "/api/app/lan").openConnection();
        try {
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(5000);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("X-Atlas-App", key);
            try (OutputStream body = connection.getOutputStream()) { body.write(("{\"open\":" + value + "}").getBytes(StandardCharsets.UTF_8)); }
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
        } finally {
            connection.disconnect();
        }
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
            builder.environment().put("ATLAS_LAN", "off"); // nasce atendendo só este celular
            builder.environment().put("ATLAS_APP_KEY", key);
            final Process started = builder.start();
            process = started;
            open = false;
            Log.i(TAG, "node iniciado");
            handler.post(() -> { if (process == started) watchAddresses(ipsFile); });

            // espera o servidor responder (até 60 s na primeira vez, que cria o banco)
            long until = System.currentTimeMillis() + 60_000;
            while (System.currentTimeMillis() < until) {
                if (process != started) return; // o professor desligou enquanto ligava
                if (!started.isAlive()) throw new IOException("O Atlas fechou ao ligar (código " + started.exitValue() + "). " + lastLines(log));
                if (healthy()) {
                    state = State.RUNNING;
                    Log.i(TAG, "servidor no ar");
                    applyGate();
                    long up = System.currentTimeMillis();
                    int code = started.waitFor();
                    if (process == started) { // fechou sozinho
                        process = null;
                        open = false;
                        problem = "O Atlas parou (código " + code + "). " + lastLines(log);
                        Log.w(TAG, problem);
                        // com alunos na prova, volta sozinho (menos se cair logo de novo); sem alunos, espera o professor
                        if (wanted && System.currentTimeMillis() - up > 30_000) {
                            state = State.STARTING;
                            new Thread(this::launch, "atlas-servidor").start();
                            return;
                        }
                        wanted = false;
                        state = State.FAILED;
                        handler.post(() -> { releaseLocks(); stopForeground(true); stopSelf(); });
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
            wanted = false;
            open = false;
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
        if (addressWatch != null) handler.removeCallbacks(addressWatch);
        addressWatch = new Runnable() {
            @Override public void run() {
                writeAddresses(file);
                addresses = addresses();
                pin = pin(AtlasServer.this);
                if (isOpen()) {
                    seenOpen(System.currentTimeMillis());
                    showNotification();
                }
                handler.postDelayed(this, 10_000);
            }
        };
        handler.post(addressWatch);
    }

    /** Só com alunos: o processador e o Wi‑Fi não dormem durante a prova. */
    private void acquireLocks() {
        if (wakeLock != null) return;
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
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        wakeLock = null;
        wifiLock = null;
    }

    private void shutdown() {
        Process running = process;
        process = null;
        wanted = false;
        open = false;
        state = State.STOPPED;
        if (addressWatch != null) handler.removeCallbacks(addressWatch);
        handler.removeCallbacks(idle);
        if (running != null) {
            running.destroy(); // o servidor fecha o banco ao receber o sinal
            try {
                if (!running.waitFor(5, java.util.concurrent.TimeUnit.SECONDS)) running.destroyForcibly();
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
        if (live == this) live = null;
        super.onDestroy();
    }

    /** Aviso fixo que o Android exige: discreto enquanto só o professor usa, com o endereço e "Desligar" com alunos. */
    private void showNotification() {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        channel(manager, CHANNEL, "Atlas ligado para os alunos", "Mostra o endereço da prova e o botão de desligar", NotificationManager.IMPORTANCE_LOW);
        channel(manager, CHANNEL_LOCAL, "Atlas aberto só neste celular", "Mantém o painel pronto enquanto você troca de aplicativo", NotificationManager.IMPORTANCE_MIN);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        boolean students = wanted;
        List<String> ips = addresses;
        String text = !students ? "Os alunos entram quando você tocar em Ligar o Atlas."
            : !open ? "Ligando…"
            : ips.isEmpty() ? "Conecte o celular ao Wi‑Fi da sala ou ligue o roteador do celular."
            : "Alunos: http://" + ips.get(0) + ":" + PORT + "/prova";
        // o mesmo pedido do ícone: volta para a tela em que a pessoa estava, sem abrir outra
        Intent home = new Intent(this, AppActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification.Builder builder = new Notification.Builder(this, students ? CHANNEL : CHANNEL_LOCAL)
            .setSmallIcon(R.drawable.ic_stat_atlas)
            .setContentTitle(students ? "Atlas ligado" : "Atlas aberto só neste celular")
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(this, 0, home, flags))
            .setOngoing(true);
        if (students) {
            PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, AtlasServer.class).setAction(ACTION_CLOSE), flags);
            builder.addAction(new Notification.Action.Builder(null, "Desligar", stop).build());
        }
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, builder.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(1, builder.build());
    }

    private static void channel(NotificationManager manager, String id, String name, String description, int importance) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel); // já existe: só atualiza o nome
    }
}
