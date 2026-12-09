/* きの伝質問箱
   Supabase の URL と anon key を下の2項目に設定して利用してください。 */
const SUPABASE_URL = "https://nvenpgvemzdfixhzwtmu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_qry-JoKqQs_RV1S4Gm4B7g_8S4wAVfP";
const hasConfig = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const db = hasConfig && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
let selectedTags = [];
let activeTag = "";
let staffSession = null;
let questionImageFile = null;

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function escapeHtml(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function cleanTag(tag){return tag.trim().replace(/^#+/,"").replace(/[^\p{L}\p{N}_-]/gu,"").slice(0,20)}
function requireDb(){if(!db){toast("最初に app.js の Supabase 設定を入力してね");return false}return true}
function fileToPreview(file, target){target.innerHTML="";if(!file)return;const img=document.createElement("img");img.src=URL.createObjectURL(file);target.appendChild(img)}
async function uploadImage(file){if(!file)return null;if(!file.type.startsWith("image/"))throw new Error("画像ファイルを選んでね");if(file.size>5*1024*1024)throw new Error("画像は5MB以下にしてね");const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";const path=`${Date.now()}-${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from("question-images").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;const {data}=db.storage.from("question-images").getPublicUrl(path);return data.publicUrl}
function addTag(tag){const t=cleanTag(tag);if(!t)return;if(!selectedTags.includes(t))selectedTags.push(t);renderSelectedTags();$("tag-input").value=""}
function renderSelectedTags(){$("selected-tags").innerHTML=selectedTags.map(t=>`<button type="button" class="chip" data-remove="${escapeHtml(t)}">#${escapeHtml(t)} ×</button>`).join("");$("selected-tags").querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{selectedTags=selectedTags.filter(t=>t!==b.dataset.remove);renderSelectedTags()})}
$("add-tag").onclick=()=>addTag($("tag-input").value);
$("tag-input").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addTag(e.target.value)}});
$("question-image").onchange=e=>{questionImageFile=e.target.files[0]||null;fileToPreview(questionImageFile,$("question-preview"))};

$("question-form").addEventListener("submit",async e=>{
 const form=e.currentTarget;
 e.preventDefault();if(!requireDb())return;
 const btn=form.querySelector("button[type=submit]");btn.disabled=true;
 try{
  const image_url=await uploadImage(questionImageFile);
  const payload={asker_name:$("asker-name").value.trim(),category:$("category").value.trim()||null,tags:selectedTags,question_text:$("question-text").value.trim(),image_url};
  const {error}=await db.from("kb_questions").insert(payload);if(error)throw error;
  form.reset();selectedTags=[];questionImageFile=null;renderSelectedTags();$("question-preview").innerHTML="";toast("質問を投稿したよ！");await loadFeed();
 }catch(err){toast(err.message||"投稿できなかったよ")}
 finally{btn.disabled=false}
});

