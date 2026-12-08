package app.aryanzz.music;

import android.util.Base64;

import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** Salted, iterated PIN hashing for the optional app-launch lock. */
public final class MusicPinManager {
    private static final int ITERATIONS = 120000;
    private static final int KEY_BITS = 256;
    private static final int SALT_BYTES = 16;

    private MusicPinManager() {}

    public static PinHash create(String pin) throws GeneralSecurityException {
        if (pin == null || pin.isEmpty()) {
            throw new GeneralSecurityException("PIN kosong.");
        }
        byte[] salt = new byte[SALT_BYTES];
        new SecureRandom().nextBytes(salt);
        String algorithm = "PBKDF2WithHmacSHA256";
        byte[] derived;
        try {
            derived = derive(pin, salt, algorithm);
        } catch (NoSuchAlgorithmException unavailable) {
            algorithm = "PBKDF2WithHmacSHA1";
            derived = derive(pin, salt, algorithm);
        }
        return new PinHash(
                Base64.encodeToString(salt, Base64.NO_WRAP),
                Base64.encodeToString(derived, Base64.NO_WRAP),
                algorithm
        );
    }

    public static boolean verify(String pin, String saltValue, String expectedValue,
                                 String algorithm) {
        if (pin == null || saltValue == null || expectedValue == null || algorithm == null) {
            return false;
        }
        try {
            byte[] salt = Base64.decode(saltValue, Base64.NO_WRAP);
            byte[] expected = Base64.decode(expectedValue, Base64.NO_WRAP);
            byte[] actual = derive(pin, salt, algorithm);
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception error) {
            return false;
        }
    }

    private static byte[] derive(String pin, byte[] salt, String algorithm)
            throws GeneralSecurityException {
        PBEKeySpec specification = new PBEKeySpec(
                pin.toCharArray(), salt, ITERATIONS, KEY_BITS);
        try {
            SecretKeyFactory factory = SecretKeyFactory.getInstance(algorithm);
            return factory.generateSecret(specification).getEncoded();
        } finally {
            specification.clearPassword();
        }
    }

    public static final class PinHash {
        public final String salt;
        public final String hash;
        public final String algorithm;

        private PinHash(String salt, String hash, String algorithm) {
            this.salt = salt;
            this.hash = hash;
            this.algorithm = algorithm;
        }
    }
}
