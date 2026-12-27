package io.github.missileminion.dashboard

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONArray
import java.time.LocalDate
import java.time.ZoneId

// Brain's notifications: 每日成語, 詩詞名言, the math reminder, the daily read. The page (app/js/brainnotes.js) works out the next 60 days and
// hands them over; here only the next one has an alarm, and showing it sets the one after. Times are the phone's own clock, so they follow
// a new time zone. Set again after a restart, an update or a clock change. Nothing runs in between.
object BrainNotes {
    private const val PREFS = "brainNotes"; private const val CHANNEL = "brain"; private const val LATE = 3 * 3600_000L   // the phone was off: still shown up to three hours late
    private data class Note(val at: Long, val k: String, val title: String, val text: String, val open: String)
    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private fun read(ctx: Context): List<Note> {
        val a = JSONArray(prefs(ctx).getString("json", "[]")); val z = ZoneId.systemDefault()
        return (0 until a.length()).map { val o = a.getJSONObject(it); Note(LocalDate.parse(o.getString("d")).atStartOfDay().plusMinutes(o.getLong("m")).atZone(z).toInstant().toEpochMilli(), o.getString("k"), o.getString("title"), o.getString("text"), o.getString("open")) }.sortedBy { it.at }
    }
    fun save(ctx: Context, json: String) {
        JSONArray(json); val p = prefs(ctx); val now = System.currentTimeMillis()   // a list that does not parse is refused, and the page says so
        p.edit().putString("json", json).putLong("last", maxOf(p.getLong("last", 0), now - 60_000)).apply(); run(ctx)
    }
    fun run(ctx: Context) {   // show what is due, then set the alarm for the next one
        val p = prefs(ctx); val now = System.currentTimeMillis(); val last = minOf(p.getLong("last", now), now); val all = read(ctx)
        all.filter { it.at in (last + 1)..now && now - it.at < LATE }.forEach { show(ctx, it) }
        p.edit().putLong("last", now).apply()
        val am = ctx.getSystemService(AlarmManager::class.java); val pi = PendingIntent.getBroadcast(ctx, 72, Intent(ctx, BrainTick::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val next = all.firstOrNull { it.at > now }; if (next == null) { am.cancel(pi); return }
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.at, pi) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.at, pi)
    }
    private fun show(ctx: Context, n: Note) {
        val nm = ctx.getSystemService(NotificationManager::class.java); nm.createNotificationChannel(NotificationChannel(CHANNEL, "Brain", NotificationManager.IMPORTANCE_DEFAULT))
        val tap = PendingIntent.getActivity(ctx, n.k.hashCode(), Intent(ctx, MainActivity::class.java).putExtra("open", n.open).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify("brain", n.k.hashCode(), Notification.Builder(ctx, CHANNEL).setSmallIcon(R.drawable.ic_brain).setContentTitle(n.title).setContentText(n.text).setStyle(Notification.BigTextStyle().bigText(n.text)).setContentIntent(tap).setAutoCancel(true).setShowWhen(false).build())
    }
    fun allowed(ctx: Context): Boolean { val nm = ctx.getSystemService(NotificationManager::class.java); return nm.areNotificationsEnabled() && nm.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE }
    fun asked(ctx: Context) = prefs(ctx).getBoolean("asked", false)
    fun setAsked(ctx: Context) = prefs(ctx).edit().putBoolean("asked", true).apply()
}

class BrainTick : BroadcastReceiver() { override fun onReceive(ctx: Context, i: Intent) { try { BrainNotes.run(ctx) } catch (e: Exception) { Log.e("BrainNotes", "not shown", e) } } }
