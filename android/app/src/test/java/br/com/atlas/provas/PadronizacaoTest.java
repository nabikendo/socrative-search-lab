package br.com.atlas.provas;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Padronização: escolha de FPS, novidades, whitelist do backup/aparência e diagnóstico sem dados sensíveis. */
public class PadronizacaoTest {
    private static final List<RefreshRate.Mode> MODES = Arrays.asList(
        new RefreshRate.Mode(1, 60f), new RefreshRate.Mode(2, 90f), new RefreshRate.Mode(3, 119.9f));

    @Test public void fpsAutomaticoDeixaOSistemaDecidir() {
        assertEquals(0, RefreshRate.chooseModeId(MODES, "auto", false));
        assertEquals(0, RefreshRate.chooseModeId(MODES, null, false));
        assertEquals(0, RefreshRate.chooseModeId(Collections.emptyList(), "120", false));
    }

    @Test public void fpsEscolheOMaisProximoSemPassar() {
        assertEquals(1, RefreshRate.chooseModeId(MODES, "60", false));
        assertEquals(2, RefreshRate.chooseModeId(MODES, "90", false));
        assertEquals(3, RefreshRate.chooseModeId(MODES, "120", false)); // 119,9 conta como 120
        // aparelho só com 60/90 e pedido de 120: fica no maior que existe, sem inventar modo
        assertEquals(2, RefreshRate.chooseModeId(MODES.subList(0, 2), "120", false));
        // pedido abaixo de todos os modos: sistema decide
        assertEquals(0, RefreshRate.chooseModeId(MODES.subList(1, 3), "60", false));
    }

    @Test public void fpsEconomiaForcaSessenta() {
        assertEquals(1, RefreshRate.chooseModeId(MODES, "120", true));
        assertEquals(1, RefreshRate.chooseModeId(MODES, "auto", true));
        // sem 60 no aparelho: a menor taxa que houver
        assertEquals(2, RefreshRate.chooseModeId(MODES.subList(1, 3), "120", true));
        assertEquals(Arrays.asList(60, 90, 120), RefreshRate.rates(MODES));
    }

    @Test public void novidadesSoAoAtualizar() {
        assertFalse(VersionNews.shouldShow(0, 1150)); // primeira instalação
        assertFalse(VersionNews.shouldShow(1150, 1150));
        assertFalse(VersionNews.shouldShow(1200, 1150)); // voltou de versão
        assertTrue(VersionNews.shouldShow(1140, 1150));
    }

    @Test public void backupSoEscolhasConhecidas() {
        String stored = "{\"theme\":\"amoled\",\"refreshRate\":\"120\",\"language\":\"en\",\"economy\":true,"
            + "\"biometric\":true,\"pin\":\"1234\",\"host\":\"192.168.0.25\",\"aluno\":\"Maria\",\"gabarito\":\"A\"}";
        String backup = Appearance.backupJson(stored);
        assertEquals("amoled", Appearance.text(backup, Appearance.THEME, ""));
        assertEquals("120", Appearance.text(backup, Appearance.REFRESH_RATE, ""));
        assertFalse(backup.contains("1234"));
        assertFalse(backup.contains("192.168"));
        assertFalse(backup.contains("Maria"));
        assertFalse(backup.contains("gabarito"));
        // importação: arquivo estranho ou vazio não entra; valores fora da whitelist caem fora
        assertNull(Appearance.importJson("lixo"));
        assertNull(Appearance.importJson("{\"pin\":\"1234\"}"));
        String imported = Appearance.importJson("{\"theme\":\"neon\",\"refreshRate\":\"240\",\"sounds\":true,\"host\":\"x\"}");
        assertEquals("{}", Appearance.merge("", "{\"theme\":\"neon\"}"));
        assertTrue(Appearance.flag(imported, Appearance.SOUNDS));
        assertEquals("", Appearance.text(imported, Appearance.REFRESH_RATE, ""));
    }

    @Test public void aparenciaNovaNaWhitelist() {
        String json = Appearance.merge("", "{\"refreshRate\":\"90\",\"language\":\"pt\",\"reduceMotion\":true,"
            + "\"screenPrivacy\":true,\"vibration\":false,\"economy\":\"sim\"}");
        assertEquals("90", Appearance.text(json, Appearance.REFRESH_RATE, ""));
        assertEquals("pt", Appearance.text(json, Appearance.LANGUAGE, ""));
        assertTrue(Appearance.flag(json, Appearance.REDUCE_MOTION));
        assertTrue(Appearance.flag(json, Appearance.SCREEN_PRIVACY));
        assertFalse(Appearance.flag(json, Appearance.ECONOMY)); // "sim" não é boolean
    }

    @Test public void ponteWebNaoVazaEscolhasDoApp() {
        String stored = "{\"theme\":\"amoled\",\"style\":\"material\",\"biometric\":true,\"language\":\"en\",\"refreshRate\":\"120\"}";
        String web = Appearance.webJson(stored);
        assertEquals("dark", Appearance.text(web, Appearance.THEME, "")); // AMOLED vira Escuro no painel
        assertFalse(web.contains("biometric"));
        assertFalse(web.contains("language"));
        assertFalse(web.contains("refreshRate"));
        // página mandando "dark" não apaga o AMOLED; "light" é escolha nova e vale
        assertEquals("amoled", Appearance.text(Appearance.mergeFromWeb(stored, "{\"theme\":\"dark\"}"), Appearance.THEME, ""));
        assertEquals("light", Appearance.text(Appearance.mergeFromWeb(stored, "{\"theme\":\"light\"}"), Appearance.THEME, ""));
        // página não liga biometria nem economia do app
        String merged = Appearance.mergeFromWeb("{}", "{\"biometric\":true,\"economy\":true,\"theme\":\"dark\"}");
        assertFalse(Appearance.flag(merged, Appearance.BIOMETRIC));
        assertFalse(Appearance.flag(merged, Appearance.ECONOMY));
        assertEquals("dark", Appearance.text(merged, Appearance.THEME, ""));
    }

    @Test public void diagnosticoSemCamposSensiveis() {
        String text = Diagnostics.text("1.15.0", 1150, "14", 34, "Samsung SM-X710", 90f, "AMOLED", false,
            "Internet e rede local: sim");
        assertTrue(text.contains("1.15.0"));
        assertTrue(text.contains("90 Hz"));
        assertTrue(text.contains("desligado"));
        String lower = text.toLowerCase();
        assertFalse(lower.contains("pin"));
        assertFalse(lower.contains("192.168"));
        assertFalse(lower.contains("aluno"));
        assertFalse(lower.contains("gabarito"));
    }

    @Test public void buscaSemAcento() {
        assertEquals("atualizacao", Texts.plain("Atualização"));
        assertEquals("boas-vindas", Texts.plain("Boas-vindas"));
    }
}
