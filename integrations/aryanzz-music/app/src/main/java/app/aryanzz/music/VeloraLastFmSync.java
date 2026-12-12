package app.aryanzz.music;

import android.content.Context;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/** One uploader per process; offline events are retained until confirmed by Last.fm. */
final class VeloraLastFmSync {
    private static final ExecutorService IO=Executors.newSingleThreadExecutor();
    private static final AtomicBoolean BUSY=new AtomicBoolean();
    private static volatile long retryAfter;
    private static volatile String status="";
    static String status(){return status;}
    static void request(Context context,boolean manual){
        Context c=context.getApplicationContext();
        if(!manual&&(!VeloraLastFmAccount.auto(c)||android.os.SystemClock.elapsedRealtime()<retryAfter))return;
        if(!BUSY.compareAndSet(false,true))return;
        status="Mengirim…";
        IO.execute(()->{
            try{
                JSONObject account=VeloraLastFmAccount.read(c);
                if(account==null||account.optString("session").isEmpty()){status="Hubungkan akun terlebih dahulu.";return;}
                String session=account.optString("session");
                int sent=0;
                for(int i=0;i<20;i++){
                    if(!manual&&!VeloraLastFmAccount.auto(c))break;
                    JSONObject active=VeloraLastFmAccount.read(c);
                    if(active==null||!session.equals(active.optString("session")))break;
                    JSONObject event=VeloraScrobbleOutbox.first(c);
                    if(event==null)break;
                    JSONObject answer=VeloraLastFmApi.request("track.scrobble",account.optString("key"),account.optString("secret"),
                        VeloraLastFmApi.scrobbleParameters(event,session));
                    if(!VeloraLastFmApi.accepted(answer)){
                        status="Last.fm tidak menerima event pertama; antrean dipertahankan.";
                        retryAfter=android.os.SystemClock.elapsedRealtime()+3600000L;return;
                    }
                    if(!VeloraScrobbleOutbox.acknowledge(c,event.optString("id"))){
                        status="Penyimpanan antrean berubah; periksa riwayat Last.fm sebelum mengulang.";
                        VeloraLastFmAccount.setAuto(c,false);return;
                    }
                    sent++;
                }
                status=sent+" scrobble diterima Last.fm. Sisa "+VeloraScrobbleOutbox.count(c)+".";
                retryAfter=android.os.SystemClock.elapsedRealtime()+60000L;
            }catch(VeloraLastFmApi.ApiError e){
                if(e.code==9||e.code==4||e.code==10||e.code==26)VeloraLastFmAccount.setAuto(c,false);
                status="Last.fm menolak permintaan (kode "+e.code+"). Antrean dipertahankan.";
                retryAfter=android.os.SystemClock.elapsedRealtime()+300000L;
            }catch(Exception failure){
                status="Koneksi/penyimpanan gagal. Antrean dipertahankan.";
                retryAfter=android.os.SystemClock.elapsedRealtime()+300000L;
            }finally{BUSY.set(false);}
        });
    }
}
