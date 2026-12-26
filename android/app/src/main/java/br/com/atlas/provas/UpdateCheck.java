package br.com.atlas.provas;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Descobre se saiu uma versão nova do app: lê a última versão estável na página de releases do Atlas.
 * Só avisa quando o APK já está anexado (quem baixa e instala é AppUpdate). Não envia nenhum dado do aparelho, das turmas ou das provas.
 */
final class UpdateCheck {
    static final String API = "https://api.github.com/repos/nabikendo/socrative-search-lab/releases/latest";
    static final String DOWNLOADS = "https://github.com/nabikendo/socrative-search-lab/releases/download/";
    /** Uma consulta por dia; sem Internet (como na rede da sala), tenta de novo depois de uma hora. */
    static final long EVERY_MS = 24 * 3600_000L;
    static final long RETRY_MS = 3600_000L;
    private static final int MAX_BYTES = 1024 * 1024;
    private static final Pattern VERSION = Pattern.compile("(\\d{1,6})\\.(\\d{1,6})\\.(\\d{1,6})(-[0-9A-Za-z.-]+)?");

    private UpdateCheck() { }

    static final class Release {
        final String version;
        final String url;
        final long bytes;
        /** SHA-256 do arquivo, em hexadecimal; vazio se a página não informou. */
        final String sha256;
        Release(String version, String url, long bytes, String sha256) { this.version = version; this.url = url; this.bytes = bytes; this.sha256 = sha256; }
    }

    static boolean due(long now, long lastSuccess, long lastTry) {
        // relógio do aparelho atrasado depois da última consulta: consulta de novo
        if (lastSuccess > now || lastTry > now) return true;
        return now - lastSuccess >= EVERY_MS && now - lastTry >= RETRY_MS;
    }

    /** "1.10.0" é mais nova que "1.9.2"; "1.8.0" é mais nova que "1.8.0-beta.1". Texto que não é versão nunca avisa. */
    static boolean newer(String candidate, String installed) {
        Matcher a = VERSION.matcher(candidate == null ? "" : candidate);
        Matcher b = VERSION.matcher(installed == null ? "" : installed);
        if (!a.matches() || !b.matches()) return false;
        for (int i = 1; i <= 3; i++) {
            int order = Integer.compare(Integer.parseInt(a.group(i)), Integer.parseInt(b.group(i)));
            if (order != 0) return order > 0;
        }
        return a.group(4) == null && b.group(4) != null;
    }

    /** A versão estável com o APK pronto para baixar, ou null (sem APK ainda, rascunho ou pré-lançamento). */
    static Release parse(String json) throws JSONException {
        JSONObject release = new JSONObject(json);
        if (release.optBoolean("draft") || release.optBoolean("prerelease")) return null;
        String version = release.getString("tag_name").replaceFirst("^v", "");
        JSONArray assets = release.optJSONArray("assets");
        if (!VERSION.matcher(version).matches() || assets == null) return null;
        String name = "Atlas-Android-" + version + ".apk";
        for (int i = 0; i < assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            if (!name.equals(asset.optString("name")) || !"uploaded".equals(asset.optString("state"))) continue;
            // o endereço é montado aqui: o app nunca abre um endereço que veio na resposta
            return new Release(version, address(version), asset.optLong("size"), sha256(asset.optString("digest")));
        }
        return null;
    }

    static String address(String version) { return DOWNLOADS + "v" + version + "/Atlas-Android-" + version + ".apk"; }

    /** "sha256:abc…" → "abc…"; qualquer outra coisa → vazio. */
    static String sha256(String digest) {
        String value = digest == null ? "" : digest.toLowerCase(java.util.Locale.ROOT);
        return value.matches("sha256:[0-9a-f]{64}") ? value.substring(7) : "";
    }

    static Release fetch(String api) throws IOException, JSONException {
        HttpURLConnection connection = (HttpURLConnection) new URL(api).openConnection();
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(8000);
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("User-Agent", "Atlas-Android");
        try {
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                byte[] buffer = new byte[16384];
                for (int read; (read = input.read(buffer)) > 0; ) {
                    body.write(buffer, 0, read);
                    if (body.size() > MAX_BYTES) throw new IOException("resposta grande demais");
                }
                return parse(new String(body.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            connection.disconnect();
        }
    }
}
