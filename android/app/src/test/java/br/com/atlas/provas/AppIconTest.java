package br.com.atlas.provas;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class AppIconTest {
    @Test public void umaEntradaPorIcone() {
        assertEquals(Appearance.ICONS.length, AppIcon.NAMES.length);
        for (int i = 0; i < AppIcon.NAMES.length; i++) {
            assertEquals(i, AppIcon.index(Appearance.ICONS[i]));
            assertEquals(Appearance.ICONS[i], AppIcon.NAMES[i].toLowerCase(java.util.Locale.ROOT));
        }
        assertEquals("MainActivity", AppIcon.entry(0));
        assertEquals("IconeTsuru", AppIcon.entry(5));
    }

    @Test public void iconeDesconhecidoViraOPadrao() {
        assertEquals(0, AppIcon.index("apagado"));
        assertEquals(0, AppIcon.index(null));
    }
}
