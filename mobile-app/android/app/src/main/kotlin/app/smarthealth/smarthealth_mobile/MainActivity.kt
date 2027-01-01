package app.smarthealth.smarthealth_mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterFragmentActivity() {
    /** What the app asked for last; null inside means the general icon. */
    private var wantedIcon: Result<String?>? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "smarthealth/icon").setMethodCallHandler { call, result ->
            if (call.method == "role") {
                wantedIcon = Result.success(call.arguments as? String)
                result.success(null)
            } else {
                result.notImplemented()
            }
        }
    }

    /** Some phones close an app whose icon changes, so this waits until nobody is looking. */
    override fun onStop() {
        super.onStop()
        wantedIcon?.let { RoleIcon.apply(applicationContext, it.getOrNull()) }
        wantedIcon = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // SEC-02: Block screenshots and mask app-switcher previews on medical data screens.
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE,
        )
        createNotificationChannel()
    }

    /** The API sends to channel `smarthealth`. HIGH makes a security alert appear on top of other apps. */
    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel("smarthealth", "SmartHealth", NotificationManager.IMPORTANCE_HIGH)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
}
