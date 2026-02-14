
  if ("serviceWorker" in navigator) window.addEventListener("load", ()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));

  // ---- Local keys ----
  const ARCHIVE_KEY="yasam_alani_archive_v1";
  const EXEC_URL_KEY="yasam_alani_exec_url_v1";
  const DEVICE_KEY="yasam_alani_device_id_v1";
  const ADMIN_SESSION_KEY="yasam_alani_admin_session_v1"; // {expires:number}

  const APP_VERSION="v4.4-proxy-central-config";
  const DEFAULT_EXEC_URL="https://script.google.com/macros/s/AKfycbx6csAE__0RmmvvcUFKk7CnfmSmDM5e36XI96xPqKzf4S5jLxM_V4CYWkU8uYIUhpbugQ/exec";

  // Default dogs (fallback if config can't be fetched yet)
  const defaultDogs=[{name:"Duba",img:""},{name:"Hacer",img:""},{name:"Arap",img:""},{name:"Benekli",img:""},{name:"Zeytin",img:""},{name:"Kömür",img:""},{name:"Tipitip",img:""},{name:"Nuri Alço",img:""},{name:"Avarel",img:""},{name:"Beyaz",img:""},{name:"Kofi",img:""},{name:"Gece",img:""},{name:"Nulten",img:""},{name:"Blondie",img:""},{name:"Tarçın",img:""},{name:"Beşamel",img:""},{name:"Karamel",img:""},{name:"Bal",img:""},{name:"Romeo",img:""},{name:"Fırlama",img:""},{name:"Mantar",img:""},{name:"Zeyna",img:""},{name:"Sefa",img:""},{name:"Kurt",img:""},{name:"Doberman",img:""}];

  // In-memory config
  let CONFIG = { version: 0, dogs: defaultDogs };

  const statusEl=document.getElementById('status');
  const countBadge=document.getElementById('countBadge');
  const syncBadge=document.getElementById('syncBadge');

  function setStatus(msg){ statusEl.textContent = msg; }
  function setSyncBadge(){
    syncBadge.textContent = "Config: v" + (CONFIG.version||0);
  }

  // ---- Exec URL helpers ----
  function getExecUrl(){ return ""; }
  function setExecUrl(url){ localStorage.setItem(EXEC_URL_KEY, url.trim()); }

  function showSetupIfNeeded(){ return false; }

  function openSetup(){
    document.getElementById('setupModal').style.display="flex";
    document.getElementById('setupExecUrl').value = getExecUrl();
    document.getElementById('setupHelp').textContent = "Örn: Dağıt → Yeni Dağıtım → Web Uygulaması → verilen URL.";
  }
  function closeSetup(){ document.getElementById('setupModal').style.display="none"; }
  async function saveExecUrl(){
    const url=(document.getElementById('setupExecUrl').value||"").trim();
    if(!url || !/\/exec\b/.test(url)){
      document.getElementById('setupHelp').textContent="Hata: URL '/exec' ile bitmeli (Web App URL).";
      return;
    }
    setExecUrl(url);
    closeSetup();
    setStatus("Kurulum kaydedildi. Config çekiliyor…");
    await pullConfig();
  }

  // ---- Device ID ----
  function getDeviceId(){
    let v=localStorage.getItem(DEVICE_KEY);
    if(!v){
      try{ v=(crypto && crypto.randomUUID)?crypto.randomUUID():String(Date.now())+"_"+Math.random().toString(16).slice(2); }
      catch(e){ v=String(Date.now())+"_"+Math.random().toString(16).slice(2); }
      localStorage.setItem(DEVICE_KEY,v);
    }
    return v;
  }

  const API_ENDPOINT="/.netlify/functions/api";

  // ---- Apps Script call (via Netlify Function proxy; avoids browser CORS) ----
  async function callApi(action, bodyObj){
    // Call same-origin Netlify Function (no CORS issues)
    const resp = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ action, payload: bodyObj ?? {} })
    });
    const data = await resp.json().catch(()=>({ok:false,error:"JSON parse failed"}));
    if(!data || data.ok !== true){
      throw new Error((data && data.error) ? data.error : "API error");
    }
    return data;
  }

  // ---- Config sync ----
  async function pullConfig(){
    if(showSetupIfNeeded()) return;
    try{
      const data = await callApi("get_config", { device_id:getDeviceId(), app_version:APP_VERSION });
      if(data && data.config){
        CONFIG = data.config;
        if(!Array.isArray(CONFIG.dogs) || CONFIG.dogs.length===0) CONFIG.dogs = defaultDogs;
        setSyncBadge();
        renderAll();
        if(isAdminSessionValid()){
          renderAdminList();
          document.getElementById('adminInfo').textContent = "Merkez Config alındı. v"+(CONFIG.version||0);
        }
        setStatus("Config güncellendi.");
      }
    }catch(e){
      setStatus("Config çekilemedi (offline olabilir). Varsayılan listeyle devam.");
      CONFIG = { version: 0, dogs: CONFIG.dogs && CONFIG.dogs.length ? CONFIG.dogs : defaultDogs };
      setSyncBadge();
      renderAll();
    }
  }

  // ---- Admin auth ----
  function openPinModal(){
    document.getElementById('pinModal').style.display="flex";
    document.getElementById('pinInput').value="";
    document.getElementById('pinHelp').textContent="";
  }
  function closePinModal(){ document.getElementById('pinModal').style.display="none"; }

  function setAdminSession(minutes){
    const exp = Date.now() + minutes*60*1000;
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({expires: exp}));
  }
  function clearAdminSession(){ localStorage.removeItem(ADMIN_SESSION_KEY); }
  function isAdminSessionValid(){
    try{
      const raw=localStorage.getItem(ADMIN_SESSION_KEY);
      if(!raw) return false;
      const o=JSON.parse(raw);
      return o && o.expires && Date.now() < o.expires;
    }catch(e){ return false; }
  }

  async function adminLogin(){
    if(showSetupIfNeeded()) return;
    const pin=(document.getElementById('pinInput').value||"").trim();
    if(pin.length<4){
      document.getElementById('pinHelp').textContent="PIN eksik.";
      return;
    }
    try{
      const data = await callApi("auth_admin", { pin, device_id:getDeviceId() });
      setAdminSession(240); // 4 saat
      closePinModal();
      enableAdminUI(true);
      setStatus("Admin giriş başarılı.");
      showTab('admin');
      renderAdminList();
      document.getElementById('adminInfo').textContent = "Admin oturumu açık. Config v"+(CONFIG.version||0);
    }catch(e){
      document.getElementById('pinHelp').textContent="Giriş başarısız.";
    }
  }

  function adminLogout(){
    clearAdminSession();
    enableAdminUI(false);
    setStatus("Admin çıkış yapıldı.");
    showTab('track');
  }

  function enableAdminUI(isAdmin){
    const tabAdmin=document.getElementById('tabAdmin');
    const tabLogin=document.getElementById('tabLogin');
    if(isAdmin){
      tabAdmin.classList.remove("hidden");
      tabLogin.textContent="Admin";
    }else{
      tabAdmin.classList.add("hidden");
      tabLogin.textContent="Admin Giriş";
    }
  }

  // ---- Tabs ----
  function toggleMeta(e){
    e.preventDefault(); e.stopPropagation();
    const d=document.getElementById('metaDetails'); d.open=!d.open;
  }
  function showTab(which){
    const track=document.getElementById('trackSection');
    const admin=document.getElementById('adminSection');
    const tabTrack=document.getElementById('tabTrack');
    const tabAdmin=document.getElementById('tabAdmin');
    const hint=document.getElementById('hintTrack');
    const meta=document.getElementById('metaDetails');

    if(which==="admin"){
      if(!isAdminSessionValid()){ openPinModal(); return; }
      track.style.display="none"; admin.style.display=""; tabTrack.classList.remove("active"); tabAdmin.classList.add("active");
      hint.textContent="Admin: Merkez köpek listesi ve ayarları.";
      meta.style.display="none";
      renderAdminList();
    }else{
      admin.style.display="none"; track.style.display=""; tabAdmin.classList.remove("active"); tabTrack.classList.add("active");
      hint.textContent="İpucu: Sorun yoksa boş bırak. Varsa işaretle.";
      meta.style.display="";
      renderAll();
    }
  }

  // ---- Meta ----
  const dt=document.getElementById('dt');
  const now=new Date();
  dt.value=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);

  function updateMetaSummary(){
    const dtv=(document.getElementById('dt').value||"").trim();
    const staff=(document.getElementById('staff').value||"").trim();
    const note=(document.getElementById('note').value||"").trim();
    const el=document.getElementById('metaSummaryText');
    if(!dtv && !staff){ el.textContent="Tarih/Saat ve Personel bilgisini gir"; return; }
    el.textContent=`📌 ${(dtv?dtv.replace("T"," "):"Tarih yok")} • ${(staff||"Personel yok")}${note?" • Not var":""}`;
  }
  function autoCollapseMetaIfReady(){
    const dtv=(document.getElementById('dt').value||"").trim();
    const staff=(document.getElementById('staff').value||"").trim();
    if(dtv && staff) document.getElementById('metaDetails').open=false;
  }

  // ---- Track UI ----
  const rowsEl=document.getElementById('rows');
  const cardsEl=document.getElementById('cards');

  const KEYS=[
    ["lethargy","Halsizlik"],["anorexia","İştahsızlık"],["tremor","Titreme"],["diarrhea","İshal"],["bloody_diarrhea","Kanlı İshal"],
    ["vomit","Kusma"],["cough","Öksürük"],["eye_discharge","Çapak"],["ear_itch_headshake","Kulak Kaşıma / Baş Sallama"],
    ["itching","Kaşıntı"],["hair_loss","Tüy Dökülmesi"]
  ];

  function escapeAttr(s){ return String(s).replaceAll('"','&quot;').replaceAll("'","&#39;"); }
  function dogAvatarHTML(d){
    const src=d.img?d.img:"";
    if(!src) return `<img class="avatar" alt="" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />`;
    return `<img class="avatar" alt="" src="${src}" />`;
  }
  function mkChk(dog,key){ return `<td class="chk"><input type="checkbox" data-dog="${escapeAttr(dog)}" data-key="${key}" onchange="onAnyChange()"></td>`; }
  function mkLimp(dog){ return `<td><div class="limp">
    <label><input type="checkbox" data-dog="${escapeAttr(dog)}" data-key="limp_rf" onchange="onAnyChange()"> Sağ Ön</label>
    <label><input type="checkbox" data-dog="${escapeAttr(dog)}" data-key="limp_lf" onchange="onAnyChange()"> Sol Ön</label>
    <label><input type="checkbox" data-dog="${escapeAttr(dog)}" data-key="limp_rr" onchange="onAnyChange()"> Sağ Arka</label>
    <label><input type="checkbox" data-dog="${escapeAttr(dog)}" data-key="limp_lr" onchange="onAnyChange()"> Sol Arka</label>
  </div></td>`;}
  function mkWound(dog){ return `<td class="wound"><input type="text" placeholder="örn: boyun, kulak, patiler..." data-dog="${escapeAttr(dog)}" data-key="wound_text" oninput="onAnyChange()"></td>`; }

  function rowHTML(d){
    const n=d.name;
    return `<tr data-dog-row="${escapeAttr(n)}"><td class="name">${dogAvatarHTML(d)}<span>${n}</span></td>
      ${mkChk(n,"lethargy")}${mkChk(n,"anorexia")}${mkChk(n,"tremor")}${mkChk(n,"diarrhea")}${mkChk(n,"bloody_diarrhea")}
      ${mkChk(n,"vomit")}${mkChk(n,"cough")}${mkChk(n,"eye_discharge")}${mkChk(n,"ear_itch_headshake")}
      ${mkLimp(n)}${mkWound(n)}${mkChk(n,"itching")}${mkChk(n,"hair_loss")}
    </tr>`;
  }

  function cardHTML(d){
    const n=d.name;
    const fields=KEYS.slice(0,9), extra=KEYS.slice(9);
    const fieldHTML=fields.map(([k,l])=>`<div class="field"><input type="checkbox" data-dog="${escapeAttr(n)}" data-key="${k}" onchange="onAnyChange()"><small>${l}</small></div>`).join("");
    const extraHTML=extra.map(([k,l])=>`<label><input type="checkbox" data-dog="${escapeAttr(n)}" data-key="${k}" onchange="onAnyChange()"> ${l}</label>`).join("");
    return `<div class="card" data-dog-card="${escapeAttr(n)}">
      <div class="cardHead"><div class="cardTitle">${dogAvatarHTML(d)} <span>${n}</span></div><span class="badge" data-badge="${escapeAttr(n)}">OK</span></div>
      <div class="grid">${fieldHTML}</div>
      <div class="sub">
        <div class="subTitle">Topallama (bacak)</div>
        <div class="subRow">
          <label><input type="checkbox" data-dog="${escapeAttr(n)}" data-key="limp_rf" onchange="onAnyChange()"> Sağ Ön</label>
          <label><input type="checkbox" data-dog="${escapeAttr(n)}" data-key="limp_lf" onchange="onAnyChange()"> Sol Ön</label>
          <label><input type="checkbox" data-dog="${escapeAttr(n)}" data-key="limp_rr" onchange="onAnyChange()"> Sağ Arka</label>
          <label><input type="checkbox" data-dog="${escapeAttr(n)}" data-key="limp_lr" onchange="onAnyChange()"> Sol Arka</label>
        </div>
        <div class="woundBox"><label>Yara (bölge yaz)</label>
          <input type="text" data-dog="${escapeAttr(n)}" data-key="wound_text" placeholder="örn: boyun, kulak, patiler..." oninput="onAnyChange()">
        </div>
        <div style="height:10px;"></div>
        <div class="subTitle">Diğer</div>
        <div class="subRow">${extraHTML}</div>
      </div>
    </div>`;
  }

  let problemsOnly=false;
  function rowHasAnyIssueElements(els){
    for(const el of els){
      if(el.type==="checkbox" && el.checked) return true;
      if(el.type==="text" && el.value.trim().length>0) return true;
    }
    return false;
  }
  function applyFilter(){
    document.querySelectorAll('tr[data-dog-row]').forEach(tr=>{
      const els=tr.querySelectorAll('input');
      tr.style.display=(!problemsOnly||rowHasAnyIssueElements(els))?"":"none";
    });
    document.querySelectorAll('div[data-dog-card]').forEach(card=>{
      const els=card.querySelectorAll('input');
      card.style.display=(!problemsOnly||rowHasAnyIssueElements(els))?"":"none";
    });
  }
  function toggleProblemsOnly(){ problemsOnly=!problemsOnly; applyFilter(); setStatus(problemsOnly?"Filtre açık.":"Filtre kapalı."); }
  function clearAll(){
    document.querySelectorAll('input[type="checkbox"]').forEach(cb=>cb.checked=false);
    document.querySelectorAll('input[type="text"][data-key="wound_text"]').forEach(t=>t.value="");
    problemsOnly=false; applyFilter(); updateCounts(); updateCardBadges();
    setStatus("Temizlendi.");
  }

  function qAll(sel){ return Array.from(document.querySelectorAll(sel)); }
  function cssEsc(s){ return String(s).replaceAll('"','\"'); }

  function collectData(){
    const meta={ datetime:document.getElementById('dt').value||"", staff:document.getElementById('staff').value.trim(), note:document.getElementById('note').value.trim() };
    const records=CONFIG.dogs.map(d=>{
      const name=d.name;
      const getBool=(k)=>qAll(`input[type="checkbox"][data-dog="${cssEsc(name)}"][data-key="${k}"]`).some(el=>el.checked);
      const getText=(k)=>{ const els=qAll(`input[type="text"][data-dog="${cssEsc(name)}"][data-key="${k}"]`); for(const el of els){ if(el.value&&el.value.trim().length) return el.value.trim(); } return ""; };
      const r={
        dog:name,
        lethargy:getBool("lethargy"), anorexia:getBool("anorexia"), tremor:getBool("tremor"),
        diarrhea:getBool("diarrhea"), bloody_diarrhea:getBool("bloody_diarrhea"), vomit:getBool("vomit"),
        cough:getBool("cough"), eye_discharge:getBool("eye_discharge"), ear_itch_headshake:getBool("ear_itch_headshake"),
        limp_rf:getBool("limp_rf"), limp_lf:getBool("limp_lf"), limp_rr:getBool("limp_rr"), limp_lr:getBool("limp_lr"),
        wound_text:getText("wound_text"),
        itching:getBool("itching"), hair_loss:getBool("hair_loss")
      };
      r.has_issue=r.lethargy||r.anorexia||r.tremor||r.diarrhea||r.bloody_diarrhea||r.vomit||r.cough||r.eye_discharge||r.ear_itch_headshake||
        r.limp_rf||r.limp_lf||r.limp_rr||r.limp_lr||(r.wound_text&&r.wound_text.length>0)||r.itching||r.hair_loss;
      return r;
    });
    return {meta,records};
  }

  function updateCounts(){
    const payload=collectData();
    const total=payload.records.length;
    const issues=payload.records.filter(r=>r.has_issue).length;
    countBadge.textContent=`${issues} / ${total} sorun`;
    countBadge.className="badge"+(issues>0?" red":"");
  }
  function updateCardBadges(){
    const payload=collectData();
    for(const r of payload.records){
      const b=document.querySelector(`[data-badge="${cssEsc(r.dog)}"]`);
      if(!b) continue;
      if(r.has_issue){ b.textContent="DİKKAT"; b.classList.add("red"); }
      else{ b.textContent="OK"; b.classList.remove("red"); }
    }
  }
  function onAnyChange(){ updateCounts(); updateCardBadges(); if(problemsOnly) applyFilter(); }

  function renderAll(){
    rowsEl.innerHTML=CONFIG.dogs.map(rowHTML).join("");
    cardsEl.innerHTML=CONFIG.dogs.map(cardHTML).join("");
    problemsOnly=false; applyFilter(); updateCounts(); updateCardBadges(); updateMetaSummary(); autoCollapseMetaIfReady();
    setSyncBadge();
  }

  // ---- Archive / CSV / JSON ----
  function loadArchive(){ try{const raw=localStorage.getItem(ARCHIVE_KEY); if(!raw) return []; const a=JSON.parse(raw); return Array.isArray(a)?a:[];}catch(e){return [];}}
  function saveArchive(a){ localStorage.setItem(ARCHIVE_KEY, JSON.stringify(a)); }

  function safeCSV(v){ v=(v===undefined||v===null)?"":String(v); if(/[",\n]/.test(v)) return '"' + v.replace(/"/g,'""') + '"'; return v; }
  function boolCSV(v){ return v? "1":"0"; }

  function downloadArchiveCSV(){
    const archive=loadArchive();
    if(!archive.length){ setStatus("Arşiv boş."); return; }
    const headers=["datetime","staff","note","dog","lethargy","anorexia","tremor","diarrhea","bloody_diarrhea","vomit","cough","eye_discharge","ear_itch_headshake","limp_rf","limp_lf","limp_rr","limp_lr","wound_text","itching","hair_loss","has_issue"];
    const rows=[headers.join(",")];
    for(const entry of archive){
      const meta=entry.meta||{};
      for(const r of (entry.records||[])){
        rows.push([
          safeCSV(meta.datetime),safeCSV(meta.staff),safeCSV(meta.note),safeCSV(r.dog),
          boolCSV(r.lethargy),boolCSV(r.anorexia),boolCSV(r.tremor),boolCSV(r.diarrhea),boolCSV(r.bloody_diarrhea),
          boolCSV(r.vomit),boolCSV(r.cough),boolCSV(r.eye_discharge),boolCSV(r.ear_itch_headshake),
          boolCSV(r.limp_rf),boolCSV(r.limp_lf),boolCSV(r.limp_rr),boolCSV(r.limp_lr),
          safeCSV(r.wound_text),boolCSV(r.itching),boolCSV(r.hair_loss),boolCSV(r.has_issue)
        ].join(","));
      }
    }
    const blob=new Blob([rows.join("\n")],{type:"text/csv;charset=utf-8"});
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download=`yasam-alani_arsiv_${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
    setStatus("CSV indirildi.");
  }

  function downloadJSON(){
    const payload=collectData();
    const fname=`yasam-alani_${(payload.meta.datetime||"tarih-yok").replace(/[:]/g,"-")}.json`;
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=fname; a.click(); URL.revokeObjectURL(a.href);
    setStatus("JSON indirildi.");
  }

  // ---- Save daily (append rows) ----
  async function saveToArchive(){
    if(showSetupIfNeeded()) return;
    const payload=collectData();
    if(!payload.meta.datetime.trim() || !payload.meta.staff.trim()){
      setStatus("Kaydetmek için Tarih/Saat ve Personel gir.");
      document.getElementById('metaDetails').open=true;
      return;
    }

    const archive=loadArchive(); archive.push(payload); saveArchive(archive);

    try{
      await callApi("append_records", {
        meta: payload.meta,
        records: payload.records,
        device_id: getDeviceId(),
        app_version: APP_VERSION
      });
      setStatus("Kaydedildi: Arşiv + Sheets.");
    }catch(e){
      setStatus("Arşive kaydedildi. Sheets'e gönderilemedi (offline olabilir).");
    }
  }

  // ---- Admin: edit config ----
  function normalizeName(s){ return (s||"").trim().replace(/\s+/g," "); }

  function addDog(){
    const inp=document.getElementById('newDogName');
    const name=normalizeName(inp.value);
    if(!name){ setStatus("Köpek adı boş olamaz."); return; }
    if(CONFIG.dogs.some(d=>d.name.toLowerCase()===name.toLowerCase())){ setStatus("Bu isim zaten var."); return; }
    CONFIG.dogs.push({name, img:""});
    inp.value="";
    renderAdminList();
    setStatus("Eklendi (merkeze kaydetmeyi unutma).");
  }

  function deleteDog(name){
    CONFIG.dogs = CONFIG.dogs.filter(d=>d.name !== name);
    renderAdminList();
    setStatus("Silindi (merkeze kaydetmeyi unutma).");
  }

  function removePhoto(name){
    const d=CONFIG.dogs.find(x=>x.name===name);
    if(!d) return;
    d.img="";
    renderAdminList();
    setStatus("Foto silindi (merkeze kaydetmeyi unutma).");
  }

  let dragFrom=null;
  function dragStart(e){ dragFrom=e.currentTarget.getAttribute("data-idx"); e.dataTransfer.effectAllowed="move"; }
  function dragOver(e){ e.preventDefault(); e.dataTransfer.dropEffect="move"; }
  function dropItem(e){
    e.preventDefault();
    const to=Number(e.currentTarget.getAttribute("data-idx")), from=Number(dragFrom);
    if(isNaN(from)||isNaN(to)||from===to) return;
    const arr=CONFIG.dogs.slice();
    const item=arr.splice(from,1)[0];
    arr.splice(to,0,item);
    CONFIG.dogs=arr;
    dragFrom=null;
    renderAdminList();
    setStatus("Sıra değişti (merkeze kaydetmeyi unutma).");
  }

  async function onPhotoSelected(event, dogName){
    const file=event.target.files && event.target.files[0];
    if(!file) return;
    try{
      const dataUrl=await resizeImageToDataURL(file,320,320,0.82);
      const d=CONFIG.dogs.find(x=>x.name===dogName);
      if(!d) return;
      d.img=dataUrl;
      renderAdminList();
      setStatus("Foto güncellendi (merkeze kaydetmeyi unutma).");
    }catch(err){
      setStatus("Foto kaydedilemedi.");
    }finally{
      event.target.value="";
    }
  }

  function resizeImageToDataURL(file,maxW,maxH,quality){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>{
        const img=new Image();
        img.onload=()=>{
          const scale=Math.min(maxW/img.width, maxH/img.height, 1);
          const nw=Math.round(img.width*scale), nh=Math.round(img.height*scale);
          const canvas=document.createElement('canvas');
          canvas.width=nw; canvas.height=nh;
          const ctx=canvas.getContext('2d');
          ctx.drawImage(img,0,0,nw,nh);
          resolve(canvas.toDataURL('image/jpeg',quality));
        };
        img.onerror=reject;
        img.src=reader.result;
      };
      reader.onerror=reject;
      reader.readAsDataURL(file);
    });
  }

  function renderAdminList(){
    const list=document.getElementById('dogList');
    list.innerHTML = CONFIG.dogs.map((d,idx)=>{
      const id=`file_${idx}`;
      const safe=escapeAttr(d.name);
      return `<div class="dogItem" draggable="true" data-idx="${idx}" ondragstart="dragStart(event)" ondragover="dragOver(event)" ondrop="dropItem(event)">
        <div class="dogLeft"><div class="drag">☰</div>${dogAvatarHTML(d)}<div><div class="dogName">${d.name}</div><div class="hint" style="margin:0;">Sıra: ${idx+1}</div></div></div>
        <div class="dogActions">
          <label class="linkBtn" for="${id}">Foto</label>
          <input id="${id}" type="file" accept="image/*" onchange="onPhotoSelected(event, '${safe}')" />
          <button class="linkBtn gray" type="button" onclick="removePhoto('${safe}')">Foto Sil</button>
          <button class="linkBtn danger" type="button" onclick="deleteDog('${safe}')">Köpeği Sil</button>
        </div>
      </div>`;
    }).join("");
  }

  async function saveConfigToServer(){
    if(showSetupIfNeeded()) return;
    if(!isAdminSessionValid()){ openPinModal(); return; }
    try{
      // Tell server to store config; server increments version
      const data = await callApi("update_config", {
        config: { dogs: CONFIG.dogs },
        device_id: getDeviceId()
      });
      if(data && data.config){
        CONFIG = data.config;
      } else if(data && data.version){
        CONFIG.version = data.version;
      } else {
        CONFIG.version = (CONFIG.version||0) + 1;
      }
      setSyncBadge();
      renderAll();
      renderAdminList();
      document.getElementById('adminInfo').textContent = "Kaydedildi. Yeni Config v"+(CONFIG.version||0);
      setStatus("Merkez Config kaydedildi.");
    }catch(e){
      setStatus("Merkeze kaydedilemedi: " + (e.message||e));
    }
  }

  // ---- Init ----
  function init(){
    enableAdminUI(isAdminSessionValid());
    setStatus("Başlatılıyor…");

    document.getElementById('dt').addEventListener('change',()=>{updateMetaSummary(); autoCollapseMetaIfReady();});
    document.getElementById('staff').addEventListener('input',()=>{updateMetaSummary(); autoCollapseMetaIfReady();});
    document.getElementById('note').addEventListener('input',()=>{updateMetaSummary();});

    updateMetaSummary();
    autoCollapseMetaIfReady();
    setSyncBadge();
    renderAll();

    // Fetch config from server
    pullConfig();
  }

  init();
