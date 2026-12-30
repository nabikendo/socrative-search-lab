package br.com.atlas.provas;

/** Novidades ao atualizar: mostra uma vez quando a versão sobe; na primeira instalação não mostra nada. */
final class VersionNews {
    private VersionNews() { }

    /** lastSeen 0 = nunca abriu (instalação nova): guarda a versão sem mostrar diálogo. */
    static boolean shouldShow(long lastSeenVersionCode, long currentVersionCode) {
        return lastSeenVersionCode > 0 && currentVersionCode > lastSeenVersionCode;
    }
}
