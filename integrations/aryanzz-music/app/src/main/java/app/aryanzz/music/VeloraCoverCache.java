package app.aryanzz.music;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Comparator;

final class VeloraCoverCache {
    private VeloraCoverCache() {}
    private static File path(File cache,String url)throws Exception {
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(url.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex=new StringBuilder();
        for(byte value:digest)hex.append(String.format(java.util.Locale.ROOT,"%02x",value&255));
        File dir=new File(cache,"velora-artwork-v1");
        if(!dir.isDirectory()&&!dir.mkdirs())throw new java.io.IOException("cache unavailable");
        return new File(dir,hex+".jpg");
    }
    static synchronized Bitmap read(File cache,String url){
        try{File f=path(cache,url);if(f.isFile()&&f.length()>0&&f.length()<=2*1024*1024){
            Bitmap b=BitmapFactory.decodeFile(f.getAbsolutePath());if(b!=null)f.setLastModified(System.currentTimeMillis());return b;
        }}catch(Exception ignored){}return null;
    }
    static synchronized void write(File cache,String url,Bitmap bitmap){
        try{File f=path(cache,url);if(!f.exists()){
            File tmp=new File(f.getPath()+".tmp");
            try(FileOutputStream out=new FileOutputStream(tmp)){bitmap.compress(Bitmap.CompressFormat.JPEG,85,out);}
            if(!tmp.renameTo(f))tmp.delete();
        }
        File[] files=f.getParentFile().listFiles((dir,name)->name.endsWith(".jpg"));
        if(files!=null&&files.length>96){Arrays.sort(files,Comparator.comparingLong(File::lastModified));for(int i=0;i<files.length-96;i++)files[i].delete();}
        }catch(Exception ignored){}
    }
}
