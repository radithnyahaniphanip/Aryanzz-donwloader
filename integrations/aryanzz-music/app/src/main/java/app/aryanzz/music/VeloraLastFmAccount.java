package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Device-only credentials, encrypted with a non-exportable Android Keystore AES key. */
final class VeloraLastFmAccount {
    private static final String ALIAS="velora_lastfm_account_v1";
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("velora_lastfm_account_private",Context.MODE_PRIVATE);}
    private static SecretKey key()throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        if(store.containsAlias(ALIAS))return (SecretKey)store.getKey(ALIAS,null);
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return generator.generateKey();
    }
    static synchronized JSONObject read(Context c)throws Exception{
        String raw=prefs(c).getString("encrypted","");
        if(raw.isEmpty())return null;
        String[] parts=raw.split(":",-1);
        if(parts.length!=2)throw new IllegalStateException("Invalid stored credentials");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        return new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8));
    }
    static synchronized void store(Context c,JSONObject value)throws Exception{
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());
        String data=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(value.toString().getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
        if(!prefs(c).edit().putString("encrypted",data).putBoolean("auto",false).commit())throw new IllegalStateException("Could not store account");
    }
    static synchronized void disconnect(Context c){
        prefs(c).edit().remove("encrypted").remove("auto").commit();
    }
    static synchronized boolean auto(Context c){return prefs(c).getBoolean("auto",false);}
    static synchronized void setAuto(Context c,boolean enabled){prefs(c).edit().putBoolean("auto",enabled).apply();}
    static String display(Context c){
        try{JSONObject a=read(c);return a==null?"":a.optString("name");}catch(Exception bad){return "";}
    }
}
