package io.github.missileminion.dashboard

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status

// Keeps a run alive while the screen is off. Without a foreground service the watch treats the app as idle in the background, may
// close it, and takes away heart rate and GPS, which ends the run. It lives from START to the end of the run and does nothing else;
// its notification is also the running-app shortcut on the watch face, and tapping it opens the run.
class RunService : Service() {
    override fun onBind(intent: Intent?) = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!foreground()) { stopSelf(); return START_NOT_STICKY }
        up = true
        if (intent == null) { wanted = true; Store.init(this); Run.init(this) }   // the system closed and restarted us: pick the run up again (Run.init lets go if there is none)
        if (!wanted) { up = false; stopSelf(); return START_NOT_STICKY }          // the run ended, or failed to start, before we got here
        return START_STICKY
    }
    override fun onDestroy() { up = false; super.onDestroy() }

    private fun has(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED
    private fun foreground(): Boolean {
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(CHANNEL, "Run", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).putExtra("page", "run"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = NotificationCompat.Builder(this, CHANNEL).setContentTitle("Run").setSmallIcon(R.drawable.ic_dash_foreground).setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setContentIntent(open).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true)
        OngoingActivity.Builder(applicationContext, ID, b).setStaticIcon(R.drawable.ic_dash_foreground).setTouchIntent(open)
            .setStatus(Status.Builder().addTemplate("Run").build()).build().apply(applicationContext)
        val health = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0
        val gps = if (has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION)) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        for (type in listOf(health or gps, health).distinct())   // a type whose permission is missing is refused, so a run without location still gets the health one
            try { ServiceCompat.startForeground(this, ID, b.build(), type); return true } catch (e: Exception) { Log.w(TAG, "foreground type $type refused", e) }
        return false
    }

    companion object {
        private const val TAG = "Run"; private const val CHANNEL = "run"; private const val ID = 1
        @Volatile private var wanted = false; @Volatile private var up = false
        fun start(ctx: Context) { wanted = true; try { ContextCompat.startForegroundService(ctx, Intent(ctx, RunService::class.java)) } catch (e: Exception) { Log.w(TAG, "run service not started", e) } }
        // stopping before onStartCommand has run would crash the app, so then only take back the request: the service sees it and stops itself
        fun stop(ctx: Context) { wanted = false; if (up) ctx.stopService(Intent(ctx, RunService::class.java)) }
    }
}
