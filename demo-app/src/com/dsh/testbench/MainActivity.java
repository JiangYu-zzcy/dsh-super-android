package com.dsh.testbench;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

/** DSH 测试台：多页面工单流程，用于录制/对比 DSH 使用与不使用本插件的真机操作。 */
public class MainActivity extends Activity {
    private static final int C_BG = Color.rgb(244, 246, 251);
    private static final int C_DARK = Color.rgb(15, 23, 42);
    private static final int C_SUB = Color.rgb(100, 116, 139);
    private static final int C_BRAND = Color.rgb(37, 99, 235);
    private static final int C_LINE = Color.rgb(231, 237, 246);
    private static final int C_GREEN = Color.rgb(22, 163, 74);
    private static final int C_GREEN_BG = Color.rgb(230, 248, 238);
    private static final int C_ORANGE = Color.rgb(217, 119, 6);
    private static final int C_ORANGE_BG = Color.rgb(255, 243, 224);
    private static final int C_RED = Color.rgb(220, 38, 38);

    static class Order {
        String title; String category; String priority; int qty; String note; boolean done;
        Order(String title, String category, String priority, int qty, String note, boolean done) {
            this.title = title; this.category = category; this.priority = priority; this.qty = qty; this.note = note; this.done = done;
        }
    }

    private float dpScale;
    private LinearLayout root;
    private int screen = 0; // 0 = list, 1 = form, 2 = detail
    private String filter = "全部";
    private String banner = "";
    private Order current = null;
    private String formTitle = "";
    private String formNote = "";
    private String formCategory = null;
    private String formPriority = null;
    private int formQty = 1;
    private String formError = "";
    private final List<Order> orders = new ArrayList<Order>();

