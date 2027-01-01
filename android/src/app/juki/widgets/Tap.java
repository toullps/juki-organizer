package app.juki.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** Um toque num cartão. Marca só o que foi tocado e recebe a tela nova na mesma resposta. */
public class Tap extends BroadcastReceiver {
    @Override public void onReceive(final Context c, Intent i) {
        final Store s = new Store(c);
        final String what = i.getStringExtra("o"), id = i.getStringExtra("id"), text = i.getStringExtra("texto");
        if (what == null) return;
        if (what.equals("outra")) { s.skip(id); Widgets.draw(c); return; }
        if (what.equals("recomecar")) { s.unskip(); Widgets.draw(c); return; }
        final PendingResult wait = goAsync();
        new Thread(new Runnable() { @Override public void run() {
            try {
                s.busy(what + id); Widgets.draw(c);
                if (what.equals("tela")) { if (!Sync.run(c)) Sync.soon(c); return; }
                JSONObject ask = Net.ask("o", what, "id", id, "texto", text, "tela", "1", "virar", what.equals("cuidado") ? "1" : null);
                Net.Answer a = Net.send(s, ask);
                if (!a.ok()) s.note(Net.problem(a));
                else if (what.equals("us") || what.equals("reagir")) s.note(a.text().startsWith("O us") ? "us desligado" : "Enviado");
                else { try { new JSONObject(a.text()); s.board(a.text()); } catch (JSONException e) { s.note("Tente de novo"); } }
            } catch (IOException e) { s.note("Sem internet"); } finally { s.busy(""); Widgets.draw(c); wait.finish(); }
        } }).start();
    }
}
