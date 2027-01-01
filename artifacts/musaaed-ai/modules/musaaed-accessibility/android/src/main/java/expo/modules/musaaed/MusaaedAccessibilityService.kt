package expo.modules.musaaed

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Acts only when the app asks for one action on one named package.
 * It does not observe, record or react to events on its own.
 */
class MusaaedAccessibilityService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())
  private var busy = false

  override fun onServiceConnected() { instance = this }
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
  override fun onInterrupt() {}

  override fun onUnbind(intent: Intent?): Boolean {
    instance = null
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }

  fun run(action: String, target: String, argument: String, done: (Boolean, String) -> Unit) {
    handler.post {
      val launch = packageManager.getLaunchIntentForPackage(target)
      when {
        busy -> done(false, "هناك إجراء آخر قيد التنفيذ.")
        target == packageName || target in BLOCKED -> done(false, "هذا التطبيق محظور على التحكم بالشاشة.")
        launch == null -> done(false, "التطبيق غير مثبت.")
        else -> {
          busy = true
          try {
            startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            waitForTarget(action, target, argument, done, 20)
          } catch (e: Exception) {
            busy = false
            done(false, "تعذر فتح التطبيق المحدد.")
          }
        }
      }
    }
  }

  private fun waitForTarget(
    action: String,
    target: String,
    argument: String,
    done: (Boolean, String) -> Unit,
    attemptsLeft: Int
  ) {
    handler.postDelayed({
      if (rootInActiveWindow?.packageName?.toString() == target) {
        val result = try { perform(action, target, argument) }
          catch (e: Exception) { Pair(false, "تعذر تنفيذ الإجراء.") }
        handler.postDelayed({
          try {
            packageManager.getLaunchIntentForPackage(packageName)?.let {
              startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
          } catch (e: Exception) {
            // Keep the original action result; Android may prevent returning to the app.
          }
          busy = false
          done(result.first, result.second)
        }, 700)
      } else if (attemptsLeft > 0) {
        waitForTarget(action, target, argument, done, attemptsLeft - 1)
      } else {
        busy = false
        done(false, "لم تظهر شاشة التطبيق المحدد ضمن المهلة.")
      }
    }, 250)
  }

  private fun perform(action: String, target: String, argument: String): Pair<Boolean, String> {
    val root = rootInActiveWindow ?: return Pair(false, "تعذر قراءة الشاشة.")
    if (root.packageName?.toString() != target) return Pair(false, "الشاشة الظاهرة ليست للتطبيق الموافق عليه.")
    val nodes = mutableListOf<AccessibilityNodeInfo>()
    collect(root, nodes)
    return when (action) {
      "read_screen" -> {
        val text = nodes.filter { !it.isPassword }
          .mapNotNull { (it.text ?: it.contentDescription)?.toString()?.trim() }
          .filter { it.isNotEmpty() }.distinct().joinToString("\n").take(4000)
        Pair(true, text.ifEmpty { "لا يوجد نص قابل للقراءة." })
      }
      "tap_element" -> {
        val matches = nodes.filter {
          it.text?.toString()?.trim() == argument || it.contentDescription?.toString()?.trim() == argument
        }
        if (matches.size != 1) return Pair(false, if (matches.isEmpty()) "لم أجد العنصر." else "يوجد أكثر من عنصر بهذا الاسم.")
        var node: AccessibilityNodeInfo? = matches[0]
        while (node != null && !node.isClickable) node = node.parent
        val ok = node?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
        Pair(ok, if (ok) "تم الضغط." else "العنصر لا يقبل الضغط.")
      }
      "type_text" -> {
        val field = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
          ?: nodes.singleOrNull { it.isEditable }
          ?: return Pair(false, "لا يوجد حقل كتابة محدد.")
        if (field.isPassword) return Pair(false, "لا أكتب في حقول كلمات المرور.")
        val bundle = Bundle().apply {
          putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, argument)
        }
        val ok = field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, bundle)
        Pair(ok, if (ok) "تمت الكتابة." else "تعذرت الكتابة.")
      }
      "scroll" -> {
        val code = if (argument == "up") AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
          else AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
        val ok = nodes.firstOrNull { it.isScrollable }?.performAction(code) == true
        Pair(ok, if (ok) "تم التمرير." else "لا يمكن التمرير هنا.")
      }
      else -> Pair(false, "إجراء غير معروف.")
    }
  }

  private fun collect(node: AccessibilityNodeInfo, out: MutableList<AccessibilityNodeInfo>) {
    if (out.size >= 500 || !node.isVisibleToUser) return
    out.add(node)
    for (i in 0 until node.childCount) node.getChild(i)?.let { collect(it, out) }
  }

  companion object {
    @Volatile var instance: MusaaedAccessibilityService? = null
    private val BLOCKED = setOf(
      "com.android.settings", "com.android.vending",
      "com.android.packageinstaller", "com.google.android.packageinstaller",
      "com.android.permissioncontroller", "com.google.android.permissioncontroller"
    )
  }
}
