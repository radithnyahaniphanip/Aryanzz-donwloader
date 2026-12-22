package app.aryanzz.music;

/** Actual user gestures only; programmatic scroll restoration cannot request the next page. */
final class VeloraHomePaging {
    private VeloraHomePaging(){}
    static boolean mayExtend(boolean armed,boolean touching,boolean restoring,long ageMs,int visibleBottom,int contentHeight,int threshold){
        return armed&&!touching&&!restoring&&ageMs>=0&&ageMs<=1700L&&contentHeight>0
                &&visibleBottom>=Math.max(0,contentHeight-threshold);
    }
}