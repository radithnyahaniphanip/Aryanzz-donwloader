/* ARYANZZ Image Studio V80.1 — local image editor + public image post downloader */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const state = { bitmap: null, file: null, rotation: 0, objectUrl: "", lastImageUrl: "", rotated: null, rotatedAngle: -1, loadSerial: 0 };
  const ratioValues = {"1:1":1,"4:3":4/3,"3:2":3/2,"16:9":16/9,"9:16":9/16,"6:8":6/8};
  const MAX_PIXELS = 24000000;
  const safeText = value => String(value == null ? "" : value);
  function status(message, bad) {
    const node = $("imageEditorStatus");
    if (node) { node.textContent = message; node.classList.toggle("is-error", !!bad); }
  }
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function getDimensions() {
    if (!state.bitmap) return null;
    const w = state.rotation % 180 ? state.bitmap.height : state.bitmap.width;
    const h = state.rotation % 180 ? state.bitmap.width : state.bitmap.height;
    const ratio = $("imageRatio").value;
    let aspect = ratio === "source" ? w / h : ratio === "custom" ? null : ratioValues[ratio];
    const resolution = $("imageResolution").value;
    let outW, outH;
    if (resolution === "custom" || ratio === "custom") {
      outW = Math.max(1, Math.min(12000, Number($("imageCustomWidth").value) || 1080));
      outH = Math.max(1, Math.min(12000, Number($("imageCustomHeight").value) || 1080));
      outW=Math.round(outW);outH=Math.round(outH);
    } else {
      const edge = ({low:480,medium:1080,high:1920,ultra:3840})[resolution] || 1080;
      if (!aspect) aspect = w / h;
      const actualEdge = Math.max(1,edge);
      if (aspect >= 1) { outW = Math.round(actualEdge); outH = Math.round(actualEdge / aspect); }
      else { outH = Math.round(actualEdge); outW = Math.round(actualEdge * aspect); }
    }
    outW=Math.max(1,outW);outH=Math.max(1,outH);
    if (!Number.isFinite(outW) || !Number.isFinite(outH)) return null;
    if (outW * outH > MAX_PIXELS) {
      const scale = Math.sqrt(MAX_PIXELS / (outW * outH));
      outW = Math.max(1, Math.floor(outW * scale)); outH = Math.max(1, Math.floor(outH * scale));
    }
    return {width:outW,height:outH,sourceWidth:w,sourceHeight:h,aspect:outW/outH};
  }
  function imageFilterString() {
    const preset = ({cinema:"contrast(1.15) saturate(.88) sepia(.08)",vivid:"contrast(1.08) saturate(1.38)",warm:"sepia(.18) saturate(1.12)",cool:"hue-rotate(12deg) saturate(.92)",mono:"grayscale(1)",vintage:"sepia(.3) contrast(1.08) saturate(.8)",dream:"saturate(1.12) brightness(1.06) blur(.25px)"})[$("imageFilterPreset")?.value] || "";
    const brightness = Number($("imageBrightness")?.value || 100);
    const contrast = Number($("imageContrast")?.value || 100);
    const saturation = Number($("imageSaturation")?.value || 100);
    const blur = Number($("imageBlur")?.value || 0);
    return "brightness("+brightness+"%) contrast("+contrast+"%) saturate("+saturation+"%) blur("+blur+"px) "+preset;
  }
  function drawImageOverlays(ctx,width,height) {
    const scale = width/1080;
    const text = String($("imageOverlayText")?.value || "").trim();
    const sticker = String($("imageSticker")?.value || "");
    if(text) {
      const size = Math.max(12,Number($("imageOverlaySize")?.value || 54)*scale);
      const position = $("imageOverlayPosition")?.value || "bottom";
      const y = position==="top" ? height*.13 : position==="center" ? height*.5 : height*.86;
      ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="800 "+size+"px Inter,Arial,sans-serif";ctx.shadowColor="#000c";ctx.shadowBlur=size*.2;ctx.shadowOffsetY=size*.06;
      const words=text.split(/\s+/),lines=[];let line="";const maxWidth=width*.84;
      for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>maxWidth&&line){lines.push(line);line=word}else line=next}if(line)lines.push(line);
      const shown=lines.slice(0,5),lineHeight=size*1.18,startY=y-(shown.length-1)*lineHeight/2,boxW=Math.min(maxWidth,Math.max(...shown.map(value=>ctx.measureText(value).width))+size*.55),boxH=shown.length*lineHeight+size*.28;
      ctx.fillStyle="rgba(0,0,0,.35)";ctx.beginPath();if(ctx.roundRect)ctx.roundRect((width-boxW)/2,startY-lineHeight*.55,boxW,boxH,size*.12);else ctx.rect((width-boxW)/2,startY-lineHeight*.55,boxW,boxH);ctx.fill();
      ctx.fillStyle=$("imageOverlayColor")?.value || "#ffffff";shown.forEach((value,index)=>{ctx.strokeStyle="#0009";ctx.lineWidth=Math.max(2,size*.05);ctx.strokeText(value,width/2,startY+index*lineHeight,maxWidth);ctx.fillText(value,width/2,startY+index*lineHeight,maxWidth)});ctx.restore();
    }
    if(sticker){ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";ctx.font=Math.max(24,width*.12)+"px system-ui";ctx.shadowColor="#000b";ctx.shadowBlur=18*scale;ctx.fillText(sticker,width*.86,height*.16);ctx.restore()}
    const frame=$("imageFrame")?.value || "none";
    if(frame!=="none"){ctx.save();ctx.lineWidth=Math.max(5,width*.012);ctx.strokeStyle=frame==="white"?"#fff":frame==="dark"?"#10131b":"rgba(255,255,255,.8)";ctx.shadowColor=frame==="soft"?"#0009":"transparent";ctx.shadowBlur=frame==="soft"?24*scale:0;ctx.strokeRect(ctx.lineWidth/2,ctx.lineWidth/2,width-ctx.lineWidth,height-ctx.lineWidth);ctx.restore()}
  }
  function resetAdvancedControls() {
    const values={imageFilterPreset:"none",imageBrightness:"100",imageContrast:"100",imageSaturation:"100",imageBlur:"0",imageCropX:"50",imageCropY:"50",imageOverlayText:"",imageOverlayColor:"#ffffff",imageOverlaySize:"54",imageOverlayPosition:"bottom",imageSticker:"",imageFrame:"none"};
    for(const [id,value] of Object.entries(values)){const node=$(id);if(node)node.value=value}
    updateAdvancedReadouts();
  }
  function updateAdvancedReadouts() {
    for(const [id,label,suffix] of [["imageBrightness","imageBrightnessValue","%"],["imageContrast","imageContrastValue","%"],["imageSaturation","imageSaturationValue","%"],["imageBlur","imageBlurValue"," px"],["imageCropX","imageCropXValue","%"],["imageCropY","imageCropYValue","%"]]){const node=$(label),input=$(id);if(node&&input)node.textContent=input.value+suffix}
  }
  function rotatedSource(dims) {
    if(state.rotation%360===0)return state.bitmap;
    if(state.rotated&&state.rotatedAngle===state.rotation)return state.rotated;
    const canvas=state.rotated||document.createElement("canvas");
    canvas.width=dims.sourceWidth;canvas.height=dims.sourceHeight;
    const ctx=canvas.getContext("2d");ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(state.rotation*Math.PI/180);
    ctx.drawImage(state.bitmap,-state.bitmap.width/2,-state.bitmap.height/2);
    state.rotated=canvas;state.rotatedAngle=state.rotation;return canvas;
  }
  function drawPreview() {
    if (!state.bitmap) return;
    const canvas = $("imageEditorCanvas"), empty = $("imageEditorEmpty"), dims = getDimensions();
    if (!canvas || !dims) return;
    const ctx = canvas.getContext("2d");
    const previewScale = Math.min(1, 900 / Math.max(dims.width, dims.height));
    canvas.width = Math.max(1, Math.round(dims.width * previewScale));
    canvas.height = Math.max(1, Math.round(dims.height * previewScale));
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if ($("imageOutputFormat").value === "image/jpeg") { ctx.fillStyle="#fff"; ctx.fillRect(0,0,canvas.width,canvas.height); }
    ctx.filter=imageFilterString();
    const rotated=rotatedSource(dims);
    const ratio = dims.aspect, sourceRatio = rotated.width/rotated.height;
    let sx=0, sy=0, sw=rotated.width, sh=rotated.height;
    if ($("imageFit").value === "cover") {
      if (sourceRatio > ratio) { sw = rotated.height * ratio; sx = (rotated.width-sw)*Number($("imageCropX").value)/100; }
      else { sh = rotated.width / ratio; sy = (rotated.height-sh)*Number($("imageCropY").value)/100; }
      ctx.drawImage(rotated,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
    } else {
      const scale = Math.min(canvas.width/rotated.width,canvas.height/rotated.height);
      const dw = rotated.width*scale, dh = rotated.height*scale;
      ctx.drawImage(rotated,0,0,rotated.width,rotated.height,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);
    }
    ctx.filter="none";drawImageOverlays(ctx,canvas.width,canvas.height);
    if (empty) empty.hidden = true;
    const meta = $("imageEditorStatus");
    if (meta) meta.textContent = "Pratinjau siap · " + dims.width + " × " + dims.height + " px · sumber " + state.file.name;
  }
  async function loadImage(file) {
    if (!file) return;
    const serial=++state.loadSerial;
    if (!/^image\/(jpeg|png|webp|gif|avif)$/i.test(file.type)) { status("Format gambar tidak didukung. Gunakan JPG, PNG, WEBP, GIF, atau AVIF.",true); return; }
    try {
      if(file.size>35*1024*1024)throw new Error("Ukuran file maksimal 35 MB.");
      const next=await createImageBitmap(file);
      if(serial!==state.loadSerial){next.close?.();return false;}
      if(next.width*next.height>MAX_PIXELS){next.close?.();throw new Error("Gambar terlalu besar. Batas 24 megapiksel.");}
      state.bitmap?.close?.();if(state.rotated){state.rotated.width=1;state.rotated.height=1;state.rotated=null;}state.rotatedAngle=-1;
      state.bitmap=next;state.file=file;state.rotation=0;resetAdvancedControls();
      $("imageEditorEmpty").hidden = true;
      $("imageRatio").value = "source";
      syncRatioGallery();
      drawPreview();
      status("Gambar siap diedit · " + state.bitmap.width + " × " + state.bitmap.height + " px");return true;
    } catch (error) { if(serial===state.loadSerial)status("Gagal membuka gambar: " + safeText(error.message),true);return false; }
  }
  async function openRemoteImage(rawUrl) {
    let url;
    try { url = new URL(String(rawUrl || ""), location.href); }
    catch { throw new Error("Tautan gambar tidak valid."); }
    if (url.origin !== location.origin || !["/api/social-image-file", "/api/image/file"].includes(url.pathname)) {
      throw new Error("Photo Studio hanya menerima gambar hasil pemeriksaan ARYANZZ yang sudah diproksi secara aman.");
    }
    const response = await fetch(url.href, {
      cache: "no-store",
      credentials: "same-origin",
      ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(30000) } : {})
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error || "Gambar tidak dapat diambil dari hasil pemeriksaan.");
    }
    const mime = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!/^image\/(?:jpeg|png|webp|gif|avif)$/i.test(mime)) throw new Error("Sumber tidak mengirim file gambar yang didukung.");
    const blob = await response.blob();
    if (!blob.size) throw new Error("File gambar kosong.");
    const extension = ({ "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif", "image/avif":"avif" })[mime] || "jpg";
    const file = new File([blob], "aryanzz-photo-studio-" + Date.now() + "." + extension, { type: mime });
    if(!await loadImage(file))throw new Error("Gambar tidak dapat diproses oleh editor.");
    setMode("edit");
    status("Foto dari pemeriksaan tautan berhasil dibuka di Photo Studio.");
    return { ok: true, size: blob.size, type: mime };
  }
  function updateCustomVisibility() {
    const show = $("imageResolution").value === "custom";
    $("imageCustomSize").hidden = !show;
    if ($("imageRatio").value === "custom") $("imageCustomSize").hidden = false;
  }
  function syncRatioGallery() {
    document.querySelectorAll("[data-image-ratio]").forEach(button => {
      const active = button.dataset.imageRatio === $("imageRatio").value;
      button.classList.toggle("active",active);
      button.setAttribute("aria-pressed",String(active));
    });
  }
  async function exportImage() {
    if (!state.bitmap) { status("Pilih gambar terlebih dahulu.",true); return; }
    const dims = getDimensions(); if (!dims) { status("Ukuran gambar tidak valid.",true); return; }
    const button = $("imageExport"); button.disabled = true; button.textContent = "Memproses…";
    try {
      const source=rotatedSource(dims);
      const canvas = document.createElement("canvas"); canvas.width = dims.width; canvas.height = dims.height;
      const ctx = canvas.getContext("2d");
      const type = $("imageOutputFormat").value;
      if (type === "image/jpeg") { ctx.fillStyle="#fff"; ctx.fillRect(0,0,canvas.width,canvas.height); }
      ctx.filter=imageFilterString();
      const ratio = dims.aspect, sourceRatio = source.width/source.height;
      let sx=0,sy=0,sw=source.width,sh=source.height;
      if ($("imageFit").value === "cover") {
        if (sourceRatio > ratio) { sw=source.height*ratio; sx=(source.width-sw)*Number($("imageCropX").value)/100; }
        else { sh=source.width/ratio; sy=(source.height-sh)*Number($("imageCropY").value)/100; }
        ctx.drawImage(source,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
      } else {
        const scale=Math.min(canvas.width/source.width,canvas.height/source.height),dw=source.width*scale,dh=source.height*scale;
        ctx.drawImage(source,0,0,source.width,source.height,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);
      }
      ctx.filter="none";drawImageOverlays(ctx,canvas.width,canvas.height);
      const quality = Number($("imageOutputQuality").value)/100;
      const blob = await new Promise((resolve,reject)=>canvas.toBlob(result=>result&&result.size&&result.type===type?resolve(result):reject(new Error("Browser gagal membuat format gambar yang diminta.")),type,quality));
      const ext = type==="image/png"?"png":type==="image/webp"?"webp":"jpg";
      const base = (state.file.name || "aryanzz-image").replace(/\.[^.]+$/,"").replace(/[^\p{L}\p{N}._-]+/gu,"-").slice(0,70) || "aryanzz-image";
      downloadBlob(blob,base+"-"+dims.width+"x"+dims.height+"."+ext);
      status("Ekspor selesai · "+dims.width+" × "+dims.height+" px · "+(blob.size/1024).toFixed(1)+" KB");
    } catch (error) { status("Ekspor gagal: "+safeText(error.message),true); }
    finally { button.disabled=false; button.textContent="↓ Ekspor gambar"; }
  }
  function setMode(mode) {
    const edit = mode === "edit";
    $("imageEditTab").classList.toggle("active",edit); $("imageDownloadTab").classList.toggle("active",!edit);
    $("imageEditTab").setAttribute("aria-selected",String(edit)); $("imageDownloadTab").setAttribute("aria-selected",String(!edit));
    $("imageEditView").classList.toggle("active",edit); $("imageDownloadView").classList.toggle("active",!edit);
  }
  function setDownloadStatus(message,bad) {
    const node=$("imageDownloadStatus"); if(node){node.textContent=message;node.classList.toggle("is-error",!!bad);}
  }
  function makeImageCard(item, index) {
    const card=document.createElement("article");card.className="image-result-card";
    const preview=document.createElement("a");preview.className="image-result-preview";
    const previewUrl=new URL(item.previewUrl||item.downloadUrl,location.origin);
    if(previewUrl.origin!==location.origin||!["/api/social-image-file","/api/image/file"].includes(previewUrl.pathname))return card;
    preview.href=previewUrl.href;preview.target="_blank";preview.rel="noopener noreferrer";preview.setAttribute("aria-label","Lihat gambar "+(index+1));
    const img=document.createElement("img");img.loading="lazy";img.decoding="async";img.alt=item.title||"Gambar "+(index+1);img.src=previewUrl.href;preview.appendChild(img);
    const body=document.createElement("div");body.className="image-result-body";
    const title=document.createElement("b");title.textContent=item.title||"Gambar "+(index+1);
    const meta=document.createElement("small");meta.textContent=[item.platform||"Media sosial",item.width&&item.height?item.width+" × "+item.height+" px":""].filter(Boolean).join(" · ");
    const actions=document.createElement("div");actions.className="image-result-actions";
    const downloadUrl=new URL(item.downloadUrl||item.previewUrl,location.origin);
    if(downloadUrl.origin===location.origin&&["/api/social-image-file","/api/image/file"].includes(downloadUrl.pathname)){
      const dl=document.createElement("a");dl.href=downloadUrl.href;dl.textContent="↓ Unduh gambar";dl.setAttribute("download",item.filename||"aryanzz-image.jpg");dl.className="primary";actions.appendChild(dl);
    }
    if(item.sourceUrl){try{const sourceUrl=new URL(item.sourceUrl);if(sourceUrl.protocol==="https:"){const source=document.createElement("a");source.href=sourceUrl.href;source.target="_blank";source.rel="noopener noreferrer";source.textContent="Buka sumber asli ↗";source.className="tag";actions.appendChild(source)}}catch{}}
    body.append(title,meta,actions);card.append(preview,body);return card;
  }
  function renderImages(images) {
    const root=$("imageDownloadResults"); root.replaceChildren();
    if(!Array.isArray(images)||!images.length){root.textContent="Belum ada gambar publik yang bisa diakses dari tautan tersebut.";return;}
    images.forEach((item,index)=>root.appendChild(makeImageCard(item,index)));
  }
  async function extractImages() {
    const raw=$("imagePostUrl").value.trim(); if(!raw){setDownloadStatus("Tempel tautan gambar atau postingan terlebih dahulu.",true);return;}
    setDownloadStatus("Memeriksa tautan dan mencari gambar publik…");
    $("imageDownloadResults").replaceChildren();
    try {
      const response=await fetch("/api/image/extract?url="+encodeURIComponent(raw),{cache:"no-store"});
      const data=await response.json(); if(!response.ok||!data.ok)throw new Error(data.error||"Tautan tidak dapat diproses.");
      state.lastImageUrl=raw; renderImages(data.images);
      setDownloadStatus("Ditemukan "+data.images.length+" gambar · "+(data.title||data.platform||"tautan publik"));
    } catch(error) { setDownloadStatus(safeText(error.message),true); }
  }
  async function searchImages() {
    const query=$("imageSearchQuery").value.trim(),platform=$("imageSearchPlatform").value;
    if(query.length<2){setDownloadStatus("Masukkan judul minimal 2 karakter.",true);return;}
    setDownloadStatus(platform==="all"?"Mencari gambar publik di semua media sosial…":"Mencari gambar publik di "+platform+"…");
    $("imageDownloadResults").replaceChildren();
    try {
      const response=await fetch("/api/image/search",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({platform,query}),signal:AbortSignal.timeout(45000)});
      const data=await response.json(); if(!response.ok||!data.ok)throw new Error(data.error||"Pencarian gagal.");
      const images=(data.results||[]).flatMap(item=>item.images||[]);
      renderImages(images);
      setDownloadStatus(images.length+" gambar ditemukan dari "+(data.results||[]).length+" postingan"+(data.platformCounts?" · "+Object.entries(data.platformCounts).map(([name,count])=>name+": "+count).join(", "):"")+". "+(data.unavailableCount?data.unavailableCount+" postingan tidak dapat diakses.":""));
    } catch(error) { setDownloadStatus(safeText(error.message),true); }
  }
  function bind() {
    $("imageEditTab")?.addEventListener("click",()=>setMode("edit"));
    $("imageDownloadTab")?.addEventListener("click",()=>setMode("download"));
    $("imageStudioFile").addEventListener("change",event=>loadImage(event.target.files&&event.target.files[0]));
    ["imageRatio","imageResolution","imageFit","imageOutputFormat","imageCustomWidth","imageCustomHeight"].forEach(id=>$(id).addEventListener("change",()=>{updateCustomVisibility();syncRatioGallery();drawPreview();}));
    $("imageOutputQuality").addEventListener("input",()=>{$("imageOutputQualityValue").textContent=$("imageOutputQuality").value+"%";});
    document.querySelectorAll("[data-image-adjust]").forEach(control=>{control.addEventListener("input",()=>{updateAdvancedReadouts();drawPreview()});control.addEventListener("change",()=>{updateAdvancedReadouts();drawPreview()})});
    $("imageRotateLeft").addEventListener("click",()=>{state.rotation=(state.rotation+270)%360;drawPreview();});
    $("imageRotateRight").addEventListener("click",()=>{state.rotation=(state.rotation+90)%360;drawPreview();});
    $("imageReset").addEventListener("click",()=>{if(!state.bitmap)return;state.rotation=0;resetAdvancedControls();$("imageRatio").value="source";$("imageResolution").value="medium";$("imageFit").value="cover";$("imageOutputFormat").value="image/jpeg";$("imageOutputQuality").value="90";$("imageOutputQualityValue").textContent="90%";updateCustomVisibility();syncRatioGallery();drawPreview();});
    document.querySelectorAll("[data-image-ratio]").forEach(button=>button.addEventListener("click",()=>{$("imageRatio").value=button.dataset.imageRatio;updateCustomVisibility();syncRatioGallery();drawPreview();}));
    $("imageExport").addEventListener("click",exportImage);
    $("imageExtractButton")?.addEventListener("click",extractImages);
    $("imageSearchButton")?.addEventListener("click",searchImages);
    $("imageSearchQuery")?.addEventListener("keydown",event=>{if(event.key==="Enter")searchImages();});
    $("imagePostUrl")?.addEventListener("keydown",event=>{if(event.key==="Enter")extractImages();});
    $("imageSearchPlatform")?.addEventListener("change",()=>setDownloadStatus("Platform pencarian: "+$("imageSearchPlatform").selectedOptions[0].textContent));
    $("imageResolution").addEventListener("change",updateCustomVisibility);
    updateCustomVisibility();syncRatioGallery();updateAdvancedReadouts();
  }
  window.ARYANZZPhotoStudio = Object.freeze({ openRemoteImage });
  window.addEventListener("aryanzz:photo-studio:open", event => {
    const url = event.detail && event.detail.url;
    if (url) void openRemoteImage(url).catch(error => status(safeText(error.message), true));
  });
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
})();