(() => {
  const API="https://rpihduffjazxxgzaalvd.supabase.co";
  const KEY="sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";
  const DEFAULTS={amount:48,color:"#ffffff",speed:1};
  const ids={amount:"snowAmountInput",color:"snowColorInput",speed:"snowSpeedInput"};
  const status=document.getElementById("snowSettingsStatus");
  const controls=Object.fromEntries(Object.entries(ids).map(([k,id])=>[k,document.getElementById(id)]));
  if(!controls.amount||!window.bdSetSnowSettings)return;
  let current={...DEFAULTS},client=null,isAdmin=false;
  const setStatus=(message)=>{if(status)status.textContent=message;};
  function normalize(rows){
    const values=Object.fromEntries((rows||[]).map(r=>[r.setting_key,r.setting_value]));
    return {
      amount:Math.max(0,Math.min(300,Number(values.snow_amount??DEFAULTS.amount)||0)),
      color:/^#[0-9a-f]{6}$/i.test(values.snow_color||"")?values.snow_color:DEFAULTS.color,
      speed:Math.max(.2,Math.min(4,Number(values.snow_speed??DEFAULTS.speed)||DEFAULTS.speed))
    };
  }
  function apply(settings){
    current={...settings};window.bdSetSnowSettings(current);
    controls.amount.value=String(current.amount);controls.color.value=current.color;controls.speed.value=String(current.speed);
    document.getElementById("snowAmountValue").textContent=String(current.amount);
    document.getElementById("snowSpeedValue").textContent=current.speed.toFixed(1)+"×";
  }
  async function loadPublic(){
    try{
      const response=await fetch(API+"/rest/v1/site_settings?setting_key=in.(snow_amount,snow_color,snow_speed)&select=setting_key,setting_value",{headers:{apikey:KEY,Accept:"application/json"},cache:"no-store"});
      if(!response.ok)throw new Error("Could not load snow settings");
      apply(normalize(await response.json()));
    }catch(error){console.warn("Snow settings unavailable:",error);}
  }
  async function setupAdmin(){
    try{
      client=window.bdSupabaseClient||await new Promise(resolve=>{
        window.addEventListener("bd-supabase-client-ready",()=>resolve(window.bdSupabaseClient),{once:true});
      });
      if(!client)throw new Error("Shared Supabase client was unavailable");
      const {data}=await client.auth.getSession();
      if(data.session)await verifyAdmin(data.session);
      client.auth.onAuthStateChange((_event,session)=>{if(session)verifyAdmin(session);else{isAdmin=false;setStatus("");}});
    }catch(error){console.warn("Snow admin controls unavailable:",error);}
  }
  async function verifyAdmin(session){
    try{
      const {data,error}=await client.from("admin_users").select("user_id").eq("user_id",session.user.id).maybeSingle();
      isAdmin=!error&&!!data;
      if(isAdmin)setStatus("Admin controls ready. Apply settings to update snow for everyone.");
    }catch(_){isAdmin=false;}
  }
  async function save(settings){
    if(!isAdmin||!client){setStatus("Sign in as an admin to change snow.");return;}
    setStatus("Saving shared snow settings…");
    const rows=[
      {setting_key:"snow_amount",setting_value:String(settings.amount)},
      {setting_key:"snow_color",setting_value:settings.color},
      {setting_key:"snow_speed",setting_value:String(settings.speed)}
    ];
    try{
      const {error}=await client.from("site_settings").upsert(rows,{onConflict:"setting_key"});
      if(error)throw error;
      apply(settings);setStatus("Snow settings saved and live for everyone.");
    }catch(error){console.error("Could not save snow settings:",error);setStatus("Could not save: "+(error.message||"check site_settings admin permissions"));}
  }
  controls.amount.addEventListener("input",()=>document.getElementById("snowAmountValue").textContent=controls.amount.value);
  controls.speed.addEventListener("input",()=>document.getElementById("snowSpeedValue").textContent=Number(controls.speed.value).toFixed(1)+"×");
  document.getElementById("saveSnowSettings").addEventListener("click",()=>save({amount:Number(controls.amount.value),color:controls.color.value,speed:Number(controls.speed.value)}));
  document.getElementById("resetSnowSettings").addEventListener("click",()=>{apply(DEFAULTS);save(DEFAULTS);});
  loadPublic();
  setupAdmin();
  window.setInterval(loadPublic,15000);
})();