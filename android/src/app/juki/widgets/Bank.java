package app.juki.widgets;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.regex.Pattern;

/** Lê só os avisos dos apps escolhidos na tela de início, e só os que trazem um valor em reais. */
public class Bank extends NotificationListenerService {
    private static final Pattern MONEY = Pattern.compile("R\\$\\s*\\d");

    @Override public void onNotificationPosted(StatusBarNotification n) {
        Store s = new Store(this);
        if (!s.ready() || !s.banks().contains(n.getPackageName())) return;
        Notification it = n.getNotification();
        if ((it.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle x = it.extras;
        String title = text(x, Notification.EXTRA_TITLE), big = text(x, Notification.EXTRA_BIG_TEXT), body = big.isEmpty() ? text(x, Notification.EXTRA_TEXT) : big;
        if (!MONEY.matcher(title + " " + body).find()) return;
        // O mesmo aviso chega de novo quando o banco o atualiza.
        String same = n.getKey() + "|" + it.when + "|" + (title + body).hashCode();
        if (same.equals(s.seen())) return;
        s.seen(same);
        s.push(Net.ask("o", "aviso", "titulo", title, "texto", body, "fuso", java.util.TimeZone.getDefault().getID()));
        Sync.soon(this);
    }
    private static String text(Bundle x, String key) { CharSequence t = x.getCharSequence(key); return t == null ? "" : t.toString().trim(); }
}
