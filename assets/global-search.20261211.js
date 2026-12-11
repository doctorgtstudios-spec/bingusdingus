(() => {
  const API="https://rpihduffjazxxgzaalvd.supabase.co", KEY="sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";
  const dialog=document.getElementById("globalSearchDialog");
  const input=document.getElementById("globalSearchInput");
  const results=document.getElementById("globalSearchResults");
  const status=document.getElementById("globalSearchStatus");
  if(!dialog||!input||!results)return;
  let timer=0,controller=null,seq=0;
  const cache=new Map();
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function open(){dialog.showModal();input.focus();input.select();}
  function close(){dialog.close();if(controller)controller.abort();}
  document.getElementById("globalSearchOpen")?.addEventListener("click",open);
  document.getElementById("globalSearchClose")?.addEventListener("click",close);
  dialog.addEventListener("click",e=>{if(e.target===dialog)close();});
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();open();}
    if(e.key==="Escape"&&dialog.open)close();
  });
  async function query(table,select,filter,signal){
    const url=API+"/rest/v1/"+table+"?select="+encodeURIComponent(select)+"&"+filter+"&limit=8";
    const hit=cache.get(url);if(hit&&hit.until>Date.now())return hit.data;
    const r=await fetch(url,{headers:{apikey:KEY,Accept:"application/json"},signal});
    if(!r.ok)throw new Error(table+" search failed ("+r.status+")");
    const data=await r.json();cache.set(url,{data,until:Date.now()+20000});return data;
  }
  function addGroup(title,rows,render){
    if(!rows.length)return;
    const group=document.createElement("section");group.className="global-search-group";
    const h=document.createElement("h3");h.textContent=title;group.append(h);
    rows.forEach(row=>group.append(render(row)));results.append(group);
  }
  function item(label,detail,action){
    const b=document.createElement("button");b.type="button";b.className="global-search-result";
    const strong=document.createElement("strong");strong.textContent=label||"Untitled";
    const small=document.createElement("small");small.textContent=detail||"";
    b.append(strong,small);b.addEventListener("click",()=>{close();action?.();});return b;
  }
  async function search(){
    if(controller)controller.abort();
    const term=input.value.trim();const current=++seq;
    if(term.length<2){status.textContent="Type at least 2 characters.";results.replaceChildren();return;}
    controller=new AbortController();
    status.textContent="Searching…";results.replaceChildren();
    const like="*"+term.replace(/[%,()]/g," ").slice(0,80)+"*";
    const ilike=v=>"ilike."+encodeURIComponent(like);
    try{
      const jobs=[
        query("announcements","id,title,body,category,created_at","or=("+["title","body"].map(k=>k+"."+ilike(k)).join(",")+")&order=created_at.desc",controller.signal),
        query("site_polls","id,question,created_at","question."+ilike("question")+"&order=created_at.desc",controller.signal),
        query("site_files","id,title,description,category,public_url,created_at","or=(title."+ilike("title")+",description."+ilike("description")+")&order=created_at.desc",controller.signal),
        query("announcement_comments","id,announcement_id,author_name,body,created_at","or=(body."+ilike("body")+",author_name."+ilike("author_name")+")&order=created_at.desc",controller.signal)
      ];
      const [posts,polls,files,comments]=await Promise.all(jobs);if(current!==seq)return;
      addGroup("Announcements",posts,r=>item(r.title,r.category||"Announcement",()=>{window.bdSwitchCommunityTab("announcements");const node=document.querySelector('[data-announcement-id="'+CSS.escape(String(r.id))+'"]');node?.scrollIntoView({behavior:"smooth",block:"center"});}));
      addGroup("Polls",polls,r=>item(r.question,"Poll",()=>window.bdSwitchCommunityTab("polls")));
      addGroup("Stuff",files,r=>item(r.title,r.category||"File",()=>{window.bdSwitchCommunityTab("stuff");if(r.public_url)window.open(r.public_url,"_blank","noopener");}));
      addGroup("Comments",comments,r=>item((r.author_name||"Guest")+": "+String(r.body||"").slice(0,90),"Comment",()=>{window.bdSwitchCommunityTab("announcements");const node=document.querySelector('[data-announcement-id="'+CSS.escape(String(r.announcement_id))+'"]');node?.scrollIntoView({behavior:"smooth",block:"center"});}));
      status.textContent=results.childElementCount?"Search results":"No matches found.";
    }catch(error){if(error.name!=="AbortError"&&current===seq)status.textContent="Search unavailable: "+error.message;}
  }
  input.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(search,260);});
  input.addEventListener("keydown",e=>{if(e.key==="Enter"){clearTimeout(timer);search();}});
})();