package app.juki.widgets;

import android.app.Activity;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;

/** Janela pequena para escrever sem abrir o site. Sem internet, fica na fila e vai depois. */
public class Write extends Activity {
    @Override protected void onCreate(Bundle old) {
        super.onCreate(old);
        final String kind = getIntent().getStringExtra("kind") == null ? "nota" : getIntent().getStringExtra("kind");
        final boolean spend = kind.equals("gasto"), us = kind.equals("us");
        LinearLayout box = Ui.column(this, 18);
        Ui.head(box, spend ? "Gasto" : us ? "Mandar no us" : "Anotar");
        final EditText text = Ui.field(box, spend ? "mercado 45,90" : us ? "Escreva para o us" : "O que está na sua cabeça?", "");
        text.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | (spend ? 0 : InputType.TYPE_TEXT_FLAG_MULTI_LINE));
        if (!spend) text.setMaxLines(6);
        Button go = Ui.button(box, us ? "Mandar" : "Guardar", true);
        go.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            String t = text.getText().toString().trim();
            if (t.isEmpty()) { text.setError("Escreva alguma coisa"); return; }
            if (spend && !t.matches(".*\\d.*")) { text.setError("Falta o valor, como 45,90"); return; }
            new Store(Write.this).push(Net.ask("o", kind, "texto", t, "fuso", java.util.TimeZone.getDefault().getID()));
            Sync.soon(Write.this);
            Widgets.draw(Write.this);
            Toast.makeText(Write.this, us ? "Mandando" : "Guardado", Toast.LENGTH_SHORT).show();
            finish();
        } });
        setContentView(box);
        text.requestFocus();
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }
}
