package th.rainnow.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import th.rainnow.R
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** ตั้งค่า: เปลี่ยนเป็นโดเมนที่ deploy serve.js ไว้ (ต้องเป็น https) */
object Config {
    const val BASE_URL = "https://rain-nowcast.vercel.app"
    const val DEFAULT_LAT = 13.756
    const val DEFAULT_LON = 100.502
    const val PREFS = "rainnow"           // แอปหลักเขียน lat/lon ลงที่นี่เพื่อให้ widget ตามตำแหน่งผู้ใช้
}

class RainWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        // เรียกเครือข่ายนอก main thread · goAsync กันระบบฆ่า process ก่อนโหลดเสร็จ
        val pending = goAsync()
        thread {
            try {
                val data = runCatching { fetch(context) }.getOrNull()
                ids.forEach { manager.updateAppWidget(it, build(context, data)) }
            } finally {
                pending.finish()
            }
        }
    }

    private fun fetch(context: Context): JSONObject {
        val p = context.getSharedPreferences(Config.PREFS, Context.MODE_PRIVATE)
        val lat = p.getFloat("lat", Config.DEFAULT_LAT.toFloat())
        val lon = p.getFloat("lon", Config.DEFAULT_LON.toFloat())
        val c = URL("${Config.BASE_URL}/api/widget?lat=$lat&lon=$lon").openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000
        return c.inputStream.bufferedReader().use { JSONObject(it.readText()) }
    }

    private fun build(context: Context, d: JSONObject?): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.rain_widget)
        if (d == null) {
            v.setTextViewText(R.id.headline, "ไม่มีข้อมูล")
            v.setTextViewText(R.id.sub, "แตะเพื่อรีเฟรช")
            v.setViewVisibility(R.id.timer, View.GONE)
        } else {
            v.setTextViewText(R.id.headline, d.getString("headline"))
            v.setTextViewText(R.id.sub, d.getString("sub"))
            v.setTextViewText(R.id.temp, "${d.getInt("temp")}°  ${d.getString("cond")}")
            val pm = if (d.isNull("pm25")) "-" else d.getInt("pm25").toString()
            v.setTextViewText(R.id.pm, "PM2.5 $pm · ${d.optString("pmLevel")}")
            val sev = d.optInt("pmSev")
            v.setTextColor(R.id.pm, intArrayOf(Color.parseColor("#3DDC97"), Color.parseColor("#FFC857"), Color.parseColor("#FF8A3D"), Color.parseColor("#FF4D6D"))[sev.coerceIn(0, 3)])
            val alert = d.optString("alert")
            v.setViewVisibility(R.id.alert, if (alert.isEmpty()) View.GONE else View.VISIBLE)
            v.setTextViewText(R.id.alert, alert)
            // นับถอยหลังสด ๆ โดยไม่ต้องอัปเดตทุกวินาที (Chronometer ในระบบทำให้)
            if (!d.isNull("eventAt")) {
                val left = d.getLong("eventAt") - System.currentTimeMillis()
                v.setViewVisibility(R.id.timer, View.VISIBLE)
                v.setChronometerCountDown(R.id.timer, true)
                v.setChronometer(R.id.timer, SystemClock.elapsedRealtime() + left, null, true)
            } else v.setViewVisibility(R.id.timer, View.GONE)
        }
        // แตะ = เปิดเว็บแอป  ·  ปุ่มรีเฟรช = อัปเดตทันที
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(context, 0,
            Intent(Intent.ACTION_VIEW, Uri.parse(Config.BASE_URL)), PendingIntent.FLAG_IMMUTABLE))
        val refresh = Intent(context, RainWidgetProvider::class.java).apply {
            action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS,
                AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, RainWidgetProvider::class.java)))
        }
        v.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(context, 1, refresh, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        return v
    }
}