async function loadFeed(){
 if(!requireDb()){$("feed").innerHTML='<div class="empty">app.js に Supabase の接続情報を設定すると使えるようになります。</div>';return}
 let query=db.from("kb_public_questions").select("*").order("created_at",{ascending:false}).limit(100);
 if(activeTag)query=query.contains("tags",[activeTag]);
 const {data,error}=await query;
 if(error){$("feed").innerHTML=`<div class="empty">読み込みエラー：${escapeHtml(error.message)}</div>`;return}
 $("feed-filter").textContent=activeTag?`#${activeTag} の質問を表示中`:"";
 $("feed").innerHTML=data.length?data.map(renderPost).join(""):'<div class="empty">まだ質問はありません。最初の質問を投稿してみよう！</div>';
 $("feed").querySelectorAll("[data-tag]").forEach(b=>b.onclick=()=>{activeTag=b.dataset.tag;loadFeed();window.scrollTo({top:$("feed").offsetTop-90,behavior:"smooth"})});
 const allTags=data.flatMap(q=>q.tags||[]);const counts={};allTags.forEach(t=>counts[t]=(counts[t]||0)+1);
 const popular=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,12);
 $("popular-tags").innerHTML=popular.length?popular.map(([t,n])=>`<button class="chip ${activeTag===t?"active":""}" data-pop="${escapeHtml(t)}">#${escapeHtml(t)} <small>${n}</small></button>`).join(""):'<span class="muted">まだタグはありません</span>';
 $("popular-tags").querySelectorAll("[data-pop]").forEach(b=>b.onclick=()=>{activeTag=b.dataset.pop;loadFeed()});
}
function renderPost(q){
 const tags=(q.tags||[]).map(t=>`<button class="chip" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`).join("");
 const answer=q.answer_text?`<div class="answer"><strong>公式回答</strong><p>${escapeHtml(q.answer_text)}</p>${q.answer_image_url?`<img class="post-image" src="${escapeHtml(q.answer_image_url)}" alt="回答の添付画像" loading="lazy">`:""}</div>`:"";
 return `<article class="post"><div class="post-meta"><span>${escapeHtml(q.asker_name||"匿名")} · ${q.category?escapeHtml(q.category)+" · ":""}${new Date(q.created_at).toLocaleString("ja-JP",{dateStyle:"short",timeStyle:"short"})}</span><span>${q.answer_text?"回答済み":"回答待ち"}</span></div><h3>${escapeHtml(q.question_text)}</h3>${q.image_url?`<img class="post-image" src="${escapeHtml(q.image_url)}" alt="質問の添付画像" loading="lazy">`:""}${tags?`<div class="post-tags">${tags}</div>`:""}${answer}</article>`
}
$("clear-filter").onclick=()=>{activeTag="";loadFeed()};
$("staff-open").onclick=()=>{$("staff-dialog").showModal()};
$("staff-login-btn").onclick=async()=>{
 if(!requireDb())return;
 const username=$("staff-name").value.trim(),secret=$("staff-code").value;
 if(!username||!secret){toast("回答者名と秘密コードを入力してね");return}
 const {data,error}=await db.rpc("kb_staff_login",{p_username:username,p_secret_code:secret});
 if(error||!data?.ok){toast("ログインできませんでした。入力内容を確認してね");return}
 staffSession={username,token:data.token};$("staff-login").hidden=true;$("staff-area").hidden=false;$("staff-welcome").textContent=`${username} としてログイン中`;await loadQueue();
};
$("staff-logout").onclick=()=>{staffSession=null;$("staff-login").hidden=false;$("staff-area").hidden=true;$("staff-code").value=""};
async function loadQueue(){
 const {data,error}=await db.rpc("kb_staff_get_questions",{p_token:staffSession.token});
 if(error){toast(error.message);return}
 $("staff-queue").innerHTML=data.length?data.map(q=>`<div class="queue-item"><div class="post-meta"><span>${escapeHtml(q.asker_name||"匿名")} · ${escapeHtml(q.category||"カテゴリーなし")}</span><span>${new Date(q.created_at).toLocaleString("ja-JP")}</span></div><h3>${escapeHtml(q.question_text)}</h3>${q.image_url?`<img class="post-image" src="${escapeHtml(q.image_url)}" alt="質問画像">`:""}<div class="post-tags">${(q.tags||[]).map(t=>`<span class="chip">#${escapeHtml(t)}</span>`).join("")}</div><label>回答<textarea id="answer-${q.id}" maxlength="2000" placeholder="回答を書いてね..."></textarea></label><label>回答写真（任意）<input type="file" accept="image/*" id="answer-file-${q.id}"></label><button class="primary full" data-answer="${q.id}">回答を公開する</button></div>`).join(""):'<div class="empty">未回答の質問はありません。</div>';
 $("staff-queue").querySelectorAll("[data-answer]").forEach(btn=>btn.onclick=()=>submitAnswer(btn.dataset.answer,btn));
}
async function submitAnswer(id,btn){
 const answer_text=$(`answer-${id}`).value.trim(),file=$(`answer-file-${id}`).files[0]||null;
 if(!answer_text&&!file){toast("回答文か写真を入力してね");return}
 btn.disabled=true;
 try{const answer_image_url=await uploadImage(file);const {error}=await db.rpc("kb_staff_answer_question",{p_token:staffSession.token,p_question_id:id,p_answer_text:answer_text,p_answer_image_url:answer_image_url});if(error)throw error;toast("回答を公開したよ！");await loadQueue();await loadFeed()}
 catch(err){toast(err.message||"回答できませんでした")}
 finally{btn.disabled=false}
}
loadFeed();
