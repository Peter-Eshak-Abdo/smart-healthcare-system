package app.smarthealth.smarthealth_mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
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

    /** The app itself opened something, such as the phone or the pictures, and the person comes back from there. */
    private var openedSomething = false
    private var personLeaves = false

    @Suppress("OVERRIDE_DEPRECATION")
    override fun startActivityForResult(intent: Intent, requestCode: Int, options: Bundle?) {
        openedSomething = true
        super.startActivityForResult(intent, requestCode, options)
    }

    override fun onResume() {
        super.onResume()
        openedSomething = false
        personLeaves = false
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        personLeaves = !openedSomething
    }

    /**
     * Android closes a window that was opened with an icon which is now switched off, some seconds later. So this waits
     * until the person has left, and closes the window at once: whoever comes back quickly gets a new one that stays.
     */
    override fun onStop() {
        super.onStop()
        val wanted = wantedIcon ?: return
        if (!personLeaves) return
        wantedIcon = null
        if (RoleIcon.apply(applicationContext, wanted.getOrNull())) finishAndRemoveTask()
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
