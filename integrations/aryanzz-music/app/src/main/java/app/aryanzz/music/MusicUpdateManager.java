package app.aryanzz.music;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;

public final class MusicUpdateManager {
    static final String RELEASE_PAGE = "https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases?q=velora-lirava";
    private static final String DIRECT_MANIFEST =
            "https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/velora-lirava-channel/velora-lirava-update.json";
    private static final String RELEASES_API =
            "https://api.github.com/repos/radithnyahaniphanip/Aryanzz-donwloader/releases?per_page=100";
    private static final String TAG_PREFIX = BuildConfig.VELORA_LIRAVA_PREVIEW ? "velora-lirava-" : "aryanzz-music-";
    private static final String APK_NAME = BuildConfig.VELORA_LIRAVA_PREVIEW ? "velora-lirava.apk" : "aryanzz-music.apk";
    private static final String MANIFEST_NAME = BuildConfig.VELORA_LIRAVA_PREVIEW ? "velora-lirava-update.json" : "aryanzz-music-update.json";
    private static final String PRODUCT = BuildConfig.VELORA_LIRAVA_PREVIEW ? "velora-lirava" : "music";
    private static final int MAX_MANIFEST_BYTES = 64 * 1024;
    private static final int MAX_RELEASES_BYTES = 2 * 1024 * 1024;
    private static final long MAX_APK_BYTES = 120L * 1024L * 1024L;

    private MusicUpdateManager() {}

    public static final class UpdateInfo {
        public final int versionCode;
        public final String versionName;
        public final String apkUrl;
        public final String sha256;
        public final String releaseNotes;
        public final String tag;
        public final String signerSha256;

        UpdateInfo(int versionCode, String versionName, String apkUrl,
                   String sha256, String releaseNotes, String tag, String signerSha256) {
            this.versionCode = versionCode;
            this.versionName = versionName;
            this.apkUrl = apkUrl;
            this.sha256 = sha256;
            this.releaseNotes = releaseNotes;
            this.tag = tag;
            this.signerSha256 = signerSha256;
        }
    }

