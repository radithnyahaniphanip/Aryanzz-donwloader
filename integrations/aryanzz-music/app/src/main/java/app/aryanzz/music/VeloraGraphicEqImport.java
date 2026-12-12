package app.aryanzz.music;

import java.util.Map;
import java.util.TreeMap;

/** Import an AutoEQ GraphicEQ curve into the existing ten-band DSP.
 * This is an approximation, not an exact parametric or convolution filter.
 */
final class VeloraGraphicEqImport {
    private VeloraGraphicEqImport() {}
    static int[] parse(String input) {
        if (input == null || input.length() > 32768) throw new IllegalArgumentException("Profil kosong atau terlalu panjang.");
        String curve = null;
        for (String line : input.split("\\r?\\n")) {
            String value = line.trim();
            if (value.regionMatches(true,0,"GraphicEQ:",0,10)) {
                if (curve != null) throw new IllegalArgumentException("Gunakan satu baris GraphicEQ.");
                curve = value.substring(10).trim();
            }
        }
        if (curve == null) throw new IllegalArgumentException("Format GraphicEQ diperlukan.");
        String[] entries = curve.split(";",-1);
        if (entries.length > 512) throw new IllegalArgumentException("Terlalu banyak titik.");
        TreeMap<Double,Double> points = new TreeMap<>();
        for (String entry : entries) {
            String v = entry.trim();
            if (v.isEmpty()) continue;
            String[] pair = v.split("\\s+");
            if (pair.length != 2) throw new IllegalArgumentException("Titik frekuensi/gain tidak valid.");
            double hz, db;
            try { hz = Double.parseDouble(pair[0]); db = Double.parseDouble(pair[1]); }
            catch (NumberFormatException e) { throw new IllegalArgumentException("Angka profil tidak valid."); }
            if (!Double.isFinite(hz) || !Double.isFinite(db) || hz < 10 || hz > 40000 || Math.abs(db)>60)
                throw new IllegalArgumentException("Frekuensi atau gain di luar batas.");
            if (points.put(hz,db) != null) throw new IllegalArgumentException("Frekuensi duplikat.");
        }
        if (points.size()<2) throw new IllegalArgumentException("Minimal dua titik frekuensi.");
        int[] gains = new int[VeloraDsp.FREQUENCIES.length];
        for (int i=0;i<gains.length;i++) {
            double hz=VeloraDsp.FREQUENCIES[i];
            Map.Entry<Double,Double> lo=points.floorEntry(hz), hi=points.ceilingEntry(hz);
            if(lo==null)lo=points.firstEntry();
            if(hi==null)hi=points.lastEntry();
            double db=lo.getValue();
            if(!lo.getKey().equals(hi.getKey())) {
                double fraction=Math.log(hz/lo.getKey())/Math.log(hi.getKey()/lo.getKey());
                db += fraction*(hi.getValue()-db);
            }
            gains[i]=(int)Math.round(Math.max(-12,Math.min(12,db))*10);
        }
        return gains;
    }
}
