package app.juki.widgets;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/** A única tela do app: ligar com a chave, pôr os cartões e escolher o app do banco. */
public class Setup extends Activity {
    private Store s;

    @Override protected void onCreate(Bundle old) { super.onCreate(old); s = new Store(this); }
    @Override protected void onResume() { super.onResume(); show(); }

    private void show() {
        LinearLayout box = Ui.column(this, 20);
        Ui.head(box, "pearl");
        if (!s.ready()) connect(box); else ready(box);
        ScrollView all = new ScrollView(this); all.setFillViewport(true); all.addView(box); all.setClipToPadding(false);
        all.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets i) { v.setPadding(0, i.getSystemWindowInsetTop(), 0, i.getSystemWindowInsetBottom()); return i; } });
        setContentView(all);
    }
    private void connect(LinearLayout box) {
        Ui.note(box, "No site do pearl, abra Ajustes, Celular, e crie a chave de Widgets. Copie e cole aqui.");
        final EditText key = Ui.field(box, "juki_…", ""); key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        final EditText site = Ui.field(box, "Endereço do pearl", s.site()); site.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        final Button go = Ui.button(box, "Ligar", true); final TextView say = Ui.note(box, "");
        go.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            final String k = key.getText().toString().replaceAll("(?i)^\\s*bearer\\s+", "").replaceAll("\\s", ""), at = site.getText().toString().trim().replaceAll("/+$", "");
            if (!k.matches("juki_[0-9a-f]{48}")) { say.setText(Widgets.low("Essa chave parece incompleta. Copie de novo no site.")); return; }
            if (!at.matches("https://[A-Za-z0-9.-]+")) { say.setText(Widgets.low("O endereço precisa começar com https://")); return; }
            go.setEnabled(false); say.setText(Widgets.low("Conferindo"));
            new Thread(new Runnable() { @Override public void run() {
                s.connect(k, at); String problem = null;
                try {
                    Net.Answer a = Net.send(s, Net.ask("o", "tela"));
                    if (a.ok()) { new JSONObject(a.text()); s.board(a.text()); } else problem = a.code == 401 ? "O pearl não aceitou essa chave. Use a de Widgets, que ainda não foi cancelada." : "O pearl respondeu com erro. Tente de novo daqui a pouco.";
                } catch (IOException e) { problem = "Sem internet agora."; } catch (JSONException e) { problem = "Esse endereço não é o do pearl."; }
                if (problem != null) s.connect("", at);
                final String bad = problem;
                runOnUiThread(new Runnable() { @Override public void run() { if (isDestroyed()) return; if (bad != null) { say.setText(Widgets.low(bad)); go.setEnabled(true); } else { Sync.soon(Setup.this); Widgets.draw(Setup.this); show(); } } });
            } }).start();
        } });
    }
    private void ready(LinearLayout box) {
        Ui.note(box, "Ligado." + (s.note().isEmpty() ? "" : " Última resposta: " + s.note() + ".") + (s.waiting() > 0 ? " " + s.waiting() + " esperando internet." : ""));
        Ui.head(box, "Cartões");
        Ui.note(box, "Toque para pôr na tela de início. Segurando o cartão lá, dá para mudar o tamanho.");
        final AppWidgetManager m = getSystemService(AppWidgetManager.class); final boolean pin = m.isRequestPinAppWidgetSupported();
        if (!pin) Ui.note(box, "Seu celular não deixa pôr por aqui. Segure um espaço vazio da tela de início e procure pearl em Widgets.");
        else for (int i = 0; i < Widgets.ALL.length; i++) { final Class<?> w = Widgets.ALL[i]; Ui.button(box, Widgets.NAMES[i], false).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { m.requestPinAppWidget(new ComponentName(Setup.this, w), null, null); } }); }
        Ui.head(box, "Avisos do banco");
        final boolean may = allowed(); Set<String> banks = s.banks();
        Ui.note(box, "Opcional. Quando o banco avisa uma compra, ela aparece em Dinheiro, em Para conferir. Só avisos do app que você escolher e com valor em reais saem do celular.");
        Ui.button(box, banks.isEmpty() ? "Escolher o app do banco" : "Lendo: " + names(banks), false).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { choose(); } });
        if (!banks.isEmpty() && !may) {
            Ui.note(box, "Falta permitir. Se aparecer Configuração restrita, abra as informações do app, toque nos três pontos e em Permitir configurações restritas, e volte aqui.");
            Ui.button(box, "Permitir leitura dos avisos", true).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { go(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); } });
        }
        Ui.head(box, "Se os cartões pararem");
        Ui.note(box, "Nas informações do app, em Bateria, escolha Sem restrições.");
        Ui.button(box, "Informações do app", false).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { go(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } });
        Ui.button(box, "Desligar deste celular", false).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            new AlertDialog.Builder(Setup.this).setMessage("Apaga a chave e o que está guardado neste app. Suas coisas no pearl continuam lá.").setPositiveButton("Desligar", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int n) { s.forget(); Widgets.draw(Setup.this); show(); } }).setNegativeButton("Voltar", null).show();
        } });
    }
    private void go(Intent i) { try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { new AlertDialog.Builder(this).setMessage("Abra os Ajustes do celular e procure por pearl.").setPositiveButton("Certo", null).show(); } }
    private boolean allowed() { String on = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners"); return on != null && on.contains(getPackageName() + "/"); }
    private String names(Set<String> apps) { StringBuilder b = new StringBuilder(); for (String a : apps) { if (b.length() > 0) b.append(", "); try { b.append(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(a, 0))); } catch (android.content.pm.PackageManager.NameNotFoundException e) { b.append(a); } } return b.toString(); }
    private void choose() {
        final List<String[]> apps = new ArrayList<>(); final Set<String> on = s.banks(), had = new java.util.HashSet<>();
        for (ResolveInfo r : getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) { String p = r.activityInfo.packageName; if (!p.equals(getPackageName()) && had.add(p)) apps.add(new String[] { String.valueOf(r.loadLabel(getPackageManager())), p }); }
        Collections.sort(apps, new Comparator<String[]>() { @Override public int compare(String[] a, String[] b) { return a[0].compareToIgnoreCase(b[0]); } });
        String[] labels = new String[apps.size()]; boolean[] checked = new boolean[apps.size()];
        for (int i = 0; i < labels.length; i++) { labels[i] = apps.get(i)[0]; checked[i] = on.contains(apps.get(i)[1]); }
        new AlertDialog.Builder(this).setTitle("App do banco").setMultiChoiceItems(labels, checked, new DialogInterface.OnMultiChoiceClickListener() { @Override public void onClick(DialogInterface d, int i, boolean yes) { if (yes) on.add(apps.get(i)[1]); else on.remove(apps.get(i)[1]); } })
            .setPositiveButton("Pronto", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int n) { s.banks(on); show(); } }).setNegativeButton("Voltar", null).show();
    }
}
