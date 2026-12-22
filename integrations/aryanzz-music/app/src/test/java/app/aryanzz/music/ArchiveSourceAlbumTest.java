package app.aryanzz.music;
import org.junit.Test;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.List;
import static org.junit.Assert.*;
public class ArchiveSourceAlbumTest {
  private JSONObject item(String license)throws Exception{
    return new JSONObject().put("identifier","hujan027").put("title","Lepas Landas - Alur EP")
      .put("creator","Lepas Landas").put("licenseurl",license).put("collection","hujanrekords netlabels");
  }
  private JSONObject file(String name,String title,int length,String source)throws Exception{
    return new JSONObject().put("name",name).put("title",title).put("artist","Lepas Landas")
      .put("album","Alur").put("length",length).put("source",source).put("format","VBR MP3");
  }
  @Test public void exactSongNamesNotAlbumAndNoPreview()throws Exception{
    JSONArray files=new JSONArray().put(file("01-Teriak.mp3","Teriak",185,"original"))
      .put(file("04-Kota_Hujan.mp3","Kota Hujan",369,"original"))
      .put(file("04-Kota_Hujan_64kb.mp3","Kota Hujan",369,"derivative"))
      .put(file("Kota_Hujan-preview.mp3","Kota Hujan Preview",45,"original"));
    List<MusicTrack> hits=ArchiveSource.parseAlbumTracks(item("https://creativecommons.org/licenses/by/3.0/"),files,"Kota Hujan",10);
    assertEquals(1,hits.size());
    assertEquals("Kota Hujan",hits.get(0).title);
    assertEquals("Lepas Landas",hits.get(0).artist);
    assertEquals(369000,hits.get(0).durationMs);
    assertTrue(hits.get(0).streamUrl.endsWith("04-Kota_Hujan.mp3"));
    assertTrue(ArchiveSource.parseAlbumTracks(item("https://creativecommons.org/licenses/by-nc/3.0/"),files,"Kota Hujan",10).isEmpty());
  }
}
