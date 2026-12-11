import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync, readFileSync, writeFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const activity=readFileSync(new URL("../app/src/main/java/app/aryanzz/music/MainActivity.java",import.meta.url),"utf8");
function method(name, type="void"){
  const start=activity.indexOf("    private "+type+" "+name+"(");
  assert.ok(start>=0,name);
  const end=activity.indexOf("\n    }",start);
  assert.ok(end>start,name);
  return activity.slice(start,end+6);
}
const fallback=method("handlePlaybackFallback");
const standalone=fallback.slice(0,fallback.indexOf('\n        if (failedTrack == null'));
assert.match(standalone,/if \(BuildConfig\.VELORA_STANDALONE\) \{/);
assert.match(standalone,/updateNowPlayButton\(\);\s+return;/);
assert.doesNotMatch(standalone,/setMediaItem|io\.execute|\.prepare\(\)|\.play\(\)/);
const source=`import java.util.*;
class RetryHarness {
  static class BuildConfig { static boolean VELORA_STANDALONE = true; }
  static class Player { static final int STATE_IDLE=1, COMMAND_PREPARE=2, COMMAND_PLAY_PAUSE=3; }
  static class MusicTrack {}
  static class Controller {
    final List<String> tracks = new ArrayList<>(List.of("original","dj-remix","next"));
    final List<String> events = new ArrayList<>();
    int index=1, pos=51000, state=Player.STATE_IDLE;
    boolean failed=true, playing=false, canPrepare=true;
    Object getCurrentMediaItem(){return tracks.get(index);}
    int getMediaItemCount(){return tracks.size();}
    int getPlaybackState(){return state;}
    Object getPlayerError(){return failed ? new Object() : null;}
    boolean isCommandAvailable(int command){return command != Player.COMMAND_PREPARE || canPrepare;}
    boolean isPlaying(){return playing;}
    void prepare(){events.add("prepare");failed=false;state=2;}
    void play(){events.add("play");}
    void pause(){events.add("pause");}
  }
  Controller controller=new Controller();
  MusicTrack currentTrack;
  void playTrack(MusicTrack t, List<MusicTrack> q){throw new AssertionError("queue reconstructed");}
  void toast(String s){}
  void updateMiniPlayer(){}
  void updateNowPlayButton(){}
${method("canRetryCurrentVeloraRecording","boolean")}
${method("togglePlayback")}
  void expect(String... events) {
    if(!controller.events.equals(List.of(events)))throw new AssertionError(controller.events);
    if(controller.index!=1 || controller.pos!=51000 || !controller.tracks.equals(List.of("original","dj-remix","next")))throw new AssertionError("recording, position or queue changed");
    controller.events.clear();
  }
  public static void main(String[] args){
    RetryHarness h=new RetryHarness();
    h.togglePlayback();h.expect("prepare","play");
    h.togglePlayback();h.expect("play");
    h.controller.playing=true;h.togglePlayback();h.expect("pause");
    h.controller.playing=false;h.controller.failed=true;h.controller.state=1;h.controller.canPrepare=false;
    h.togglePlayback();h.expect("play");
    h.controller.canPrepare=true;BuildConfig.VELORA_STANDALONE=false;
    h.togglePlayback();h.expect("play");
  }
}`;
const dir=mkdtempSync(join(tmpdir(),"velora-retry-"));
try{
  const path=join(dir,"RetryHarness.java");
  writeFileSync(path,source);
  execFileSync("java",[path],{stdio:"inherit"});
}finally{rmSync(dir,{recursive:true,force:true});}
console.log("Velora same-recording retry: five real Java control-flow cases passed.");
