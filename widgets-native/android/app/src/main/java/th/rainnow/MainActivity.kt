package th.rainnow

import android.Manifest
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import th.rainnow.widget.Config
import th.rainnow.widget.RainWidgetProvider

/** หน้าจอเล็ก ๆ: ขอสิทธิ์ตำแหน่ง → บันทึก lat/lon ให้ widget ใช้ → สั่งให้ widget รีเฟรช */
class MainActivity : Activity() {

    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val d = resources.displayMetrics.density
        val pad = (24 * d).toInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(pad, pad * 2, pad, pad)
            setBackgroundColor(Color.parseColor("#0B1B3F"))
        }
        fun text(t: String, size: Float, color: String) = TextView(this).apply {
            text = t; textSize = size; setTextColor(Color.parseColor(color)); gravity = Gravity.CENTER
            setPadding(0, 0, 0, pad / 2)
        }
        root.addView(text("ฝนจะตกอีกกี่นาที", 24f, "#F4F8FF"))
        root.addView(text("เพิ่ม widget: กดค้างที่หน้าจอหลัก → Widgets → ฝนจะตกอีกกี่นาที", 14f, "#8FA0C4"))

        root.addView(Button(this).apply {
            text = "ใช้ตำแหน่งของฉัน"
            setOnClickListener { useLocation() }
        })
        root.addView(Button(this).apply {
            text = "เปิดเว็บแอป"
            setOnClickListener { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(Config.BASE_URL))) }
        })
        status = text("", 13f, "#5EE1FF").apply { setPadding(0, pad, 0, 0) }
        root.addView(status)
        setContentView(root)
    }

    private fun useLocation() {
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), 1)
            return
        }
        val lm = getSystemService(LocationManager::class.java)
        var best: Location? = null
        for (p in lm.getProviders(true)) {
            val l = try { lm.getLastKnownLocation(p) } catch (e: SecurityException) { null }
            if (l != null && (best == null || l.time > best.time)) best = l
        }
        val loc = best
        if (loc == null) {
            status.text = "ยังหาตำแหน่งไม่ได้ — เปิดบริการตำแหน่งของเครื่อง หรือเปิดแผนที่สักครั้งแล้วลองใหม่ (widget จะใช้กรุงเทพฯ ไปก่อน)"
            return
        }
        getSharedPreferences(Config.PREFS, MODE_PRIVATE).edit()
            .putFloat("lat", loc.latitude.toFloat()).putFloat("lon", loc.longitude.toFloat()).apply()
        refreshWidgets()
        status.text = "บันทึกตำแหน่งแล้ว (%.3f, %.3f) — widget จะอัปเดต".format(loc.latitude, loc.longitude)
    }

    private fun refreshWidgets() {
        val m = AppWidgetManager.getInstance(this)
        val ids = m.getAppWidgetIds(ComponentName(this, RainWidgetProvider::class.java))
        if (ids.isNotEmpty()) sendBroadcast(
            Intent(this, RainWidgetProvider::class.java)
                .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        )
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) useLocation()
        else status.text = "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง — widget จะใช้กรุงเทพฯ"
    }
}
