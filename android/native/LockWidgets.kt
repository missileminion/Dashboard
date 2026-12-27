package io.github.missileminion.dashboard

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.math.min

// Two widgets for Samsung's lock screen row: LockNumber (1x1) and LockWords (1x2). The page works out the next days
// (app/js/lockslots.js) and hands them over as a list of cards with start times; here the card for the present moment is drawn, and an
// alarm that does not wake the phone redraws it when the next one starts. White on nothing: One UI gives it the lock clock's colour,
// so red cannot show here.
object LockWidgets {
    private const val PREFS = "widgets"

    fun save(ctx: Context, json: String) {
        val j = JSONObject(json); j.getJSONArray("one"); j.getJSONArray("home")   // refuse anything unreadable, the last good copy stays
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("lock", json).putLong("next", j.optLong("next")).commit()
        update(ctx)
    }

    private fun slots(ctx: Context, key: String): JSONArray = try { JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("lock", "{}")!!).optJSONArray(key) ?: JSONArray() } catch (e: Exception) { JSONArray() }

    fun update(ctx: Context) {
        val m = AppWidgetManager.getInstance(ctx) ?: return; val now = System.currentTimeMillis(); var next = Long.MAX_VALUE; var any = false
        for ((cls, key) in listOf(LockNumber::class.java to "one", LockWords::class.java to "two", HomeWidget::class.java to "home")) {
            val ids = m.getAppWidgetIds(ComponentName(ctx, cls)); if (ids.isEmpty()) continue
            any = true; val a = slots(ctx, key); var card: JSONObject? = null
            for (i in 0 until a.length()) { val s = a.getJSONObject(i); val t = s.getLong("t"); if (t <= now || i == 0) card = s.getJSONObject("c") else { next = min(next, t); break } }
            for (id in ids) {
                val o = m.getAppWidgetOptions(id); val w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0); val h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
                m.updateAppWidget(id, if (key == "home") HomeWidget.views(ctx, card, h) else views(ctx, card, key == "one", w, h))
            }
        }
        val pi = PendingIntent.getBroadcast(ctx, 1, Intent(ctx, LockTick::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val am = ctx.getSystemService(AlarmManager::class.java)
        if (any && next != Long.MAX_VALUE) { if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExact(AlarmManager.RTC, next + 200, pi) else am.set(AlarmManager.RTC, next + 200, pi) } else am.cancel(pi)   // on time, but a sleeping phone is left asleep
        Refresh.plan(ctx, any)
    }

    fun views(ctx: Context, card: JSONObject?, one: Boolean, w: Int = 0, h: Int = 0): RemoteViews {
        val v = RemoteViews(ctx.packageName, R.layout.lock_widget)
        v.setImageViewBitmap(R.id.lock_img, draw(card, one, w, h, ctx.resources.displayMetrics.density))
        v.setContentDescription(R.id.lock_img, card?.let { listOf(it.optString("l"), it.optString("v"), it.optString("t")).filter { s -> s.isNotEmpty() }.joinToString(" ") } ?: "Dashboard")
        val to = when (card?.optString("k")) { "han", "verse", "grid" -> "brain:words"; "event" -> "plan"; else -> "today" }   // a tap opens what the card shows
        v.setOnClickPendingIntent(R.id.lock_root, PendingIntent.getActivity(ctx, 2, Intent(ctx, MainActivity::class.java).setAction("lock.$to").putExtra("open", to).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        return v
    }

    // ---- drawing, in dp ----
    private val HAN: Typeface = Typeface.create("serif", Typeface.BOLD)
    private fun paint(size: Float, face: Typeface = Typeface.DEFAULT, alpha: Int = 255) = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply { color = Color.WHITE; this.alpha = alpha; textSize = size; typeface = face; textLocale = Locale.TRADITIONAL_CHINESE }

    fun draw(card: JSONObject?, one: Boolean, wDp: Int, hDp: Int, density: Float): Bitmap {
        val w = (if (wDp in 40..400) wDp else if (one) 53 else 120).toFloat(); val h = (if (hDp in 40..200) hDp else 53).toFloat()   // as measured on an S24
        val x = if (one) 5f else 13f; val iw = w - 2 * x   // One UI puts the widget in a pill with round ends: the margin its own widgets keep
        val b = Bitmap.createBitmap((w * density).toInt(), (h * density).toInt(), Bitmap.Config.ARGB_8888); val c = Canvas(b); c.scale(density, density)
        val v = card?.optString("v").orEmpty(); val t = card?.optString("t").orEmpty()
        when (card?.optString("k")) {
            "num" -> { val l = card.optString("l"); val dh = dotsHeight(card, iw, if (l.isEmpty()) 21f else 18f); val top = (h - dh - if (l.isEmpty()) 0f else 14f) / 2
                dots(c, card, w / 2, top, dh, true); if (l.isNotEmpty()) center(c, l, fit(l, paint(10.5f, alpha = 215), iw), w / 2, top + dh + 12.5f) }
            "grid" -> { val n = (v.length + 1) / 2; val lines = v.chunked(n); val size = min((w - 17) / n / 1.06f, (h - 17) / lines.size / 1.12f); val p = paint(size, HAN); p.letterSpacing = .06f
                val top = (h - lines.size * size * 1.12f) / 2; lines.forEachIndexed { i, s -> center(c, s, p, w / 2 + size * .03f, top + size * (.92f + i * 1.12f)) } }
            "event", "call" -> { val n = card.optString("n"); val dh = dotsHeight(card, iw, if (n.isEmpty()) 18f else 15.5f); val top = (h - dh - if (t.isEmpty()) 0f else 18f) / 2; dots(c, card, x, top, dh, false)
                if (n.isNotEmpty()) { val nx = x + dh / 7 * cols(card) + 5; c.drawText(n, nx, top + dh - .5f, fit(n, paint(11f, alpha = 225), w - x + 3 - nx)) }
                if (t.isNotEmpty()) { val p = paint(12.5f, Typeface.create("sans-serif-medium", Typeface.NORMAL)); c.drawText(TextUtils.ellipsize(t, p, iw, TextUtils.TruncateAt.END).toString(), x, top + dh + 15.5f, p) } }
            "han" -> { val q = paint(10.5f, alpha = 225); val u = t.trimEnd('。'); val line = q.measureText(u) <= iw * 1.15f; if (line) fit(u, q, iw - 1)   // a short meaning keeps to one line and leaves the words larger
                val p = fit(v, paint(if (line) 22f else 18f, HAN).apply { letterSpacing = .06f }, iw); val s = block(u, q, iw, 2); val hh = p.textSize * 1.16f + s.height; val top = (h - hh) / 2
                c.drawText(v, x, top + p.textSize * .93f, p); c.save(); c.translate(x, top + p.textSize * 1.16f); s.draw(c); c.restore() }
            "verse" -> { val lines = halves(v); val p = paint(min(16f, (h - 17) / lines.size / 1.22f), HAN); lines.forEach { fit(it, p, iw) }; val lh = p.textSize * 1.22f; val hh = lh * lines.size + 11; val top = (h - hh) / 2
                lines.forEachIndexed { i, s -> c.drawText(s, x, top + p.textSize * .92f + i * lh, p) }; c.drawText(t, x, top + lh * lines.size + 9f, paint(9.5f, alpha = 215)) }
            else -> center(c, "Open app", paint(12f), w / 2, h / 2 + 4)
        }
        return b
    }

    private fun halves(s: String): List<String> {   // a verse on two lines, broken at the mark nearest the middle; a line never ends in ， or 。
        val cuts = s.indices.filter { s[it] in "，；！？、" && it < s.length - 1 }; if (cuts.isEmpty()) return listOf(s.trimEnd('。'))
        val at = cuts.minByOrNull { kotlin.math.abs(2 * it - s.length) }!!; return listOf(s.substring(0, at + 1).trimEnd('，', '、', '；'), s.substring(at + 1).trimEnd('。'))
    }
    private fun fit(s: String, p: TextPaint, w: Float): TextPaint { val m = p.measureText(s); if (m > w) p.textSize *= w / m; return p }
    private fun center(c: Canvas, s: String, p: TextPaint, x: Float, y: Float) = c.drawText(s, x - p.measureText(s) / 2, y, p)
    private fun block(s: String, p: TextPaint, w: Float, lines: Int): StaticLayout = StaticLayout.Builder.obtain(s, 0, s.length, p, w.toInt()).setMaxLines(lines).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false).setAlignment(Layout.Alignment.ALIGN_NORMAL).build()
    private fun cols(card: JSONObject) = maxOf(1, card.getJSONArray("d").getString(0).length)
    private fun dotsHeight(card: JSONObject, w: Float, h: Float) = min(h, w / cols(card) * 7)
    private fun dots(c: Canvas, card: JSONObject, x: Float, y: Float, h: Float, mid: Boolean) {
        val d = card.getJSONArray("d"); val u = h / 7; val x0 = if (mid) x - u * cols(card) / 2 else x; val p = paint(1f)
        for (r in 0 until d.length()) d.getString(r).forEachIndexed { i, ch -> if (ch == '#') c.drawCircle(x0 + (i + .5f) * u, y + (r + .5f) * u, u * .43f, p) }
    }
}

open class LockProvider : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, m: AppWidgetManager, ids: IntArray) = LockWidgets.update(ctx)
    override fun onAppWidgetOptionsChanged(ctx: Context, m: AppWidgetManager, id: Int, o: android.os.Bundle) = LockWidgets.update(ctx)
    override fun onDeleted(ctx: Context, ids: IntArray) = LockWidgets.update(ctx)
}
class LockNumber : LockProvider()
class LockWords : LockProvider()
class LockTick : BroadcastReceiver() { override fun onReceive(ctx: Context, i: Intent) = LockWidgets.update(ctx) }
