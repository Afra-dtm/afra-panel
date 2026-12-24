// AFRA Panel · AX ödeme bilgisi okuyucu (Net Maliyet Raporu). "AX Ödeme Bilgisi" görevi AX sayfasında çalıştırır.
// Yalnız ekrandaki raporu OKUR; AX'te hiçbir düğmeye basmaz. Kart sahibi, kart no (Bin / Son 4), telefon sütunlarına bakmaz.
// Anahtar bu dosyada YOKTUR; gonder(anahtar, …) çağrısına görev verir.
window.AXO=(()=>{
  const N=s=>{const t=String(s||"").replace(/[^0-9,.-]/g,"");return t.includes(",")?+t.replace(/\./g,"").replace(",","."):/\.\d{3}(\.|$)/.test(t)?+t.replace(/\./g,""):+t};
  const iso=s=>{const m=/(\d{1,2})\.(\d{2})\.(\d{4})/.exec(s||"");return m?`${m[3]}-${m[2]}-${m[1].padStart(2,"0")}`:null};
  const r2=n=>Math.round(n*100)/100,sum=(R,k)=>r2(R.reduce((a,r)=>a+(r[k]||0),0));
  const TAR=/^\d{1,2}\.\d{2}\.\d{4}$/;
  const doc=()=>{const w=[...document.querySelectorAll("iframe")].find(i=>/pdfjs/.test(i.src));return w&&w.contentWindow.PDFViewerApplication&&w.contentWindow.PDFViewerApplication.pdfDocument||null};
  const page=async(d,p,maxX)=>(await(await d.getPage(p)).getTextContent()).items.filter(i=>i.str.trim()&&i.transform[4]<maxX).map(i=>({x:i.transform[4],y:i.transform[5],s:i.str.trim()}));
  const col=(r,a,b)=>r.filter(i=>i.x>=a&&i.x<b).sort((p,q)=>q.y-p.y||p.x-q.x).map(i=>i.s).join(" ");
  // satır başlangıçları → satır blokları
  const blok=(I,st,h)=>st.sort((a,b)=>b.y-a.y).map((s,n,A)=>{const lo=Math.max(n+1<A.length?A[n+1].y+2:-1,s.y-h);return I.filter(i=>i.y<=s.y+2&&i.y>lo)});

  // 1) Öderolu işlemler raporu (mi=Output:ETGOderoReport). Kart bilgileri x≥1130'da: hiç alınmaz.
  async function odero(){const d=doc();if(!d)return{hata:"rapor açılmadı"};const R=[];let ta=0,tk=0,nT=0;
    for(let p=1;p<=d.numPages;p++){const I=await page(d,p,1130);
      const st=I.filter(i=>/^\d{6,}$/.test(i.s)&&i.x>757&&i.x<812); // Ödeme Hareket No her satırda var; "satış karşılığı olmayan" bölümünde Sipariş No boş
      blok(I,st,17).forEach(r=>{const g=(a,b)=>col(r,a,b);R.push({o:g(540,606).split(" ")[0]||(/^1126-M?\d+/.exec(g(390,540))||[""])[0],d:iso(g(28,70).replace(/ /g,"")),v:parseInt(g(70,100))||null,m:g(606,663).split(" ")[0],a:N(g(800,873).split(" ")[0]),k:N(g(1036,1096).split(" ")[0]),tk:parseInt(g(1097,1129))||1})});
      I.filter(i=>i.s==="TOPLAM:").forEach(t=>{const y=I.filter(i=>Math.abs(i.y-t.y)<3);const v=y.filter(i=>i.x>t.x+30).sort((a,b)=>a.x-b.x)[0];if(!v)return;if(t.x<900)ta+=N(v.s);else tk+=N(v.s);nT++})}
    return{satir:R,toplam:{adet:R.length,tutar:sum(R,"a"),komisyon:sum(R,"k")},rapor:{tutar:r2(ta),komisyon:r2(tk),toplamSatiri:nT},tamam:R.length>0&&Math.abs(ta-sum(R,"a"))<.06&&Math.abs(tk-sum(R,"k"))<1&&R.every(r=>r.o&&r.d&&r.a)}}

  // 2) Kasa Föyü → "Kasa föyü satış toplamına göre ayrıntı" (Ödeme Planı Raporu): K. Senet vadeleri
  async function senet(){const d=doc();if(!d)return{hata:"rapor açılmadı"};let H=null;const R=[],T={};
    for(let p=1;p<=d.numPages;p++){const I=await page(d,p,1e9);
      if(!H){const k=I.find(i=>i.s.startsWith("Mağaza No"));if(!k)return{hata:"başlık bulunamadı"};
        H=I.filter(i=>Math.abs(i.y-k.y)<14).reduce((a,i)=>{const q=a.find(z=>Math.abs(z.x-i.x)<4);if(q)q.s+=" "+i.s;else a.push({x:i.x,s:i.s});return a},[]).sort((a,b)=>a.x-b.x);H.y=k.y}
      const at=n=>{const i=H.findIndex(h=>h.s===n);return[H[i].x-6,i+1<H.length?H[i+1].x-6:1e9]};
      const cut=I.filter(i=>/^(Ödeme tiplerine göre|Toplam)/.test(i.s)).reduce((m,i)=>Math.max(m,i.y),-1);
      const st=I.filter(i=>/^\d{8}/.test(i.s)&&Math.abs(i.x-H[0].x)<12&&(p>1||i.y<H.y)&&i.y>cut);
      blok(I.filter(i=>i.y>cut),st,200).forEach(r=>{const g=n=>col(r,...at(n)),t=g("Ödeme Tipi"),a=N(g("Ödenecek Tutar"));T[t]=r2((T[t]||0)+a);
        if(/SENET/i.test(t))R.push({o:g("Sipariş No").split(" ")[0],d:iso(g("İşlem Tarihi")),c:g("Müşteri Adı"),m:"K. Senet",a,due:iso(g("Vade Tarihi"))})})}
    return{satir:R,toplam:{adet:R.length,tutar:sum(R,"a")},tipler:T}}

  // 3) Kasa Föyü → "Tahsil edilen belge ayrıntı" (Detaylı Tahsilat Raporu): açık hesabın (VAD) sonradan tahsili
  async function tahsil(){const d=doc();if(!d)return{hata:"rapor açılmadı"};const V=[];
    for(let p=1;p<=d.numPages;p++){const I=await page(d,p,1e9),D=I.filter(i=>TAR.test(i.s));if(!D.length)continue;const mx=Math.min(...D.map(i=>i.x));
      blok(I,D.filter(i=>i.x-mx<5),48).forEach(r=>{const g=(a,b)=>col(r,a,b),t=g(850,915),bk=g(1428,1540).toLocaleUpperCase("tr");
        V.push({b:g(480,560),d:iso(g(0,60)),ref:g(70,140).replace(/\D/g,"").slice(-13),c:g(375,480),m:/Nakit/.test(t)?"Nakit":/dero/.test(t)?"Ödero":/havale|EFT/i.test(t)?"Havale / EFT":/kart/i.test(t)?"Kart":t,a:N(g(990,1060)),
          card:/kart/i.test(t)?(/GARANT/.test(bk)?"Bonus":/YAPI/.test(bk)?"World":/ZİRAAT|ZIRAAT/.test(bk)?"Ziraat":/AKBANK/.test(bk)?"Axess":/FİNANS|FINANS/.test(bk)?"CardFinans":/HALK/.test(bk)?"Paraf":/İŞ/.test(bk)?"Maximum":null):null,
          tk:parseInt(g(1550,1600))||null,ip:!/^Hay/.test(g(1066,1110))})})}
    const vad=V.filter(v=>/^VAD/.test(v.b)&&!v.ip);
    return{satir:vad.map(({b,ip,...x})=>x),toplam:{adet:vad.length,tutar:sum(vad,"a")},hepsi:{adet:V.length,tutar:sum(V,"a")}}}

  // 4) Kredi kartı / tüketici kredisi gün sonu işlemleri (mi=ETGKKSDayEnd): seçili işlem tipinin ayrıntı tablosu.
  // enAz: bu sipariş numarasından eskiye inince durur (0 = sonuna kadar)
  const SABLON={"01":"World","02":"World","03":"Bonus","04":"Bonus","06":"Maximum","08":"Axess","10":"CardFinans","15":"Ziraat","16":"Paraf"};
  async function kks(enAz=0){const M=new Map();let bos=0,son=0,dur=false;const t0=Date.now();
    const G=()=>[...document.querySelectorAll("[role=grid]")].find(e=>e.offsetParent&&/DetailsTable/.test(e.id));
    const kay=async(g,dy,ms)=>{const sc=[...g.querySelectorAll(".fixedDataTableLayout_rowsContainer")].find(e=>e.offsetParent);sc.dispatchEvent(new WheelEvent("wheel",{deltaY:dy,bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,ms))};
    {const g=G();if(!g)return{hata:"ayrıntı tablosu yok"};for(let i=0;i<10;i++)await kay(g,-1500,150);await new Promise(r=>setTimeout(r,800))} // önce en başa dön
    while(bos<8&&!dur&&Date.now()-t0<40000){const g=G();if(!g)return{hata:"ayrıntı tablosu yok"};
      [...g.querySelectorAll("[role=row]")].forEach(r=>{const v=[...r.querySelectorAll("input")].map(i=>i.value);if(v.length<7)return;
        const o=v[2].replace("1126-","");M.set(+r.getAttribute("aria-rowindex"),{o:v[2],s:v[3].slice(-2),card:SABLON[v[3].slice(-2)]||null,a:N(v[4]),tk:parseInt(v[5])||1});if(enAz&&+o&&+o<enAz)dur=true});
      if(M.size===son)bos++;else bos=0;son=M.size;
      await kay(g,110,300)}
    const K=[...M.keys()].sort((a,b)=>a-b),R=K.map(i=>M.get(i));
    return{satir:R.filter(r=>r.card&&r.o).map(({s,...x})=>x),siparissiz:R.filter(r=>!r.o).length,taninmayanSablon:[...new Set(R.filter(r=>!r.card).map(r=>r.s))],toplam:{adet:R.length,tutar:sum(R,"a")},eksiksiz:K.length>0&&K[0]<=2&&K[K.length-1]-K[0]+1===K.length,enBuyukSira:K[K.length-1]||0,sureDoldu:Date.now()-t0>=40000}}

  async function gonder(anahtar,kaynak,satir,meta={}){
    const r=await fetch("https://drgnnlewwnwshwvpoljy.supabase.co/rest/v1/rpc/ax_odeme_yaz",{method:"POST",headers:{"Content-Type":"application/json",apikey:"sb_publishable_YpFFWDyHNFm2UF_L-Bdfyg_owoDrKbG"},body:JSON.stringify({p_key:anahtar,p_kaynak:kaynak,p_rows:satir,p_meta:meta})});
    return r.status+" "+(await r.text()).slice(0,300)}
  const ozet=x=>x.hata?x:{toplam:x.toplam,rapor:x.rapor,tamam:x.tamam,tipler:x.tipler,hepsi:x.hepsi,eksiksiz:x.eksiksiz,taninmayanSablon:x.taninmayanSablon,siparissiz:x.siparissiz,sureDoldu:x.sureDoldu};
  return{odero,senet,tahsil,kks,gonder,ozet};
})();