    public static UpdateInfo checkForUpdate() throws Exception {
        if (BuildConfig.VELORA_STANDALONE && !BuildConfig.VELORA_LIRAVA_PREVIEW) return null;
        if(BuildConfig.VELORA_LIRAVA_PREVIEW) {
            try {
                UpdateInfo direct = parseDirectManifest(fetchManifest(DIRECT_MANIFEST + "?v=" + System.currentTimeMillis()/60000L), BuildConfig.APPLICATION_ID);
                android.util.Log.i("VeloraUpdate","Verified direct release manifest version="+direct.versionCode);
                return direct.versionCode > BuildConfig.VERSION_CODE ? direct : null;
            } catch(Exception directFailure) {
                // An older distribution can still use the official release index if
                // the dedicated published manifest has not been created yet.
                android.util.Log.w("VeloraUpdate","Direct release manifest unavailable.",directFailure);
            }
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(RELEASES_API).openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("User-Agent", "Velora-Android-Updater/2.0");
        try {
            int status = connection.getResponseCode();
            if (status != 200) {
                throw new IOException("Server pembaruan merespons HTTP " + status + ".");
            }
            JSONArray releases = new JSONArray(readLimited(
                    connection.getInputStream(), MAX_RELEASES_BYTES));
            Exception manifestFailure = null;
            // Skip installed and unrelated release manifests before network calls.
            // Fetch descending version order; the first valid candidate is newest.
            for (JSONObject release : newerReleases(releases, TAG_PREFIX, BuildConfig.VERSION_CODE)) {
                String tag = release.optString("tag_name", "");
                JSONArray assets = release.optJSONArray("assets");
                if (assets == null) continue;
                String manifestUrl = "";
                String apkUrl = "";
                for (int j = 0; j < assets.length(); j++) {
                    JSONObject asset = assets.optJSONObject(j);
                    if (asset == null) continue;
                    String name = asset.optString("name", "");
                    if (MANIFEST_NAME.equals(name)) {
                        manifestUrl = asset.optString("browser_download_url", "");
                    } else if (APK_NAME.equals(name)) {
                        apkUrl = asset.optString("browser_download_url", "");
                    }
                }
                if (manifestUrl.isEmpty() || apkUrl.isEmpty()) {
                    manifestFailure = new IOException("Aset rilis pembaruan belum lengkap.");
                    continue;
                }
                JSONObject manifest;
                try {
                    manifest = fetchManifest(manifestUrl);
                } catch (Exception error) {
                    // An older release with a missing or temporarily unavailable manifest
                    // must not hide a newer valid update already found above.
                    manifestFailure = error;
                    continue;
                }
                if (!manifest.optBoolean("ok", false)
                        || !PRODUCT.equals(manifest.optString("product", ""))
                        || (BuildConfig.VELORA_LIRAVA_PREVIEW && !BuildConfig.APPLICATION_ID.equals(manifest.optString("packageName", "")))) {
                    manifestFailure = new IOException("Manifest pembaruan tidak sesuai dengan aplikasi.");
                    continue;
                }
                int versionCode = manifest.optInt("versionCode", 0);
                String versionName = manifest.optString("versionName", "");
                String declaredApkUrl = manifest.optString("apkUrl", "");
                String sha256 = manifest.optString("sha256", "").toLowerCase();
                if (versionCode < 200000 || versionName.isEmpty()
                        || !declaredApkUrl.equals(apkUrl)
                        || !declaredApkUrl.equals("https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/" + tag + "/" + APK_NAME)
                        || !sha256.matches("[a-f0-9]{64}")
                        || !tag.equals(TAG_PREFIX + versionCode)) {
                    manifestFailure = new IOException("Manifest pembaruan tidak valid.");
                    continue;
                }
                if (versionCode <= BuildConfig.VERSION_CODE) continue;
                UpdateInfo candidate = new UpdateInfo(
                        versionCode,
                        versionName,
                        declaredApkUrl,
                        sha256,
                        manifest.optString("releaseNotes", "").trim(),
                        tag, manifest.optString("signerSha256", "").toLowerCase(java.util.Locale.ROOT));
                return candidate;
            }
            if (manifestFailure != null) throw manifestFailure;
            return null;
        } finally {
            connection.disconnect();
        }
    }

    static UpdateInfo parseDirectManifest(JSONObject manifest,String applicationId)throws IOException {
        int code=manifest.optInt("versionCode",0);
        String name=manifest.optString("versionName","");
        String tag="velora-lirava-"+code;
        String url=manifest.optString("apkUrl","");
        String hash=manifest.optString("sha256","").toLowerCase(java.util.Locale.ROOT);
        String cert=manifest.optString("signerSha256","").toLowerCase(java.util.Locale.ROOT);
        if(!manifest.optBoolean("ok",false) || !"velora-lirava".equals(manifest.optString("product",""))
                || !applicationId.equals(manifest.optString("packageName","")) || code<300000 || name.isEmpty()
                || !url.equals("https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/"+tag+"/velora-lirava.apk")
                || !hash.matches("[a-f0-9]{64}") || !cert.matches("[a-f0-9]{64}")) {
            throw new IOException("Manifest rilis langsung tidak valid.");
        }
        return new UpdateInfo(code,name,url,hash,manifest.optString("releaseNotes",""),tag,cert);
    }

    static java.util.List<JSONObject> newerReleases(JSONArray releases,String prefix,int installedVersion) {
        java.util.List<JSONObject> candidates=new java.util.ArrayList<>();
        for(int i=0;i<releases.length();i++){
            JSONObject item=releases.optJSONObject(i);
            if(item==null || item.optBoolean("draft",true) || item.optBoolean("prerelease",true)) continue;
            if(versionFromTag(item.optString("tag_name",""),prefix)>installedVersion) candidates.add(item);
        }
        candidates.sort((a,b)->Integer.compare(versionFromTag(b.optString("tag_name",""),prefix),
                versionFromTag(a.optString("tag_name",""),prefix)));
        return candidates;
    }
    static int versionFromTag(String tag,String prefix) {
        if(tag==null || !tag.startsWith(prefix))return -1;
        String suffix=tag.substring(prefix.length());
        if(!suffix.matches("[1-9][0-9]{0,9}"))return -1;
        try{return Integer.parseInt(suffix);}catch(NumberFormatException overflow){return -1;}
    }

    private static JSONObject fetchManifest(String address) throws Exception {
        URL url = new URL(address);
        if (!"https".equalsIgnoreCase(url.getProtocol())
                || !"github.com".equalsIgnoreCase(url.getHost())) {
            throw new IOException("Alamat manifest pembaruan tidak tepercaya.");
        }
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setRequestProperty("User-Agent", "Velora-Android-Updater/2.0");
        try {
            if (connection.getResponseCode() != 200 || !"https".equalsIgnoreCase(connection.getURL().getProtocol())) {
                throw new IOException("Manifest pembaruan tidak tersedia.");
            }
            return new JSONObject(readLimited(connection.getInputStream(), MAX_MANIFEST_BYTES));
        } finally {
            connection.disconnect();
        }
    }

    /** A manifest certificate is an early compatibility hint only; APK verification remains mandatory. */
    public static boolean isCompatibleSigner(Context context, UpdateInfo update) throws Exception {
        if (update == null || !update.signerSha256.matches("[a-f0-9]{64}")) return true;
        int flags = Build.VERSION.SDK_INT >= 28
                ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo installed = context.getPackageManager().getPackageInfo(context.getPackageName(), flags);
        Set<String> signatures = signerSet(installed);
        if (signatures.isEmpty() && Build.VERSION.SDK_INT >= 28)
            signatures = signerSet(context.getPackageManager().getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNATURES));
        if (signatures.isEmpty()) throw new IOException("Sertifikat aplikasi terpasang belum dapat dibaca.");
        if (signatures.size() != 1) return false;
        android.content.pm.Signature signature = new android.content.pm.Signature(signatures.iterator().next());
        return update.signerSha256.equals(toHex(MessageDigest.getInstance("SHA-256").digest(signature.toByteArray())));
    }

