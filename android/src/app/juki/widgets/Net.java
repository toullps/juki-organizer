package app.juki.widgets;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/** Conversa com a porta do pearl. A chave vai só no cabeçalho, nunca no endereço. */
final class Net {
    static final class Answer {
        final int code; final byte[] body;
        Answer(int code, byte[] body) { this.code = code; this.body = body; }
        boolean ok() { return code == 200; }
        String text() { return new String(body, StandardCharsets.UTF_8); }
    }
    private Net() { }

    static JSONObject ask(String... pairs) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i + 1 < pairs.length; i += 2) if (pairs[i + 1] != null) o.put(pairs[i], pairs[i + 1]); } catch (JSONException e) { throw new IllegalArgumentException(e); }
        return o;
    }
    static Answer send(Store s, JSONObject ask) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(s.site() + "/api/porta").openConnection();
        try {
            c.setConnectTimeout(8000); c.setReadTimeout(9000); c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST"); c.setDoOutput(true);
            c.setRequestProperty("Authorization", "Bearer " + s.key());
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] body = ask.toString().getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(body.length);
            c.getOutputStream().write(body);
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (in != null) { byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0 && out.size() < 3_000_000; ) out.write(b, 0, n); }
            return new Answer(code, out.toByteArray());
        } finally { c.disconnect(); }
    }
    static String problem(Answer a) { return a.code == 401 ? "Chave cancelada" : a.code == 429 ? "Limite do dia" : "Tente de novo"; }
}
