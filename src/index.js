  // catalogue is not fanned out wholesale, and AIO-only entries are excluded.
  const searchSites=platform==="all"
    ?searchTargets.map(item=>"site:"+item.domains[0])
    :domains.map(domain=>"site:"+domain);
  async function boundedLookup(inputs,task,parallel=6){
    const out=new Array(inputs.length);let cursor=0;
    await Promise.all(Array.from({length:Math.min(parallel,inputs.length)},async()=>{
      while(cursor<inputs.length){const index=cursor++;try{out[index]=await task(inputs[index])}catch{out[index]=""}}
    }));
    return out;
  }
  try{
    const queryVariants=socialSearchQueryVariants(desiredMode==="image"?query+" photo":desiredMode==="audio"?query+" audio":query);
    const variants=(desiredMode==="audio"
      ? [query,query+" audio",query+" song",query+" soundtrack",query+" instrumental",...queryVariants]
      : desiredMode==="image"
        ? [query,query+" photo",query+" image",query+" picture",...queryVariants]
        : [query,query+" video",query+" clip",query+" shorts",query+" DJ remix",query+" official video",...queryVariants]).filter((value,index,array)=>array.indexOf(value)===index).slice(0,platform==="all"?3:12);
    // V1 title discovery worked well with the underlying track title.
    // Restore that narrower query as an additional *TikTok-only* lookup
    // ("DJ tabola bale" -> "tabola bale"), without expanding into other
    // platforms or inventing videos when public indexes are blocked.
    const strippedTikTokQuery=(canonicalPlatform==="tiktok"&&desiredMode==="video")
      ?query.replace(/^(?:dj|remix|video|lagu|musik)\s+/i,"").trim()
      :"";
    const searchTerms=platform==="all"?[query]
      :[query,...(strippedTikTokQuery.length>=3&&strippedTikTokQuery.toLowerCase()!==query.toLowerCase()?[strippedTikTokQuery]:[]),...variants]
        .filter((value,index,array)=>array.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index).slice(0,4);
    // Launch genuine TikTok public search-page reads immediately, in parallel
    // with the independent search engines. This is public HTML, NOT an
    // unauthenticated official TikTok Research API or fabricated video list.
    const nativeTikTokTerms=(canonicalPlatform==="tiktok"&&desiredMode==="video")
      ?[query,strippedTikTokQuery,query+" video",...variants].filter((term,index,array)=>
        term.length>=3&&array.findIndex(item=>item.toLowerCase()===term.toLowerCase())===index).slice(0,4)
      :[];
    const nativeTikTokPromise=nativeTikTokTerms.length
      ?Promise.all([
        Promise.all(nativeTikTokTerms.map(term=>searchTikTokPublicPage(term,desiredMode))),
        Promise.all([...new Set([query,strippedTikTokQuery].filter(term=>term.length>=3))]
          .map(term=>searchTikWmPublicFeed(term))).then(groups=>groups.flat())
      ])
      :null;
    const pages=await boundedLookup(searchTerms.flatMap(term=>searchSites.map(searchSite=>({term,searchSite}))),async ({term,searchSite})=>{
      const url=new URL("https://html.duckduckgo.com/html/");url.searchParams.set("q",(searchSite?searchSite+" ":"")+term);
      const response=await fetch(url.href,{headers:{accept:"text/html","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/86.2; +https://aryanzz-donwloader.aryanz.workers.dev)"},signal:AbortSignal.timeout(4600),cache:"no-store"});
      return response.ok?await response.text():"";
    });
    const candidates=[],seen=new Set(),candidateBuckets=new Map();
    for(const html of pages){
      const anchors=/<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
      for(const match of html.matchAll(anchors)){
        const attrs=match[1]||"";
        if(!/\bclass=["'][^"']*\bresult__a\b[^"']*["']/i.test(attrs))continue;
        const hrefMatch=attrs.match(/\bhref=["']([^"']+)["']/i);if(!hrefMatch)continue;
        let link;try{link=new URL(decodeSearchHtml(hrefMatch[1]),"https://html.duckduckgo.com")}catch{continue}
        if(link.hostname.endsWith("duckduckgo.com")){const target=link.searchParams.get("uddg");if(target){try{link=new URL(target)}catch{continue}}}
        if(link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
        if(canonicalPlatform==="instagram"&&!(desiredMode==="image"?/\/(?:p|share)\//i.test(link.pathname):/\/(?:p|reel|tv|share)\//i.test(link.pathname)))continue;
        if(canonicalPlatform==="tiktok"&&!(desiredMode==="image"?/\/photo\//i.test(link.pathname):/\/video\//i.test(link.pathname)))continue;
        if(canonicalPlatform==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
        const href=link.href.split("#")[0];if(seen.has(href))continue;seen.add(href);
        const title=decodeSearchHtml(match[2].replace(/<[^>]+>/g," "));if(!title)continue;
        const snippetMatch=html.slice(match.index,match.index+1800).match(/class=["']result__snippet["'][^>]*>([\s\S]*?)<\/[^>]+>/i);
        const candidate={title,url:href,snippet:decodeSearchHtml((snippetMatch?.[1]||"").replace(/<[^>]+>/g," "))};
        const key=platformIdForUrl(href)||"other";
        if(!candidateBuckets.has(key))candidateBuckets.set(key,[]);
        candidateBuckets.get(key).push(candidate);
      }
    }
    if(platform==="all"){
      for(let round=0;round<40&&candidates.length<500;round++){
        for(const list of candidateBuckets.values())if(list[round]&&candidates.length<500)candidates.push(list[round]);
      }
    }else{
      for(const list of candidateBuckets.values())candidates.push(...list.slice(0,100));
      candidates.splice(100);
    }
    const ddgCandidateCount=candidates.length;
    const discoveredProviderCount=new Set(candidates.map(item=>canonicalPlatformId(platformIdForUrl(item.url)||""))).size;
    const enoughFirstPass=(platform==="all"?(candidates.length>=6&&discoveredProviderCount>=2):candidates.length>=4);
    const bingQueries=enoughFirstPass?[]:platform==="all"
      ?searchTargets.filter(item=>!candidateBuckets.has(item.id)).slice(0,5).map(item=>({term:query,searchSite:"site:"+item.domains[0]}))
      :searchTerms.flatMap(term=>searchSites.map(searchSite=>({term,searchSite})));
    const bingPages=await boundedLookup(bingQueries,async ({term,searchSite})=>{
      const url=new URL("https://www.bing.com/search");url.searchParams.set("q",(searchSite?searchSite+" ":"")+term);url.searchParams.set("form","QBLH");
      const response=await fetch(url.href,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"},signal:AbortSignal.timeout(4600),cache:"no-store"});
      return response.ok?await response.text():"";
    });
    let bingCandidateCount=0;
    for(const page of bingPages){const parsed=parseBingSocialVideoResults(page,platform,query,seen,desiredMode);bingCandidateCount+=parsed.length;candidates.push(...parsed)}
    const enoughSecondPass=platform==="all"?(candidates.length>=6&&new Set(candidates.map(item=>canonicalPlatformId(platformIdForUrl(item.url)||""))).size>=2):candidates.length>=4;
    const googleQueries=enoughSecondPass?[]:platform==="all"
      ?searchTargets.filter(item=>!candidates.some(candidate=>canonicalPlatformId(platformIdForUrl(candidate.url))===item.id)).slice(0,3).map(item=>({term:query,searchSite:"site:"+item.domains[0]}))
      :variants.slice(0,2).map(term=>({term,searchSite:site}));
    const googlePages=await boundedLookup(googleQueries,async ({term,searchSite})=>{
      const url=new URL("https://www.google.com/search");url.searchParams.set("q",(searchSite?searchSite+" ":"")+term);url.searchParams.set("tbm",desiredMode==="image"?"isch":"vid");url.searchParams.set("num","30");url.searchParams.set("filter","0");
      const response=await fetch(url.href,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36","accept-language":"id-ID,id;q=0.9,en-US;q=0.8"},signal:AbortSignal.timeout(4600),cache:"no-store"});
      return response.ok?await response.text():"";
    });
    let googleCandidateCount=0;
    for(const page of googlePages){const parsed=parseGoogleSocialVideoResults(page,platform,query,seen,desiredMode);googleCandidateCount+=parsed.length;candidates.push(...parsed)}
    // Independent Bing RSS index when visual search engines return no strong
    // results. Extend to other dedicated social platforms rather than silently
    // reporting no content. Every result is scoped to the requested domain.
    let rssCandidateCount=0,rssRequested=false,rssPages=0,rssNonEmpty=0,rssQueryCount=0;
    const rssEligible=desiredMode==="video"||desiredMode==="audio";
    const selectedPlatformHasRelevantCandidate=platform==="all"
      ?candidates.length>=8&&new Set(candidates.map(item=>canonicalPlatformId(platformIdForUrl(item.url)||""))).size>=2
      :candidates.some(item=>
        canonicalPlatformId(platformIdForUrl(item.url)||"")===canonicalPlatform&&
        strictTitleIntentScore(query,item.title,item.snippet||"")>=0.6);
    if(rssEligible&&!selectedPlatformHasRelevantCandidate){
      rssRequested=true;
      const trimmed=query.replace(/^(?:dj|remix|official|video|lagu|musik)\s+/i,"").trim();
      const rssTerms=[...new Set([query,trimmed!==query&&trimmed.length>=3?trimmed:query+" video"])];
      const rssTargets=platform==="all"
        ?searchTargets.filter(item=>Array.isArray(item.domains)&&item.domains[0]&&
          !candidates.some(candidate=>canonicalPlatformId(platformIdForUrl(candidate.url)||"")===item.id)).slice(0,6)
        :searchTargets.filter(item=>Array.isArray(item.domains)&&item.domains[0]).slice(0,1);
      const rssInputs=platform==="all"
        ?rssTargets.map(item=>({site:"site:"+item.domains[0],term:query}))
        :rssTerms.map(term=>({site:"site:"+rssTargets[0]?.domains[0],term})).filter(item=>item.site!=="site:undefined");
      rssQueryCount=rssInputs.length;
      const rssResults=await boundedLookup(rssInputs,async ({site,term})=>{
        const url=new URL("https://www.bing.com/search");
        url.searchParams.set("q",site+" "+term);
        url.searchParams.set("format","rss");
        const response=await fetch(url.href,{headers:{accept:"application/rss+xml,application/xml,text/xml","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/2.0; media title indexing)"},signal:AbortSignal.timeout(5500),cache:"no-store"});
        return response.ok?await response.text():"";
      },4);
      rssPages=rssResults.length;
      rssNonEmpty=rssResults.filter(Boolean).length;
      for(const xml of rssResults){
        const indexed=parseBingRssSocialResults(xml,platform,query,seen,desiredMode);
        rssCandidateCount+=indexed.length;candidates.push(...indexed);
      }
    }
    let tiktokPageDiagnostics={status:null,bytes:0,count:0,queries:[]};
    if((platform==="tiktok"||platform==="tiktoklite")||(platform==="all"&&!candidates.some(item=>platformIdForUrl(item.url)==="tiktok"))){
      const shouldUseKeywordIndex=desiredMode==="video"&&(platform==="tiktok"||platform==="tiktoklite")&&
        !candidates.some(item=>canonicalPlatformId(platformIdForUrl(item.url)||"")==="tiktok"&&strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7);
      const tiktokDirectTerms=platform==="all"?[query]
        :[query,...(strippedTikTokQuery.length>=3&&strippedTikTokQuery.toLowerCase()!==query.toLowerCase()?[strippedTikTokQuery]:[]),...variants]
          .filter((value,index,array)=>array.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index).slice(0,3);
      const [directPages,keywordResults]=nativeTikTokPromise
        ?await nativeTikTokPromise
        :await Promise.all([
          Promise.all(tiktokDirectTerms.map(term=>searchTikTokPublicPage(term,desiredMode))),
          shouldUseKeywordIndex?searchTikWmPublicFeed(query):Promise.resolve([])
        ]);
      for(const item of keywordResults){if(!seen.has(item.url)){seen.add(item.url);candidates.push(item)}}
      tiktokPageDiagnostics.keywordIndexAttempted=shouldUseKeywordIndex;
      tiktokPageDiagnostics.keywordIndexCount=keywordResults.length;
      for(let index=0;index<directPages.length;index++){
        const direct=directPages[index];
        tiktokPageDiagnostics.queries.push({query:(nativeTikTokPromise?nativeTikTokTerms:tiktokDirectTerms)[index],status:direct.status,bytes:direct.bytes,count:direct.items.length});
        if(index===0)tiktokPageDiagnostics={...tiktokPageDiagnostics,status:direct.status,bytes:direct.bytes,count:direct.items.length,pageTitle:direct.pageTitle,scriptIds:direct.scriptIds,videoLinks:direct.videoLinks,hasUniversalData:direct.hasUniversalData,hasSigiState:direct.hasSigiState};
        for(const item of direct.items){if(!seen.has(item.url)){seen.add(item.url);candidates.push(item)}}
      }
    }
    const hasRelevantYoutubeCandidate=candidates.some(item=>platformIdForUrl(item.url)==="youtube"&&strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7);
    const hasRelevantSelectedCandidate=platform==="all"||platform==="youtube"
      ?hasRelevantYoutubeCandidate
      :candidates.some(item=>{
        const itemPlatform=platformIdForUrl(item.url);
        return !!itemPlatform&&canonicalPlatformId(itemPlatform)===canonicalPlatform&&platformSupportsSearchMode(itemPlatform,desiredMode)&&strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7;
      });
    const shouldRunYoutubeFallback=(platform==="all"||platform==="youtube")&&desiredMode!=="image"&&!hasRelevantSelectedCandidate;
    let youtubeFallbackAttempted=false,youtubeFallbackCandidateCount=0,youtubeFallbackCandidates=[];
    if(shouldRunYoutubeFallback){
      youtubeFallbackAttempted=true;
      // If the selected social provider has no relevant public title result,
      // search YouTube as an explicitly labelled alternative rather than
      // returning unrelated content or pretending it came from that provider.
      const youtubeTerms=(desiredMode==="audio"
        ?[query,query+" official audio",query+" song",query+" lagu",query+" DJ remix",...variants]
        :[query,query+" official video",query+" video",query+" lagu",query+" song",query+" DJ remix",...variants])
        .map(value=>String(value||"").replace(/\s+/g," ").trim())
        .filter((value,index,array)=>value.length>=2&&array.indexOf(value)===index).slice(0,platform==="all"?4:6);
      const [hybridPages,directYoutube]=await Promise.all([
        Promise.all(youtubeTerms.slice(0,2).map(term=>hybridYouTubeSearch(term))),
        freeYouTubeSearchItems(query,youtubeTerms.slice(0,platform==="all"?3:4),platform==="all"?7600:8500)
      ]);
      const rawFallback=[];
      for(const page of hybridPages)for(const item of page?.results||[]){
        if(item?.url&&!seen.has(item.url)){seen.add(item.url);rawFallback.push({...item,platform:"youtube",snippet:item.channel||"YouTube video",searchProvider:item.provider||"YouTube public search"});}
      }
      for(const item of directYoutube){
        if(item?.url&&!seen.has(item.url)){seen.add(item.url);rawFallback.push({...item,platform:"youtube",snippet:item.channel||"YouTube video",searchProvider:item.searchProvider||"YouTube public search"});}
      }
      youtubeFallbackCandidates=rawFallback.filter(item=>strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7);
      youtubeFallbackCandidateCount=youtubeFallbackCandidates.length;
    }
    const platformScopedCandidates=platform==="all"
      ?candidates.filter(item=>platformSupportsSearchMode(platformIdForUrl(item.url),desiredMode))
      :candidates.filter(item=>{
        const itemPlatform=platformIdForUrl(item.url);
        return !!itemPlatform&&canonicalPlatformId(itemPlatform)===canonicalPlatform&&platformSupportsSearchMode(itemPlatform,desiredMode);
      });
    const relevantCandidates=platformScopedCandidates.filter(item=>{
      const score=strictTitleIntentScore(query,item.title,item.snippet||"");
      return score>=0.7;
    });
    const orderedCandidates=platform==="all"?(()=>{const buckets=new Map();for(const item of relevantCandidates){const key=canonicalPlatformId(platformIdForUrl(item.url)||"other");if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item)}const out=[];for(let round=0;round<12;round++)for(const list of buckets.values())if(list[round])out.push(list[round]);return out})():relevantCandidates;
    // Keep title discovery bounded: do not fan out one extraction request per candidate.
    // Every result remains explicitly unverified here; the selected URL is checked by the existing download flow.
    const verificationLimit=0;
    const verificationCandidates=orderedCandidates.slice(0,verificationLimit);
    const checked=await Promise.all(verificationCandidates.map(item=>verifySocialSearchResult(item,request.url,desiredMode)));
    const verifiedResults=checked.filter(item=>item?.verified===true&&item?.downloadable===true&&item.mediaMode===desiredMode);
    // Cross-provider results are appended only as explicit YouTube fallbacks
    // after the selected provider has no relevant title result.
    const verifiedUrls=new Set(verifiedResults.map(item=>item.url));
    const resultLimit=desiredMode==="audio"?50:100;
    const searchOnlyCandidates=orderedCandidates
      .filter(item=>item?.url&&!verifiedUrls.has(item.url))
      .slice(0,resultLimit)
      .map(item=>({...item,platform:platformIdForUrl(item.url)||item.platform||"unknown",mediaMode:desiredMode,verified:false,downloadable:false,searchOnly:true,channel:item.channel||item.searchProvider||"Hasil publik"}));
    const fallbackSearchOnly=youtubeFallbackCandidates
      .filter(item=>item?.url&&!verifiedUrls.has(item.url))
      .map(item=>({...item,platform:"youtube",mediaMode:desiredMode,verified:false,downloadable:false,searchOnly:true,channel:item.channel||item.searchProvider||"YouTube"}));
    const resultSeen=new Set(),results=[];
    for(const item of [...verifiedResults,...searchOnlyCandidates,...fallbackSearchOnly]){
      if(!item?.url||resultSeen.has(item.url))continue;
      resultSeen.add(item.url);results.push(item);
      if(results.length>=resultLimit)break;
    }
    const fallbackUsed=platform==="all"&&(fallbackSearchOnly.length>0||verifiedResults.some(item=>item.platform==="youtube")||(youtubeFallbackAttempted&&youtubeFallbackCandidateCount>0));
    const resultsWithThumbnails=results; // Kandidat tanpa gambar tidak menunggu pengambilan thumbnail eksternal.
    const searchOnlyCount=resultsWithThumbnails.filter(item=>item.searchOnly===true).length;
    const verifiedCount=resultsWithThumbnails.filter(item=>item.verified===true&&item.downloadable===true).length;
    const verificationFailedCount=Math.max(0,checked.length-verifiedResults.length);
    const unsupportedCandidateCount=Math.max(0,candidates.length-platformScopedCandidates.length);
    return json({ok:true,platform,query,mediaType:desiredMode,results:resultsWithThumbnails,candidateCount:candidates.length+youtubeFallbackCandidateCount,ddgCandidateCount,bingCandidateCount,relevantCount:relevantCandidates.length,thumbnailCount:resultsWithThumbnails.filter(item=>item.thumbnail).length,verifiedCount,searchOnlyCount,unavailableCount:Math.max(0,relevantCandidates.length+youtubeFallbackCandidateCount-resultsWithThumbnails.length),unsupportedCandidateCount,verificationFailedCount,fallbackUsed,youtubeFallbackAttempted,youtubeFallbackCandidateCount,platformSearchTargetCount:searchTargets.length,searchEngineQueryCount:searchTerms.length*searchSites.length+bingQueries.length+googleQueries.length,candidateSamples:candidates.slice(0,5).map(item=>({title:item.title,url:item.url,score:publicSearchRelevance(query,item.title+" "+item.snippet)})),providerDiagnostics:{rssRequested,rssQueryCount,rssPages,rssNonEmpty,rssCandidateCount,ddgPages:pages.length,ddgNonEmpty:pages.filter(Boolean).length,bingPages:bingPages.length,bingNonEmpty:bingPages.filter(Boolean).length,googlePages:googlePages.length,googleNonEmpty:googlePages.filter(Boolean).length,googleCandidateCount,ddgResultLinkCount:pages.reduce((sum,page)=>sum+[...page.matchAll(/class=["'][^"']*\bresult__a\b/gi)].length,0),bingCandidateCount,tiktokPublicPage:tiktokPageDiagnostics,youtubeFallbackAttempted,youtubeFallbackCandidateCount,platformSearchTargetCount:searchTargets.length,searchEngineQueryCount:searchTerms.length*searchSites.length+bingQueries.length+googleQueries.length},searchVariants:variants,verification:"download-verified-on-search-or-selection",verificationLimit,searchScope:fallbackUsed?"selected-platform-with-youtube-fallback":platform==="all"?"per-platform-public-search":"selected-provider-platform",returnedPublicResults:resultsWithThumbnails.length,verifiedChecks:checked.length});  }catch(error){return json({error:"Pencarian publik gagal dijangkau. Coba lagi nanti. "+String(error?.message||error).slice(0,100)},502)}
}

function imageSafeFilename(title,index,ext){
  const base=String(title||"aryanzz-image").replace(/[\/:*?"<>|\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,72)||"aryanzz-image";
  return base+"-"+String(index+1)+"."+ext;
}
function imageProxyLinks(imageUrl,sourceUrl,requestUrl,title,index){
  const imageParsed=new URL(imageUrl);
  const ext=(imageParsed.pathname.match(/\.(jpe?g|png|webp|gif|avif|bmp)$/i)||[])[1]||String(imageParsed.searchParams.get("format")||"jpg").replace(/[^a-z]/gi,"").slice(0,5)||"jpg";
  const filename=imageSafeFilename(title,index,ext.toLowerCase());
  const make=(preview)=>{
    const u=new URL("/api/image/file",requestUrl);
    u.searchParams.set("url",imageUrl);
    if(sourceUrl)u.searchParams.set("source",sourceUrl);
    u.searchParams.set("filename",filename);
    if(preview)u.searchParams.set("preview","1");
    return u.href;
  };
  return {url:imageUrl,previewUrl:make(true),downloadUrl:make(false),filename};
}
function imageTagAttributes(tag){
  const attrs={};
  for(const match of String(tag||"").matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)){