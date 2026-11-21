// ARYANZZ public Apify Store discovery (read-only; no actor execution).
// See https://docs.apify.com/api/v2/store-get, including 2026 single-page search.
const CACHE=new Map(), BUCKETS=new Map();
const JSON_HEADERS={"content-type":"application/json; charset=utf-8",
  "cache-control":"public, max-age=45, stale-while-revalidate=90",
  "x-content-type-options":"nosniff"};
const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:status>=400?{...JSON_HEADERS,"cache-control":"no-store"}:JSON_HEADERS});
const clean=(value,max=180)=>String(value??"").replace(/[\u0000-\u001f]+/g," ").trim().slice(0,max);
function publicActor(item){
  const username=clean(item?.username,80),name=clean(item?.name,80);
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(username)||!/^[A-Za-z0-9_-]{1,80}$/.test(name))return null;
  const stats=item.stats||{};
  const count=key=>Number.isFinite(Number(stats[key]))?Math.max(0,Number(stats[key])):null;
  const url="https://apify.com/"+username+"/"+name;
  return {id:clean(item.id,100),name,title:clean(item.title||name,120),
    author:username,description:clean(item.readmeSummary||item.description,360),
    url,category:Array.isArray(item.categories)?item.categories.slice(0,6).map(c=>clean(c,38)):[],
    verified:item.isVerified===true,
    rating:count("actorReviewRating"),users:count("totalUsers"),
    runs:count("totalRuns"),
    pricing:clean(item.currentPricingInfo?.pricingModel||"Periksa harga di Apify",45)};
}
export async function handleApifyStore(request){
  if(request.method!=="GET")return respond({ok:false,error:"Gunakan metode GET untuk katalog."},405);
  const url=new URL(request.url);
  if(url.pathname!=="/api/apify/store")return respond({ok:false,error:"Endpoint tidak ditemukan."},404);
  const search=clean(url.searchParams.get("search"),80);
  const category=clean(url.searchParams.get("category"),50);
  const pricing=clean(url.searchParams.get("pricingModel"),45).toUpperCase();
  if(category&&!/^[A-Za-z0-9_,-]{1,50}$/.test(category))
    return respond({ok:false,error:"Kategori tidak valid."},400);
  if(pricing&&!["FREE","PRICE_PER_DATASET_ITEM","PAY_PER_EVENT"].includes(pricing))
    return respond({ok:false,error:"Filter harga tidak valid."},400);
  const limit=Math.max(1,Math.min(36,Number(url.searchParams.get("limit"))||18));
  // Apify public search changed on 2026-11-15: offset is ignored for search.
  const offset=search?0:Math.max(0,Math.min(100000,Number(url.searchParams.get("offset"))||0));
  const ip=clean(request.headers.get("cf-connecting-ip")||"anonymous",64);
  const bucket=BUCKETS.get(ip)||{start:Date.now(),count:0};
  if(Date.now()-bucket.start>60000){bucket.start=Date.now();bucket.count=0;}
  bucket.count++;
  BUCKETS.set(ip,bucket);
  if(BUCKETS.size>2000)BUCKETS.clear();
  if(bucket.count>36)return respond({ok:false,error:"Terlalu banyak pencarian Apify. Coba lagi setelah satu menit."},429);
  const key=JSON.stringify([search,category,pricing,limit,offset]);
  const cached=CACHE.get(key);
  if(cached?.expires>Date.now())return respond({...cached.value,cached:true});
  const upstream=new URL("https://api.apify.com/v2/store");
  upstream.searchParams.set("limit",String(limit));
  upstream.searchParams.set("responseFormat","full");
  if(search)upstream.searchParams.set("search",search);
  else upstream.searchParams.set("offset",String(offset));
  if(category)upstream.searchParams.set("category",category);
  if(pricing)upstream.searchParams.set("pricingModel",pricing);
  try{
    const response=await fetch(upstream.href,{headers:{accept:"application/json"},
      redirect:"follow",signal:AbortSignal.timeout(14500)});
    if(!response.ok)return respond({ok:false,error:"Katalog Apify belum dapat diakses dari Cloudflare (HTTP "+response.status+").",
      code:"APIFY_UPSTREAM_HTTP",upstreamStatus:response.status,
      source:"Apify Store API",retryable:response.status>=500||response.status===429},response.status===429?429:502);
    const raw=await response.json();
    const data=raw?.data;
    if(!data||!Array.isArray(data.items))return respond({ok:false,error:"Struktur data katalog Apify berubah."},502);
    const items=data.items.map(publicActor).filter(Boolean);
    const value={ok:true,source:"Apify Store API",items,
      total:Number.isFinite(Number(data.total))?Number(data.total):null,
      count:items.length,offset,limit,
      searchMode:!!search,searchIsOnePage:!!search,
      note:search?"Apify hanya memberi satu halaman hasil relevan untuk pencarian kata kunci sejak 15 November 2026.":"Katalog publik dapat dijelajahi halaman demi halaman.",
      actorExecutionAvailable:false};
    if(CACHE.size>180)CACHE.clear();
    CACHE.set(key,{expires:Date.now()+60000,value});
    return respond(value);
  }catch(error){
    const timeout=error?.name==="TimeoutError"||error?.name==="AbortError";
    return respond({ok:false,
      error:timeout?"Koneksi Cloudflare ke Apify melewati batas waktu. Coba jalur langsung dari browser.":"Cloudflare gagal terhubung ke Apify. Coba jalur langsung dari browser.",
      code:timeout?"APIFY_UPSTREAM_TIMEOUT":"APIFY_CATALOG_UNAVAILABLE",retryable:true},502);
  }
}
