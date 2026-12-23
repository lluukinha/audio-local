package com.lucasdev.audiolocal.plugin

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.media.MediaMetadataRetriever
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.StatFs
import android.os.SystemClock
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Log
import android.webkit.MimeTypeMap
import androidx.activity.result.ActivityResult
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.Clock
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSourceBitmapLoader
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.mp3.Mp3Extractor
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultAssetLoaderFactory
import androidx.media3.transformer.DefaultDecoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * Plugin Capacitor local do AudioLocal.
 *
 * Responsabilidades nativas no Android:
 *  - Receber um único áudio compartilhado (ACTION_SEND com MIME de áudio), copiá-lo
 *    imediatamente para o cache privado e persistir uma importação pendente
 *    que sobrevive ao encerramento do processo;
 *  - Seletor de arquivos restrito a áudio (ACTION_OPEN_DOCUMENT);
 *  - Gravação pelo microfone em M4A/AAC (MediaRecorder);
 *  - Corte de um trecho para um novo M4A/AAC (Media3 Transformer);
 *  - "Salvar cópia" via Storage Access Framework (ACTION_CREATE_DOCUMENT);
 *  - Espaço livre em disco e abertura das configurações do app.
 *
 * Todos os caminhos expostos ao JavaScript são relativos ao cache privado
 * (Directory.Cache) ou aos dados privados (Directory.Data) do aplicativo.
 */
@CapacitorPlugin(
    name = "AudioLocalNative",
    permissions = [
        Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone")
    ]
)
class AudioLocalNativePlugin : Plugin() {

    companion object {
        private const val TAG = "AudioLocalNative"
        private const val MANIFEST_FILE = "pending-import.json"
        private const val INCOMING_DIR = "incoming"
        private const val RECORDINGS_DIR = "recordings"
        private const val LIBRARY_FILES_PREFIX = "audio-library/files/"
        private const val EXTRA_HANDLED = "com.lucasdev.audiolocal.SHARE_HANDLED"
        private const val COPY_BUFFER_BYTES = 64 * 1024

        private val AUDIO_EXTENSIONS = setOf(
            "mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac",
            "webm", "amr", "3gp", "caf", "aiff", "aif", "wma", "mp4"
        )
    }

    private data class ImportedFile(
        val relativePath: String,
        val originalFileName: String,
        val mimeType: String,
        val extension: String,
        val sizeBytes: Long,
        val durationMs: Long?
    )

    private val executor: ExecutorService = Executors.newSingleThreadExecutor()

    private val recorderLock = Any()
    private var mediaRecorder: MediaRecorder? = null
    private var recordingFile: File? = null
    private var recordingStartedAt: Long = 0

    override fun load() {
        // Inicialização fria por compartilhamento: a intent chega no onCreate.
        handleShareIntent(activity?.intent)
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        // App já aberto (launchMode singleTask): novos compartilhamentos chegam aqui.
        handleShareIntent(intent)
    }

    override fun handleOnDestroy() {
        discardRecordingInternal()
        executor.shutdown()
        super.handleOnDestroy()
    }

    // ------------------------------------------------------------------
    // Compartilhamento recebido
    // ------------------------------------------------------------------

    private fun handleShareIntent(intent: Intent?) {
        if (intent == null) {
            return
        }
        val action = intent.action
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) {
            return
        }
        // Evita reprocessar a mesma intent quando a Activity é recriada.
        if (intent.getBooleanExtra(EXTRA_HANDLED, false)) {
            return
        }
        intent.putExtra(EXTRA_HANDLED, true)

        val uris = extractUris(intent)
        val intentType = intent.type
        val importId = UUID.randomUUID().toString()

