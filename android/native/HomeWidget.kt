package io.github.missileminion.dashboard

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

// The large home screen widget: date, the next hours' weather, the event that matters now with a live countdown, the others, the 成語.
// The cards come from homeSlots() in app/js/lockslots.js; res/layout/home_widget.xml lays them out and takes its colours from
// values/ and values-night/, so it follows the phone's light and dark mode by itself. Red is a figure standards.js calls bad.
class HomeWidget : LockProvider() {
    companion object {
        private val EV = listOf(intArrayOf(R.id.ev1, R.id.ev1_i, R.id.ev1_v, R.id.ev1_t), intArrayOf(R.id.ev2, R.id.ev2_i, R.id.ev2_v, R.id.ev2_t), intArrayOf(R.id.ev3, R.id.ev3_i, R.id.ev3_v, R.id.ev3_t), intArrayOf(R.id.ev4, R.id.ev4_i, R.id.ev4_v, R.id.ev4_t))

        private val WX = listOf(intArrayOf(R.id.wx1_h, R.id.wx1_t, R.id.wx1_x), intArrayOf(R.id.wx2_h, R.id.wx2_t, R.id.wx2_x), intArrayOf(R.id.wx3_h, R.id.wx3_t, R.id.wx3_x), intArrayOf(R.id.wx4_h, R.id.wx4_t, R.id.wx4_x), intArrayOf(R.id.wx5_h, R.id.wx5_t, R.id.wx5_x))

        fun views(ctx: Context, c: JSONObject?, h: Int, now: Long = System.currentTimeMillis()): RemoteViews {
            val v = RemoteViews(ctx.packageName, R.layout.home_widget); val red = ctx.getColor(R.color.w_bad); val den = ctx.resources.displayMetrics.density
            fun text(id: Int, s: CharSequence) { v.setTextViewText(id, s); v.setViewVisibility(id, if (s.isEmpty()) View.GONE else View.VISIBLE) }
            fun dots(id: Int, f: JSONObject?, u: Float) { v.setViewVisibility(id, if (f == null) View.GONE else View.VISIBLE); if (f != null) { v.setImageViewBitmap(id, dotBitmap(f, u * den)); v.setContentDescription(id, f.getString("v")) } }   // u: dot pitch in dp
            text(R.id.wd, c?.optString("wd") ?: "Dashboard"); dots(R.id.day, c?.optJSONObject("day"), 5.6f)
            text(R.id.temp, c?.optString("temp").orEmpty()); text(R.id.rain, c?.optString("rain").orEmpty())
            val wx = if (h in 1..315) null else c?.optJSONArray("wx")   // a short widget keeps the event and drops the weather strip
            v.setViewVisibility(R.id.wx, if (wx == null) View.GONE else View.VISIBLE)
            if (wx != null) WX.forEachIndexed { i, r -> val x = wx.getJSONObject(i); v.setTextViewText(r[0], x.getString("h")); v.setTextViewText(r[1], x.getString("t")); v.setTextViewText(r[2], x.getString("x")); if (x.optInt("b") == 1) v.setTextColor(r[2], red) }
            val m = c?.optJSONObject("lead"); v.setViewVisibility(R.id.lead, if (m == null) View.GONE else View.VISIBLE)
            if (m != null) {
                val to = m.optLong("to"); text(R.id.lead_l, m.getString("l")); text(R.id.lead_t, m.getString("t")); text(R.id.lead_r, m.getString("r")); dots(R.id.lead_d, m.optJSONObject("f"), 3.8f)
                v.setViewVisibility(R.id.lead_c, if (to > 0) View.VISIBLE else View.GONE)   // counts by itself, and only while it can be seen
                v.setChronometerCountDown(R.id.lead_c, true); v.setChronometer(R.id.lead_c, SystemClock.elapsedRealtime() + maxOf(0, to - now), null, to > now)
            }
            // as many further events as the height leaves room for: the rest needs about 317 dp, 70 of them for the weather strip
            val room = if (h <= 0) 2 else ((h - 317 + (if (wx == null) 70 else 0)) / 28).coerceIn(0, 4); val ev = c?.optJSONArray("ev")
            EV.forEachIndexed { i, r -> val e = if (i < room) ev?.optJSONObject(i) else null; v.setViewVisibility(r[0], if (e == null) View.GONE else View.VISIBLE)
                if (e != null) { v.setTextViewText(r[2], e.getString("v")); v.setTextViewText(r[3], e.getString("t")); v.setInt(r[1], "setBackgroundResource", if (e.optInt("p") == 1) R.color.w_tx else R.color.w_tx3) } }
            v.setViewVisibility(R.id.none, if (c != null && m == null) View.VISIBLE else View.GONE)
            text(R.id.han, c?.optString("w") ?: "Open the app once"); text(R.id.gist, c?.optString("g").orEmpty().trimEnd('。'))
            for ((id, to) in listOf(R.id.part_top to "today", R.id.wx to "today", R.id.part_ev to "plan", R.id.part_han to "brain:words"))
                v.setOnClickPendingIntent(id, PendingIntent.getActivity(ctx, 10 + id % 1000, Intent(ctx, MainActivity::class.java).setAction("open.$to").putExtra("open", to).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            return v
        }

        private fun dotBitmap(f: JSONObject, u: Float): Bitmap {   // white; the layout's tint gives the colour
            val d = f.getJSONArray("d"); val b = Bitmap.createBitmap((d.getString(0).length * u).toInt() + 1, (7 * u).toInt() + 1, Bitmap.Config.ARGB_8888); val c = Canvas(b); val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
            for (r in 0 until 7) d.getString(r).forEachIndexed { i, ch -> if (ch == '#') c.drawCircle((i + .5f) * u, (r + .5f) * u, u * .42f, p) }
            return b
        }
    }
}
