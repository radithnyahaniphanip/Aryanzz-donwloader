package app.aryanzz.music;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Individual openly licensed recording metadata from public netlabel releases.
 * Checked Dec 23 2026. The index carries no audio files; every displayed row
 * still passes the ordinary native audio verifier against its own full MP3.
 */
final class ArchiveNetlabelIndex {
    private ArchiveNetlabelIndex(){}
    private static final String[][] ROWS={
        {"hujan027","04_-_Lepas_Landas_-_Kota_Hujan_Feat.All_Musicians.mp3","Kota Hujan (Feat.All_Musicians)","Lepas Landas","Alur","369810","https://creativecommons.org/licenses/by/3.0/","Indonesia Punk Rock [Hujan027] Lepas Landas - Alur EP"},
        {"MNF033_AFM--Sometimes_EP","01_AFM_-_Kerfuffle.mp3","Kerfuffle","AFM","Sometimes EP","408190","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","02_AFM_-_Sometimes.mp3","Sometimes","AFM","Sometimes EP","424440","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","03_AFM_-_Shukaku.mp3","Shukaku","AFM","Sometimes EP","411690","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","04_AFM_-_Black_Strings.mp3","Black Strings","AFM","Sometimes EP","449330","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","05_AFM_-_Kerfuffle_Gabriel_G_Remix.mp3","Kerfuffle (Gabriel G Remix)","AFM","Sometimes EP","416860","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","06_AFM_-_Sometimes_Archaic_Revival_Remix.mp3","Sometimes (Archaic Revival Remix)","AFM","Sometimes EP","423810","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","07_AFM_-_Kerfuffle_Sir_Leaks_Remix.mp3","Kerfuffle (Sir Leaks Remix)","AFM","Sometimes EP","420310","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","08_AFM_-_Kerfuffle_Andres_Gil_Remix.mp3","Kerfuffle (Andres Gil Remix)","AFM","Sometimes EP","314910","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"MNF033_AFM--Sometimes_EP","09_AFM_-_Sometimes_Dsum_Remix.mp3","Sometimes (Dsum Remix)","AFM","Sometimes EP","394480","https://creativecommons.org/licenses/by-sa/4.0/","House MNF033 - AFM - Sometimes EP"},
        {"BLUnderwood_Geo_Sync_Deluxe","01_Geo_Sync_Deluxe.mp3","Geo-Sync Deluxe","BLUnderwood","Geo-Sync Deluxe","544870","https://creativecommons.org/licenses/by/3.0/","Blues Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","02_Apollo.mp3","Apollo","BLUnderwood","Geo-Sync Deluxe","305900","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","03_Columbia.mp3","Columbia","BLUnderwood","Geo-Sync Deluxe","452930","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","04_Mir.mp3","Mir","BLUnderwood","Geo-Sync Deluxe","363010","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","05_Salyut.mp3","Salyut","BLUnderwood","Geo-Sync Deluxe","446920","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","06_Voyager.mp3","Voyager","BLUnderwood","Geo-Sync Deluxe","354200","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","07_Alchemy.mp3","Alchemy","BLUnderwood","Geo-Sync Deluxe","353500","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","08_Cruiser2.mp3","Cruiser 2","BLUnderwood","Geo-Sync Deluxe","270340","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"BLUnderwood_Geo_Sync_Deluxe","09_The_Threefold_Commonwealth.mp3","The Threefold Commonwealth","BLUnderwood","Geo-Sync Deluxe","549670","https://creativecommons.org/licenses/by/3.0/","Electronic;Techno;Dance;Ambient;Electronica Geo-Sync Deluxe"},
        {"MNF022_DCM--Elevacion","01_DCM_-_Osc_3.mp3","Osc 3","DCM","Elevación","410070","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","02_DCM_-_Elevacion.mp3","Elevación","DCM","Elevación","407070","https://creativecommons.org/licenses/by-sa/3.0/","House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","03_DCM_-_Oblivion.mp3","Oblivion","DCM","Elevación","480050","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","04_DCM_-_Emfisis.mp3","Emfisis","DCM","Elevación","460070","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","05_DCM_-_Osc_3_Dsum_Remix.mp3","Osc 3 (Dsum Remix)","DCM","Elevación","336070","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","06_DCM_-_Elevacion_QK_Low_Pitch_Remix.mp3","Elevación (QK Low Pitch Remix)","DCM","Elevación","424990","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","07_DCM_-_Elevacion_Vandel_Remix.mp3","Elevación (Vandel Remix)","DCM","Elevación","362060","https://creativecommons.org/licenses/by-sa/3.0/","House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","08_DCM_-_Elevacion_Lowcut_Live_Rework.mp3","Elevación (Lowcut Live Rework)","DCM","Elevación","468060","https://creativecommons.org/licenses/by-sa/3.0/","House MNF022 DCM - Elevación"},
        {"MNF022_DCM--Elevacion","09_DCM_-_Elevacion_Alex_Under_Remix.mp3","Elevación (Alex Under Remix)","DCM","Elevación","436300","https://creativecommons.org/licenses/by-sa/3.0/","Techno MNF022 DCM - Elevación"},
        {"MNF041_Callejas--Paramo","01_Callejas_-_Páramo_1.mp3","Páramo 1","Callejas","Páramo","325200","https://creativecommons.org/licenses/by-sa/4.0/","Dub Techno MNF041 Callejas - Páramo"},
        {"MNF041_Callejas--Paramo","02_Callejas_-_Páramo_2.mp3","Páramo 2","Callejas","Páramo","302000","https://creativecommons.org/licenses/by-sa/4.0/","Dub Techno MNF041 Callejas - Páramo"},
        {"MNF041_Callejas--Paramo","03_Callejas_-_Páramo_2_Brendon_Moeller_Dub_Remix.mp3","Páramo 2 (Brendon Moeller Dub Remix)","Callejas","Páramo","384050","https://creativecommons.org/licenses/by-sa/4.0/","Dub Techno MNF041 Callejas - Páramo"},
        {"MNF041_Callejas--Paramo","04_Callejas_-_Páramo_2_Magdalena_Remix.mp3","Páramo 2 (Magdalena Remix)","Callejas","Páramo","403020","https://creativecommons.org/licenses/by-sa/4.0/","Dub Techno MNF041 Callejas - Páramo"},
        {"MNF041_Callejas--Paramo","05_Callejas_-_Páramo_1_Archaic_Revival_Remix.mp3","Páramo 1 (Archaic Revival Remix)","Callejas","Páramo","482770","https://creativecommons.org/licenses/by-sa/4.0/","Dub Techno MNF041 Callejas - Páramo"},
        {"MNF041_Callejas--Paramo","06_Callejas_-_Páramo_1_Eviru_Dibad_Remix.mp3","Páramo 1 (Eviru Dibad Remix)","Callejas","Páramo","383270","https://creativecommons.org/licenses/by-sa/4.0/","Dub Techno MNF041 Callejas - Páramo"},
        {"MNF023_Dsum_Morris--Arium_FL","01_Dsum_Morris_-_Solar.mp3","Solar","Dsum & Morris","Arium FL","814110","https://creativecommons.org/licenses/by-sa/3.0/","Dub Techno MNF023 Dsum & Morris - Arium FL"},
        {"MNF023_Dsum_Morris--Arium_FL","02_Dsum_Morris_-_Danza_Planetaria.mp3","Danza Planetaria","Dsum & Morris","Arium FL","906270","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF023 Dsum & Morris - Arium FL"},
        {"MNF023_Dsum_Morris--Arium_FL","03_Dsum_Morris_-_N283153_O813222.mp3","N283153 O813222","Dsum & Morris","Arium FL","717170","https://creativecommons.org/licenses/by-sa/3.0/","Deep House MNF023 Dsum & Morris - Arium FL"},
        {"TAM026-microfluid","TAM026-1-Microfluid-Childhood.mp3","Childhood","Microfluid","Autobiography EP","380360","https://creativecommons.org/licenses/by-sa/3.0/","Deep Techno / Minimal Microfluid - Autobiography [TAM026]"},
        {"TAM026-microfluid","TAM026-2-Microfluid-Morning_Monochrome.mp3","Morning Monochrome","Microfluid","Autobiography EP","411540","https://creativecommons.org/licenses/by-sa/3.0/","Deep Techno / Minimal Microfluid - Autobiography [TAM026]"},
        {"TAM026-microfluid","TAM026-3-Microfluid-Alone.mp3","Alone","Microfluid","Autobiography EP","336070","https://creativecommons.org/licenses/by-sa/3.0/","Deep Techno / Minimal Microfluid - Autobiography [TAM026]"},
        {"unfound53","unfound53_01_-_raymundo_mendoza_-_wrist_watch.mp3","wrist watch","raymundo mendoza","translations ep","322180","https://creativecommons.org/licenses/by/3.0/","Techno [unfound53] raymundo mendoza - translations ep"},
        {"unfound53","unfound53_02_-_raymundo_mendoza_-_toodaze.mp3","toodaze","raymundo mendoza","translations ep","330170","https://creativecommons.org/licenses/by/3.0/","Techno [unfound53] raymundo mendoza - translations ep"},
        {"unfound53","unfound53_03_-_raymundo_mendoza_-_we_lift_offd.mp3","we lift offd","raymundo mendoza","translations ep","401780","https://creativecommons.org/licenses/by/3.0/","Techno [unfound53] raymundo mendoza - translations ep"},
        {"unfound53","unfound53_04_-_raymundo_mendoza_-_last_march.mp3","last march","raymundo mendoza","translations ep","410210","https://creativecommons.org/licenses/by/3.0/","Techno [unfound53] raymundo mendoza - translations ep"},
        {"unfound53","unfound53_05_-_raymundo_mendoza_-_reaching.mp3","reaching","raymundo mendoza","translations ep","324770","https://creativecommons.org/licenses/by/3.0/","Techno [unfound53] raymundo mendoza - translations ep"},
        {"tou255","tou255a.mp3","Tribal Echo (JMD remake)","DJ Rise","tou255","451650","https://creativecommons.org/licenses/by/3.0/","Trance Tribal Echo 2009"},
        {"tou255","tou255b.mp3","House Trancefusion (Beat Doctor remix)","Risey","tou255","389990","https://creativecommons.org/licenses/by/3.0/","House Tribal Echo 2009"},
        {"Knowsur-NanaWodori","01Knowsur-Suneru.mp3","01 knowsur - SUNERU","knowsur","NANA WODORI","146490","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"Knowsur-NanaWodori","02Knowsur-Hikaru.mp3","02 knowsur - HIKARU","knowsur","NANA WODORI","139990","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"Knowsur-NanaWodori","03Knowsur-Haneru.mp3","03 knowsur - HANERU","knowsur","NANA WODORI","167210","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"Knowsur-NanaWodori","04Knowsur-Yomu.mp3","04 knowsur - YOMU","knowsur","NANA WODORI","147200","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"Knowsur-NanaWodori","05Knowsur-Ouchi.mp3","05 knowsur - OUCHI","knowsur","NANA WODORI","152740","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"Knowsur-NanaWodori","06Knowsur-HaiiroNoUmiNoSokoDe.mp3","06 knowsur - HAIIRO NO UMI NO SOKO DE","knowsur","NANA WODORI","174340","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"Knowsur-NanaWodori","07Knowsur-Asobu.mp3","07 knowsur - ASOBU","knowsur","NANA WODORI","146860","https://creativecommons.org/licenses/by/3.0/","Microtonal knowsur - NANA WODORI"},
        {"tou252","tou252a.mp3","Plasma (original mix)","Redmann","tou252","273570","https://creativecommons.org/licenses/by/3.0/","Trance God In The Detail E.P."},
        {"tou252","tou252b.mp3","Solar Rush (original mix)","Redmann","tou252","299610","https://creativecommons.org/licenses/by/3.0/","Downtempo God In The Detail E.P."},
        {"tou252","tou252c.mp3","Force Of Nature (original mix)","Redmann","tou252","333290","https://creativecommons.org/licenses/by/3.0/","House God In The Detail E.P."},
        {"ShaggyHaggard-Anthem_201411","01 - Tro.mp3","'Tro","Shaggy Haggard","Anthem","76170","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","02 - Welcome.mp3","Welcome","Shaggy Haggard","Anthem","52420","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","03 - Anthem.mp3","Anthem","Shaggy Haggard","Anthem","156650","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","04 - Rap it Slow.mp3","Rap it Slow","Shaggy Haggard","Anthem","104690","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","05 - RSKK.mp3","RSKK","Shaggy Haggard","Anthem","94920","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","06 - Forbidden Fruit.mp3","Forbidden Fruit","Shaggy Haggard","Anthem","145340","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","07 - I am Ukraine.mp3","I am Ukraine","Shaggy Haggard","Anthem","123080","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","08 - Fuck Birds.mp3","Fuck Birds","Shaggy Haggard","Anthem","149130","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","09 - Inner.mp3","Inner","Shaggy Haggard","Anthem","54720","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","10 - Mellow Wepps.mp3","Mellow Wepps","Shaggy Haggard","Anthem","85750","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","11 - Complicated.mp3","Complicated","Shaggy Haggard","Anthem","106310","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","12 - Legit 2.mp3","Legit 2","Shaggy Haggard","Anthem","210440","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","13 - Mine.mp3","Mine","Shaggy Haggard","Anthem","134650","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","14 - Birthday Happy.mp3","Birthday Happy","Shaggy Haggard","Anthem","162740","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","15 - Sloppyme.mp3","Sloppyme","Shaggy Haggard","Anthem","112030","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","16 - Ton of Bricks.mp3","Ton of Bricks","Shaggy Haggard","Anthem","142570","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","17 - Fay Did.mp3","Fay Did","Shaggy Haggard","Anthem","149260","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"ShaggyHaggard-Anthem_201411","18 - Edn.mp3","Edn","Shaggy Haggard","Anthem","142940","https://creativecommons.org/licenses/by/3.0/","Trip-Hop Shaggy Haggard - Anthem "},
        {"tou269","tou269a.mp3","Anaconda (original mix)","Beat Doctor","tou269 - Anaconda","476100","https://creativecommons.org/licenses/by/3.0/","Bassline House Anaconda E.P."},
        {"tou269","tou269b.mp3","Big Fat Star (original mix)","Beat Doctor","tou269 - Anaconda","326320","https://creativecommons.org/licenses/by/3.0/","Bassline House Anaconda E.P."},
        {"tou269","tou269c.mp3","Itchy And Scratchy","Beat Doctor","tou269","343760","https://creativecommons.org/licenses/by/3.0/","Glitch House Anaconda E.P."},
        {"onmp115","01Humdrm_Yakoezi.mp3","Yakoezi","Humdrm","Pillow music","330710","https://creativecommons.org/licenses/by/3.0/","Lo-Fi Humdrm-Pillow music[onmp115]"},
        {"onmp115","02Humdrm_Anythingcanhappen.mp3","Anything can happen","Humdrm","Pillow music","267330","https://creativecommons.org/licenses/by/3.0/","Lo-Fi Humdrm-Pillow music[onmp115]"},
        {"onmp115","03Humdrm_Whatkindoflove.mp3","What kind of love?","Humdrm","Pillow music","346740","https://creativecommons.org/licenses/by/3.0/","Lo-Fi Humdrm-Pillow music[onmp115]"},
        {"onmp115","04Humdrm_Mixedpickles.mp3","Mixed pickles","Humdrm","Pillow music","410070","https://creativecommons.org/licenses/by/3.0/","Lo-Fi Humdrm-Pillow music[onmp115]"},
        {"onmp115","05Humdrm_Ineed2come.mp3","I need 2 come","Humdrm","Pillow music","360460","https://creativecommons.org/licenses/by/3.0/","Jazz+Funk Humdrm-Pillow music[onmp115]"},
        {"onmp115","06Humdrm_Hangen.mp3","Hangen","Humdrm","Pillow music","367410","https://creativecommons.org/licenses/by/3.0/","Lo-Fi Humdrm-Pillow music[onmp115]"},
        {"onmp115","07Humdrm_Deepincream.mp3","Deep in cream","Humdrm","Pillow music","501280","https://creativecommons.org/licenses/by/3.0/","Lo-Fi Humdrm-Pillow music[onmp115]"},
        {"onmp115","08Natashas_DeepEndHumdrmremix.mp3","Deep End(Humdrm remix)","Natashas","Pillow music","416070","https://creativecommons.org/licenses/by/3.0/","Club-House Humdrm-Pillow music[onmp115]"},
        {"onmp115","09Natashas_PinkHumdrmremix.mp3","Pink(Humdrm remix)","Natashas","Pillow music","316390","https://creativecommons.org/licenses/by/3.0/","Club-House Humdrm-Pillow music[onmp115]"},
        {"onmp115","10HumdrmvsEasyfoodforoversizedjunkies_IAmbetrayedbymydreams.mp3","I Am betrayed by my dreams","Humdrm vs Easy food for oversized junkies","Pillow music","492140","https://creativecommons.org/licenses/by/3.0/","Reggae Humdrm-Pillow music[onmp115]"},
        {"bump188","bump188_02-sequentialwork-tomelectro.mp3","TomElectro","Sequentialwork","Sequentialwork EP","424280","https://creativecommons.org/licenses/by-sa/3.0/","Techno Sequentialwork - Sequentialwork EP [bump188]"},
        {"bump188","bump188_03-sequentialwork-split_kick.mp3","Split Kick","Sequentialwork","Sequentialwork EP","464850","https://creativecommons.org/licenses/by-sa/3.0/","Techno Sequentialwork - Sequentialwork EP [bump188]"},
        {"larr08","baballaga-03-radio_carne.mp3","radio carne","baba llaga","gesamtkunstwerk","373730","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-04-el_informe_kunstwollen.mp3","el informe kunstwollen","baba llaga","gesamtkunstwerk","139050","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-05-ranura.mp3","ranura","baba llaga","gesamtkunstwerk","118910","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-06-embrutecimiento.mp3","embrutecimiento","baba llaga","gesamtkunstwerk","111440","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-07-falogocentrismo.mp3","falogocentrismo","baba llaga","gesamtkunstwerk","330710","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-08-la_fontaine_muerta.mp3","la fontaine muerta","baba llaga","gesamtkunstwerk","327180","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-09-pulido_desengrasado_ordeniado.mp3","pulido / desengrasado / ordeñado","baba llaga","gesamtkunstwerk","205840","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-10-paladar_de_tinieblas.mp3","paladar de tinieblas","baba llaga","gesamtkunstwerk","157680","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-11-proudly.mp3","proudly","baba llaga","gesamtkunstwerk","99870","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-12-homenaje_a_grabriel_paiuk.mp3","homenaje a grabriel paiuk","baba llaga","gesamtkunstwerk","142050","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-13-sed_fractal.mp3","sed fractal","baba llaga","gesamtkunstwerk","249970","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-14-cojones_y_mierda.mp3","cojones y mierda","baba llaga","gesamtkunstwerk","148720","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-14-cojones_y_mierda_64kb.mp3","cojones y mierda","baba llaga","gesamtkunstwerk","148720","https://creativecommons.org/licenses/by-sa/3.0/","baba llaga ; baba ; llaga ; bilbao ; industrial ; dada ; fluxus; noise ; improvisation ; glam ; pop ; ruido ; chatarra ; gesamtkunstwerk ; stockhausen ; arguiña [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-15-recogedor.mp3","recogedor","baba llaga","gesamtkunstwerk","227790","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-16-baba_llaga.mp3","baba llaga","baba llaga","gesamtkunstwerk","292340","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"larr08","baballaga-17-mi_mente_esta_vacia.mp3","mi mente esta vacia","baba llaga","gesamtkunstwerk","95270","https://creativecommons.org/licenses/by-sa/3.0/","Industrial [larr08] baba llaga . gesamtkunstwerk"},
        {"SCL200","Artem_Bemba_-_HARVEST_02_V_Nas_Bude_Sad.mp3","В Нас Буде Сад","Artem Bemba","HARVEST","188030","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_03_Thoponedilka_Thoseredi.mp3","Щопонеділка Щосереди","Artem Bemba","HARVEST","233530","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_04_Kolis.mp3","Колись","Artem Bemba","HARVEST","225650","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_05_Volossja.mp3","Волосся","Artem Bemba","HARVEST","109170","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_06_Korinnja.mp3","Коріння","Artem Bemba","HARVEST","174030","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_07_Moloko.mp3","Молоко","Artem Bemba","HARVEST","266340","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_08_Speka.mp3","Спека","Artem Bemba","HARVEST","187300","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_09_Mezha.mp3","Межа","Artem Bemba","HARVEST","164700","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_10_V_Holodni_Dni.mp3","В Холодні Дні","Artem Bemba","HARVEST","206030","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_11_Sim.mp3","Сім'я","Artem Bemba","HARVEST","84040","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"SCL200","Artem_Bemba_-_HARVEST_12_Zlodij.mp3","Злодій","Artem Bemba","HARVEST","268800","https://creativecommons.org/licenses/by-sa/4.0/","Psychadelic [SCL200] Artem Bemba /// HARVEST"},
        {"tou251","tou251a.mp3","Turbulence (JMD remix)","Marc Burt","Remix and Additional Production by JMD","459060","https://creativecommons.org/licenses/by/3.0/","Trance Turbulence"},
        {"tou251","tou251b.mp3","Turbulence (original mix)","Marc Burt","Turbulence","467540","https://creativecommons.org/licenses/by/3.0/","Trance Turbulence"},
        {"tou251","tou251c.mp3","Turbulence (Psychadelik Pedestrian remix)","Marc Burt","Turbulence","230930","https://creativecommons.org/licenses/by/3.0/","Chillout Turbulence"},
        {"pn161","pn161_01_Hola-Papa_201X.mp3","201X","Hola Papá","Too Far with my Crazy Loser girl [pn161]","393800","https://creativecommons.org/licenses/by-sa/4.0/","Electronic Too Far with my Crazy Loser girl [pn161]"},
        {"pn161","pn161_02_Hola-Papa_Muelle-Fracaso.mp3","Muelle Fracaso","Hola Papá","Too Far with my Crazy Loser girl [pn161]","354230","https://creativecommons.org/licenses/by-sa/4.0/","Electronic Too Far with my Crazy Loser girl [pn161]"},
        {"pn161","pn161_03_Hola-Papa_Miradores-Fracaso.mp3","Miradores Fracaso","Hola Papá","Too Far with my Crazy Loser girl [pn161]","319280","https://creativecommons.org/licenses/by-sa/4.0/","Electronic Too Far with my Crazy Loser girl [pn161]"},
        {"pn161","pn161_04_Hola-Papa_Loser-Heart-under-Water.mp3","Loser Heart under Water","Hola Papá","Too Far with my Crazy Loser girl [pn161]","219870","https://creativecommons.org/licenses/by-sa/4.0/","Electronic Too Far with my Crazy Loser girl [pn161]"},
        {"pn161","pn161_05_Hola-Papa_Round-About-Midnight-Stairs.mp3","Round About Midnight Stairs","Hola Papá","Too Far with my Crazy Loser girl [pn161]","155060","https://creativecommons.org/licenses/by-sa/4.0/","Electronic Too Far with my Crazy Loser girl [pn161]"}
    };
    static int size(){return ROWS.length;}
    static List<MusicTrack> search(String query){
        List<MusicTrack> found=new ArrayList<>();
        if(query==null||query.trim().length()<2)return found;
        VeloraSearchEdition.Search intent=VeloraSearchEdition.parse(query);
        for(String[] row:ROWS){
            try {
                String item=row[0],file=row[1],title=row[2],artist=row[3];
                String license=OpenverseMusicContract.reusableLicenseUrl(row[6]);
                long duration=Long.parseLong(row[5]);
                if(license.isEmpty()||duration<40000||VeloraFullTrackPolicy.isClip(title))continue;
                String page="https://archive.org/details/"+encode(item);
                String address="https://archive.org/download/"+encode(item)+"/"+encode(file);
                MusicTrack track=new MusicTrack(item+"-"+file,title,artist,row[4],"",address,
                    "internet_archive",page,duration,true,"Internet Archive","Creative Commons",license,
                    title+" by "+artist+". Source: "+page+". License: "+license,row[7]);
                if(VeloraSearchEdition.scoreTrack(intent,query,track)>=0&&VeloraTitleDirectory.matchesKnownTrack(query,track))found.add(track);
            } catch(Exception invalid){/* reject an invalid index entry */}
        }
        found.sort((a,b)->Integer.compare(VeloraSearchEdition.scoreTrack(intent,query,b),
                VeloraSearchEdition.scoreTrack(intent,query,a)));
        return found.size()>24?new ArrayList<>(found.subList(0,24)):found;
    }
    private static String encode(String value)throws Exception{
        return URLEncoder.encode(value,StandardCharsets.UTF_8.name()).replace("+","%20");
    }
}
