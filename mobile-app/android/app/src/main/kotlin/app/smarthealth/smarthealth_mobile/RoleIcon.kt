package app.smarthealth.smarthealth_mobile

import android.content.ComponentName
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.util.Log

/** Chooses the picture on the home screen. The entries are the activity-alias lines of the manifest. */
object RoleIcon {
    private const val GENERAL = "General"
    private val ROLES = listOf(
        "patient", "doctor", "secretary", "pharmacy_manager", "pharmacy_staff", "pharmacist", "paramedic", "admin",
    )

    private fun entry(context: Context, name: String) =
        ComponentName(context.packageName, "${MainActivity::class.java.name.substringBeforeLast('.')}.icon.$name")

    /** Says whether the icon is now another one. */
    fun apply(context: Context, role: String?): Boolean {
        // Development builds start from the activity itself and keep the plain icon.
        if (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) return false
        val wanted = role?.takeIf(ROLES::contains) ?: GENERAL
        val before = (ROLES + GENERAL).filter { isOn(context, it) }
        if (before == listOf(wanted)) return false
        try {
            choose(context, wanted)
        } catch (e: RuntimeException) {
            Log.w("RoleIcon", "The icon could not be changed", e)
            // Whatever happened, the app must stay on the home screen.
            runCatching { choose(context, GENERAL) }
        }
        return true
    }

    private fun isOn(context: Context, name: String) =
        when (context.packageManager.getComponentEnabledSetting(entry(context, name))) {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> name == GENERAL // as in the manifest
            else -> false
        }

    private fun choose(context: Context, wanted: String) {
        val packages = context.packageManager
        val set = { name: String, on: Boolean ->
            val state = if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            val it = entry(context, name)
            if (packages.getComponentEnabledSetting(it) != state) {
                packages.setComponentEnabledSetting(it, state, PackageManager.DONT_KILL_APP)
            }
        }
        // The new one first, so that there is never a moment without an icon.
        set(wanted, true)
        (ROLES + GENERAL).filter { it != wanted }.forEach { set(it, false) }
    }
}