    public static final class IncompatibleSignerException extends IOException {
        IncompatibleSignerException() { super("Kunci APK lama berbeda dari kunci rilis. Cadangkan data dan file audio sebelum migrasi satu kali."); }
    }

    interface DownloadProgress { void changed(long bytes, long contentLength); }

    public static File downloadAndVerify(Context context, UpdateInfo update) throws Exception {
        return downloadAndVerify(context, update, (bytes, length) -> {});
    }

    public static File downloadAndVerify(Context context, UpdateInfo update, DownloadProgress progress) throws Exception {
        if (update == null || update.versionCode <= BuildConfig.VERSION_CODE) {
            throw new IOException("Versi pembaruan tidak valid.");
        }
        if (!isCompatibleSigner(context, update)) throw new IncompatibleSignerException();
        URL url = new URL(update.apkUrl);
        if (!"https".equalsIgnoreCase(url.getProtocol())
                || !"github.com".equalsIgnoreCase(url.getHost())) {
            throw new IOException("Alamat APK pembaruan tidak tepercaya.");
        }
        File directory = new File(context.getCacheDir(), "updates");
        if (!directory.exists() && !directory.mkdirs()) {
            throw new IOException("Folder pembaruan tidak dapat dibuat.");
        }
        File apk = new File(directory, PRODUCT + "-" + update.versionCode + ".apk");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(60000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/vnd.android.package-archive");
        connection.setRequestProperty("User-Agent", "Velora-Android-Updater/2.0");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long total = 0L;
        try {
            int status = connection.getResponseCode();
            if (status != 200) throw new IOException("Unduhan APK gagal (HTTP " + status + ").");
            if (!"https".equalsIgnoreCase(connection.getURL().getProtocol())) throw new IOException("Redirect APK bukan HTTPS.");
            long length = connection.getContentLengthLong();
            if (length > MAX_APK_BYTES) throw new IOException("Ukuran APK melebihi batas aman.");
            long reported = 0;
            progress.changed(0, length);
            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(apk)) {
                byte[] buffer = new byte[32 * 1024];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    total += read;
                    if (total > MAX_APK_BYTES) throw new IOException("Ukuran APK melebihi batas aman.");
                    digest.update(buffer, 0, read);
                    output.write(buffer, 0, read);
                    if (total - reported >= 128 * 1024) {
                        progress.changed(total, length);
                        reported = total;
                    }
                }
                output.flush();
                if (length > 0 && total != length) throw new IOException("Unduhan APK belum lengkap.");
                progress.changed(total, length);
            }
        } catch (Exception error) {
            if (apk.exists()) apk.delete();
            throw error;
        } finally {
            connection.disconnect();
        }