    private int dp(float v) { return Math.round(v * dpScale); }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        dpScale = getResources().getDisplayMetrics().density;
        Window win = getWindow();
        win.setStatusBarColor(C_BG);
        win.setNavigationBarColor(C_BG);
        win.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        seed();
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(C_BG);
        scroll.setFillViewport(true);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(22), dp(20), dp(36));
        scroll.addView(root);
        setContentView(scroll);
        render();
    }

    @Override public void onBackPressed() {
        if (screen == 1) { resetForm(); screen = 0; render(); return; }
        if (screen == 2) { screen = 0; render(); return; }
        super.onBackPressed();
    }

    private void seed() {
        orders.clear();
        orders.add(new Order("整理测试用例", "学习", "中", 2, "回归清单", false));
        orders.add(new Order("修复登录按钮", "工作", "高", 1, "", false));
        orders.add(new Order("发布说明草稿", "工作", "低", 1, "v1.0", true));
    }

    private void resetForm() {
        formTitle = ""; formNote = ""; formCategory = null; formPriority = null; formQty = 1; formError = "";
    }

    private void render() {
        root.removeAllViews();
        if (screen == 1) renderForm();
        else if (screen == 2) renderDetail();
        else renderList();
    }

    // ---------- list screen ----------
    private void renderList() {
        TextView eyebrow = text("ANDROID DEMO", 11, C_BRAND, true);
        eyebrow.setLetterSpacing(0.12f);
        root.addView(eyebrow);
        TextView title = text("DSH 测试台", 27, C_DARK, true);
        LinearLayout.LayoutParams tlp = wrap(); tlp.topMargin = dp(4); root.addView(title, tlp);
        TextView sub = text("工单流程 · 本地测试应用", 13, C_SUB, false);
        LinearLayout.LayoutParams slp = wrap(); slp.topMargin = dp(4); slp.bottomMargin = dp(14); root.addView(sub, slp);

        int pending = 0; int done = 0; int high = 0;
        for (int i = 0; i < orders.size(); i++) {
            Order o = orders.get(i);
            if (o.done) done++; else pending++;
            if ("高".equals(o.priority)) high++;
        }
        LinearLayout stats = new LinearLayout(this);
        stats.setOrientation(LinearLayout.HORIZONTAL);
        stats.setPadding(dp(14), dp(13), dp(14), dp(13));
        stats.setBackground(round(Color.WHITE, 20, C_LINE));
        stats.addView(statCol("待处理", pending), weight(1));
        stats.addView(statCol("已完成", done), weight(1));
        stats.addView(statCol("高优先", high), weight(1));
        root.addView(stats, wrapBottom(10));

        if (banner.length() > 0) {
            TextView b = text(banner, 12, C_GREEN, true);
            root.addView(b, wrapBottom(8));
        }

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        TextView newBtn = text("新建工单", 15, Color.WHITE, true);
        newBtn.setGravity(Gravity.CENTER);
        newBtn.setPadding(dp(14), dp(13), dp(14), dp(13));
        newBtn.setBackground(round(C_BRAND, 14, 0));
        newBtn.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { resetForm(); banner = ""; screen = 1; render(); } });
        actions.addView(newBtn, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView resetBtn = text("重置数据", 13, C_SUB, true);
        resetBtn.setGravity(Gravity.CENTER);
        resetBtn.setPadding(dp(12), dp(13), dp(12), dp(13));
        resetBtn.setBackground(round(Color.WHITE, 14, C_LINE));
        resetBtn.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { seed(); filter = "全部"; banner = ""; render(); } });
        LinearLayout.LayoutParams rlp = widthWrap(); rlp.leftMargin = dp(8); actions.addView(resetBtn, rlp);
        root.addView(actions, wrapBottom(12));

        LinearLayout filters = new LinearLayout(this);
        filters.setOrientation(LinearLayout.HORIZONTAL);
        String[] fs = new String[] { "全部", "待处理", "已完成", "高优先" };
        for (int i = 0; i < fs.length; i++) {
            final String f = fs[i];
            TextView chip = filterChip(f, f.equals(filter));
            chip.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { filter = f; render(); } });
            LinearLayout.LayoutParams cp = widthWrap(); cp.rightMargin = dp(6); filters.addView(chip, cp);
        }
        root.addView(filters, wrapBottom(12));

        int shown = 0;
        for (int i = 0; i < orders.size(); i++) {
            Order o = orders.get(i);
            if (!matches(o)) continue;
            root.addView(orderCard(o), wrapBottom(8));
            shown++;
        }
        if (shown == 0) {
            TextView empty = text("没有符合条件的工单", 13, C_SUB, false);
            empty.setGravity(Gravity.CENTER);
            empty.setPadding(dp(8), dp(24), dp(8), dp(24));
            empty.setBackground(round(Color.WHITE, 16, C_LINE));
            root.addView(empty, wrap());
        }
        TextView footer = text("DSH 超级 Android 操作助手 · 演示用测试应用", 11, Color.rgb(148, 163, 184), false);
        footer.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams flp = wrap(); flp.topMargin = dp(18); root.addView(footer, flp);
    }

    private boolean matches(Order o) {
        if ("待处理".equals(filter)) return !o.done;
        if ("已完成".equals(filter)) return o.done;
        if ("高优先".equals(filter)) return "高".equals(o.priority);
        return true;
    }

    private LinearLayout statCol(String label, int value) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.addView(text(label, 11, C_SUB, true));
        TextView v = text(String.valueOf(value), 24, C_DARK, true);
        LinearLayout.LayoutParams vlp = widthWrap(); vlp.topMargin = dp(2); col.addView(v, vlp);
        return col;
    }

    private TextView filterChip(String label, boolean on) {
        TextView chip = text(label, 12, on ? Color.WHITE : C_SUB, true);
        chip.setPadding(dp(13), dp(7), dp(13), dp(7));
        chip.setBackground(round(on ? C_BRAND : Color.WHITE, 999, on ? 0 : C_LINE));
        return chip;
    }

    private LinearLayout orderCard(final Order o) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(12), dp(14), dp(12));
        card.setBackground(round(Color.WHITE, 16, C_LINE));
        card.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { current = o; screen = 2; render(); } });
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(text(o.title, 16, C_DARK, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView status = text(o.done ? "已完成" : "待处理", 11, o.done ? C_GREEN : C_ORANGE, true);
        status.setPadding(dp(8), dp(4), dp(8), dp(4));
        status.setBackground(round(o.done ? C_GREEN_BG : C_ORANGE_BG, 999, 0));
        top.addView(status);
        card.addView(top);
        TextView meta = text(o.category + " · 优先级 " + o.priority + " · 数量 " + o.qty, 12, C_SUB, false);
        LinearLayout.LayoutParams mlp = wrap(); mlp.topMargin = dp(4); card.addView(meta, mlp);
        if (o.note.length() > 0) {
            TextView note = text("备注：" + o.note, 12, C_SUB, false);
            LinearLayout.LayoutParams nlp = wrap(); nlp.topMargin = dp(2); card.addView(note, nlp);
        }
        return card;
    }

    // ---------- form screen ----------
    private void renderForm() {
        final TextView back = text("← 返回", 13, C_BRAND, true);
        back.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { resetForm(); banner = ""; screen = 0; render(); } });
        root.addView(back);
        TextView title = text("新建工单", 24, C_DARK, true);
        LinearLayout.LayoutParams tlp = wrap(); tlp.topMargin = dp(8); tlp.bottomMargin = dp(14); root.addView(title, tlp);

        root.addView(fieldLabel("标题"), wrapBottom(6));
        EditText titleInput = editText("请输入标题", formTitle);
        titleInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable s) { formTitle = s.toString(); }
        });
        root.addView(titleInput, wrapBottom(12));

        root.addView(fieldLabel("分类"), wrapBottom(6));
        LinearLayout catRow = new LinearLayout(this);
        catRow.setOrientation(LinearLayout.HORIZONTAL);
        String[] cats = new String[] { "学习", "工作", "生活" };
        for (int i = 0; i < cats.length; i++) {
            final String c = cats[i];
            TextView chip = filterChip(c, c.equals(formCategory));
            chip.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { formCategory = c; formError = ""; render(); } });
            LinearLayout.LayoutParams cp = widthWrap(); cp.rightMargin = dp(6); catRow.addView(chip, cp);
        }
        root.addView(catRow, wrapBottom(12));

        root.addView(fieldLabel("优先级"), wrapBottom(6));
        LinearLayout priRow = new LinearLayout(this);
        priRow.setOrientation(LinearLayout.HORIZONTAL);
        String[] pris = new String[] { "低", "中", "高" };
        for (int i = 0; i < pris.length; i++) {
            final String p = pris[i];
            TextView chip = filterChip(p, p.equals(formPriority));
            chip.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { formPriority = p; formError = ""; render(); } });
            LinearLayout.LayoutParams cp = widthWrap(); cp.rightMargin = dp(6); priRow.addView(chip, cp);
        }
        root.addView(priRow, wrapBottom(12));

        root.addView(fieldLabel("数量"), wrapBottom(6));
        LinearLayout qtyRow = new LinearLayout(this);
        qtyRow.setOrientation(LinearLayout.HORIZONTAL);
        qtyRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView minus = stepBtn("−");
        minus.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (formQty > 1) { formQty--; render(); } } });
        qtyRow.addView(minus);
        TextView qtyText = text(String.valueOf(formQty), 18, C_DARK, true);
        qtyText.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams qlp = new LinearLayout.LayoutParams(dp(48), ViewGroup.LayoutParams.WRAP_CONTENT); qtyText.setLayoutParams(qlp);
        qtyRow.addView(qtyText);
        TextView plus = stepBtn("+");
        plus.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (formQty < 9) { formQty++; render(); } } });
        qtyRow.addView(plus);
        root.addView(qtyRow, wrapBottom(12));

        root.addView(fieldLabel("备注"), wrapBottom(6));
        EditText noteInput = editText("可选备注", formNote);
        noteInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable s) { formNote = s.toString(); }
        });
        root.addView(noteInput, wrapBottom(8));

        if (formError.length() > 0) {
            TextView err = text(formError, 12, C_RED, true);
            root.addView(err, wrapBottom(8));
        }

        TextView submit = text("提交工单", 15, Color.WHITE, true);
        submit.setGravity(Gravity.CENTER);
        submit.setPadding(dp(14), dp(14), dp(14), dp(14));
        submit.setBackground(round(C_BRAND, 14, 0));
        submit.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String t = formTitle.trim();
                if (t.length() == 0) { formError = "请填写标题"; render(); return; }
                if (formCategory == null) { formError = "请选择分类"; render(); return; }
                if (formPriority == null) { formError = "请选择优先级"; render(); return; }
                Order o = new Order(t, formCategory, formPriority, formQty, formNote.trim(), false);
                orders.add(0, o);
                banner = "已创建工单：" + t;
                resetForm();
                filter = "全部"; screen = 0; render();
            }
        });
        LinearLayout.LayoutParams slp = wrap(); slp.topMargin = dp(4); root.addView(submit, slp);
    }

    private TextView stepBtn(String label) {
        TextView b = text(label, 22, C_BRAND, true);
        b.setGravity(Gravity.CENTER);
        b.setBackground(round(Color.WHITE, 12, C_LINE));
        b.setLayoutParams(new LinearLayout.LayoutParams(dp(46), dp(42)));
        return b;
    }

    private EditText editText(String hint, String value) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setHintTextColor(Color.rgb(148, 163, 184));
        e.setTextColor(C_DARK);
        e.setTextSize(15);
        e.setSingleLine(true);
        e.setPadding(dp(14), dp(12), dp(14), dp(12));
        e.setBackground(round(Color.WHITE, 14, C_LINE));
        if (value.length() > 0) e.setText(value);
        return e;
    }

    private TextView fieldLabel(String label) {
        return text(label, 12, C_SUB, true);
    }

    // ---------- detail screen ----------
    private void renderDetail() {
        final Order o = current;
        if (o == null) { screen = 0; render(); return; }
        TextView back = text("← 返回", 13, C_BRAND, true);
        back.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { screen = 0; render(); } });
        root.addView(back);
        TextView title = text("工单详情", 24, C_DARK, true);
        LinearLayout.LayoutParams tlp = wrap(); tlp.topMargin = dp(8); tlp.bottomMargin = dp(14); root.addView(title, tlp);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(16), dp(16), dp(16));
        card.setBackground(round(Color.WHITE, 18, C_LINE));
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(text(o.title, 20, C_DARK, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView status = text(o.done ? "已完成" : "待处理", 12, o.done ? C_GREEN : C_ORANGE, true);
        status.setPadding(dp(9), dp(5), dp(9), dp(5));
        status.setBackground(round(o.done ? C_GREEN_BG : C_ORANGE_BG, 999, 0));
        top.addView(status);
        card.addView(top);
        int idx = orders.indexOf(o) + 1;
        addDetailRow(card, "分类", o.category);
        addDetailRow(card, "优先级", o.priority);
        addDetailRow(card, "数量", String.valueOf(o.qty));
        addDetailRow(card, "备注", o.note.length() > 0 ? o.note : "（无）");
        addDetailRow(card, "状态", o.done ? "已完成" : "待处理");
        addDetailRow(card, "编号", "#" + String.format(java.util.Locale.ROOT, "%04d", idx));
        root.addView(card, wrapBottom(14));

        if (!o.done) {
            TextView finish = text("标记完成", 15, Color.WHITE, true);
            finish.setGravity(Gravity.CENTER);
            finish.setPadding(dp(14), dp(14), dp(14), dp(14));
            finish.setBackground(round(C_BRAND, 14, 0));
            finish.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { o.done = true; banner = "已完成：" + o.title; render(); } });
            root.addView(finish, wrapBottom(10));
        } else {
            TextView doneInfo = text("该工单已完成", 14, C_GREEN, true);
            doneInfo.setGravity(Gravity.CENTER);
            doneInfo.setPadding(dp(12), dp(14), dp(12), dp(14));
            doneInfo.setBackground(round(C_GREEN_BG, 14, 0));
            root.addView(doneInfo, wrapBottom(10));
        }
        TextView backList = text("返回列表", 14, C_DARK, true);
        backList.setGravity(Gravity.CENTER);
        backList.setPadding(dp(12), dp(14), dp(12), dp(14));
        backList.setBackground(round(Color.WHITE, 14, C_LINE));
        backList.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { screen = 0; render(); } });
        root.addView(backList);
    }

    private void addDetailRow(LinearLayout parent, String label, String value) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(10), 0, dp(2));
        TextView l = text(label, 12, C_SUB, false);
        row.addView(l, new LinearLayout.LayoutParams(dp(64), ViewGroup.LayoutParams.WRAP_CONTENT));
        row.addView(text(value, 14, C_DARK, label.equals("状态")), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        parent.addView(row);
    }

    // ---------- helpers ----------
    private LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }
    private LinearLayout.LayoutParams widthWrap() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }
    private LinearLayout.LayoutParams weight(float w) {
        return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, w);
    }
    private LinearLayout.LayoutParams wrapBottom(int bottomDp) {
        LinearLayout.LayoutParams p = wrap(); p.bottomMargin = dp(bottomDp); return p;
    }
    private GradientDrawable round(int fill, float radiusDp, int strokeColor) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) g.setStroke(dp(1), strokeColor);
        return g;
    }
    private TextView text(String s, float size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(s);
        v.setTextSize(size);
        v.setTextColor(color);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
}
