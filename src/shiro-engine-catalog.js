// Public, metadata-only capabilities. The manifest never accepts URLs or starts jobs.
const entries = [
 ["ollama","Ollama","chat","https://docs.ollama.com/api/introduction","Butuh layanan Ollama privat dan model yang dipilih pengelola."],
 ["higgsfield","Higgsfield","video dan gambar","https://open.higgsfield.ai/quick-start","Butuh kredensial API resmi dan persetujuan biaya."],
 ["omnivoice","OmniVoice","narasi dari teks","https://github.com/k2-fsa/OmniVoice","Butuh layanan Python dan model. Suara referensi wajib berizin."],
 ["ace-step","ACE-Step","musik orisinal","https://github.com/ace-step/ACE-Step-1.5","Butuh layanan inferensi dan model."],
 ["wan-2-2","Wan 2.2","video generatif","https://github.com/Wan-Video/Wan2.2","Butuh layanan inferensi GPU dan model."],
 ["kdenlive","Kdenlive","sunting dan render video","https://docs.kdenlive.org/en/exporting/render.html","Butuh layanan render Kdenlive/MLT."],
 ["gimp","GIMP","olah gambar","https://www.gimp.org/man/gimp.html","Butuh layanan GIMP dengan operasi yang diizinkan."],
 ["upscayl","Upscayl","perbesar gambar","https://github.com/upscayl/upscayl-ncnn","Butuh mesin Upscayl dengan GPU yang mendukung Vulkan."],
 ["audacity","Audacity","sunting audio","https://manual.audacityteam.org/man/scripting.html","Butuh aplikasi yang berjalan dan izin sambungan lokal."],
 ["obs-studio","OBS Studio","rekam dan kelola adegan","https://github.com/obsproject/obs-websocket","Butuh OBS yang berjalan dan konektor privat berizin."]
].map(([id,name,accepts,docs,requirement])=>Object.freeze({id,name,accepts,docs,requirement}));
export function shiroEngineCatalog(providerReadiness={}){
 return entries.map(({id,name,accepts,docs,requirement})=>({
  id,name,accepts,docs,requirement,state:id==="ollama"&&providerReadiness.ollama===true?"configured":"pending"
 }));
}
