package com.example.belajar.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

@Service
public class KenariNikCryptoService {
    private static final int IV_LENGTH = 12;
    private static final int TAG_BITS = 128;

    private final SecretKey aesKey;
    private final SecretKey hmacKey;
    private final SecureRandom random = new SecureRandom();

    public KenariNikCryptoService(
            @Value("${app.crypto.aes-key-base64}") String aesKeyBase64,
            @Value("${app.crypto.hmac-key-base64}") String hmacKeyBase64
    ) {
        byte[] aesBytes = decode32(aesKeyBase64, "app.crypto.aes-key-base64");
        byte[] hmacBytes = decode32(hmacKeyBase64, "app.crypto.hmac-key-base64");
        this.aesKey = new SecretKeySpec(aesBytes, "AES");
        this.hmacKey = new SecretKeySpec(hmacBytes, "HmacSHA256");
    }

    private static byte[] decode32(String b64, String propName) {
        if (b64 == null || b64.isBlank()) {
            throw new IllegalStateException(propName + " wajib diisi dari KMS/Vault/environment.");
        }
        byte[] raw = Base64.getDecoder().decode(b64);
        if (raw.length != 32) {
            throw new IllegalStateException(propName + " harus tepat 32 byte (256-bit).");
        }
        return raw;
    }

    public String encryptNik(String nik) {
        try {
            byte[] iv = new byte[IV_LENGTH];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(TAG_BITS, iv));
            byte[] cipherBytes = cipher.doFinal(nik.getBytes(StandardCharsets.UTF_8));
            byte[] combined = new byte[iv.length + cipherBytes.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(cipherBytes, 0, combined, iv.length, cipherBytes.length);
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal mengenkripsi NIK", ex);
        }
    }

    public String decryptNik(String encoded) {
        try {
            byte[] combined = Base64.getDecoder().decode(encoded);
            byte[] iv = new byte[IV_LENGTH];
            byte[] cipherBytes = new byte[combined.length - IV_LENGTH];
            System.arraycopy(combined, 0, iv, 0, IV_LENGTH);
            System.arraycopy(combined, IV_LENGTH, cipherBytes, 0, cipherBytes.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, aesKey, new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(cipherBytes), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal mendekripsi NIK", ex);
        }
    }

    public String blindIndex(String nik) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(hmacKey);
            byte[] digest = mac.doFinal(nik.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Gagal menghitung blind index", ex);
        }
    }

    public String maskNik(String nik) {
        if (nik == null || nik.length() != 16) {
            throw new IllegalArgumentException("NIK harus 16 digit");
        }
        return nik.substring(0, 4) + "********" + nik.substring(12);
    }
}
