package app.juki.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Os cartões da tela de início. Todos desenham a mesma resposta guardada; nenhum calcula nada aqui. */
public abstract class Widgets extends AppWidgetProvider {
    public static class Today extends Widgets { } public static class Now extends Widgets { } public static class Care extends Widgets { } public static class Us extends Widgets { }
    public static class Plan extends Widgets { } public static class Kpop extends Widgets { } public static class Money extends Widgets { } public static class Quick extends Widgets { } public static class Water extends Widgets { } public static class House extends Widgets { }
    static final Class<?>[] ALL = { Today.class, Now.class, Care.class, Us.class, Plan.class, Kpop.class, Money.class, Quick.class, Water.class, House.class };
    static final String[] NAMES = { "Hoje", "Uma coisa agora", "Hábitos", "us", "Próximo plano", "K-pop", "Dinheiro", "Anotar", "Água", "Casa" };

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, view(c, getClass(), m.getAppWidgetOptions(id))); Sync.soon(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { m.updateAppWidget(id, view(c, getClass(), o)); }

    static void draw(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        for (Class<?> w : ALL) for (int id : m.getAppWidgetIds(new ComponentName(c, w))) m.updateAppWidget(id, view(c, w, m.getAppWidgetOptions(id)));
    }

    /** O pearl é todo em minúsculas. Só o que aparece muda; o que foi escrito continua guardado como está. */
    static String low(String t) { return t.toLowerCase(new Locale("pt", "BR")); }

    static RemoteViews view(Context c, Class<?> w, Bundle o) { return new Card(c, w, o).build(); }

    private static final class Card {
        final Context c; final Class<?> w; final Store s; final RemoteViews v; final int width, height, room;
        Card(Context c, Class<?> w, Bundle o) {
            this.c = c; this.w = w; s = new Store(c); v = new RemoteViews(c.getPackageName(), R.layout.card);
            width = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180); height = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 130);
            room = height - 28 - 22; // margens e título
            v.removeAllViews(R.id.body);
        }
        RemoteViews build() {
            if (!s.ready()) { title("pearl", ""); big("Toque para ligar", ""); v.setOnClickPendingIntent(android.R.id.background, screen(Setup.class, "")); return v; }
            if (w == Quick.class) { quick(); return v; }
            JSONObject b = s.board();
            if (b == null) { title("pearl", ""); big(s.note().isEmpty() ? "Buscando" : s.note(), s.note().isEmpty() ? "" : "Toque para tentar"); v.setOnClickPendingIntent(android.R.id.background, tap("tela", "", null)); return v; }
            if (w == Today.class) today(b); else if (w == Now.class) now(b); else if (w == Care.class) care(b); else if (w == Us.class) us(b);
            else if (w == Plan.class) plan(b); else if (w == Kpop.class) kpop(b); else if (w == Water.class) water(b); else if (w == House.class) house(b); else money(b);
            return v;
        }

        void today(JSONObject b) {
            JSONArray t = b.optJSONArray("tasks"); JSONObject next = b.optJSONObject("next");
            title("Hoje", ""); open("/");
            int left = Math.max(1, (room - (next != null ? 38 : 0)) / 34), n = t == null ? 0 : t.length();
            if (n == 0 && next == null) { big(b.optBoolean("any") ? "Tudo feito" : "Nada marcado", ""); return; }
            for (int i = 0; i < n && i < left; i++) {
                JSONObject x = t.optJSONObject(i); check(x.optString("key"), x.optString("title"), x.optString("time"));
            }
            if (next != null && (room >= 70 || n == 0)) line(next.optString("title"), next.optString("when"), "");
        }
        void now(JSONObject b) {
            JSONArray list = b.optJSONArray("now"); Set<String> skip = s.skipped(); JSONObject x = null; int n = list == null ? 0 : list.length();
            for (int i = 0; i < n && x == null; i++) if (!skip.contains(list.optJSONObject(i).optString("key"))) x = list.optJSONObject(i);
            title("Agora", ""); open("/");
            if (!b.isNull("busy") && !b.optString("busy").isEmpty()) { big(b.optString("busy"), ""); return; }
            if (x == null) { big(n > 0 ? "Era só isso por agora" : "Nada pendente", ""); if (n > 0 && room >= 80) { RemoteViews p = part(R.layout.pair); button(p, "Ver de novo", tap("recomecar", "", null), false); add(p); } return; }
            big(x.optString("title"), x.has("step") ? x.optString("step") : x.has("minutes") ? x.optInt("minutes") + " min" : "");
            RemoteViews p = part(R.layout.pair); String key = x.optString("key");
            button(p, busy("feito", key) ? "…" : "Feito", tap("feito", key, null), true); button(p, "Outra", tap("outra", key, null), false); add(p);
        }
        void care(JSONObject b) {
            JSONArray h = b.optJSONArray("care"); int n = h == null ? 0 : h.length(), cols = width >= 200 ? 2 : 1, max = Math.max(1, (room + 8) / 38) * cols;
            title("Hábitos", ""); open("/habitos");
            if (n == 0) { big("Nenhum para hoje", ""); return; }
            RemoteViews p = null;
            for (int i = 0; i < n && i < max; i++) {
                JSONObject x = h.optJSONObject(i); boolean done = x.optBoolean("done"); if (i % cols == 0) p = part(R.layout.pair);
                RemoteViews r = part(done ? R.layout.chip_on : R.layout.chip);
                r.setTextViewText(R.id.text, low(x.optString("name"))); r.setTextViewText(R.id.when, busy("cuidado", x.optString("id")) ? "…" : x.has("target") ? x.optInt("amount") + "/" + x.optInt("target") : done ? "✓" : "");
                r.setContentDescription(R.id.row, x.optString("name") + (done ? ", feito" : ", ainda não")); r.setOnClickPendingIntent(R.id.row, tap("cuidado", x.optString("id"), null));
                p.addView(R.id.row, r);
                if (i % cols == cols - 1) { add(p); p = null; }
            }
            if (p != null) { p.addView(R.id.row, part(R.layout.blank)); add(p); }
        }
        void water(JSONObject b) {
            JSONObject a = b.optJSONObject("water"); title("Água", ""); open("/habitos");
            if (a == null || !a.optBoolean("ready")) { big("Anote o primeiro copo", "em Hábitos, no pearl"); return; }
            int ml = a.optInt("ml"), goal = Math.max(1, a.optInt("goal")); boolean full = ml >= goal;
            // Baixinho demais para os botões: fica só a conta, e o toque abre Hábitos.
            big(a.optString("now"), full ? "meta completa" : "de " + a.optString("of"));
            if (room < 90) return;
            RemoteViews bar = part(R.layout.bar); bar.setProgressBar(R.id.bar, goal, Math.min(ml, goal), false); add(bar);
            RemoteViews p = part(R.layout.pair); int[] cups = { 250, 500, 750 };
            for (int i = 0; i < (width >= 200 ? 3 : 2); i++) button(p, busy("agua", "") ? "…" : cups[i] + " ml", tap("agua", "", String.valueOf(cups[i])), false);
            add(p);
        }
        void house(JSONObject b) {
            JSONObject h = b.optJSONObject("house"); JSONArray t = h == null ? null : h.optJSONArray("items"); int n = t == null ? 0 : t.length(), left = h == null ? 0 : h.optInt("left");
            title("Casa", ""); open("/casa");
            if (left == 0) { JSONObject x = n == 0 ? null : t.optJSONObject(0); big("Nada para hoje", x == null ? "" : "depois vem: " + x.optString("title")); return; }
            for (int i = 0, used = 0; i < n && used < Math.max(1, room / 34); i++) { JSONObject x = t.optJSONObject(i); if (x.optBoolean("now")) { check(x.optString("key"), x.optString("title"), width >= 200 ? x.optString("room") : ""); used++; } }
        }
        void us(JSONObject b) {
            JSONObject u = b.optJSONObject("us"), post = u == null ? null : u.optJSONObject("post"); open("/us");
            if (u == null) { title("us", ""); big("Ainda não está ligado", ""); return; }
            title(u.optString("name"), post == null ? "" : post.optString("when"));
            if (post == null) { big("Nada novo", ""); }
            else {
                RemoteViews r = part(R.layout.post); File f = Sync.photoFile(c, post.optString("photo", "")); boolean pic = width >= 200 && post.has("photo") && f.exists(); String text = post.optString("text");
                r.setTextViewText(R.id.text, low(text.isEmpty() ? "Mandou uma foto" : text));
                if (pic) { r.setImageViewBitmap(R.id.photo, BitmapFactory.decodeFile(f.getPath())); r.setViewVisibility(R.id.photo, View.VISIBLE); }
                add(r);
            }
            if (room < 76) return;
            RemoteViews p = part(R.layout.pair); String[] faces = { "❤️", "🦇", "😂", "👀" };
            for (int i = 0; i < (width >= 200 ? 4 : 3); i++) { String id = post == null ? "" : post.optString("id"), o = post == null ? "us" : "reagir"; if (post == null && i > 0) break; button(p, post == null ? "Pensei em você 🖤" : faces[i], tap(o, id, post == null ? "Pensei em você 🖤" : faces[i]), false); }
            add(p);
        }
        void plan(JSONObject b) {
            JSONObject u = b.optJSONObject("us"), p = u == null ? null : u.optJSONObject("plan"); boolean low = room < 46; title(low ? "Plano" : "Próximo plano", low && p != null ? p.optString("when") : ""); open("/us/planos");
            big(p == null ? "Nenhum marcado" : p.optString("title"), p == null || low ? "" : p.optString("when"));
        }
        void kpop(JSONObject b) {
            JSONArray k = b.optJSONArray("kpop"); int n = k == null ? 0 : k.length(); title("Vem aí no K-pop", ""); open("/kpop");
            if (n == 0) big("Nada por perto", "");
            for (int i = 0; i < n && i < Math.max(1, room / 38); i++) { JSONObject x = k.optJSONObject(i); boolean who = !x.optString("who").isEmpty(); line(who ? x.optString("who") : x.optString("name"), who ? x.optString("name") : "", x.optString("when")); }
        }
        void money(JSONObject b) {
            JSONObject bank = b.optJSONObject("bank"), x = bank == null ? null : bank.optJSONObject("first"), m = b.optJSONObject("money"); open("/dinheiro");
            if (x == null) { title(m == null ? "Dinheiro" : m.optString("label"), ""); big(m == null ? "" : m.optString("value"), "até o fim do mês"); return; }
            int n = bank.optInt("count"); title("Para conferir", n > 1 ? n + " novos" : "");
            big(x.optString("title"), (x.optBoolean("in") ? "entrou " : "") + x.optString("value"));
            if (room >= 76) { RemoteViews p = part(R.layout.pair); button(p, busy("ok", x.optString("id")) ? "…" : "Está certo", tap("ok", x.optString("id"), null), true); add(p); }
        }
        void quick() {
            title("Anotar", s.waiting() > 0 ? s.waiting() + " na fila" : ""); if (height < 84) v.setViewVisibility(R.id.head, View.GONE);
            RemoteViews p = part(R.layout.pair); button(p, "Nota", screen(Write.class, "nota"), true); button(p, "Gasto", screen(Write.class, "gasto"), false); if (width >= 170) button(p, "us", screen(Write.class, "us"), false); add(p);
        }

        /* ---------- peças ---------- */
        void title(String t, String side) {
            String note = s.note(); long old = System.currentTimeMillis() - s.at();
            if (!note.isEmpty()) side = note; else if (side.isEmpty() && s.at() > 0 && old > 3 * 3_600_000L) side = "de " + new SimpleDateFormat(old > 20 * 3_600_000L ? "dd/MM" : "HH'h'mm", Locale.ROOT).format(new Date(s.at()));
            v.setTextViewText(R.id.title, low(t)); v.setTextViewText(R.id.side, low(side));
            if (s.ready() && w != Quick.class) v.setOnClickPendingIntent(R.id.head, tap("tela", "", null));
        }
        /** Uma tarefa com o círculo que marca como feita. */
        void check(String key, String text, String side) {
            RemoteViews r = part(R.layout.task); r.setTextViewText(R.id.text, low(text)); r.setTextViewText(R.id.when, busy("feito", key) ? "…" : low(side));
            r.setContentDescription(R.id.check, "Marcar como feito: " + text); r.setOnClickPendingIntent(R.id.check, tap("feito", key, null)); add(r);
        }
        void big(String text, String sub) { RemoteViews r = part(R.layout.big); r.setTextViewText(R.id.text, low(text)); r.setTextViewText(R.id.sub, low(sub)); r.setViewVisibility(R.id.sub, sub.isEmpty() ? View.GONE : View.VISIBLE); if (room < 60) r.setInt(R.id.text, "setMaxLines", 1); add(r); }
        void line(String text, String sub, String when) { RemoteViews r = part(R.layout.line); r.setTextViewText(R.id.text, low(text)); r.setTextViewText(R.id.sub, low(sub)); r.setViewVisibility(R.id.sub, sub.isEmpty() ? View.GONE : View.VISIBLE); r.setTextViewText(R.id.when, low(when)); add(r); }
        void button(RemoteViews into, String text, PendingIntent go, boolean main) { RemoteViews r = part(main ? R.layout.button_main : R.layout.button); r.setTextViewText(R.id.text, low(text)); r.setOnClickPendingIntent(R.id.row, go); into.addView(R.id.row, r); }
        RemoteViews part(int layout) { return new RemoteViews(c.getPackageName(), layout); }
        void add(RemoteViews r) { v.addView(R.id.body, r); }
        boolean busy(String what, String id) { return s.busy().equals(what + id); }
        void open(String path) { v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 0, new Intent(Intent.ACTION_VIEW, Uri.parse(s.site() + path)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags())); }
        PendingIntent screen(Class<?> a, String kind) { return PendingIntent.getActivity(c, 0, new Intent(c, a).setData(Uri.parse("juki:" + kind)).putExtra("kind", kind).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags()); }
        PendingIntent tap(String o, String id, String text) {
            Uri one = new Uri.Builder().scheme("juki").authority(o).appendPath(id).appendPath(text == null ? "" : text).build();
            return PendingIntent.getBroadcast(c, 0, new Intent(c, Tap.class).setData(one).putExtra("o", o).putExtra("id", id).putExtra("texto", text).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), flags());
        }
        static int flags() { return PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE; }
    }
}
