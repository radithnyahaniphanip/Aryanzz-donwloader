package app.aryanzz.music;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Bounded Equalizer APO / AutoEQ parametric profile; no network or audio transfer. */
final class VeloraParametricEq {
    static final String KEY = "velora_parametric_eq_v1";
    private static final String NUM = "([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+))";
    private static final Pattern PREAMP = Pattern.compile("Preamp:\\s*"+NUM+"\\s*dB", Pattern.CASE_INSENSITIVE);
    private static final Pattern FILTER = Pattern.compile("Filter\\s+(\\d{1,3}):\\s*(ON|OFF)\\s+(PK|LS|HS)\\s+Fc\\s+"+NUM+"\\s*Hz\\s+Gain\\s+"+NUM+"\\s*dB\\s+Q\\s+"+NUM, Pattern.CASE_INSENSITIVE);
    static final class Band {
        final String type;
        final double hz, gain, q;
        Band(String type,double hz,double gain,double q){this.type=type;this.hz=hz;this.gain=gain;this.q=q;}
    }
    final double preamp;
    final List<Band> bands;
    private VeloraParametricEq(double preamp,List<Band> bands){
        this.preamp=preamp;this.bands=Collections.unmodifiableList(new ArrayList<>(bands));
    }
    static VeloraParametricEq parse(String input){
        if(input==null||input.length()>32768)throw new IllegalArgumentException("Profil parametrik kosong atau terlalu panjang.");
        double preamp=0;boolean hasPreamp=false;
        List<Band> bands=new ArrayList<>();Set<Integer> ids=new HashSet<>();
        for(String raw:input.split("\\r?\\n")){
            String line=raw.trim();
            if(line.isEmpty()||line.startsWith("#"))continue;
            Matcher m=PREAMP.matcher(line);
            if(m.matches()){
                if(hasPreamp)throw new IllegalArgumentException("Preamp duplikat.");
                preamp=number(m.group(1),-60,12);hasPreamp=true;continue;
            }
            m=FILTER.matcher(line);
            if(!m.matches())throw new IllegalArgumentException("Format filter tidak didukung: gunakan PK, LS atau HS dengan Fc, Gain dan Q.");
            int id=Integer.parseInt(m.group(1));
            if(id<1||!ids.add(id)||ids.size()>32)throw new IllegalArgumentException("Maksimal 32 filter dengan nomor unik.");
            double hz=number(m.group(4),10,40000), gain=number(m.group(5),-30,30), q=number(m.group(6),0.05,20);
            if("ON".equalsIgnoreCase(m.group(2)))bands.add(new Band(m.group(3).toUpperCase(Locale.ROOT),hz,gain,q));
        }
        if(bands.isEmpty())throw new IllegalArgumentException("Minimal satu filter ON diperlukan.");
        return new VeloraParametricEq(preamp,bands);
    }
    static VeloraParametricEq decode(String input){
        if(input==null||input.trim().isEmpty())return null;
        try{return parse(input);}catch(IllegalArgumentException invalid){return null;}
    }
    private static double number(String text,double min,double max){
        double value=Double.parseDouble(text);
        if(!Double.isFinite(value)||value<min||value>max)throw new IllegalArgumentException("Nilai parametrik di luar batas.");
        return value;
    }
}
