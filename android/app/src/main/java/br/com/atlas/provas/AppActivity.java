package br.com.atlas.provas;

import android.animation.TimeInterpolator;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.animation.PathInterpolator;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A tela inicial: o app abre direto no Início do painel, com o Atlas do próprio celular. Antes de "Ligar o Atlas", só
 * este aparelho entra; depois, os alunos também (AtlasServer). A página conversa com o app pela ponte AtlasPhone.
 *
 * Na lista de apps ela aparece por entradas trocáveis do manifesto, uma por ícone (.MainActivity é a do ícone padrão;
 * ver AppIcon), que passam por EntryActivity. Dentro do app, abra sempre por esta classe: a entrada pode estar desligada.
 */
public class AppActivity extends WebActivity {
    private static final TimeInterpolator EASE = new PathInterpolator(0.2f, 0f, 0f, 1f);
    private static final int REQUEST_NOTICE = 3;

    private final Handler poll = new Handler(Looper.getMainLooper());
    private final Runnable updateWatcher = this::onUpdate;
    private AppUpdate.Phase shownPhase = AppUpdate.Phase.IDLE;
    private FrameLayout cover;
    private ImageView mark;
    private TextView coverText;
    private LinearLayout coverActions;
    private boolean loaded;
    /** Último estado enviado à página; ela só é avisada quando algo muda. */
    private String told = "";
    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            follow();
            poll.postDelayed(this, 400);
        }
    };

    @Override String address() { return AtlasServer.supported(this) ? AtlasServer.LOCAL + "/professor" : null; }
    @Override boolean loadsAtOnce() { return false; }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (web == null) {
            // aparelho sem o servidor (processador diferente): o Atlas dele é o de outro aparelho
            startActivity(new Intent(this, ConnectActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            return;
        }
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (savedInstanceState == null) testHook(getIntent());
    }

    @Override
    void prepare(WebView view) {
        view.addJavascriptInterface(new Phone(), "AtlasPhone");
        cover = new FrameLayout(this);
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        mark = new ImageView(this);
        mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        column.addView(mark, new LinearLayout.LayoutParams(dp(96), dp(96)));
        coverText = new TextView(this);
        coverText.setTextSize(16);
        coverText.setGravity(Gravity.CENTER_HORIZONTAL);
        coverText.setLineSpacing(0, 1.15f);
        coverText.setPadding(dp(32), dp(24), dp(32), 0);
        coverText.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        column.addView(coverText);
        coverActions = new LinearLayout(this);
        coverActions.setOrientation(LinearLayout.VERTICAL);
        coverActions.setPadding(0, dp(24), 0, 0);
        column.addView(coverActions, new LinearLayout.LayoutParams(dp(280), ViewGroup.LayoutParams.WRAP_CONTENT));
        cover.addView(column, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        cover.setClickable(true); // nada atravessa para a página que ainda está abrindo
        addContentView(cover, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        showCover();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        testHook(intent);
    }

    /** Só no app de teste (debug): o teste automático liga e desliga o Atlas sem tocar na tela. */
    private void testHook(Intent intent) {
        if (intent == null || !debuggable()) return;
        if (intent.hasExtra("atlas_versoes")) AppUpdate.api = intent.getStringExtra("atlas_versoes");
        if (intent.hasExtra("atlas_arquivo")) AppUpdate.testFile = intent.getStringExtra("atlas_arquivo");
        if (intent.getBooleanExtra("atlas_ligar", false)) AtlasServer.open(this);
        if (intent.getBooleanExtra("atlas_desligar", false)) AtlasServer.close(this);
    }

    private boolean debuggable() {
        return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web == null) return;
        // primeira abertura, ou o servidor se encerrou enquanto o app estava fora da tela: a página abre de novo
        AtlasServer.State state = AtlasServer.state();
        if (state == AtlasServer.State.STOPPED || state == AtlasServer.State.FAILED) begin();
        poll.post(refresh);
    }

    @Override
    protected void onStop() {
        poll.removeCallbacks(refresh);
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web == null) return;
        AppUpdate.restore(this);
        AppUpdate.watch(updateWatcher);
        AppUpdate.resumed(this);
        AppUpdate.check(this, false);
        paintBars();
        tell();
    }

    @Override
    protected void onPause() {
        AppUpdate.unwatch(updateWatcher);
        super.onPause();
    }

    private void begin() {
        loaded = false;
        showCover();
        AtlasServer.start(this);
    }

    /** Acompanha o servidor: abre a página quando ele responde e conta a ela o que mudou. */
    private void follow() {
        AtlasServer.State state = AtlasServer.state();
        if (state == AtlasServer.State.RUNNING && !loaded) {
            loaded = true;
            web.loadUrl(AtlasServer.LOCAL + "/professor");
            web.postDelayed(this::hideCover, 8000); // página lenta: mostra o que houver
        }
        if (state == AtlasServer.State.FAILED && (cover.getVisibility() != View.VISIBLE || coverActions.getChildCount() == 0)) showProblem();
        int keep = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        if (AtlasServer.isOpen()) getWindow().addFlags(keep); else getWindow().clearFlags(keep); // a tela não apaga com alunos na prova
        tell();
    }

    private void tell() {
        if (!loaded || web == null) return;
        String now = snapshot();
        if (now.equals(told)) return;
        told = now;
        web.evaluateJavascript("window.dispatchEvent(new Event('atlas:phone'))", null);
    }

    private void onUpdate() {
        AppUpdate.Phase phase = AppUpdate.phase();
        // terminou de baixar com o app à vista: já chama o instalador (sem a permissão, a página explica antes)
        if (shownPhase == AppUpdate.Phase.DOWNLOADING && phase == AppUpdate.Phase.READY && AppUpdate.allowed(this)) AppUpdate.install(this);
        shownPhase = phase;
        tell();
    }

    private String snapshot() {
        try {
            AtlasServer.State state = AtlasServer.state();
            JSONArray links = new JSONArray();
            for (String ip : AtlasServer.lastAddresses()) links.put("http://" + ip + ":" + AtlasServer.PORT);
            boolean open = AtlasServer.isOpen();
            return new JSONObject()
                .put("lan", open ? (AtlasServer.busy() ? "on" : "closing") : AtlasServer.busy() ? "opening" : "off")
                .put("running", state == AtlasServer.State.RUNNING).put("problem", AtlasServer.problem()).put("addresses", links)
                .put("pin", open ? AtlasServer.lastPin() : "").put("update", AppUpdate.json(this)).toString();
        } catch (JSONException impossible) {
            return "{}";
        }
    }

    /** Só a página do Atlas deste celular recebe esta ponte: as de outros aparelhos (WebActivity) não a têm. */
    private final class Phone {
        /** Estado do Atlas neste celular e da atualização, em JSON. Mudou: a página recebe o evento "atlas:phone". */
        @JavascriptInterface public String state() { return snapshot(); }

        /** Ligar o Atlas: os alunos do Wi-Fi passam a entrar. */
        @JavascriptInterface public void open() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, REQUEST_NOTICE);
                }
                AtlasServer.open(AppActivity.this);
                follow();
            });
        }

        @JavascriptInterface public void close() { runOnUiThread(() -> { AtlasServer.close(AppActivity.this); follow(); }); }

        /** Conectar ao computador: o Atlas de outro aparelho. */
        @JavascriptInterface public void connect() { runOnUiThread(() -> startActivity(new Intent(AppActivity.this, ConnectActivity.class))); }

        @JavascriptInterface public void checkUpdate() { AppUpdate.check(AppActivity.this, true); }
        @JavascriptInterface public void downloadUpdate() { AppUpdate.download(AppActivity.this); }
        @JavascriptInterface public void cancelUpdate() { AppUpdate.cancel(); }
        @JavascriptInterface public void installUpdate() { runOnUiThread(() -> AppUpdate.install(AppActivity.this)); }

        /** O Início já está desenhado: a abertura dá lugar a ele. */
        @JavascriptInterface public void ready() { runOnUiThread(AppActivity.this::hideCover); }
    }

    // ---------- abertura: o ícone do app no centro, como na abertura do próprio Android

    private void showCover() {
        boolean dark = "auto".equals(theme()) ? Appearance.systemNight(this) : "dark".equals(theme()) || "amoled".equals(theme());
        int[] palette = Palette.material(this) ? Palette.of(this, dark) : null;
        cover.setBackgroundColor("amoled".equals(theme()) ? 0xFF000000 : barColor(this, palette, R.color.atlas_grouped));
        mark.setImageResource(AppIcon.drawable(AppIcon.chosen(this)));
        mark.setScaleX(1); mark.setScaleY(1);
        coverText.setTextColor(barColor(this, palette, R.color.atlas_label_2));
        coverText.setText("");
        coverActions.removeAllViews();
        cover.animate().cancel();
        cover.setAlpha(1);
        cover.setVisibility(View.VISIBLE);
        // abrindo rápido, só o ícone aparece; na primeira vez o Atlas se prepara, e isso merece uma explicação
        coverText.setAlpha(0);
        coverText.setText("Preparando o Atlas…");
        if (reduceMotion()) coverText.setAlpha(1);
        else coverText.animate().alpha(1).setStartDelay(1500).setDuration(300).start();
    }

    private void showProblem() {
        showCover();
        int[] palette = Palette.material(this) ? Palette.of(this, darkMode()) : null;
        coverText.animate().cancel();
        coverText.setAlpha(1);
        coverText.setText("O Atlas não abriu.\n" + AtlasServer.problem());
        coverActions.addView(action("Tentar de novo", barColor(this, palette, R.color.atlas_tint_fill), barColor(this, palette, R.color.atlas_on_tint), view -> begin()));
        coverActions.addView(action("Conectar ao computador", Color.TRANSPARENT, barColor(this, palette, R.color.atlas_tint), view -> startActivity(new Intent(this, ConnectActivity.class))));
    }

    private TextView action(String label, int fill, int ink, View.OnClickListener listener) {
        TextView view = new TextView(this);
        view.setText(label);
        view.setTextSize(17);
        view.setTextColor(ink);
        view.setTypeface(Typeface.DEFAULT_BOLD);
        view.setGravity(Gravity.CENTER);
        view.setMinHeight(dp(52));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(26));
        GradientDrawable mask = new GradientDrawable();
        mask.setColor(Color.WHITE);
        mask.setCornerRadius(dp(26));
        view.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33808080), shape, mask));
        view.setClickable(true);
        view.setFocusable(true);
        view.setOnClickListener(listener);
        return view;
    }

    private void hideCover() {
        if (cover == null || cover.getVisibility() != View.VISIBLE || coverActions.getChildCount() > 0) return;
        if (web != null) web.clearHistory(); // Voltar não passa pela página da abertura anterior
        boolean still = reduceMotion()
            || Settings.Global.getFloat(getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1) == 0;
        if (still) { cover.setVisibility(View.GONE); return; }
        mark.animate().scaleX(1.08f).scaleY(1.08f).setInterpolator(EASE).setDuration(280).start();
        cover.animate().alpha(0).setInterpolator(EASE).setDuration(280).withEndAction(() -> cover.setVisibility(View.GONE)).start();
    }

    /** O servidor ainda não respondeu (acabou de voltar): a abertura cobre e tenta de novo. */
    @Override
    boolean onUnreachable() {
        showCover();
        web.postDelayed(() -> { if (web != null) loaded = false; }, 700);
        return true;
    }

    /** Voltar no Início sai do app como qualquer outro: sem perguntar, e sem desligar nada. */
    @Override void leave() { moveTaskToBack(true); }

    private String theme() { return Appearance.text(Appearance.read(this), Appearance.THEME, "auto"); }

    private boolean reduceMotion() { return Appearance.flag(Appearance.read(this), Appearance.REDUCE_MOTION); }

    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }

    @Override
    protected void onDestroy() {
        poll.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
