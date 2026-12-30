package br.com.atlas.provas;

import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.widget.LinearLayout;

/**
 * Cada permissão do manifesto, para que serve e se está concedida. Só leitura: conceder ou tirar é nas
 * configurações do Android, e nenhuma daqui é pedida para o aluno entrar na prova.
 */
public class PermissionsActivity extends HigActivity {
    /** Nome técnico, nome simples e o porquê. A ordem é a do AndroidManifest.xml. */
    static final String[][] PERMISSIONS = {
        {"android.permission.INTERNET", "Internet e rede local", "Falar com o Atlas do computador e atender os alunos na rede da sala."},
        {"android.permission.ACCESS_NETWORK_STATE", "Estado da rede", "Saber se o aparelho está conectado ao Wi-Fi."},
        {"android.permission.ACCESS_WIFI_STATE", "Estado do Wi-Fi", "Descobrir o endereço deste aparelho na rede da sala."},
        {"android.permission.FOREGROUND_SERVICE", "Serviço em primeiro plano", "Manter o servidor da prova no ar com aviso fixo, para o Android não fechar no meio da aula."},
        {"android.permission.FOREGROUND_SERVICE_SPECIAL_USE", "Serviço de uso especial", "Declarar ao Android que o serviço é o servidor local de provas."},
        {"android.permission.POST_NOTIFICATIONS", "Notificações", "Mostrar o aviso fixo de que o Atlas está ligado para os alunos."},
        {"android.permission.WAKE_LOCK", "Manter o aparelho acordado", "Não deixar o servidor dormir com alunos respondendo."},
        {"android.permission.REQUEST_INSTALL_PACKAGES", "Instalar a própria atualização", "Abrir o instalador do Android para a versão nova baixada no app. O Android ainda pede a sua confirmação."},
        {"android.permission.WRITE_EXTERNAL_STORAGE", "Salvar em Downloads (Android antigo)", "Guardar planilhas e PDFs em Downloads/Atlas em aparelhos antigos (até o Android 9)."},
        {"android.permission.USE_BIOMETRIC", "Biometria", "Proteger só a tela de Ajustes, se você ligar a opção. Nunca a prova nem o painel."},
        {"android.permission.VIBRATE", "Vibração", "Vibrar de leve nos toques dos Ajustes, se você ligar a opção."},
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout column = column();
        backTitle(column, tr("Permissões"));

        LinearLayout box = group();
        for (int i = 0; i < PERMISSIONS.length; i++) {
            if (i > 0) box.addView(separator());
            String[] item = PERMISSIONS[i];
            box.addView(infoRow(item[1] + " — " + tr(granted(item[0]) ? "Concedida" : "Não concedida"), item[2]), fill());
        }
        column.addView(box, fill());
        column.addView(footer("Para conceder ou tirar uma permissão, use Configurações do Android › Aplicativos › Atlas › Permissões."));
    }

    private boolean granted(String permission) {
        // permissões normais (rede, vibração…) já vêm concedidas; as perigosas dependem da pessoa
        if (Build.VERSION.SDK_INT >= 33 && "android.permission.POST_NOTIFICATIONS".equals(permission)) {
            return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
        }
        if ("android.permission.WRITE_EXTERNAL_STORAGE".equals(permission) && Build.VERSION.SDK_INT > 28) return false;
        if ("android.permission.REQUEST_INSTALL_PACKAGES".equals(permission)) {
            return getPackageManager().canRequestPackageInstalls();
        }
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }
}
