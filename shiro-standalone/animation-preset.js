/* A successful match describes exactly what the silent landscape renderer can produce. */
function parseShiroPreset(input){
 const summary="Aku bisa bikin animasi 2D tanpa suara: orbit planet, bola memantul, atau hujan. Untuk adegan lain, aku bisa bantu susun storyboard, tapi belum bisa merender videonya.";
 const m=String(input||"").trim().replace(/\s+/g," ").match(/^(?:(?:tolong|coba|aku mau) )?(?:(?:buat(?:kan)?|bikin(?:in)?|hasilkan|generate|render)(?: aku)? )?(?:(?:video(?: animasi)?|animasi)(?: 2d)?(?: mp4)? )?(hujan|gerimis|orbit planet|bola memantul)(?: (?:warna )?(ungu|biru|hijau|jingga|oranye|senja))?(?: (?:selama )?(\d{1,4}) (?:detik|dtk))?(?: (?:jadi |ke |format )?mp4)?[.!]?$/i);
 if(!m)return {ok:false,summary};
 const theme={"hujan":"rain","gerimis":"rain","orbit planet":"orbit","bola memantul":"ball"}[m[1].toLowerCase()];
 const palette={"ungu":"violet","biru":"sea","hijau":"sea","jingga":"sunset","oranye":"sunset","senja":"sunset"}[m[2]?.toLowerCase()]||"violet";
 const seconds=Number(m[3]??5);
 if(seconds<3||seconds>10)return {ok:false,summary:"Animasi ini bisa 3 sampai 10 detik. Ubah durasinya, ya."};
 return {ok:true,plan:{theme,palette,seconds}};
}