        progress.changed(-1, -1);
        String actualHash = toHex(digest.digest());
        if (!actualHash.equals(update.sha256)) {
            apk.delete();
            throw new IOException("Verifikasi SHA-256 APK gagal. File pembaruan ditolak.");
        }
        try {
            verifyPackageAndSignature(context, apk, update);
        } catch(Exception error) {
            if(apk.exists())apk.delete();
            throw error;
        }
        return apk;
    }

    private static void verifyPackageAndSignature(Context context, File apk, UpdateInfo update)
            throws Exception {
        PackageManager manager = context.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28
                ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo downloaded = manager.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
        PackageInfo installed = manager.getPackageInfo(context.getPackageName(), flags);
        // Some Android vendors can parse archive metadata but do not return
        // SigningInfo for an uninstalled APK. Try both documented flag paths.
        PackageInfo metadata = downloaded != null ? downloaded
                : manager.getPackageArchiveInfo(apk.getAbsolutePath(), 0);
        if (metadata == null || installed == null
                || !context.getPackageName().equals(metadata.packageName)
                || metadata.versionCode != update.versionCode)
            throw new IOException("APK bukan pembaruan yang sesuai.");

        Set<String> downloadedSigners = signerSet(downloaded);
        Set<String> installedSigners = signerSet(installed);
        if (Build.VERSION.SDK_INT >= 28) {
            if (downloadedSigners.isEmpty()) downloadedSigners = signerSet(
                    manager.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNATURES));
            if (installedSigners.isEmpty()) installedSigners = signerSet(
                    manager.getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNATURES));
        }
        boolean manifestSignerMatches = update.signerSha256.matches("[a-f0-9]{64}")
                && isCompatibleSigner(context,update);
        VeloraUpdateSignerPolicy.Decision decision=VeloraUpdateSignerPolicy.decide(
                installedSigners,downloadedSigners,manifestSignerMatches);
        switch(decision) {
            case MATCH: return;
            case ANDROID_INSTALLER:
                // The official download URL, entire SHA-256, package, version and
                // matching manifest certificate were already checked. Android's
                // system package installer still verifies the actual signature;
                // never claim success or install silently at this stage.
                android.util.Log.i("VeloraUpdate","Archive certificate unavailable; Android installer will verify signed update.");
                return;
            case MISMATCH: throw new IncompatibleSignerException();
            default: throw new IOException("Sertifikat paket belum dapat dibaca. Coba ulangi pembaruan.");
        }
    }

    private static Set<String> signerSet(PackageInfo info) {
        Set<String> result = new HashSet<>();
        if(info==null)return result;
        if (Build.VERSION.SDK_INT >= 28 && info.signingInfo != null) {
            android.content.pm.Signature[] signatures = info.signingInfo.getApkContentsSigners();
            if (signatures != null) {
                for (android.content.pm.Signature signature : signatures)
                    result.add(signature.toCharsString());
            }
        }
        if (result.isEmpty() && info.signatures != null)
            for (android.content.pm.Signature signature : info.signatures)
                result.add(signature.toCharsString());
        return result;
    }

    public static boolean canInstallPackages(Context context) {
        return Build.VERSION.SDK_INT < 26
                || context.getPackageManager().canRequestPackageInstalls();
    }

    public static Intent installPermissionIntent(Context context) {
        return new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName()));
    }

    public static Intent installIntent(Context context, File apk) throws Exception {
        Uri content = FileProvider.getUriForFile(context,
                context.getPackageName() + ".fileprovider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(content, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }

    private static String readLimited(InputStream input, int maxBytes) throws IOException {
        try (InputStream source = input; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int total = 0;
            int read;
            while ((read = source.read(buffer)) != -1) {
                total += read;
                if (total > maxBytes) throw new IOException("Respons server pembaruan terlalu besar.");
                output.write(buffer, 0, read);
            }
            return output.toString("UTF-8");
        }
    }

    private static String toHex(byte[] bytes) {
        StringBuilder result = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) result.append(String.format("%02x", value & 0xff));
        return result.toString();
    }
}
