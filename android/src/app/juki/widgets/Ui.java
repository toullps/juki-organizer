package app.juki.widgets;

import android.content.Context;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Peças das duas telas do app. */
final class Ui {
    private Ui() { }
    static int dp(Context c, int n) { return Math.round(n * c.getResources().getDisplayMetrics().density); }
    private static LinearLayout.LayoutParams wide(Context c, int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.topMargin = dp(c, top); return p; }
    static LinearLayout column(Context c, int pad) { LinearLayout l = new LinearLayout(c); l.setOrientation(LinearLayout.VERTICAL); int p = dp(c, pad); l.setPadding(p, p, p, p); return l; }
    static TextView head(LinearLayout to, String text) { TextView t = words(to, text, 17, R.color.ink, 14); t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL)); return t; }
    static TextView note(LinearLayout to, String text) { return words(to, text, 13, R.color.soft, 4); }
    private static TextView words(LinearLayout to, String text, int size, int color, int top) { TextView t = new TextView(to.getContext()); t.setText(Widgets.low(text)); t.setTextSize(size); t.setTextColor(to.getContext().getColor(color)); t.setLineSpacing(0, 1.15f); to.addView(t, wide(to.getContext(), to.getChildCount() == 0 ? 0 : top)); return t; }
    static EditText field(LinearLayout to, String hint, String value) {
        Context c = to.getContext(); EditText e = new EditText(c); e.setHint(Widgets.low(hint)); e.setText(value); e.setTextSize(16); e.setTextColor(c.getColor(R.color.ink)); e.setHintTextColor(c.getColor(R.color.soft)); e.setBackgroundResource(R.drawable.field); int p = dp(c, 12); e.setPadding(p, p, p, p); e.setContentDescription(hint);
        to.addView(e, wide(c, 10)); return e;
    }
    static Button button(LinearLayout to, String text, boolean main) {
        Context c = to.getContext(); Button b = new Button(c); b.setText(Widgets.low(text)); b.setAllCaps(false); b.setTextSize(14); b.setTextColor(c.getColor(main ? R.color.white : R.color.ink)); b.setBackgroundResource(main ? R.drawable.chip_on : R.drawable.chip); b.setStateListAnimator(null); b.setGravity(Gravity.CENTER); b.setMinHeight(dp(c, 44));
        to.addView(b, wide(c, 10)); return b;
    }
}
