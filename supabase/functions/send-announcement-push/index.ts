import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS"
};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST")return json({error:"Method not allowed"},405);
  try{
    const url=Deno.env.get("SUPABASE_URL")!;
    const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const publicKey=Deno.env.get("VAPID_PUBLIC_KEY")!;
    const privateKey=Deno.env.get("VAPID_PRIVATE_KEY")!;
    const auth=req.headers.get("Authorization")||"";
    const token=auth.replace(/^Bearer\s+/i,"");
    if(!token)return json({error:"Authentication required"},401);
    const authClient=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}}});
    const {data:{user},error:userError}=await authClient.auth.getUser(token);
    if(userError||!user)return json({error:"Invalid session"},401);
    const admin=createClient(url,serviceKey);
    const {data:adminRow,error:adminError}=await admin.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
    if(adminError||!adminRow)return json({error:"Admin access required"},403);
    const input=await req.json();
    const type=input.type==="poll"?"poll":"announcement";
    const categories=["General","Updates","Projects","News"];
    const category=categories.includes(String(input.category||""))?String(input.category):"General";
    const title=String(input.title||(type==="poll"?"New poll":"New announcement")).slice(0,100);
    const body=String(input.body||(type==="poll"?"A new poll is available.":"A new announcement was posted.")).slice(0,180);
    webpush.setVapidDetails("mailto:bingus@dingus.com",publicKey,privateKey);
    const {data:subscriptions,error:queryError}=await admin.from("push_subscriptions").select("id,endpoint,p256dh,auth,notification_preferences");
    if(queryError)throw queryError;
    const eligible=(subscriptions||[]).filter(sub=>{
      const prefs=sub.notification_preferences&&typeof sub.notification_preferences==="object"
        ?sub.notification_preferences:{announcements:true,polls:true,categories};
      if(type==="poll")return prefs.polls!==false;
      if(prefs.announcements===false)return false;
      return !Array.isArray(prefs.categories)||prefs.categories.includes(category);
    });
    let sent=0,expired=0;
    await Promise.all(eligible.map(async sub=>{
      try{
        await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},JSON.stringify({title,body,url:type==="poll"?"/?tab=polls":"/",tag:"bingus-"+type+"-"+Date.now(),type,category}));
        sent++;
      }catch(error){
        const status=error?.statusCode;
        if(status===404||status===410){await admin.from("push_subscriptions").delete().eq("id",sub.id);expired++;}
        else console.error("Push delivery failed:",status,error?.message||error);
      }
    }));
    return json({sent,expired});
  }catch(error){
    console.error("send-announcement-push:",error);
    return json({error:error?.message||"Push delivery failed"},500);
  }
});