package app.aryanzz.music;

import java.util.ArrayList;
import java.util.List;

/** Bounds story excerpts and preserves their original lyric order. */
final class VeloraStorySelection {
    static final int MAX_LINES = 4;
    private VeloraStorySelection() {}

    static boolean canAdd(boolean[] selected, int index) {
        if (selected == null || index < 0 || index >= selected.length) return false;
        int others = 0;
        for (int i = 0; i < selected.length; i++) {
            if (i != index && selected[i]) others++;
        }
        return others < MAX_LINES;
    }

    static List<String> collect(List<String> lines, boolean[] selected) {
        List<String> result = new ArrayList<>();
        if (lines == null || selected == null) return result;
        for (int i = 0; i < Math.min(lines.size(), selected.length); i++) {
            String line = lines.get(i);
            if (selected[i] && line != null && !line.trim().isEmpty()) {
                result.add(line.trim());
                if (result.size() == MAX_LINES) break;
            }
        }
        return result;
    }
}
