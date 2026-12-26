package br.com.atlas.provas;

import android.app.Activity;

/** Telas do app à vista. Quando a última some, a pessoa saiu do Atlas: hora de trocar o ícone e de poupar bateria. */
final class Screens {
    private static int visible;

    private Screens() { }

    static boolean any() { return visible > 0; }

    static void started() {
        if (visible++ == 0) AtlasServer.onScreens(true);
    }

    static void stopped(Activity screen) {
        visible--;
        if (visible > 0 || screen.isChangingConfigurations()) return;
        AppIcon.apply(screen);
        AtlasServer.onScreens(false);
    }
}
