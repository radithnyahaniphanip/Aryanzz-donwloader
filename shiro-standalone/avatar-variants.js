/* Original Shiro vector characters. Stable identifiers, no external assets. */
(()=>{
 "use strict";
 const families=[
  ["Kucing","M22 55 17 17Q23 10 43 33Q60 26 77 33Q96 10 103 17L98 55Q110 74 93 91Q82 103 60 103Q37 103 27 92Q10 77 22 55Z"],
  ["Kelinci","M22 62Q22 46 34 39Q23 6 39 6Q47 6 48 30Q60 26 71 30Q72 6 81 6Q98 7 86 40Q101 49 100 67Q105 103 60 104Q18 104 22 62Z"],
  ["Beruang","M24 49Q9 36 17 23Q26 7 43 24Q60 16 77 24Q94 7 103 23Q111 36 96 49Q103 64 100 75Q95 99 60 101Q25 99 20 75Q17 63 24 49Z"],
  ["Rubah","M18 54 12 14 47 32Q60 28 72 32L108 14 102 54Q104 76 86 84L62 102Q60 104 57 102L34 85Q15 77 18 54Z"],
  ["Axolotl","M29 40 12 28Q4 29 11 41L22 49 9 46Q1 52 13 59L21 62 10 68Q10 80 25 71Q30 100 60 103Q90 100 95 71Q110 80 110 68L99 62 107 59Q119 52 111 46L98 49 109 41Q116 29 108 28L91 40Q60 15 29 40Z"],
  ["Panda","M25 41Q7 38 14 22Q22 8 38 13L46 25Q60 20 74 25L82 13Q98 8 106 22Q113 38 95 41Q108 54 104 75Q101 98 60 100Q19 98 16 75Q12 55 25 41Z"],
  ["Burung hantu","M20 39 23 16 46 26Q60 20 74 26L97 16 100 39Q107 51 106 69Q103 88 87 96L83 103 72 96Q60 99 48 96L37 103 33 96Q13 87 14 68Q13 51 20 39Z"],
  ["Katak","M24 52Q13 41 23 26Q34 13 47 29Q60 24 73 29Q86 13 97 26Q107 41 96 52Q107 64 101 81Q96 99 60 102Q24 99 19 81Q13 64 24 52Z"],
  ["Capybara","M20 55Q17 35 31 31Q27 18 35 17Q47 13 53 31L73 31Q77 16 87 19Q95 22 89 35Q103 40 104 56L104 73Q104 99 65 100L51 100Q16 99 16 74Z"],
  ["Jeli","M16 66Q12 47 27 33Q33 20 60 19Q86 20 93 34Q107 48 104 69Q112 87 95 89Q92 105 76 98Q62 110 48 100Q28 106 25 91Q8 86 16 66Z"],
  ["Hantu","M23 77 24 54Q24 19 59 16Q98 15 98 59L98 79Q104 90 101 102 85 95 71 103L59 94 47 103 32 95 17 102Q16 91 23 77Z"],
  ["Awan","M24 45Q28 24 48 27Q65 4 82 28Q103 27 103 49Q118 54 109 78Q106 98 83 95Q72 109 56 98Q28 110 19 87Q4 86 9 61Q12 49 24 45Z"],
  ["Bintang","M51 25Q60 5 69 25L79 39 100 42Q117 45 105 57L91 70 94 94Q95 108 81 100L60 89 39 100Q25 108 26 94L29 70 15 57Q3 45 20 42L41 39Z"],
  ["Jamur","M31 56Q12 53 17 42Q24 15 59 13Q98 14 104 42Q109 54 89 58L88 79Q89 104 60 103Q32 103 32 80Z"],
  ["Robot","M30 36 27 24 36 18 47 29 54 28 56 17Q60 10 65 17L66 28 94 34Q102 35 103 46L103 59 112 63 110 79 102 79Q100 94 88 97L32 97Q18 94 18 79L9 79 8 63 17 59 17 46Q18 38 30 36Z"]
 ];
 const palettes=[
  ["Stroberi","#ffe1ee","#f58ab7","#c14276","#fff8fc","#ffd3fa"],["Mint","#d8fff0","#66d9b5","#267e81","#f8fffc","#9fffd3"],
  ["Lavender","#f0deff","#a993f1","#5a4eba","#fbf6ff","#cfb8ff"],["Langit","#ddecff","#7eb5fb","#3666b2","#f7fbff","#94e8ff"],
  ["Persik","#ffeadc","#ffad8d","#bd6860","#fff9f4","#ffe2ab"],["Madu","#fff2bc","#f8c574","#b87c43","#fffbee","#ffe292"],
  ["Teal","#e0f9ff","#62c8d6","#1b7888","#f6feff","#7df3f6"],["Senja","#ffdfed","#e58eba","#ad5084","#fff6fd","#ffa7c3"],
  ["Melon","#f3f8cf","#b9d875","#658b46","#fcffed","#c9f995"],["Bulan","#e7eaf8","#afaac8","#645d84","#fdfdff","#c4d1fa"]
 ];
 const badges=[
  ["Bintang mini","M80 21l3 7 8 1-6 5 2 7-7-4-7 4 2-7-6-5 8-1Z","shiro-jump"],
  ["Pita","M81 29q-17-12-15 2-1 10 15 1 16 9 16-1 2-14-16-2Z","shiro-sway"],
  ["Hati","M80 41l-10-9c-9-10 4-13 10-6 6-7 19-4 10 6Z","shiro-pulse"],
  ["Bunga","M79 36c-13 7-15-4-6-6-6-8 5-12 7-4 3-9 13-5 7 4 11 3 7 12-3 7-2 10-9 9-5-1Z","shiro-float"],
  ["Bulan kecil","M96 32C92 45 71 43 69 29 67 18 79 13 85 18 73 22 80 36 96 32Z","shiro-nod"],
  ["Mahkota","M68 39l-2-17 8 5 6-10 6 10 8-5-2 17Z","shiro-squish"]
 ];
 const total=families.length*palettes.length*badges.length;
 function id(f,p,b){return "v"+String(f*60+p*6+b).padStart(3,"0");}
 function get(key){
  if(typeof key!=="string"||!/^v\d{3}$/.test(key))return null;
  const n=Number(key.slice(1));
  if(n<0||n>=total)return null;
  const f=Math.floor(n/60),p=Math.floor(n%60/6),b=n%6;
  const [name,body]=families[f],[color,core,rim,shadow,light,accent]=palettes[p],[detail,mark,motion]=badges[b];
  return {id:key,name:name+" "+color,detail,body,core,rim,shadow,light,accent,mark,motion,period:(2.15+n*0.0016).toFixed(4)+"s",f,p,b};
 }
 window.ShiroVariants=Object.freeze({families:families.map(x=>x[0]),total,id,get});
})();
