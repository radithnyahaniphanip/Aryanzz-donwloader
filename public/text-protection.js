/* ARYANZZ V1 — selective text protection.
   Protect decorative UI copy; preserve normal native input and textbox editing. */
(()=>{"use strict";
 const allowedSelector="#platformSearch,#url,#titleSearch,#aryOutputName,#aiStudio,input,textarea,[contenteditable]:not([contenteditable='false']),[role='textbox'],.ary-copy-allowed,[data-copy-allowed='true']";
 const withinAllowed=node=>(node?.nodeType===1?node:node?.parentElement)?.closest?.(allowedSelector);
 const isAllowed=e=>{
  if(e?.target?.closest?.(allowedSelector))return true;
  // When text has been selected, browsers may dispatch Copy/keyboard events
  // from document/body rather than the selected chat bubble.
  if(!["copy","cut","keydown","contextmenu"].includes(String(e?.type||"")))return false;
  const selection=window.getSelection?.();
  return !!(selection&&!selection.isCollapsed&&
   (withinAllowed(selection.anchorNode)||withinAllowed(selection.focusNode)));
 };
 const stop=e=>{if(isAllowed(e))return;e.preventDefault();e.stopPropagation();};
 document.addEventListener("contextmenu",stop,true);
 document.addEventListener("copy",stop,true);
 document.addEventListener("cut",stop,true);
 document.addEventListener("selectstart",stop,true);
 document.addEventListener("dragstart",stop,true);
 document.addEventListener("keydown",e=>{
   if(isAllowed(e))return;
   if((e.ctrlKey||e.metaKey)&&["c","x","a"].includes(String(e.key||"").toLowerCase()))stop(e);
 },true);
 document.addEventListener("selectionchange",()=>{
   try{
     const field=document.activeElement;
     if(field?.matches?.(allowedSelector)||field?.closest?.(allowedSelector))return;
     const selection=window.getSelection();
     if(withinAllowed(selection?.anchorNode)||withinAllowed(selection?.focusNode))return;
     if(selection&&!selection.isCollapsed)selection.removeAllRanges();
     if(field&&/^(INPUT|TEXTAREA)$/.test(field.tagName)&&typeof field.selectionStart==="number"&&field.selectionStart!==field.selectionEnd){
       const caret=field.selectionEnd;field.setSelectionRange(caret,caret);
     }
   }catch{}
 },true);
})();