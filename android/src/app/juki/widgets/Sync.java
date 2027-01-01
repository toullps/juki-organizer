package app.juki.widgets;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import org.json.JSONObject;

/** Manda a fila e busca a tela nova quando há internet. */
public class Sync extends JobService {
    private static final int NOW = 1, OFTEN = 2;

    static void soon(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        ComponentName me = new ComponentName(c, Sync.class);
        js.schedule(new JobInfo.Builder(NOW, me).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
        if (js.getPendingJob(OFTEN) == null) js.schedule(new JobInfo.Builder(OFTEN, me).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(30 * 60_000L).build());
    }
    @Override public boolean onStartJob(final JobParameters job) {
        new Thread(new Runnable() { @Override public void run() {
            boolean again = !Sync.run(Sync.this);
            Widgets.draw(Sync.this);
            jobFinished(job, again);
        } }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters job) { return true; }

    /** Falso quando vale tentar de novo mais tarde. */
    static synchronized boolean run(Context c) {
        Store s = new Store(c);
        if (!s.ready()) return true;
        try {
            for (JSONObject ask; (ask = s.first()) != null; ) {
                Net.Answer a = Net.send(s, ask);
                // Recusado de vez (texto vazio, por exemplo) sai da fila. Chave cancelada e falha do servidor ficam guardadas.
                if (a.code == 401) { s.note(Net.problem(a)); return true; }
                if (a.code >= 500 || a.code == 429) return false;
                s.drop();
            }
            Net.Answer a = Net.send(s, Net.ask("o", "tela"));
            if (!a.ok()) { s.note(Net.problem(a)); return a.code == 401; }
            s.board(a.text());
            photo(c, s);
            return true;
        } catch (IOException e) { s.note("Sem internet"); return false; }
    }
    static File photoFile(Context c, String id) { return new File(c.getCacheDir(), "us-" + id.replaceAll("[^0-9a-fA-F-]", "") + ".jpg"); }
    /** Foto do us, pequena e guardada, para o cartão abrir sem internet. */
    private static void photo(Context c, Store s) throws IOException {
        JSONObject b = s.board(), us = b == null ? null : b.optJSONObject("us"), post = us == null ? null : us.optJSONObject("post");
        String id = post == null ? "" : post.optString("photo");
        File want = id.isEmpty() ? null : photoFile(c, id);
        File[] old = c.getCacheDir().listFiles();
        if (old != null) for (File f : old) if (f.getName().startsWith("us-") && !f.equals(want)) f.delete();
        if (want == null || want.exists()) return;
        Net.Answer a = Net.send(s, Net.ask("o", "imagem", "id", id, "us", "1"));
        if (!a.ok()) return;
        BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(a.body, 0, a.body.length, o);
        o.inSampleSize = Math.max(1, Integer.highestOneBit(Math.max(1, Math.min(o.outWidth, o.outHeight) / 250))); o.inJustDecodeBounds = false;
        Bitmap pic = BitmapFactory.decodeByteArray(a.body, 0, a.body.length, o);
        if (pic == null) return;
        try (FileOutputStream f = new FileOutputStream(want)) { pic.compress(Bitmap.CompressFormat.JPEG, 82, f); }
    }
}
