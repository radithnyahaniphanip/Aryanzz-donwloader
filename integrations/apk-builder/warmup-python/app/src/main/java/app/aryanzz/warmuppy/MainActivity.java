package app.aryanzz.warmuppy;
import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;
import com.chaquo.python.Python;
public class MainActivity extends Activity {
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    TextView view=new TextView(this);
    view.setText(Python.getInstance().getModule("aryanzz_runner").callAttr("run").toString());
    setContentView(view);
  }
}
