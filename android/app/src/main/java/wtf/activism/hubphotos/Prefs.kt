package wtf.activism.hubphotos

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import java.io.File
import java.time.OffsetDateTime

/** One event's photo window, as the Hub sends it. */
data class Window(
    val eventId: String,
    val teamId: String,
    val title: String,
    val community: String,
    val startsAt: Long,
    val from: Long,
    val to: Long,
)

fun parseWindows(json: JSONArray?): List<Window> {
    if (json == null) return emptyList()
    val out = mutableListOf<Window>()
    for (i in 0 until json.length()) {
        val o = json.getJSONObject(i)
        out += Window(
            eventId = o.getString("event_id"),
            teamId = o.getString("team_id"),
            title = o.optString("title"),
            community = o.optString("community"),
            startsAt = time(o.getString("starts_at")),
            from = time(o.getString("from")),
            to = time(o.getString("to")),
        )
    }
    return out
}

private fun time(s: String): Long = OffsetDateTime.parse(s).toInstant().toEpochMilli()

/** Settings and state, kept on the phone. */
class Prefs(private val context: Context) {
    val sp: SharedPreferences = context.getSharedPreferences("hub", Context.MODE_PRIVATE)

    var token: String?
        get() = sp.getString("token", null)
        set(v) = sp.edit().putString("token", v).apply()
    var name: String?
        get() = sp.getString("name", null)
        set(v) = sp.edit().putString("name", v).apply()
    var wifiOnly: Boolean
        get() = sp.getBoolean("wifiOnly", false)
        set(v) = sp.edit().putBoolean("wifiOnly", v).apply()
    var cameraOnly: Boolean
        get() = sp.getBoolean("cameraOnly", true)
        set(v) = sp.edit().putBoolean("cameraOnly", v).apply()
    var note: String
        get() = sp.getString("note", "") ?: ""
        set(v) = sp.edit().putString("note", v).putLong("noteAt", System.currentTimeMillis()).apply()
    val noteAt: Long get() = sp.getLong("noteAt", 0)
    var added: Int
        get() = sp.getInt("added", 0)
        set(v) = sp.edit().putInt("added", v).apply()

    val windowsAt: Long get() = sp.getLong("windowsAt", 0)
    fun windows(): List<Window> =
        try {
            parseWindows(JSONArray(sp.getString("windows", "[]")))
        } catch (e: Exception) {
            emptyList()
        }

    fun saveWindows(json: JSONArray) {
        sp.edit().putString("windows", json.toString()).putLong("windowsAt", System.currentTimeMillis()).apply()
    }

    fun unlink(why: String) {
        sp.edit().remove("token").remove("name").remove("windows").remove("windowsAt").apply()
        note = why
    }

    // Photos already dealt with ("<media id>-<time taken>"), one per line.
    private val doneFile get() = File(context.filesDir, "done.txt")

    fun done(): MutableSet<String> =
        if (doneFile.exists()) doneFile.readLines().filter { it.isNotBlank() }.toMutableSet() else mutableSetOf()

    fun markDone(keys: Collection<String>) {
        if (keys.isEmpty()) return
        doneFile.appendText(keys.joinToString("\n", postfix = "\n"))
    }
}
