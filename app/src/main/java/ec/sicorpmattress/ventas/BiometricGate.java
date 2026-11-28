package ec.sicorpmattress.ventas;

import android.app.Activity;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.biometrics.BiometricManager;
import android.hardware.fingerprint.FingerprintManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Opt-in, device-local authentication. The OS never exposes fingerprint images or templates. */
final class BiometricGate {
 interface Callback {void result(String kind,boolean ok,String value);}
 private static final String ALIAS="sicorp.biometric.v1", PREF="sicorp_biometric";
 private final Activity activity;private final Callback callback;
 private final SharedPreferences prefs;private CancellationSignal cancellation;private boolean busy;
 BiometricGate(Activity a,Callback cb){activity=a;callback=cb;prefs=a.getSharedPreferences(PREF,Activity.MODE_PRIVATE);}
 boolean available(){
  if(Build.VERSION.SDK_INT<28)return false;
  try{
   if(Build.VERSION.SDK_INT>=30){BiometricManager m=activity.getSystemService(BiometricManager.class);return m!=null&&m.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;}
   if(Build.VERSION.SDK_INT>=29){BiometricManager m=activity.getSystemService(BiometricManager.class);return m!=null&&m.canAuthenticate()==BiometricManager.BIOMETRIC_SUCCESS;}
   FingerprintManager m=activity.getSystemService(FingerprintManager.class);return m!=null&&m.isHardwareDetected()&&m.hasEnrolledFingerprints();
  }catch(Exception e){return false;}
 }
 boolean enabled(){return prefs.contains("cipher")&&prefs.contains("iv");}
 private KeyStore keystore()throws Exception{KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);return k;}
 private void clear(){prefs.edit().clear().commit();try{keystore().deleteEntry(ALIAS);}catch(Exception ignored){}}
 void disable(){close();clear();}
 void close(){if(cancellation!=null)cancellation.cancel();cancellation=null;busy=false;}
 private void finish(String kind,boolean ok,String text){busy=false;cancellation=null;callback.result(kind,ok,text);}
 private SecretKey createKey()throws Exception{
  KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  KeyGenParameterSpec.Builder b=new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setRandomizedEncryptionRequired(true).setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
  if(Build.VERSION.SDK_INT>=30)b.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);
  else b.setUserAuthenticationValidityDurationSeconds(-1);
  g.init(b.build());return g.generateKey();
 }
 void enroll(String secret){
  if(!available()||busy||enabled()){callback.result("enroll",false,"Biometría no disponible o ya activada.");return;}
  try{clear();Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,createKey());prompt("enroll",cipher,secret);}
  catch(Exception e){clear();finish("enroll",false,"No se pudo activar la biometría. Usa tu clave.");}
 }
 void unlock(){
  if(!available()||!enabled()||busy){callback.result("unlock",false,"Biometría no disponible. Usa tu clave.");return;}
  try{
   SecretKey key=(SecretKey)keystore().getKey(ALIAS,null);
   if(key==null)throw new IllegalStateException();
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
   cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
   prompt("unlock",cipher,null);
  }catch(Exception e){clear();finish("unlock",false,"La configuración biométrica cambió. Inicia sesión con tu clave y vuelve a activarla.");}
 }
 private void prompt(String kind,Cipher cipher,String secret){
  if(Build.VERSION.SDK_INT<28){finish(kind,false,"Biometría no disponible.");return;}
  busy=true;CancellationSignal signal=new CancellationSignal();cancellation=signal;
  BiometricPrompt.Builder b=new BiometricPrompt.Builder(activity).setTitle("SICORP Ventas")
   .setSubtitle(kind.equals("enroll")?"Activar acceso biométrico":"Verificar identidad")
   .setNegativeButton("Usar clave",activity.getMainExecutor(),(d,w)->{if(cancellation==signal){if(kind.equals("enroll"))clear();finish(kind,false,"Operación cancelada.");}});
  if(Build.VERSION.SDK_INT>=30)b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
  b.build().authenticate(new BiometricPrompt.CryptoObject(cipher),signal,activity.getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
   @Override public void onAuthenticationError(int error,CharSequence message){if(cancellation!=signal)return;if(kind.equals("enroll"))clear();finish(kind,false,"Verificación no completada. Usa tu clave.");}
   @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
    if(cancellation!=signal)return;
    try{
     Cipher verified=result.getCryptoObject().getCipher();
     if(kind.equals("enroll")){
      byte[] bytes=secret.getBytes(StandardCharsets.UTF_8);
      byte[] enc;try{enc=verified.doFinal(bytes);}finally{java.util.Arrays.fill(bytes,(byte)0);}
      if(!prefs.edit().putString("iv",Base64.encodeToString(verified.getIV(),Base64.NO_WRAP)).putString("cipher",Base64.encodeToString(enc,Base64.NO_WRAP)).commit())throw new IllegalStateException();
      finish(kind,true,"");
     }else{
      byte[] plain=verified.doFinal(Base64.decode(prefs.getString("cipher",""),Base64.NO_WRAP));
      String value=new String(plain,StandardCharsets.UTF_8);java.util.Arrays.fill(plain,(byte)0);finish(kind,true,value);
     }
    }catch(Exception e){clear();finish(kind,false,"No se pudo verificar el acceso. Usa tu clave.");}
   }
  });
 }
}
