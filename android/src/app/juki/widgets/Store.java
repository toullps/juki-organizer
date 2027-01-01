package app.juki.widgets;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O que fica neste aparelho: a chave, a última tela recebida e a fila do que ainda não foi enviado. */
final class Store {
    static final String SITE = "https://juki-organizer.pages.dev";
    private static final Object LOCK = new Object();
    private final SharedPreferences p;

    Store(Context c) { p = c.getApplicationContext().getSharedPreferences("juki", Context.MODE_PRIVATE); }

    String key() { return p.getString("key", ""); }
    /** Quem ligou no endereço de teste passa sozinho para o definitivo. As chaves valem nos dois. */
    String site() { String at = p.getString("site", SITE); return at.endsWith(".juki-organizer.pages.dev") ? SITE : at; }
    boolean ready() { return !key().isEmpty(); }
    void connect(String key, String site) { p.edit().putString("key", key).putString("site", site).remove("board").remove("note").apply(); }
    void forget() { p.edit().clear().apply(); }

    JSONObject board() { try { return new JSONObject(p.getString("board", "")); } catch (JSONException e) { return null; } }
    void board(String json) { p.edit().putString("board", json).putLong("at", System.currentTimeMillis()).remove("note").apply(); }
    long at() { return p.getLong("at", 0); }
    /** Recado curto no canto dos cartões: "sem internet", "enviado". */
    String note() { return p.getString("note", ""); }
    void note(String text) { p.edit().putString("note", text).apply(); }
    String busy() { return p.getString("busy", ""); }
    void busy(String what) { p.edit().putString("busy", what).apply(); }

    Set<String> skipped() { Set<String> out = new HashSet<>(); for (String s : p.getStringSet("skip", new HashSet<String>())) { int i = s.indexOf('|'); if (Long.parseLong(s.substring(0, i)) > System.currentTimeMillis()) out.add(s.substring(i + 1)); } return out; }
    void skip(String key) { Set<String> now = new HashSet<>(); long until = System.currentTimeMillis() + 2 * 3_600_000L; for (String s : skipped()) now.add(until + "|" + s); now.add(until + "|" + key); p.edit().putStringSet("skip", now).apply(); }
    void unskip() { p.edit().remove("skip").apply(); }

    Set<String> banks() { return new HashSet<>(p.getStringSet("banks", new HashSet<String>())); }
    void banks(Set<String> apps) { p.edit().putStringSet("banks", new HashSet<>(apps)).apply(); }
    String seen() { return p.getString("seen", ""); }
    void seen(String mark) { p.edit().putString("seen", mark).apply(); }

    private JSONArray queue() { try { return new JSONArray(p.getString("queue", "[]")); } catch (JSONException e) { return new JSONArray(); } }
    void push(JSONObject ask) { synchronized (LOCK) { JSONArray q = queue(); q.put(ask); p.edit().putString("queue", q.toString()).commit(); } }
    JSONObject first() { synchronized (LOCK) { return queue().optJSONObject(0); } }
    void drop() { synchronized (LOCK) { JSONArray q = queue(); q.remove(0); p.edit().putString("queue", q.toString()).commit(); } }
    int waiting() { synchronized (LOCK) { return queue().length(); } }
}
