package com.staffsy.hrms;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Small encrypted key/value store. An AES-256-GCM key lives in the AndroidKeyStore (never leaves the secure
 * hardware/TEE where available); only ciphertext (IV || data, base64) is written to SharedPreferences.
 * Shared by {@link StaffsyNativePlugin} and {@link SyncWorker}. No Google dependency — AOSP APIs only.
 */
final class SecureStore {

    private static final String PREFS = "staffsy_secure";
    private static final String KEY_ALIAS = "staffsy_secure_aes_v1";
    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String TRANSFORM = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private SecureStore() {}

    private static synchronized SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            KeyStore.Entry e = ks.getEntry(KEY_ALIAS, null);
            if (e instanceof KeyStore.SecretKeyEntry) return ((KeyStore.SecretKeyEntry) e).getSecretKey();
        }
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        gen.init(
            new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return gen.generateKey();
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized boolean put(Context ctx, String name, String value) {
        try {
            Cipher c = Cipher.getInstance(TRANSFORM);
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = c.getIV();
            byte[] ct = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
            ByteBuffer buf = ByteBuffer.allocate(iv.length + ct.length);
            buf.put(iv).put(ct);
            prefs(ctx).edit().putString(name, Base64.encodeToString(buf.array(), Base64.NO_WRAP)).apply();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Returns null when missing or undecryptable (e.g. key invalidated) — callers treat that as "signed out". */
    static synchronized String get(Context ctx, String name) {
        try {
            String raw = prefs(ctx).getString(name, null);
            if (raw == null) return null;
            byte[] all = Base64.decode(raw, Base64.NO_WRAP);
            if (all.length <= IV_BYTES) return null;
            Cipher c = Cipher.getInstance(TRANSFORM);
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(TAG_BITS, all, 0, IV_BYTES));
            byte[] pt = c.doFinal(all, IV_BYTES, all.length - IV_BYTES);
            return new String(pt, StandardCharsets.UTF_8);
        } catch (Exception e) {
            prefs(ctx).edit().remove(name).apply();
            return null;
        }
    }

    static synchronized void remove(Context ctx, String name) {
        prefs(ctx).edit().remove(name).apply();
    }

    /** Removes every entry whose name starts with the prefix (used on sign-out). */
    static synchronized void removePrefix(Context ctx, String prefix) {
        SharedPreferences p = prefs(ctx);
        SharedPreferences.Editor ed = p.edit();
        for (String k : p.getAll().keySet()) if (k.startsWith(prefix)) ed.remove(k);
        ed.apply();
    }
}