        executor.execute {
            try {
                when {
                    uris.isEmpty() -> writeManifest(importId, "invalid", null)
                    uris.size > 1 -> writeManifest(importId, "multiple-files", null)
                    else -> {
                        val imported = importUri(uris[0], intentType)
                        if (imported == null) {
                            writeManifest(importId, "invalid", null)
                        } else {
                            writeManifest(importId, "ready", imported)
                        }
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Falha ao importar áudio compartilhado", e)
                writeManifest(importId, "invalid", null)
            }
            // retainUntilConsumed = true: o evento aguarda o JavaScript registrar
            // o listener, cobrindo a corrida na inicialização fria.
            notifyListeners("pendingImport", JSObject().put("importId", importId), true)
        }
    }

    private fun extractUris(intent: Intent): List<Uri> {
        val uris = mutableListOf<Uri>()
        val clip = intent.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        }
        if (uris.isEmpty()) {
            if (intent.action == Intent.ACTION_SEND) {
                val single: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_STREAM)
                }
                single?.let { uris.add(it) }
            } else {
                val multiple: ArrayList<Uri>? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
                }
                multiple?.let { uris.addAll(it) }
            }
        }
        return uris
    }

    /**
     * Copia imediatamente o conteúdo da URI (content:// ou file://) para o
     * cache privado, sem depender da permissão temporária depois da cópia.
     * Retorna null quando o conteúdo não pode ser confirmado como áudio legível.
     */
    private fun importUri(uri: Uri, intentType: String?): ImportedFile? {
        val resolver = context.contentResolver
        val displayName = queryDisplayName(uri)
            ?: uri.lastPathSegment?.substringAfterLast('/')
            ?: "audio"

        var mimeType = resolver.getType(uri) ?: intentType ?: ""
        val extension = resolveAudioExtension(displayName, mimeType) ?: return null
        if (!mimeType.startsWith("audio/")) {
            mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension) ?: "audio/*"
        }

        val target = File(incomingDir(), "${UUID.randomUUID()}.$extension")
        try {
            resolver.openInputStream(uri).use { input ->
                if (input == null) {
                    return null
                }
                FileOutputStream(target).use { output ->
                    input.copyTo(output, COPY_BUFFER_BYTES)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Falha ao copiar URI compartilhada", e)
            target.delete()
            return null
        }
        if (target.length() <= 0L) {
            target.delete()
            return null
        }
        return ImportedFile(
            relativePath = "$INCOMING_DIR/${target.name}",
            originalFileName = displayName,
            mimeType = mimeType,
            extension = extension,
            sizeBytes = target.length(),
            durationMs = probeDurationMs(target)
        )
    }

    private fun resolveAudioExtension(fileName: String, mimeType: String): String? {
        val fromName = fileName.substringAfterLast('.', "").lowercase()
        if (fromName in AUDIO_EXTENSIONS) {
            return if (fromName == "mp4") "m4a" else fromName
        }
        val fromMime = MimeTypeMap.getSingleton()
            .getExtensionFromMimeType(mimeType.lowercase())
            ?.lowercase()
            ?.takeIf { it in AUDIO_EXTENSIONS }
        return when (fromMime) {
            null -> null
            "mp4" -> "m4a"
            else -> fromMime
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        return try {
            context.contentResolver
                .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { cursor ->
                    if (cursor.moveToFirst() && !cursor.isNull(0)) cursor.getString(0) else null
                }
        } catch (e: Exception) {
            null
        }
    }

    private fun probeDurationMs(file: File): Long? {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(file.absolutePath)
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        } catch (e: Exception) {
            null
        } finally {
            try {
                retriever.release()
            } catch (e: Exception) {
                // liberação em melhor esforço
            }
        }
    }

    private fun writeManifest(importId: String, status: String, file: ImportedFile?) {
        val json = JSONObject()
            .put("importId", importId)
            .put("status", status)
        if (file != null) {
            json.put("relativePath", file.relativePath)
                .put("originalFileName", file.originalFileName)
                .put("mimeType", file.mimeType)
                .put("extension", file.extension)
                .put("sizeBytes", file.sizeBytes)
                .put("durationMs", file.durationMs ?: JSONObject.NULL)
        }
        File(context.cacheDir, MANIFEST_FILE).writeText(json.toString())
    }

    @PluginMethod
    fun getPendingImport(call: PluginCall) {
        executor.execute {
            val manifest = File(context.cacheDir, MANIFEST_FILE)
            val ret = JSObject()
            if (!manifest.exists()) {
                ret.put("status", "none")
                call.resolve(ret)
                return@execute
            }
            try {
                val json = JSONObject(manifest.readText())
                val status = json.optString("status", "invalid")
                ret.put("status", status)
                ret.put("importId", json.optString("importId", ""))
                if (status == "ready") {
                    val relativePath = json.optString("relativePath", "")
                    val file = File(context.cacheDir, relativePath)
                    if (relativePath.isEmpty() || relativePath.contains("..") || !file.exists()) {
                        ret.put("status", "invalid")
                    } else {
                        val fileObj = JSObject()
                            .put("relativePath", relativePath)
                            .put("originalFileName", json.optString("originalFileName", "audio"))
                            .put("mimeType", json.optString("mimeType", "audio/*"))
                            .put("extension", json.optString("extension", ""))
                            .put("sizeBytes", json.optLong("sizeBytes", file.length()))
                        if (json.isNull("durationMs")) {
                            fileObj.put("durationMs", JSONObject.NULL)
                        } else {
                            fileObj.put("durationMs", json.optLong("durationMs"))
                        }
                        ret.put("file", fileObj)
                    }
                }
                call.resolve(ret)
            } catch (e: Exception) {
                Log.e(TAG, "Manifesto de importação ilegível; descartando", e)
                manifest.delete()
                ret.put("status", "none")
                call.resolve(ret)
            }
        }
    }

    @PluginMethod
    fun consumePendingImport(call: PluginCall) {
        executor.execute {
            File(context.cacheDir, MANIFEST_FILE).delete()
            call.resolve()
        }
    }

    // ------------------------------------------------------------------
    // Seleção de arquivo
    // ------------------------------------------------------------------

    @PluginMethod
    fun pickAudioFile(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "audio/*"
        }
        startActivityForResult(call, intent, "pickAudioResult")
    }

    @ActivityCallback
    private fun pickAudioResult(call: PluginCall, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("status", "canceled"))
            return
        }
        executor.execute {
            try {
                val imported = importUri(uri, null)
                if (imported == null) {
                    call.reject("invalid-audio")
                } else {
                    call.resolve(
                        JSObject()
                            .put("status", "picked")
                            .put("file", importedToJs(imported))
                    )
                }
            } catch (e: Exception) {
                Log.e(TAG, "Falha ao ler arquivo selecionado", e)
                call.reject("read-failed")
            }
        }
    }

    private fun importedToJs(imported: ImportedFile): JSObject {
        val obj = JSObject()
            .put("relativePath", imported.relativePath)
            .put("originalFileName", imported.originalFileName)
            .put("mimeType", imported.mimeType)
            .put("extension", imported.extension)
            .put("sizeBytes", imported.sizeBytes)
        obj.put("durationMs", imported.durationMs ?: JSONObject.NULL)
        return obj
    }

    // ------------------------------------------------------------------
    // Gravação (MediaRecorder, M4A/AAC)
    // ------------------------------------------------------------------

    @PluginMethod
    fun startRecording(call: PluginCall) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("permission-denied")
            return
        }
        synchronized(recorderLock) {
            if (mediaRecorder != null) {
                call.reject("already-recording")
                return
            }
            val file = File(recordingsDir(), "${UUID.randomUUID()}.m4a")
            val recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            try {
                recorder.setAudioSource(MediaRecorder.AudioSource.MIC)
                recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                recorder.setAudioEncodingBitRate(128_000)
                recorder.setAudioSamplingRate(44_100)
                recorder.setOutputFile(file.absolutePath)
                recorder.setOnErrorListener { _, what, extra ->
                    Log.w(TAG, "Gravação interrompida pelo sistema (what=$what extra=$extra)")
                    handleRecorderInterruption()
                }
                recorder.prepare()
                recorder.start()
                mediaRecorder = recorder
                recordingFile = file
                recordingStartedAt = SystemClock.elapsedRealtime()
                call.resolve()
            } catch (e: Exception) {
                Log.e(TAG, "Falha ao iniciar gravação", e)
                try {
                    recorder.release()
                } catch (releaseError: Exception) {
                    // liberação em melhor esforço
                }
                file.delete()
                mediaRecorder = null
                recordingFile = null
                call.reject(if (hasNoSpace(e)) "no space" else "recording-failed")
            }
        }
    }

    @PluginMethod
    fun stopRecording(call: PluginCall) {
        try {
            val payload = finishRecording()
            if (payload == null) {
                call.reject("recording-failed")
            } else {
                call.resolve(payload)
            }
        } catch (e: Exception) {
            call.reject(if (hasNoSpace(e)) "no space" else "recording-failed")
        }
    }

    @PluginMethod
    fun discardRecording(call: PluginCall) {
        discardRecordingInternal()
        call.resolve()
    }

    private fun finishRecording(): JSObject? {
        synchronized(recorderLock) {
            val recorder = mediaRecorder ?: return null
            val file = recordingFile
            mediaRecorder = null
            recordingFile = null
            val elapsedMs = SystemClock.elapsedRealtime() - recordingStartedAt
            try {
                recorder.stop()
            } catch (e: Exception) {
                // stop() falha quando não há dados válidos (gravação curta demais).
                recorder.release()
                file?.delete()
                return null
            }
            recorder.release()
            if (file == null || !file.exists() || file.length() <= 0L) {
                file?.delete()
                return null
            }
            val durationMs = probeDurationMs(file) ?: elapsedMs
            return JSObject()
                .put("relativePath", "$RECORDINGS_DIR/${file.name}")
                .put("mimeType", "audio/mp4")
                .put("extension", "m4a")
                .put("sizeBytes", file.length())
                .put("durationMs", durationMs)
        }
    }

    private fun handleRecorderInterruption() {
        try {
            val payload = finishRecording()
            if (payload != null) {
                notifyListeners("recordingInterrupted", payload, true)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Falha ao finalizar gravação interrompida", e)
        }
    }

    private fun discardRecordingInternal() {
        synchronized(recorderLock) {
            val recorder = mediaRecorder ?: run {
                recordingFile?.delete()
                recordingFile = null
                return
            }
            mediaRecorder = null
            try {
                recorder.stop()
            } catch (e: Exception) {
                // Descartando: falha no stop é irrelevante.
            }
            try {
                recorder.release()
            } catch (e: Exception) {
                // liberação em melhor esforço
            }
            recordingFile?.delete()
            recordingFile = null
        }
    }

    // ------------------------------------------------------------------
    // Salvar cópia (Storage Access Framework)
    // ------------------------------------------------------------------

    @PluginMethod
    fun saveCopy(call: PluginCall) {
        val relativePath = call.getString("relativePath")
        val suggestedName = call.getString("suggestedName") ?: "audio"
        val mimeType = call.getString("mimeType") ?: "audio/*"
        val source = resolveLibraryFile(relativePath)
        if (source == null || !source.exists()) {
            call.reject("file-not-found")
            return
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mimeType
            putExtra(Intent.EXTRA_TITLE, suggestedName)
        }
        startActivityForResult(call, intent, "saveCopyResult")
    }

    @ActivityCallback
    private fun saveCopyResult(call: PluginCall, result: ActivityResult) {
        val target = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || target == null) {
            call.resolve(JSObject().put("status", "canceled"))
            return
        }
        val source = resolveLibraryFile(call.getString("relativePath"))
        if (source == null || !source.exists()) {
            call.reject("file-not-found")
            return
        }
        executor.execute {
            try {
                context.contentResolver.openOutputStream(target).use { output ->
                    if (output == null) {
                        call.reject("export-failed")
                        return@execute
                    }
                    FileInputStream(source).use { input ->
                        input.copyTo(output, COPY_BUFFER_BYTES)
                    }
                }
                call.resolve(JSObject().put("status", "saved"))
            } catch (e: Exception) {
                Log.e(TAG, "Falha ao salvar cópia", e)
                call.reject(if (hasNoSpace(e)) "no space" else "export-failed")
            }
        }
    }

    /** Resolve um arquivo dentro de audio-library/files, bloqueando path traversal. */
    /**
     * Grava só o trecho pedido em um novo M4A no cache. O arquivo de origem nunca é
     * alterado; quem decide substituí-lo é a camada TypeScript.
     */
    @PluginMethod
    fun trimAudio(call: PluginCall) {
        val startMs = call.getInt("startMs")?.toLong()
        val endMs = call.getInt("endMs")?.toLong()
        val relativePath = call.getString("relativePath")
        val source = if (call.getString("directory") == "data") {
            resolveLibraryFile(relativePath)
        } else {
            resolveTempFile(relativePath)
        }
        if (source == null || !source.exists()) {
            call.reject("file-not-found")
            return
        }
        if (startMs == null || endMs == null || startMs < 0 || endMs <= startMs) {
            call.reject("trim-failed")
            return
        }
        val target = File(incomingDir(), "${UUID.randomUUID()}.m4a")
        val clip = MediaItem.ClippingConfiguration.Builder()
            .setStartPositionMs(startMs)
            .setEndPositionMs(endMs)
            .build()
        val finish = { error: Exception? ->
            if (error == null) {
                executor.execute { finishTrim(call, target, endMs - startMs) }
            } else {
                Log.e(TAG, "Falha ao cortar áudio", error)
                target.delete()
                call.reject(if (hasNoSpace(error)) "no space" else "trim-failed")
            }
        }
        transcode(source, clip, target) { error ->
            if (error == null || hasNoSpace(error)) {
                finish(error)
                return@transcode
            }
            // AAC puro e AMR não têm índice, e estimar a posição pelo tamanho poderia
            // cortar o trecho errado. Convertido inteiro em M4A, o áudio ganha um índice.
            val indexed = File(incomingDir(), "${UUID.randomUUID()}.m4a")
            transcode(source, MediaItem.ClippingConfiguration.UNSET, indexed) { indexingError ->
                if (indexingError != null) {
                    indexed.delete()
                    finish(indexingError)
                } else {
                    transcode(indexed, clip, target) { trimError ->
                        indexed.delete()
                        finish(trimError)
                    }
                }
            }
        }
    }

    /** Grava em M4A/AAC o trecho pedido de `source`. `onDone` recebe `null` se deu certo. */
    @OptIn(UnstableApi::class)
    private fun transcode(
        source: File,
        clip: MediaItem.ClippingConfiguration,
        target: File,
        onDone: (Exception?) -> Unit
    ) {
        val mediaItem = MediaItem.Builder()
            .setUri(Uri.fromFile(source))
            .setClippingConfiguration(clip)
            .build()
        // Capas embutidas em MP3 contam como vídeo e não vão para o trecho.
        val edited = EditedMediaItem.Builder(mediaItem).setRemoveVideo(true).build()
        val listener = object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                onDone(null)
            }

            override fun onError(
                composition: Composition,
                exportResult: ExportResult,
                exportException: ExportException
            ) {
                onDone(exportException)
            }
        }
        // Em MP3 de taxa variável, só com o índice o corte começa no ponto exato.
        val extractors = DefaultExtractorsFactory()
            .setMp3ExtractorFlags(Mp3Extractor.FLAG_ENABLE_INDEX_SEEKING)
        // O Transformer exige uma thread com Looper.
        bridge.executeOnMainThread {
            try {
                Transformer.Builder(context)
                    .setAudioMimeType(MimeTypes.AUDIO_AAC)
                    .setAssetLoaderFactory(
                        DefaultAssetLoaderFactory(
                            context,
                            DefaultDecoderFactory.Builder(context).build(),
                            Clock.DEFAULT,
                            DefaultMediaSourceFactory(context, extractors),
                            DataSourceBitmapLoader(context)
                        )
                    )
                    .addListener(listener)
                    .build()
                    .start(edited, target.absolutePath)
            } catch (e: Exception) {
                onDone(e)
            }
        }
    }

    private fun finishTrim(call: PluginCall, target: File, expectedMs: Long) {
        if (target.length() <= 0L) {
            target.delete()
            call.reject("trim-failed")
            return
        }
        call.resolve(
            JSObject()
                .put("relativePath", "$INCOMING_DIR/${target.name}")
                .put("mimeType", "audio/mp4")
                .put("extension", "m4a")
                .put("sizeBytes", target.length())
                .put("durationMs", probeDurationMs(target) ?: expectedMs)
        )
    }

    /** Aceita somente arquivos temporários de áudio do próprio app. */
    private fun resolveTempFile(relativePath: String?): File? {
        if (relativePath.isNullOrEmpty()) {
            return null
        }
        val file = File(context.cacheDir, relativePath).canonicalFile
        val allowed = listOf(incomingDir().canonicalFile, recordingsDir().canonicalFile)
        return if (allowed.any { it == file.parentFile }) file else null
    }

    private fun resolveLibraryFile(relativePath: String?): File? {
        if (relativePath.isNullOrEmpty() || relativePath.contains("..") || relativePath.startsWith("/")) {
            return null
        }
        if (!relativePath.startsWith(LIBRARY_FILES_PREFIX)) {
            return null
        }
        val file = File(context.filesDir, relativePath)
        val libraryRoot = File(context.filesDir, LIBRARY_FILES_PREFIX).canonicalPath
        return if (file.canonicalPath.startsWith(libraryRoot)) file else null
    }

    // ------------------------------------------------------------------
    // Utilidades
    // ------------------------------------------------------------------

    @PluginMethod
    fun getFreeDiskSpace(call: PluginCall) {
        try {
            val stat = StatFs(context.filesDir.absolutePath)
            call.resolve(JSObject().put("freeBytes", stat.availableBytes))
        } catch (e: Exception) {
            call.resolve(JSObject().put("freeBytes", Long.MAX_VALUE))
        }
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        val intent = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", context.packageName, null)
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        call.resolve()
    }

    private fun incomingDir(): File = File(context.cacheDir, INCOMING_DIR).apply { mkdirs() }

    private fun recordingsDir(): File = File(context.cacheDir, RECORDINGS_DIR).apply { mkdirs() }

    private fun hasNoSpace(e: Exception): Boolean {
        // O Media3 guarda o erro de escrita original em "cause".
        return generateSequence<Throwable>(e) { it.cause }.take(8).any {
            val message = (it.message ?: "").lowercase()
            message.contains("enospc") || message.contains("no space")
        }
    }
}
