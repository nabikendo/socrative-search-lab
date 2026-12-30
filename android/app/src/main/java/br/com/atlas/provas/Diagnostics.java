package br.com.atlas.provas;

import java.util.Locale;

/**
 * Texto de diagnóstico para compartilhar/enviar no feedback. Só entra o que está nos parâmetros, todos seguros:
 * versão, aparelho, taxa da tela, tema, servidor ligado/desligado e permissões. Nunca PIN, endereço da rede,
 * nome de aluno, gabarito ou resultado — quem chama não tem como passar isso para cá.
 */
final class Diagnostics {
    private Diagnostics() { }

    static String text(String versionName, long versionCode, String androidRelease, int sdk, String model,
                       float refreshRate, String theme, boolean serverOn, String permissions) {
        StringBuilder out = new StringBuilder();
        out.append("Diagnóstico do Atlas\n");
        out.append("Versão do app: ").append(versionName).append(" (").append(versionCode).append(")\n");
        out.append("Android: ").append(androidRelease).append(" (API ").append(sdk).append(")\n");
        out.append("Aparelho: ").append(model).append("\n");
        out.append("Taxa da tela: ").append(refreshRate > 0 ? String.format(Locale.ROOT, "%.0f Hz", refreshRate) : "desconhecida").append("\n");
        out.append("Tema: ").append(theme).append("\n");
        out.append("Servidor neste aparelho: ").append(serverOn ? "ligado" : "desligado").append("\n");
        out.append("Permissões: ").append(permissions).append("\n");
        return out.toString();
    }
}
