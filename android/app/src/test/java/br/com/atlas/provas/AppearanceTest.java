package br.com.atlas.provas;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AppearanceTest {
    @Test public void guardaSoOQueFoiEscolhido() {
        String first = Appearance.merge("", "{\"theme\":\"dark\"}");
        assertEquals("{\"theme\":\"dark\"}", first);
        String second = Appearance.merge(first, "{\"highContrast\":true}");
        assertEquals("dark", Appearance.text(second, Appearance.THEME, "auto"));
        assertTrue(Appearance.flag(second, Appearance.CONTRAST));
        assertFalse(Appearance.flag(second, Appearance.COMPACT));
        assertEquals("auto", Appearance.text(Appearance.merge(second, "{\"theme\":\"auto\"}"), Appearance.THEME, "light"));
    }

    @Test public void recusaValoresDesconhecidos() {
        // a página aberta também chama setAppearance: nada além das opções conhecidas entra
        String stored = Appearance.merge("{\"theme\":\"light\"}", "{\"theme\":\"');alert(1)//\",\"fontSize\":9,\"compact\":\"true\",\"pin\":\"1234\"}");
        assertEquals("{\"theme\":\"light\"}", stored);
        assertEquals("{}", Appearance.merge("lixo", null));
        assertEquals("{}", Appearance.merge("[]", "null"));
    }

    @Test public void estiloEIcone() {
        String chosen = Appearance.merge("", "{\"style\":\"material\",\"icon\":\"globo\"}");
        assertEquals("material", Appearance.text(chosen, Appearance.STYLE, "glass"));
        assertEquals("globo", Appearance.text(chosen, Appearance.ICON, "prova"));
        assertEquals(chosen, Appearance.merge(chosen, "{\"style\":\"outro\",\"icon\":\"../ic\"}"));
    }

    @Test public void tamanhoDaLetra() {
        assertEquals(1f, Appearance.scale("{}"), 0);
        assertEquals(0.9f, Appearance.scale("{\"fontSize\":\"small\"}"), 0);
        assertEquals(1.22f, Appearance.scale("{\"fontSize\":\"large\"}"), 0);
    }
}
