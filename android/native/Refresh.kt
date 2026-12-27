package io.github.missileminion.dashboard

import android.annotation.SuppressLint
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient

// The background refresh. There is no fixed interval: each run ends with the page (app/js/feed.js, nextRefresh) naming the next moment
// new data could change a card, and one job is set for that time, a handful a day and none at night. The job waits for a network and a battery that is
// not low, never wakes the phone, and is only set while a widget is on a screen. It opens app/bg.html without a screen, at the app's
// own address, so it reads the same settings and runs the same rules as the app; that takes a few seconds and then everything is closed.
class Refresh : JobService() {
    companion object {
        private const val ID = 71; private const val PREFS = "widgets"; private const val ORIGIN = "https://localhost/"
        @Volatile private var running = false   // setting a job with the same number would cancel the one that is running: the end of the run sets it
        fun plan(ctx: Context, any: Boolean) {   // called whenever the widgets are redrawn
            if (running) return
            val js = ctx.getSystemService(JobScheduler::class.java) ?: return; val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (!any) { js.cancel(ID); return }
            val next = p.getLong("next", 0); if (next == 0L || (js.getPendingJob(ID) != null && p.getLong("planned", 0) == next)) return
            set(ctx, maxOf(next - System.currentTimeMillis(), 60_000L)); p.edit().putLong("planned", next).apply()
        }
        private fun set(ctx: Context, wait: Long) {
            val job = JobInfo.Builder(ID, ComponentName(ctx, Refresh::class.java)).setMinimumLatency(wait).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setRequiresBatteryNotLow(true).build()
            ctx.getSystemService(JobScheduler::class.java)?.schedule(job)
        }
    }
    private var web: WebView? = null; private var params: JobParameters? = null; private val main = Handler(Looper.getMainLooper()); private var saved = false

    override fun onStartJob(p: JobParameters): Boolean {
        params = p; saved = false; running = true; if (MainActivity.visible) { finish("app is open"); return true }   // the open app refreshes by itself
        return try { open(applicationContext); main.postDelayed({ finish("too slow") }, 45_000); true } catch (e: Exception) { finish(e.message ?: "could not start"); true }
    }
    override fun onStopJob(p: JobParameters): Boolean { params = null; close(); later(); return false }

    // the page itself names the next time when it saves; without that (no signal, cut off, app open) try again in two hours
    private fun later() { running = false; if (!saved) { val t = System.currentTimeMillis() + 2 * 3600_000L; getSharedPreferences(PREFS, MODE_PRIVATE).edit().putLong("next", t).apply() }; LockWidgets.update(applicationContext) }
    private fun finish(why: String) { val p = params ?: return; params = null; if (why.isNotEmpty()) Log.w("Refresh", why); close(); jobFinished(p, false); main.post { later() } }
    private fun close() { main.removeCallbacksAndMessages(null); web?.destroy(); web = null }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    private fun open(ctx: Context) {
        val w = WebView(ctx); web = w; w.settings.javaScriptEnabled = true; w.settings.domStorageEnabled = true; w.settings.blockNetworkImage = true
        w.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {   // the app's own files, as Capacitor serves them
                if (r.url.host != "localhost") return null; val path = r.url.path.orEmpty().trimStart('/')
                return try { WebResourceResponse(if (path.endsWith(".js")) "text/javascript" else MimeTypeMap.getSingleton().getMimeTypeFromExtension(path.substringAfterLast('.')) ?: "application/json", "utf-8", ctx.assets.open("public/$path")) }
                catch (e: Exception) { WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), "".byteInputStream()) }
            }
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = r.url.host != "localhost"
        }
        w.addJavascriptInterface(object {
            @JavascriptInterface fun put(json: String) { LockWidgets.save(ctx, json); saved = true }
            @JavascriptInterface fun done(why: String) { main.post { finish(why) } }
        }, "Refresh")
        w.loadUrl(ORIGIN + "bg.html")
    }
}
