package app.aryanzz.music;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Single source of truth for provider playback capabilities.
 *
 * Catalogue metadata is never treated as a playable stream. A provider only
 * becomes playable when its official playback route and user entitlement are
 * available. This registry intentionally does not contain stream extractors,
 * DRM workarounds, or undocumented provider endpoints.
 */
public final class ProviderPlaybackRegistry {
    public enum PlaybackMode {
        NATIVE_MEDIA3,
        OFFICIAL_EMBEDDED_PLAYER,
        OFFICIAL_PROVIDER_SDK,
        PARTNER_PLAYBACK_SDK,
        DISCOVERY_ONLY
    }

    public enum Readiness {
        ACTIVE,
        PLAYER_INTEGRATION_REQUIRED,
        DEVELOPER_TOKEN_AND_USER_AUTH_REQUIRED,
        APP_REGISTRATION_REQUIRED,
        PARTNER_ACCESS_REQUIRED,
        METADATA_ONLY
    }

    public static final class ProviderInfo {
        public final String id;
        public final String name;
        public final PlaybackMode mode;
        public final Readiness readiness;
        public final String requirement;

        private ProviderInfo(String id, String name, PlaybackMode mode,
                             Readiness readiness, String requirement) {
            this.id = id;
            this.name = name;
            this.mode = mode;
            this.readiness = readiness;
            this.requirement = requirement;
        }

        public boolean isReady() {
            return readiness == Readiness.ACTIVE;
        }

        public String readinessLabel() {
            switch (readiness) {
                case ACTIVE: return "Aktif";
                case PLAYER_INTEGRATION_REQUIRED: return "Pemutar resmi perlu diintegrasikan";
                case DEVELOPER_TOKEN_AND_USER_AUTH_REQUIRED: return "Token developer + otorisasi pengguna";
                case APP_REGISTRATION_REQUIRED: return "Registrasi aplikasi / akses playback";
                case PARTNER_ACCESS_REQUIRED: return "Persetujuan kemitraan / SDK playback";
                case METADATA_ONLY: return "Katalog saja";
                default: return "Belum tersedia";
            }
        }
    }

    private static final List<ProviderInfo> PROVIDERS;

    static {
        List<ProviderInfo> items = new ArrayList<>();
        items.add(new ProviderInfo("youtube_official", "YouTube",
                PlaybackMode.OFFICIAL_EMBEDDED_PLAYER,
                Readiness.ACTIVE,
                "Video musik yang dapat di-embed diputar melalui pemutar resmi YouTube yang terlihat di dalam ARYANZZ. Pemutaran embedded dijeda saat layar ditinggalkan; iklan, wilayah, akun, dan pembatasan embed mengikuti YouTube serta pemilik konten."));
        items.add(new ProviderInfo("youtube_music", "YouTube / YouTube Music",
                PlaybackMode.OFFICIAL_EMBEDDED_PLAYER,
                Readiness.PLAYER_INTEGRATION_REQUIRED,
                "Pemutaran harus memakai YouTube Embedded Player yang terlihat dan mematuhi aturan iklan, kontrol, wilayah, serta background playback."));
        items.add(new ProviderInfo("apple_catalog", "Apple Music",
                PlaybackMode.OFFICIAL_PROVIDER_SDK,
                Readiness.DEVELOPER_TOKEN_AND_USER_AUTH_REQUIRED,
                "Memerlukan MusicKit developer token, otorisasi akun pengguna, langganan yang memenuhi syarat, dan dukungan wilayah."));
        items.add(new ProviderInfo("soundcloud", "SoundCloud",
                PlaybackMode.OFFICIAL_EMBEDDED_PLAYER,
                Readiness.APP_REGISTRATION_REQUIRED,
                "Memerlukan akses aplikasi/API yang disetujui dan track yang memang mengizinkan pemutaran melalui pemutar resmi."));
        items.add(new ProviderInfo("tidal", "TIDAL",
                PlaybackMode.PARTNER_PLAYBACK_SDK,
                Readiness.PARTNER_ACCESS_REQUIRED,
                "Pemutaran penuh di aplikasi pihak ketiga memerlukan akses playback resmi/kemitraan TIDAL; katalog atau embed saja bukan stream Media3."));
        items.add(new ProviderInfo("deezer", "Deezer",
                PlaybackMode.PARTNER_PLAYBACK_SDK,
                Readiness.APP_REGISTRATION_REQUIRED,
                "Memerlukan App ID dan entitlement playback resmi; endpoint preview tidak dianggap sebagai lagu penuh."));
        items.add(new ProviderInfo("audius", "Audius",
                PlaybackMode.NATIVE_MEDIA3,
                Readiness.ACTIVE,
                "Stream langsung didukung oleh Media3 untuk track yang tersedia."));
        items.add(new ProviderInfo("openverse", "Openverse",
                PlaybackMode.NATIVE_MEDIA3,
                Readiness.ACTIVE,
                "Hanya audio dengan lisensi yang mengizinkan penggunaan komersial dan atribusi yang sesuai."));
        items.add(new ProviderInfo("internet_archive", "Internet Archive",
                PlaybackMode.NATIVE_MEDIA3,
                Readiness.ACTIVE,
                "Pemutaran langsung hanya untuk file yang tersedia dan hak/lisensinya mengizinkan penggunaan tersebut."));
        items.add(new ProviderInfo("wikimedia_commons", "Wikimedia Commons",
                PlaybackMode.NATIVE_MEDIA3,
                Readiness.ACTIVE,
                "Pemutaran langsung mengikuti lisensi file dan kewajiban atribusi."));
        PROVIDERS = Collections.unmodifiableList(items);
    }

    private ProviderPlaybackRegistry() {}

    public static List<ProviderInfo> all() {
        return PROVIDERS;
    }

    public static ProviderInfo find(String source) {
        String key = source == null ? "" : source.trim().toLowerCase(Locale.ROOT);
        for (ProviderInfo provider : PROVIDERS) {
            if (provider.id.equals(key)) return provider;
        }
        return new ProviderInfo(key, key.isEmpty() ? "Sumber tidak dikenal" : key,
                PlaybackMode.DISCOVERY_ONLY, Readiness.METADATA_ONLY,
                "Sumber ini belum memiliki jalur playback resmi yang terdaftar.");
    }

    public static String playbackRequirement(String source) {
        ProviderInfo info = find(source);
        return info.name + ": " + info.readinessLabel() + ". " + info.requirement;
    }
}
