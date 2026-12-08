package wtf.activism.hubphotos

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.os.Build
import android.provider.MediaStore
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import org.json.JSONArray
import java.io.ByteArrayOutputStream
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val HOUR = 3_600_000L
private const val DAY = 24 * HOUR
private const val LONG_EDGE = 2048 // px: plenty for the Photo Hub, much smaller than the camera file
private const val PER_RUN = 60 // photos per run, so one run never takes too long

fun hasPhotoAccess(ctx: Context): Boolean {
    val perm =
        if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_IMAGES
        else Manifest.permission.READ_EXTERNAL_STORAGE
    return ctx.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED
}

fun deviceName(): String = "${Build.MANUFACTURER} ${Build.MODEL}".trim()

object Sync {
    private val lock = Any()

    /** One check: refresh the event windows if needed, then upload camera photos taken during them. */
    fun run(ctx: Context, manual: Boolean = false): String = synchronized(lock) { doRun(ctx, manual) }

    /** Ask the Hub for the person's events (also used when connecting). Null = link not valid. */
    fun refresh(ctx: Context, token: String): Boolean {
        val p = Prefs(ctx)
        val res = Hub.windows(token, deviceName(), BuildConfig.VERSION_NAME) ?: return false
        p.name = res.optString("name").ifBlank { null }
        p.saveWindows(res.optJSONArray("windows") ?: JSONArray())
        return true
    }

    private fun doRun(ctx: Context, manual: Boolean): String {
        val p = Prefs(ctx)
        val token = p.token ?: return "Not connected"
        if (!hasPhotoAccess(ctx)) {
            p.note = "Needs photo access: open Hub Photos and tap Allow photo access."
            return p.note
        }
        val now = System.currentTimeMillis()
        var windows = p.windows()
        val busy = windows.any { now in (it.from - 2 * HOUR)..(it.to + 2 * HOUR) }
        if (manual || busy || now - p.windowsAt > 3 * HOUR) {
            if (!refresh(ctx, token)) {
                p.unlink("This phone was disconnected in the Hub. Connect it again to keep adding photos.")
                return p.note
            }
            windows = p.windows()
        }
        // Events from the last 7 days that have started.
        val recent = windows.filter { it.from < now && it.to > now - 7 * DAY }
        if (recent.isEmpty()) {
            p.note = nextNote(windows, now)
            return p.note
        }

        val done = p.done()
        data class Photo(val id: Long, val taken: Long, val key: String, val w: Window)
        val found = mutableListOf<Photo>()
        val seenKeys = mutableSetOf<String>()
        for (w in recent) {
            for ((id, taken) in query(ctx, w.from, min(w.to, now), p.cameraOnly)) {
                val key = "$id-$taken"
                if (key in done || !seenKeys.add(key)) continue
                found += Photo(id, taken, key, w)
            }
        }
        if (found.isEmpty()) {
            p.note = "Up to date. ${nextNote(windows, now)}"
            return p.note
        }

        // Ones the Hub already has (after a reinstall, say).
        val already = mutableSetOf<String>()
        found.map { it.key }.chunked(200).forEach { already += Hub.seen(token, it) }
        p.markDone(already)
        val todo = found.filter { it.key !in already }.sortedBy { it.taken }.take(PER_RUN)

        var added = 0
        val events = linkedSetOf<String>()
        for (ph in todo) {
            val uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ph.id)
            val jpeg: ByteArray
            val size: Pair<Int, Int>
            try {
                val bmp = decode(ctx, uri)
                size = bmp.width to bmp.height
                jpeg = ByteArrayOutputStream().use { out ->
                    bmp.compress(Bitmap.CompressFormat.JPEG, 85, out)
                    out.toByteArray()
                }
                bmp.recycle()
            } catch (e: Exception) {
                p.markDone(listOf(ph.key)) // can't be read (deleted, or not a photo)
                continue
            }
            // A photo inside two events' windows goes to the one it was taken during.
            val w = recent.filter { ph.taken in it.from..it.to }
                .minByOrNull { if (ph.taken >= it.startsAt) 0L else it.startsAt - ph.taken } ?: ph.w
            val path = "${w.teamId}/${w.eventId}/phone-$token-${UUID.randomUUID()}.jpg"
            Hub.upload(path, jpeg)
            when (Hub.add(token, path, Instant.ofEpochMilli(ph.taken).toString(), size.first, size.second, ph.key)) {
                "ok" -> {
                    added++
                    events += w.title
                    p.markDone(listOf(ph.key))
                }
                "dup", "outside", "bad" -> p.markDone(listOf(ph.key))
                "ended" -> {
                    p.unlink("This phone was disconnected in the Hub. Connect it again to keep adding photos.")
                    return p.note
                }
                else -> {} // try again next time
            }
        }
        if (added > 0) p.added = p.added + added
        val more = found.size - already.size - todo.size
        p.note = when {
            added == 0 -> "Checked ${todo.size} photos; nothing new to add."
            else -> "Added $added photo${if (added == 1) "" else "s"} to ${events.joinToString(", ")}." +
                if (more > 0) " $more more on the next check." else ""
        }
        if (more > 0) Scheduler.now(ctx)
        return p.note
    }

    private fun nextNote(windows: List<Window>, now: Long): String {
        val next = windows.filter { it.startsAt > now }.minByOrNull { it.startsAt }
            ?: return "No events coming up in the next 3 days."
        return "Next: ${next.title}."
    }

    /** Camera photos taken between from and to: (MediaStore id, time taken). */
    private fun query(ctx: Context, from: Long, to: Long, cameraOnly: Boolean): List<Pair<Long, Long>> {
        val sel = StringBuilder("${MediaStore.Images.Media.DATE_TAKEN} BETWEEN ? AND ?")
        val args = mutableListOf(from.toString(), to.toString())
        sel.append(" AND ${MediaStore.MediaColumns.IS_PENDING} = 0")
        if (cameraOnly) {
            sel.append(" AND ${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?")
            args += "DCIM/%"
        }
        val out = mutableListOf<Pair<Long, Long>>()
        ctx.contentResolver.query(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DATE_TAKEN),
            sel.toString(),
            args.toTypedArray(),
            "${MediaStore.Images.Media.DATE_TAKEN} ASC",
        )?.use { c ->
            while (c.moveToNext()) out += c.getLong(0) to c.getLong(1)
        }
        return out
    }

    /** Reads the photo the right way up, shrunk so its long edge is at most 2048 px. */
    private fun decode(ctx: Context, uri: android.net.Uri): Bitmap =
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(ctx.contentResolver, uri)) { dec, info, _ ->
            val w = info.size.width
            val h = info.size.height
            val s = min(1.0, LONG_EDGE.toDouble() / max(w, h))
            if (s < 1.0) dec.setTargetSize(max(1, (w * s).roundToInt()), max(1, (h * s).roundToInt()))
            dec.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
}

class SyncWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        try {
            Sync.run(applicationContext, inputData.getBoolean("manual", false))
        } catch (e: Exception) {
            Prefs(applicationContext).note = "Couldn't reach the Hub (${e.message ?: "no connection"}). Will try again."
        }
        // Watch for the next new photo.
        if (tags.contains("trigger")) Scheduler.watch(applicationContext, ExistingWorkPolicy.APPEND_OR_REPLACE)
        return Result.success()
    }
}

object Scheduler {
    private fun net(ctx: Context) =
        if (Prefs(ctx).wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED

    /** Every 15 minutes, plus soon after each new photo. Call after connecting or changing a setting. */
    fun start(ctx: Context) {
        val wm = WorkManager.getInstance(ctx)
        if (Prefs(ctx).token == null) {
            wm.cancelAllWork()
            return
        }
        val periodic = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(net(ctx)).build())
            .build()
        wm.enqueueUniquePeriodicWork("hub-photos-every-15", ExistingPeriodicWorkPolicy.UPDATE, periodic)
        watch(ctx, ExistingWorkPolicy.REPLACE)
    }

    /** Runs when a new photo appears (waits 30 s for a burst to finish). */
    fun watch(ctx: Context, policy: ExistingWorkPolicy) {
        if (Prefs(ctx).token == null) return
        val c = Constraints.Builder()
            .setRequiredNetworkType(net(ctx))
            .addContentUriTrigger(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true)
            .setTriggerContentUpdateDelay(Duration.ofSeconds(30))
            .setTriggerContentMaxDelay(Duration.ofMinutes(2))
            .build()
        val req = OneTimeWorkRequestBuilder<SyncWorker>().setConstraints(c).addTag("trigger").build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("hub-photos-new-photo", policy, req)
    }

    /** A check straight away (when there's a connection). */
    fun now(ctx: Context, manual: Boolean = false) {
        val req = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(net(ctx)).build())
            .setInputData(workDataOf("manual" to manual))
            .build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("hub-photos-now", ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }
}
