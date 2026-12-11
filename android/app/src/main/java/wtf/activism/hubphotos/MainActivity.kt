package wtf.activism.hubphotos

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.format.DateUtils
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import java.text.DateFormat
import java.util.Date
import java.util.concurrent.Executors

private const val NAVY = 0xFF071130.toInt()
private const val PINK = 0xFFE8399F.toInt()
private const val GREY = 0xFF5B6475.toInt()

class MainActivity : Activity(), SharedPreferences.OnSharedPreferenceChangeListener {
    private lateinit var prefs: Prefs
    private lateinit var body: LinearLayout
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var message: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        val scroll = ScrollView(this)
        body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(32))
        }
        scroll.addView(body)
        scroll.setOnApplyWindowInsetsListener { v, insets ->
            val top = if (Build.VERSION.SDK_INT >= 30) insets.getInsets(WindowInsets.Type.systemBars()).top
            else @Suppress("DEPRECATION") insets.systemWindowInsetTop
            v.setPadding(0, top, 0, 0)
            insets
        }
        setContentView(scroll)
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onResume() {
        super.onResume()
        prefs.sp.registerOnSharedPreferenceChangeListener(this)
        if (prefs.token != null) Scheduler.start(this)
        render()
    }

    override fun onPause() {
        super.onPause()
        prefs.sp.unregisterOnSharedPreferenceChangeListener(this)
    }

    override fun onSharedPreferenceChanged(sp: SharedPreferences?, key: String?) {
        main.post { render() }
    }

    /** movementhub://link?token=… from the Hub. */
    private fun handle(intent: Intent?) {
        val token = intent?.data?.getQueryParameter("token") ?: return
        connect(token)
    }

    private fun connect(raw: String) {
        val token = raw.trim().lowercase().substringAfterLast("token=").filter { it in "0123456789abcdef" }
        if (token.length != 32) {
            message = "That doesn't look like a link code. In the Hub, tap Connect this phone instead."
            render()
            return
        }
        message = "Connecting…"
        render()
        io.execute {
            val ok = try {
                Sync.refresh(this, token)
            } catch (e: Exception) {
                null
            }
            main.post {
                when (ok) {
                    true -> {
                        prefs.token = token
                        prefs.note = "Connected."
                        message = null
                        Scheduler.start(this)
                        Scheduler.now(this, manual = true)
                        if (!hasPhotoAccess(this)) askForPhotos()
                    }
                    false -> message = "That link has been stopped or replaced. Make a new one in the Hub."
                    null -> message = "Couldn't reach the Hub. Check your connection and try again."
                }
                render()
            }
        }
    }

    private fun askForPhotos() {
        val perms =
            if (Build.VERSION.SDK_INT >= 34) arrayOf(
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED,
            )
            else if (Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.READ_MEDIA_IMAGES)
            else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
        requestPermissions(perms, 1)
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        if (hasPhotoAccess(this)) Scheduler.now(this, manual = true)
        render()
    }

    private fun render() {
        body.removeAllViews()
        body.addView(text("Hub Photos", 26f, NAVY, bold = true))
        body.addView(
            text(
                "Photos you take during your We The Free Labs events go straight into that event's photos. " +
                    "Other photos stay on your phone.",
                15f, GREY,
            ).padTop(6),
        )
        message?.let { body.addView(card(it, PINK)) }

        val token = prefs.token
        if (token == null) {
            renderConnect()
            return
        }

        val who = prefs.name?.let { "Connected as $it" } ?: "Connected"
        body.addView(card("$who. ${prefs.added} photos added from this phone.", NAVY))

        if (!hasPhotoAccess(this)) {
            body.addView(
                text(
                    "Hub Photos needs to see your photos. When Android asks, pick \"Allow all\" " +
                        "(\"Select photos\" only lets it see the ones you pick).",
                    15f, NAVY,
                ).padTop(16),
            )
            body.addView(button("Allow photo access", primary = true) { askForPhotos() })
            if (Build.VERSION.SDK_INT >= 33) {
                body.addView(button("Open app settings") { openAppSettings() })
            }
        }

        // What happened last
        if (prefs.note.isNotBlank()) {
            val ago = if (prefs.noteAt > 0) DateUtils.getRelativeTimeSpanString(prefs.noteAt).toString() else ""
            body.addView(section("Last check"))
            body.addView(text(prefs.note, 15f, NAVY))
            if (ago.isNotBlank()) body.addView(text(ago, 13f, GREY))
        }
        body.addView(button("Check now") {
            prefs.note = "Checking…"
            Scheduler.now(this, manual = true)
        })

        // Coming up
        val now = System.currentTimeMillis()
        val windows = prefs.windows().filter { it.to > now - 7 * 24 * 3_600_000L }.sortedBy { it.startsAt }
        body.addView(section("Your events"))
        if (windows.isEmpty()) {
            body.addView(text("None in the last week or the next 3 days.", 15f, GREY))
        }
        val fmt = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT)
        for (w in windows.take(8)) {
            val on = now in w.from..w.to
            body.addView(
                text(
                    (if (on) "● Adding photos now · " else "") + w.title,
                    15f, if (on) PINK else NAVY, bold = on,
                ).padTop(8),
            )
            body.addView(text("${fmt.format(Date(w.startsAt))} · ${w.community}", 13f, GREY))
        }
        body.addView(
            text("Photos taken from 1 hour before an event until 1 hour after it ends are added.", 13f, GREY).padTop(8),
        )

        // Settings
        body.addView(section("Settings"))
        body.addView(toggle("Only upload on Wi-Fi", prefs.wifiOnly) {
            prefs.wifiOnly = it
            Scheduler.start(this)
        })
        body.addView(toggle("Only camera photos (skip screenshots and saved images)", prefs.cameraOnly) {
            prefs.cameraOnly = it
        })
        body.addView(
            text(
                "Samsung phones put apps to sleep. To keep this one checking: App info → Battery → Unrestricted.",
                13f, GREY,
            ).padTop(12),
        )
        body.addView(button("Open App info") { openAppSettings() })
        body.addView(button("Disconnect this phone") {
            prefs.unlink("Disconnected.")
            Scheduler.start(this)
        })
        body.addView(text("Version ${BuildConfig.VERSION_NAME}", 12f, GREY).padTop(20))
    }

    private fun renderConnect() {
        body.addView(section("Connect to the Hub"))
        body.addView(
            text(
                "1. On this phone, open We The Free Labs and go to Resources → Photo Hub → Photos from my phone.\n" +
                    "2. Tap Connect this phone. This app opens and connects by itself.",
                15f, NAVY,
            ),
        )
        body.addView(button("Open the Hub", primary = true) {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.HUB_URL + "/resources#phone-photos")))
        })
        body.addView(text("Or paste the link code from the Hub:", 14f, GREY).padTop(20))
        val input = EditText(this).apply {
            hint = "Link code"
            setSingleLine()
        }
        body.addView(input)
        body.addView(button("Connect") { connect(input.text.toString()) })
        if (prefs.note.isNotBlank()) body.addView(text(prefs.note, 13f, GREY).padTop(16))
    }

    private fun openAppSettings() {
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
    }

    // Small view helpers
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun text(s: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        text = s
        textSize = size
        setTextColor(color)
        if (bold) typeface = Typeface.DEFAULT_BOLD
        setLineSpacing(0f, 1.15f)
    }

    private fun TextView.padTop(v: Int): TextView = apply { setPadding(0, dp(v), 0, 0) }

    private fun section(s: String) = text(s.uppercase(), 13f, PINK, bold = true).apply {
        setPadding(0, dp(24), 0, dp(6))
        letterSpacing = 0.08f
    }

    private fun card(s: String, bg: Int) = TextView(this).apply {
        text = s
        textSize = 15f
        setTextColor(Color.WHITE)
        setPadding(dp(14), dp(12), dp(14), dp(12))
        background = GradientDrawable().apply {
            cornerRadius = dp(14).toFloat()
            setColor(bg)
        }
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(16) }
    }

    private fun button(label: String, primary: Boolean = false, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 15f
        setTextColor(if (primary) Color.WHITE else NAVY)
        background = GradientDrawable().apply {
            cornerRadius = dp(14).toFloat()
            if (primary) setColor(PINK) else {
                setColor(Color.WHITE)
                setStroke(dp(1), 0x33071130)
            }
        }
        layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) }
        setOnClickListener { onClick() }
    }

    private fun toggle(label: String, on: Boolean, onChange: (Boolean) -> Unit): View = Switch(this).apply {
        text = label
        textSize = 15f
        setTextColor(NAVY)
        isChecked = on
        gravity = Gravity.CENTER_VERTICAL
        setPadding(0, dp(8), 0, dp(8))
        setOnCheckedChangeListener { _, v -> onChange(v) }
    }
}
