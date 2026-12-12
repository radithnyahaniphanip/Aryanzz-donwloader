package app.aryanzz.music;
import android.app.Activity;
import android.app.Application;
import android.os.Bundle;

/** Process-wide visibility state; never tracks other apps. */
public final class VeloraApplication extends Application implements Application.ActivityLifecycleCallbacks {
    private static int started;
    static boolean isVisible(){return started>0;}
    @Override public void onCreate(){super.onCreate();registerActivityLifecycleCallbacks(this);}
    @Override public void onActivityStarted(Activity activity){started++;}
    @Override public void onActivityStopped(Activity activity){started=Math.max(0,started-1);}
    @Override public void onActivityCreated(Activity activity,Bundle state){}
    @Override public void onActivityResumed(Activity activity){}
    @Override public void onActivityPaused(Activity activity){}
    @Override public void onActivitySaveInstanceState(Activity activity,Bundle state){}
    @Override public void onActivityDestroyed(Activity activity){}
}
