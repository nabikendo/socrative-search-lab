package br.com.atlas.provas;

import android.content.Context;

import java.text.Normalizer;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Idioma das telas nativas do app (Ajustes e telas novas): dicionário simples pt→en, sem biblioteca.
 * O painel e a prova (páginas web) continuam em português — os Ajustes dizem isso no rodapé do Idioma.
 * Texto sem tradução aparece em português, nunca em branco.
 */
final class Texts {
    private static final Map<String, String> EN = new HashMap<>();

    static {
        // Ajustes: títulos e seções
        put("Ajustes", "Settings");
        put("‹ Voltar", "‹ Back");
        put("Voltar", "Back");
        put("Buscar no app", "Search in the app");
        put("Estilo", "Style");
        put("Ícone do app", "App icon");
        put("Tema", "Theme");
        put("Automático", "Automatic");
        put("Claro", "Light");
        put("Escuro", "Dark");
        put("Letra e contraste", "Text and contrast");
        put("Letra pequena", "Small text");
        put("Letra média", "Medium text");
        put("Letra grande", "Large text");
        put("Alto contraste", "High contrast");
        put("Modo compacto", "Compact mode");
        put("Taxa de atualização", "Refresh rate");
        put("Economia e movimento", "Battery saver and motion");
        put("Modo economia", "Battery saver");
        put("Reduzir animações", "Reduce animations");
        put("Privacidade e segurança", "Privacy and security");
        put("Privacidade na tela", "Screen privacy");
        put("Biometria nos Ajustes", "Biometrics for Settings");
        put("Sons e vibração", "Sounds and vibration");
        put("Sons", "Sounds");
        put("Vibração", "Vibration");
        put("Idioma", "Language");
        put("Português", "Portuguese");
        put("Configurações do app", "App settings");
        put("Exportar configurações", "Export settings");
        put("Importar configurações", "Import settings");
        put("Diagnóstico", "Diagnostics");
        put("Compartilhar diagnóstico", "Share diagnostics");
        put("Feedback", "Feedback");
        put("Enviar feedback", "Send feedback");
        put("Enviar feedback por e-mail", "Send feedback by email");
        put("Abrir issues no GitHub", "Open GitHub issues");
        put("Compartilhar o app", "Share the app");
        put("Aplicativo", "App");
        put("Buscar atualização", "Check for updates");
        put("Novidades das versões", "What's new in each version");
        put("Sobre e agradecimentos", "About and credits");
        put("Privacidade", "Privacy");
        put("Permissões", "Permissions");
        put("Rever boas-vindas", "See the welcome again");
        put("Boas-vindas", "Welcome");
        // rodapés dos Ajustes
        put("Automático acompanha o tema do aparelho. AMOLED é preto puro nas telas do app; no painel e na prova ele aparece como Escuro.",
            "Automatic follows the device theme. AMOLED is pure black in the app screens; in the panel and the exam it shows as Dark.");
        put("Só aparecem as taxas que este aparelho tem. Com o modo economia ligado, a tela fica em 60 Hz.",
            "Only rates this device supports are listed. With battery saver on, the screen stays at 60 Hz.");
        put("Economia força 60 Hz. Reduzir animações tira a animação de abertura do app.",
            "Battery saver forces 60 Hz. Reduce animations removes the app opening animation.");
        put("Privacidade na tela bloqueia captura de tela e esconde o app nos recentes. A biometria protege só esta tela de Ajustes, nunca a prova nem o painel.",
            "Screen privacy blocks screenshots and hides the app in recents. Biometrics protect only this Settings screen, never the exam or the panel.");
        put("Ao ligar, o app mostra um toque curto de demonstração. Vale nas interações dos Ajustes.",
            "Turning it on plays a short demo. It applies to interactions in Settings.");
        put("Vale para as telas do app. O painel e a prova continuam em português.",
            "Applies to the app screens. The panel and the exam remain in Portuguese.");
        put("Só as escolhas do app (tema, taxa, idioma…). Nunca dados de aluno, PIN ou endereço da rede.",
            "Only the app choices (theme, rate, language…). Never student data, PIN or network address.");
        put("O diagnóstico traz versão, aparelho, taxa da tela, tema e permissões. Nunca PIN, endereço, aluno ou gabarito.",
            "Diagnostics include version, device, screen rate, theme and permissions. Never PIN, address, student or answer key.");
        // telas novas
        put("Sobre", "About");
        put("Versão", "Version");
        put("Agradecimentos", "Credits");
        put("Licenças", "Licenses");
        put("Código e versões no GitHub", "Source code and releases on GitHub");
        put("Versões para baixar", "Downloads");
        put("Concedida", "Granted");
        put("Não concedida", "Not granted");
        put("Buscar", "Search");
        put("Pular", "Skip");
        put("Continuar", "Continue");
        put("Começar", "Get started");
        put("Conectar ao computador", "Connect to the computer");
        put("Ajustes do Atlas", "Atlas settings");
        put("OK", "OK");
        put("Cancelar", "Cancel");
        put("Autenticar", "Authenticate");
        put("Ajustes protegidos", "Settings protected");
        put("Confirme que é você para abrir os Ajustes.", "Confirm it's you to open Settings.");
        put("Usar PIN do aparelho", "Use device PIN");
        put("Liquid Glass é o visual da Apple. Material 3 é o do Android, com as cores do seu papel de parede.",
            "Liquid Glass is Apple's look. Material 3 is Android's, with your wallpaper colors.");
        put("Liquid Glass é o visual da Apple. Material 3 é o do Android.",
            "Liquid Glass is Apple's look. Material 3 is Android's.");
        put("O ícone da tela inicial muda quando você sai do app. Se o atalho sumir de lá, arraste o Atlas de novo da lista de apps.",
            "The home screen icon changes when you leave the app. If the shortcut disappears, drag Atlas again from the app list.");
        put("Vale neste aparelho, também na prova e no painel abertos por aqui. O alto contraste e o modo compacto aparecem só nessas páginas.",
            "Applies on this device, including the exam and panel opened here. High contrast and compact mode show only on those pages.");
        put("Nenhum navegador encontrado", "No browser found");
        put("Nenhum navegador encontrado para abrir a página.", "No browser found to open the page.");
    }

    private Texts() { }

    private static void put(String pt, String en) { EN.put(pt, en); }

    /** O idioma vale em inglês? "en" força; "auto" segue o aparelho; "pt" fica em português. */
    static boolean english(Context context) {
        String language = Appearance.text(Appearance.read(context), Appearance.LANGUAGE, "auto");
        if ("en".equals(language)) return true;
        if ("pt".equals(language)) return false;
        return "en".equals(Locale.getDefault().getLanguage());
    }

    /** Sem acento e em minúsculas, para "atualizacao" achar "atualização" na busca. */
    static String plain(String text) {
        return Normalizer.normalize(text == null ? "" : text, Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).trim();
    }

    static String tr(Context context, String pt) {
        if (!english(context)) return pt;
        String en = EN.get(pt);
        return en == null ? pt : en;
    }
}
