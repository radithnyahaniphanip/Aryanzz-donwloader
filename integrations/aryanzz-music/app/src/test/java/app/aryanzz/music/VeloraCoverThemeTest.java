package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraCoverThemeTest {
 @Test public void titleDrivenThemes(){
  assertEquals(VeloraCoverTheme.Theme.BOTANICAL,VeloraCoverTheme.choose("Teh Hijau","1"));
  assertEquals(VeloraCoverTheme.Theme.DJ,VeloraCoverTheme.choose("DJ Teh Hijau","2"));
  assertEquals(VeloraCoverTheme.Theme.WATER,VeloraCoverTheme.choose("Hujan di Laut","3"));
  assertEquals(VeloraCoverTheme.Theme.NIGHT,VeloraCoverTheme.choose("夜","4"));
  assertEquals(VeloraCoverTheme.Theme.HEART,VeloraCoverTheme.choose("Broken Heart","5"));
  assertEquals(VeloraCoverTheme.Theme.CITY,VeloraCoverTheme.choose("Jakarta Streets","6"));
  assertEquals(VeloraCoverTheme.choose("Tabola Bale","x"),VeloraCoverTheme.choose("Tabola Bale","x"));
 }
}
