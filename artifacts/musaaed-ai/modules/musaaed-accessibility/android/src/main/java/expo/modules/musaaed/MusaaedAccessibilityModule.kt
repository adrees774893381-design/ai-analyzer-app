package expo.modules.musaaed

import android.content.Intent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MusaaedAccessibilityModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MusaaedAccessibility")

    Function("isEnabled") { MusaaedAccessibilityService.instance != null }

    Function("listApps") {
      appContext.reactContext?.packageManager?.let { pm ->
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        pm.queryIntentActivities(intent, 0).map {
          mapOf("label" to it.loadLabel(pm).toString(), "packageName" to it.activityInfo.packageName)
        }
      } ?: emptyList<Map<String, String>>()
    }

    AsyncFunction("runAction") { action: String, packageName: String, argument: String, promise: Promise ->
      val service = MusaaedAccessibilityService.instance
      if (service == null) {
        promise.reject("E_DISABLED", "خدمة إمكانية الوصول غير مفعّلة.", null)
      } else {
        service.run(action, packageName, argument) { ok, message ->
          if (ok) promise.resolve(message) else promise.reject("E_ACTION", message, null)
        }
      }
    }
  }
}
