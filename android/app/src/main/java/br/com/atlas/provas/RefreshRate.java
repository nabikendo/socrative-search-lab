package br.com.atlas.provas;

import android.app.Activity;
import android.view.Display;
import android.view.WindowManager;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

/**
 * Taxa de atualização da tela (60/90/120 Hz). A escolha do modo é lógica pura e testável; aplicar é só
 * preferredDisplayModeId na janela. "Automática" deixa o sistema decidir (0) e economia força 60 Hz (ou a
 * menor taxa acima disso, se o aparelho não tiver 60). Nunca pede um modo que o aparelho não tem.
 */
final class RefreshRate {
    /** Um modo da tela: id do Android e taxa em Hz (pode vir 119,9 num painel de 120). */
    static final class Mode {
        final int id;
        final float rate;
        Mode(int id, float rate) { this.id = id; this.rate = rate; }
    }

    private RefreshRate() { }

    /** Id do modo escolhido, ou 0 para o sistema decidir. */
    static int chooseModeId(List<Mode> modes, String preference, boolean economy) {
        if (modes == null || modes.isEmpty()) return 0;
        if (economy) {
            Mode best = null;
            for (Mode mode : modes) {
                // a maior taxa até 60; se nenhuma, a menor que houver
                if (mode.rate <= 61.5f && (best == null || mode.rate > best.rate)) best = mode;
            }
            if (best == null) for (Mode mode : modes) if (best == null || mode.rate < best.rate) best = mode;
            return best.id;
        }
        int wanted;
        try { wanted = Integer.parseInt(preference == null ? "" : preference); } catch (NumberFormatException error) { return 0; }
        Mode best = null;
        for (Mode mode : modes) {
            // o mais próximo sem passar do pedido (119,9 conta como 120)
            if (mode.rate <= wanted + 1.5f && (best == null || mode.rate > best.rate)) best = mode;
        }
        return best == null ? 0 : best.id;
    }

    /** Taxas reais do aparelho, arredondadas e sem repetir (60, 90, 120…), para a lista dos Ajustes. */
    static List<Integer> rates(List<Mode> modes) {
        TreeSet<Integer> found = new TreeSet<>();
        if (modes != null) for (Mode mode : modes) found.add(Math.round(mode.rate));
        return new ArrayList<>(found);
    }

    static List<Mode> modes(Activity activity) {
        List<Mode> modes = new ArrayList<>();
        Display display = activity.getWindowManager().getDefaultDisplay();
        if (display != null) for (Display.Mode mode : display.getSupportedModes()) modes.add(new Mode(mode.getModeId(), mode.getRefreshRate()));
        return modes;
    }

    /** Taxa atual da tela em Hz (para o diagnóstico), ou 0 se o aparelho não contar. */
    static float current(Activity activity) {
        Display display = activity.getWindowManager().getDefaultDisplay();
        return display == null ? 0 : display.getRefreshRate();
    }

    /** Aplica a escolha guardada nesta janela. Vale para as telas do app e para a prova/painel (WebView). */
    static void apply(Activity activity) {
        String json = Appearance.read(activity);
        int id = chooseModeId(modes(activity), Appearance.text(json, Appearance.REFRESH_RATE, "auto"),
            Appearance.flag(json, Appearance.ECONOMY));
        WindowManager.LayoutParams params = activity.getWindow().getAttributes();
        params.preferredDisplayModeId = id;
        activity.getWindow().setAttributes(params);
    }
}
