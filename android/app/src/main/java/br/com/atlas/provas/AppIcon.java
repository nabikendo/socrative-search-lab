package br.com.atlas.provas;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;

/**
 * Ícone do Atlas na tela inicial do aparelho. Cada ícone é uma entrada do manifesto; só a escolhida fica ligada.
 * A troca acontece quando a pessoa sai do app, porque alguns aparelhos refazem a tela inicial na hora. As entradas passam
 * por EntryActivity, então desligar a antiga não fecha o Atlas.
 */
final class AppIcon {
    /** Os mesmos de shared/app-icons.js, na mesma ordem; o primeiro é o padrão. */
    static final String[] NAMES = {"Prova", "Globo", "Aurora", "Lupa", "Coruja", "Tsuru"};
    private static final int[] DRAWABLES = {R.mipmap.ic_prova, R.mipmap.ic_globo, R.mipmap.ic_aurora, R.mipmap.ic_lupa, R.mipmap.ic_coruja, R.mipmap.ic_tsuru};

    private AppIcon() { }

    static int chosen(Context context) {
        return index(Appearance.text(Appearance.read(context), Appearance.ICON, Appearance.ICONS[0]));
    }

    static int index(String id) {
        for (int i = 0; i < Appearance.ICONS.length; i++) if (Appearance.ICONS[i].equals(id)) return i;
        return 0;
    }

    static int drawable(int index) { return DRAWABLES[index]; }

    /** Nome da entrada no manifesto. A do ícone padrão manteve o nome antigo: os atalhos já criados continuam valendo. */
    static String entry(int index) {
        return index == 0 ? "MainActivity" : "Icone" + NAMES[index];
    }

    /** Liga a entrada do ícone escolhido e desliga as outras. Sem mudança, não faz nada. */
    static void apply(Context context) {
        PackageManager manager = context.getPackageManager();
        int chosen = chosen(context);
        // primeiro liga a nova: o app nunca fica sem nenhuma entrada
        set(manager, context, chosen, true);
        for (int i = 0; i < NAMES.length; i++) if (i != chosen) set(manager, context, i, false);
    }

    private static void set(PackageManager manager, Context context, int index, boolean on) {
        ComponentName name = new ComponentName(context.getPackageName(), "br.com.atlas.provas." + entry(index));
        int state = manager.getComponentEnabledSetting(name);
        boolean current = state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT ? index == 0 : state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
        if (current == on) return;
        manager.setComponentEnabledSetting(name, on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
    }
}
