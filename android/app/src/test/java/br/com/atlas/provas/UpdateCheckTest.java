package br.com.atlas.provas;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class UpdateCheckTest {
    private static String release(String tag, String extra, String asset, String state) {
        return "{\"tag_name\":\"" + tag + "\",\"draft\":false,\"prerelease\":false" + extra + ",\"assets\":["
            + "{\"name\":\"Atlas-Setup-1.8.0-x64.exe\",\"state\":\"uploaded\",\"size\":1},"
            + "{\"name\":\"" + asset + "\",\"state\":\"" + state + "\",\"size\":72610923,\"browser_download_url\":\"https://exemplo.invalid/outro.apk\"}]}";
    }

    @Test public void comparaVersoesPorNumero() {
        assertTrue(UpdateCheck.newer("1.7.1", "1.7.0"));
        assertTrue(UpdateCheck.newer("1.10.0", "1.9.2"));
        assertTrue(UpdateCheck.newer("2.0.0", "1.99.99"));
        assertTrue(UpdateCheck.newer("1.8.0", "1.8.0-beta.1"));
        assertFalse(UpdateCheck.newer("1.7.0", "1.7.0"));
        assertFalse(UpdateCheck.newer("1.7.0", "1.8.0-beta.1"));
        assertFalse(UpdateCheck.newer("1.8.0-beta.1", "1.8.0"));
        assertFalse(UpdateCheck.newer("", "1.7.0"));
        assertFalse(UpdateCheck.newer("ultima", "1.7.0"));
        assertFalse(UpdateCheck.newer("1.8.0", null));
    }

    @Test public void achaOApkDaVersaoEstavel() throws Exception {
        UpdateCheck.Release found = UpdateCheck.parse(release("v1.8.0", "", "Atlas-Android-1.8.0.apk", "uploaded"));
        assertEquals("1.8.0", found.version);
        assertEquals(72610923L, found.bytes);
        // o endereço da resposta é ignorado
        assertEquals("https://github.com/nabikendo/socrative-search-lab/releases/download/v1.8.0/Atlas-Android-1.8.0.apk", found.url);
    }

    @Test public void naoAvisaSemApkPronto() throws Exception {
        assertNull(UpdateCheck.parse(release("v1.8.0", "", "Atlas-Linux.zip", "uploaded")));
        assertNull(UpdateCheck.parse(release("v1.8.0", "", "Atlas-Android-1.8.0.apk", "starter")));
        assertNull(UpdateCheck.parse(release("v1.8.0", "", "Atlas-Android-1.7.0.apk", "uploaded")));
        assertNull(UpdateCheck.parse(release("matrizes-2026", "", "Atlas-Android-matrizes-2026.apk", "uploaded")));
        assertNull(UpdateCheck.parse("{\"tag_name\":\"v1.8.0\",\"prerelease\":true,\"assets\":[]}"));
        assertNull(UpdateCheck.parse("{\"tag_name\":\"v1.8.0\",\"draft\":true,\"assets\":[]}"));
    }

    @Test public void guardaASomaDoArquivoParaConferirDepoisDeBaixar() throws Exception {
        String sum = "0f".repeat(32);
        String json = release("v1.8.0", "", "Atlas-Android-1.8.0.apk", "uploaded").replace("\"size\":72610923", "\"size\":72610923,\"digest\":\"sha256:" + sum.toUpperCase(java.util.Locale.ROOT) + "\"");
        assertEquals(sum, UpdateCheck.parse(json).sha256);
        assertEquals("", UpdateCheck.parse(release("v1.8.0", "", "Atlas-Android-1.8.0.apk", "uploaded")).sha256);
        assertEquals("", UpdateCheck.sha256("md5:123"));
        assertEquals("", UpdateCheck.sha256("sha256:" + sum + "0"));
        assertEquals("", UpdateCheck.sha256(null));
    }

    @Test public void consultaUmaVezPorDiaETentaDeNovoEmUmaHora() {
        long now = 1_800_000_000_000L;
        long hour = 3600_000L;
        assertTrue(UpdateCheck.due(now, 0, 0));
        assertFalse(UpdateCheck.due(now, now - 23 * hour, now - 23 * hour));
        assertTrue(UpdateCheck.due(now, now - 24 * hour, now - 24 * hour));
        assertFalse("falhou há meia hora", UpdateCheck.due(now, 0, now - hour / 2));
        assertTrue("falhou há uma hora", UpdateCheck.due(now, 0, now - hour));
        assertTrue("relógio voltou", UpdateCheck.due(now, now + hour, now + hour));
    }
}
