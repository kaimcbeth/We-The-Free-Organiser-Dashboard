package wtf.activism.hubphotos

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Talks to the Hub's database (Supabase), using the public key plus the phone's link code. */
object Hub {
    private fun open(path: String, contentType: String): HttpURLConnection {
        val c = URL(BuildConfig.SUPABASE_URL + path).openConnection() as HttpURLConnection
        c.connectTimeout = 20_000
        c.readTimeout = 60_000
        c.requestMethod = "POST"
        c.doOutput = true
        c.setRequestProperty("apikey", BuildConfig.SUPABASE_KEY)
        c.setRequestProperty("Authorization", "Bearer " + BuildConfig.SUPABASE_KEY)
        c.setRequestProperty("Content-Type", contentType)
        return c
    }

    private fun send(c: HttpURLConnection, body: ByteArray): String {
        c.outputStream.use { it.write(body) }
        val code = c.responseCode
        val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
        c.disconnect()
        if (code !in 200..299) throw IOException("Hub said $code: ${text.take(200)}")
        return text
    }

    /** Calls a database function; returns its JSON answer (or null). */
    fun rpc(name: String, args: JSONObject): Any? {
        val text = send(open("/rest/v1/rpc/$name", "application/json"), args.toString().toByteArray())
        if (text.isBlank()) return null
        val v = JSONTokener(text).nextValue()
        return if (v == JSONObject.NULL) null else v
    }

    /** The person's name and event windows; null when the link was stopped. */
    fun windows(token: String, device: String, version: String): JSONObject? =
        rpc(
            "phone_sync_windows",
            JSONObject().put("p_token", token).put("p_device", device).put("p_version", version),
        ) as? JSONObject

    fun seen(token: String, keys: List<String>): Set<String> {
        val v = rpc("phone_sync_seen", JSONObject().put("p_token", token).put("p_keys", JSONArray(keys)))
        val arr = v as? JSONArray ?: return emptySet()
        return (0 until arr.length()).map { arr.getString(it) }.toSet()
    }

    fun upload(path: String, jpeg: ByteArray) {
        val c = open("/storage/v1/object/event-photos/$path", "image/jpeg")
        c.setRequestProperty("x-upsert", "false")
        c.setRequestProperty("cache-control", "3600")
        send(c, jpeg)
    }

    fun add(token: String, path: String, takenAt: String, width: Int, height: Int, key: String): String =
        rpc(
            "add_phone_photo",
            JSONObject()
                .put("p_token", token)
                .put("p_path", path)
                .put("p_taken_at", takenAt)
                .put("p_width", width)
                .put("p_height", height)
                .put("p_media_key", key),
        ) as? String ?: "?"
}
