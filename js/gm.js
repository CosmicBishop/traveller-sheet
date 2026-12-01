/* Traveller Sheet: the GM's library editor (Settings › GM mode shows the Library tab).
   It replaces the Obsidian Constructor: the same kinds of entries and fields, written straight into a
   library.json-shaped draft kept in this browser. Download it, put it in the site folder and push.
   It reuses the sheet's own lists (G, SLOTS, AMMO, EL, KNOWN…) so its choices always match what the sheet reads. */
(()=>{
const DRAFT_KEY="gmlib-v1",ON_KEY="gm-v1";
const TYPES=[["feat","Feats"],["origin-feature","Origin features"],["career-feature","Career features"],["career","Careers"],["origin","Origins"],
 ["action","Actions"],["weapon","Weapons"],["armor","Armor"],["item","Items"],["condition","Conditions"],["spell","Spells"],["crucible","Crucibles"],["journal","Journal"]];
const LABEL=Object.fromEntries(TYPES),ONE={feat:"feat","origin-feature":"origin feature","career-feature":"career feature",career:"career",origin:"origin",
 action:"action",weapon:"weapon",armor:"armor",item:"item",condition:"condition",spell:"spell",crucible:"crucible",journal:"journal entry"};
const ELN=EL.map(e=>e[0]),ATTRS=G.map(g=>g[0]),SKILLS=G.flatMap(g=>g[3]);
const STATS=["Max HP","Mechanical Armor","Chemical Armor","Energy Barrier","Movement","Initiative","Actions","Max Weight","Positive Duration","Negative Duration","Crit Range","Fumble Range"];
// Per-skill critical ranges, e.g. "Pistols Crit Range +4" (crit on 1–5) or "Pistols Fumble Range +2" (fumble on 98–100)
const CRITS=SKILLS.flatMap(s=>[s+" Crit Range",s+" Fumble Range"]);
const CHOICES={skill:SKILLS,ammo:AMMO,slot:SLOTS,kind:["Positive","Negative"],category:["Lore","Quest","NPC","Location","Handout"],status:["Active","Done","Failed"]};
// Fields per type: [key, kind, label]. Kinds: number, text, choose:<list>, parent:<type> (one linked entry), pick:<type> (several), bool
const FIELDS={
 "feat":[["Cost","number","Feat points (blank = 1)"],["Actions","pick:action","Actions it grants"]],
 "origin-feature":[["Origin_req","parent:origin","Granted by origin"],["Level_req","number","Unlocks at level"],["Actions","pick:action","Actions it grants"]],
 "career-feature":[["Career_req","parent:career","Granted by career"],["Level_req","number","Unlocks at level"],["Actions","pick:action","Actions it grants"]],
 "career":[["Features","pick:career-feature","Career features it grants"]],
 "origin":[["HP","number","Starting HP"],["Movement","number","Starting Movement (hex)"],["Features","pick:origin-feature","Origin features it grants"]],
 "action":[["Action_Cost","number","Actions it takes, of 3 a round (blank = 1, 0 = free)"],["Roll","choose:skill","Skill to roll (blank = no roll)"],
  ["Damage","text","Damage dice, e.g. 2d6+1"],["Range","text","Range"],["Uses","number","Uses per rest (blank = unlimited)"]],
 "weapon":[["In_Shop","bool","In the catalog (players can take it)"],["Skill","choose:skill","Skill"],["Damage","text","Damage dice (blank with no Skill = held, like a shield)"],["Range","text","Range"],
  ["Hands","number","Hands: 1, or 2 for two-handed (blank = 1)"],["MaxAmmo","number","Magazine size (blank = melee)"],["Ammo","choose:ammo","Ammo type"],
  ["Weight","number","Weight (lb)"],["Notes","text","Notes on the card"]],
 "armor":[["In_Shop","bool","In the catalog (players can take it)"],["Slot","choose:slot","Slot"],["Armor","number","Mechanical armor"],["Chemical","number","Chemical armor"],["Weight","number","Weight (lb)"],["Notes","text","Notes on the card"]],
 "item":[["In_Shop","bool","In the catalog (players can take it)"],["Weight","number","Weight (lb)"],["Notes","text","Notes on the card"],
  ["Heal","text","Heals when used: dice or a number, e.g. 2d6"],["Apply","parent:condition","Applies a condition when used"],["Action_Cost","number","Actions to use (blank = 1)"]],
 "condition":[["Kind","choose:kind","Positive or negative (blank = negative)"],["Duration","number","Rounds (blank = until cleared)"],
  ["Round_HP","text","HP each round, e.g. -1, +2, -1d4"]],
 "spell":[["School","text","School"],["Tier","number","Tier"],["Action_Cost","number","Actions to cast (blank = 1)"],["Damage","text","Damage dice, e.g. 2d6+1"],
  ...ELN.map(e=>[e+"_Cost","number",e+" cost"])],
 "crucible":ELN.map(e=>["Vis_"+e+"_Max","number","Max "+e+" vis"]),
 "journal":[["Category","choose:category","Category"],["Session","number","Session"],["Status","choose:status","Quest status (quests only)"],["Revealed","bool","Revealed to players"]]};
const WITH_BONUS=new Set(["feat","origin-feature","career-feature","career","origin","weapon","armor","condition"]);
const WITH_REQS=new Set(["feat","origin-feature","career-feature"]);
const DESC={journal:"What the players read…",condition:"What it does while active…",action:"What happens when it’s used…"};
const DICE=/^\s*(?:\d*d\d+|\d+)(?:\s*[+-]\s*(?:\d*d\d+|\d+))*/i;
const isDice=v=>{const m=String(v).match(DICE);return !!m&&/d/i.test(m[0])};
const clone=o=>JSON.parse(JSON.stringify(o));
const msg=t=>{$("#gmmsg").textContent=t};

// ---------- the draft ----------
let D=null,gtype="feat",gsel=-1,bRows=[],rRows=[],rowsFor="",renaming=null;
function blank(){return Object.fromEntries(TYPES.map(([k])=>[k,[]]))}
// Accept any library-shaped object: keep known types, entries that are objects with a name
function tidy(o){const d=blank();for(const[k]of TYPES)if(Array.isArray(o&&o[k]))d[k]=o[k].filter(e=>e&&typeof e==="object"&&String(e.name??"").trim()).map(e=>({...e,name:String(e.name)}));
 // The published library only holds revealed journal entries and drops the flag, so an entry without it was revealed
 d.journal.forEach(e=>{if(!("Revealed" in e))e.Revealed=true});return d}
// Features have their own "Unlocks at level" field, so their level isn't also a requirement row
const levelField=()=>(FIELDS[gtype]||[]).some(f=>f[0]==="Level_req");
// The first draft is a copy of the library the sheet has. If the Library tab opens before the site's library has
// loaded, that copy is empty; until the GM edits something, it's taken again once the library arrives.
let edited=false;
const empty=d=>Object.values(d).every(a=>!a.length);
function draft(){if(!D){const s=LS.get(DRAFT_KEY);if(s){D=tidy(s);edited=true}else D=tidy(clone(L.by||{}))}
 else if(!edited&&empty(D)&&Object.keys(L.all).length)D=tidy(clone(L.by));
 return D}
// Storage full: say so, as the sheet does for characters, rather than lose edits silently on the next reload
const saveDraft=()=>{edited=true;if(!LS.set(DRAFT_KEY,D))msg("!! Couldn’t save the draft: this browser’s storage is full. Use Back up draft now.")};
const list=()=>draft()[gtype];
const cur=()=>list()[gsel];
const names=t=>draft()[t].map(e=>e.name);

// ---------- bonus and requirement rows (kept while an entry is open, so a half-filled row isn't lost) ----------
function loadRows(){const e=cur(),k=gtype+"|"+gsel;if(rowsFor===k)return;rowsFor=k;
 bRows=e&&e.Bonuses&&typeof e.Bonuses==="object"?Object.entries(e.Bonuses).map(([t,v])=>({t,v})):[];
 rRows=[];if(!e)return;
 for(const[k2,v]of Object.entries(e)){if(!/_req$/.test(k2))continue;const w=k2.slice(0,-4),q=norm(w);
  if(q==="origin"||q==="career")continue;// shown as "Granted by"
  if(q==="level"){if(!levelField())rRows.push({k:"Level",v})}
  else if(q==="feat")[].concat(v).forEach(n=>rRows.push({k:"Feat",t:String(n)}));
  else{const a=ATTRS.find(x=>norm(x)===q),s=SKILLS.find(x=>norm(x)===q||norm(x.replace("&","and"))===q);
   rRows.push(a?{k:"Attribute",t:a,v}:{k:"Skill",t:s||w.replace(/_/g," "),v})}}}
function writeBonuses(){const e=cur(),m={};bRows.forEach(r=>{const v=Number(r.v);if(r.t&&v)m[r.t]=(m[r.t]||0)+v});
 if(Object.keys(m).length)e.Bonuses=m;else delete e.Bonuses}
function writeReqs(){const e=cur(),keepLevel=levelField();
 for(const k of Object.keys(e))if(/_req$/.test(k)&&!/^(origin|career)_req$/i.test(k)&&!(keepLevel&&/^level_req$/i.test(k)))delete e[k];
 const feats=[];rRows.forEach(r=>{const v=Number(r.v);
  if(r.k==="Level"&&v>0)e.Level_req=Math.max(v,e.Level_req||0);
  else if(r.k==="Feat"&&r.t)feats.push(r.t);
  else if((r.k==="Attribute"||r.k==="Skill")&&r.t&&r.v!==""&&!isNaN(v))e[r.t.replace(/[^A-Za-z0-9]+/g,"_")+"_req"]=v});
 if(feats.length)e.Feat_req=feats}

// ---------- links between entries ----------
// Fields that name another entry, and which type that entry is. A Features list points at the owner's own kind of feature.
const LINKS=[["Actions",()=>"action"],["Features",g=>g==="career"?"career-feature":"origin-feature"],["Origin_req",()=>"origin"],
 ["Career_req",()=>"career"],["Feat_req",()=>"feat"],["Apply",()=>"condition"]];
// Every entry whose link fields name this one: [{g, i, e, field}]
function usedBy(t,name){const d=draft(),out=[],q=norm(name);
 for(const[g]of TYPES)d[g].forEach((e,i)=>{for(const[f,tgt]of LINKS)if(tgt(g)===t&&[].concat(e[f]||[]).some(n=>norm(nm(String(n)))===q))out.push({g,i,e,field:f})});
 return out}
// Swap one name for another in those fields (to "" removes it); a field left empty is dropped
function relink(t,from,to){let n=0;
 for(const{e,field}of usedBy(t,from)){const v=[].concat(e[field]).flatMap(x=>norm(nm(String(x)))===norm(from)?(to?[to]:[]):[x]);n++;
  if(v.length)e[field]=v;else delete e[field]}
 return n}
// Types characters keep by name in their own saves, which the editor can't reach
const ON_SHEETS=new Set(["feat","origin","career","weapon","armor","item","condition","spell","crucible"]);

// ---------- checks: what the sheet won't use as written ----------
function checks(){const d=draft(),out=[],owner={};
 const add=(t,i,m)=>out.push({t,i,m});
 for(const[t]of TYPES)if(t!=="journal")d[t].forEach((e,i)=>{(owner[norm(e.name)]||=[]).push([t,i])});
 for(const[t]of TYPES)d[t].forEach((e,i)=>{
  // (old Obsidian [[Name|alias]] links count as the plain name, the way the sheet reads them)
  const has=(g,n)=>d[g].some(x=>norm(x.name)===norm(nm(String(n))));
  if(t!=="journal"&&owner[norm(e.name)].length>1)add(t,i,`the name is also used by ${owner[norm(e.name)].filter(([g,j])=>g!==t||j!==i).map(([g])=>ONE[g]).join(", ")}; the sheet only keeps one`);
  if(e.Skill!=null&&!SKILLS.includes(e.Skill))add(t,i,`Skill “${e.Skill}” isn’t on the sheet, so attacks can’t roll`);
  if(e.Roll!=null&&!SKILLS.includes(e.Roll))add(t,i,`Roll “${e.Roll}” isn’t on the sheet, so it can’t roll`);
  if(e.Damage!=null&&String(e.Damage).trim()&&!isDice(e.Damage))add(t,i,`Damage “${e.Damage}” doesn’t start with dice like 2d6+1, so it won’t auto-roll`);
  if(t==="weapon"&&e.Damage&&!e.Skill)add(t,i,"no Skill, so it attacks with One-Handed");
  if(e.Hands!=null&&e.Hands!==1&&e.Hands!==2)add(t,i,`Hands should be 1 or 2, not ${e.Hands}`);
  if(e.Heal!=null&&String(e.Heal).trim()&&!hpAmount(e.Heal))add(t,i,`Heal “${e.Heal}” isn’t dice or a number, like 2d6 or 5`);
  if(e.Round_HP!=null&&String(e.Round_HP).trim()&&!hpAmount(e.Round_HP))add(t,i,`HP each round “${e.Round_HP}” isn’t like -1, +2 or -1d4`);
  for(const n of [].concat(e.Apply||[]))if(!has("condition",n))add(t,i,`applies the condition “${n}”, which doesn’t exist`);
  if(t==="condition"&&e.Kind!=null&&!["Positive","Negative"].includes(e.Kind))add(t,i,`Kind should be Positive or Negative, not “${e.Kind}”; the sheet treats it as Negative`);
  if(typeof e.Action_Cost==="number"&&e.Action_Cost>3)add(t,i,`takes ${e.Action_Cost} actions; only characters with an Actions bonus can use it`);
  for(const n of [].concat(e.Actions||[]))if(!has("action",n))add(t,i,`grants the action “${n}”, which doesn’t exist`);
  if(t==="career"||t==="origin")for(const n of [].concat(e.Features||[]))if(!has(t+"-feature",n))add(t,i,`lists the feature “${n}”, which doesn’t exist`);
  for(const[f,g]of [["Origin_req","origin"],["Career_req","career"],["Feat_req","feat"]])for(const n of [].concat(e[f]||[]))if(!has(g,n))add(t,i,`requires the ${ONE[g]} “${n}”, which doesn’t exist, so it can never unlock`);
  for(const k of Object.keys(e.Bonuses||{}))if(!KNOWN.has(norm(k)))add(t,i,`the bonus “${k}” isn’t something the sheet knows, so it’s ignored`);
  if(t==="action"&&!["feat","origin-feature","career-feature"].some(g=>d[g].some(f=>[].concat(f.Actions||[]).some(n=>norm(n)===norm(e.name)))))
   add(t,i,"no feat or feature grants it yet, so no one can use it");
  if(t==="journal"&&e.Revealed!==true)add(t,i,"not revealed, so it stays out of the download");
  // A feature reaches characters through its origin/career (Granted by) or that origin/career's Features list
  if(t==="origin-feature"||t==="career-feature"){const p=t.split("-")[0],req=p==="origin"?"Origin_req":"Career_req";
   if(!(e[req]&&[].concat(e[req]).length)&&!d[p].some(o=>[].concat(o.Features||[]).some(n=>norm(nm(String(n)))===norm(e.name))))
    add(t,i,`no ${p} grants it (no “Granted by”, and no ${p} lists it), so no one can get it`)}
  // Requirements the sheet doesn't understand are ignored there, so flag them (e.g. a misspelt attribute)
  for(const k of Object.keys(e))if(/_req$/.test(k)){const q=norm(k.slice(0,-4));
   if(!["level","origin","career","feat"].includes(q)&&!ATTRS.some(a=>norm(a)===q)&&!SKILLS.some(s=>norm(s)===q||norm(s.replace("&","and"))===q))
    add(t,i,`the requirement “${k}” isn’t Level, an attribute, a skill, a feat, an origin or a career, so the sheet ignores it`)}});
 return out}

// ---------- the library players get: tidy, sorted, hidden journal entries left out ----------
function published(){const d=clone(draft()),o={};
 for(const[t]of TYPES){o[t]=d[t].map(e=>{for(const[k,v]of Object.entries(e))if(v==null||v===""||(Array.isArray(v)&&!v.length))delete e[k];return e})
  .sort((a,b)=>a.name.localeCompare(b.name));
  if(t==="journal")o[t]=o[t].filter(e=>e.Revealed===true).map(({Revealed,...r})=>r)}
 return o}

// ---------- drawing ----------
function control(e,[k,kind,label]){const v=e[k],id="gmf-"+k;
 const wrap=c=>`<label class="f" for="${id}"><span>${esc(label)}</span>${c}</label>`;
 if(kind==="number")return wrap(`<input type="number" id="${id}" data-gmk="${k}" data-gmt="number" value="${v??""}">`);
 if(kind==="text"){const sug=[...new Set(list().map(x=>x[k]).filter(x=>x!=null&&x!==""))];
  return wrap(`<input type="text" id="${id}" data-gmk="${k}" value="${esc(v??"")}"${sug.length?` list="${id}-l"`:""}>`+(sug.length?`<datalist id="${id}-l">${sug.map(s=>`<option value="${esc(s)}">`).join("")}</datalist>`:""))}
 if(kind==="bool")return `<label class="btn gmbool"><input type="checkbox" data-gmk="${k}" data-gmt="bool"${v===true?" checked":""}> ${esc(label)}</label>`;
 // A "Granted by" naming several origins/careers (the sheet allows that) is shown as tick boxes, so none are lost
 if(kind.startsWith("parent:")&&[].concat(v||[]).length>1){const all=names(kind.slice(7)),chosen=[].concat(v).map(String);
  return `<div class="gmsec"><b>${esc(label)}</b><div class="gmpicks">${[...new Set([...all,...chosen])].map(n=>`<label class="btn"><input type="checkbox" data-gmpick="${k}" value="${esc(n)}"${chosen.some(c=>norm(c)===norm(n))?" checked":""}> ${esc(n)}</label>`).join("")}</div></div>`}
 if(kind.startsWith("choose:")||kind.startsWith("parent:")){const parent=kind.startsWith("parent:"),opts=parent?names(kind.slice(7)):CHOICES[kind.slice(7)],val=parent?[].concat(v||[])[0]||"":v??"";
  return wrap(`<select id="${id}" data-gmk="${k}" data-gmt="${parent?"parent":"choose"}"><option value="">—</option>${opts.map(o=>`<option${o===val?" selected":""}>${esc(o)}</option>`).join("")}${val&&!opts.includes(val)?`<option selected>${esc(val)}</option>`:""}</select>`)}
 return ""}
function picks(e,[k,kind,label]){const g=kind.slice(5),all=names(g),chosen=[].concat(e[k]||[]).map(String),opts=[...new Set([...all,...chosen])];
 return `<div class="gmsec"><b>${esc(label)}</b>${opts.length?`<div class="gmpicks">${opts.map(n=>`<label class="btn"><input type="checkbox" data-gmpick="${k}" value="${esc(n)}"${chosen.some(c=>norm(c)===norm(n))?" checked":""}> ${esc(n)}${all.includes(n)?"":" (missing)"}</label>`).join("")}</div>`
  :`<div class="sub" style="margin:0">No ${LABEL[g].toLowerCase()} yet. Make one with the type list above, then tick it here.</div>`}</div>`}
const targetOpts=sel=>[["Attributes",ATTRS],["Stats",STATS],["Skills",SKILLS],["Skill critical ranges",CRITS]].map(([g,a])=>`<optgroup label="${g}">${a.map(o=>`<option${o===sel?" selected":""}>${esc(o)}</option>`).join("")}</optgroup>`).join("");
function render(){if(tab!=="gm")return;const d=draft(),q=norm($("#gmq").value||""),W=checks();
 $("#gmtype").innerHTML=TYPES.map(([k,l])=>`<option value="${k}"${k===gtype?" selected":""}>${l} (${d[k].length})</option>`).join("");
 const items=list().map((e,i)=>({e,i})).filter(({e})=>!q||norm(e.name+" "+(e.Description||"")).includes(q)).sort((a,b)=>a.e.name.localeCompare(b.e.name));
 if(!list()[gsel])gsel=items.length?items[0].i:-1;
 {const n=Object.values(d).reduce((a,x)=>a+x.length,0);$("#gmcount").textContent=`${n} entr${n===1?"y":"ies"} in the draft`}
 setHTML($("#gmlist"),items.map(({e,i})=>{const n=W.filter(w=>w.t===gtype&&w.i===i).length;
  return `<div class="tank it${i===gsel?" sel":""}" data-gmsel="${i}" role="button" tabindex="0" aria-pressed="${i===gsel}"><div class="tl"><span>${esc(e.name)}${e.In_Shop===true?` <small class="up" title="In the catalog">◆</small>`:""}</span>${n?`<small class="dn">!! ${n}</small>`:""}</div></div>`}).join("")
  ||`<div class="sub">${list().length?"Nothing matches.":`No ${LABEL[gtype].toLowerCase()} yet. Press + New.`}</div>`);
 const e=cur();loadRows();
 // Note the name links point at when a different entry is opened (finishRename moves them if it changes)
 if(e&&(!renaming||renaming.t!==gtype||renaming.i!==gsel))renaming={t:gtype,i:gsel,name:e.name};
 if(!e){setHTML($("#gmform"),`<div class="tank"><div class="sub" style="margin:0">Pick an entry, or press + New.</div></div>`);}
 else{const specs=FIELDS[gtype]||[],mine=W.filter(w=>w.t===gtype&&w.i===gsel);
  setHTML($("#gmform"),`<div class="tank gmf"><div class="tl"><b>${esc(ONE[gtype].replace(/^./,c=>c.toUpperCase()))}</b><span><button data-gmdup>Duplicate</button> <button data-gmdel>Delete</button></span></div>`+
   `<label class="f" for="gmf-name"><span>Name</span><input type="text" id="gmf-name" data-gmk="name" value="${esc(e.name)}" maxlength="80"></label>`+
   `<div class="gmgrid">${specs.filter(s=>!s[1].startsWith("pick:")).map(s=>control(e,s)).join("")}</div>`+
   specs.filter(s=>s[1].startsWith("pick:")).map(s=>picks(e,s)).join("")+
   (WITH_REQS.has(gtype)?`<div class="gmsec"><b>Requirements</b>${rRows.map((r,i)=>`<div class="gmrow"><select data-gmr="${i}" data-gmrf="k" aria-label="Requirement kind">${(levelField()?["Attribute","Skill","Feat"]:["Level","Attribute","Skill","Feat"]).map(o=>`<option${o===r.k?" selected":""}>${o}</option>`).join("")}</select>`+
     (r.k==="Level"?"":`<select data-gmr="${i}" data-gmrf="t" aria-label="Requirement"><option value="">—</option>${(()=>{const l=r.k==="Attribute"?ATTRS:r.k==="Skill"?SKILLS:names("feat");return l.map(o=>`<option${o===r.t?" selected":""}>${esc(o)}</option>`).join("")+(r.t&&!l.includes(r.t)?`<option selected>${esc(r.t)}</option>`:"")})()}</select>`)+
     (r.k==="Feat"?"":`<input type="number" data-gmr="${i}" data-gmrf="v" value="${r.v??""}" placeholder="${r.k==="Skill"?"base %":"value"}" aria-label="Value">`)+
     `<button data-gmrdel="${i}" aria-label="Remove requirement">×</button></div>`).join("")}<div class="sub" style="margin:0">Attributes use the score, skills their base %.</div><button data-gmradd>+ Requirement</button></div>`:"")+
   (WITH_BONUS.has(gtype)?`<div class="gmsec"><b>Bonuses</b>${bRows.map((r,i)=>`<div class="gmrow"><select data-gmb="${i}" data-gmbf="t" aria-label="Bonus to"><option value="">—</option>${targetOpts(r.t)}${r.t&&![...ATTRS,...STATS,...SKILLS,...CRITS].includes(r.t)?`<option selected>${esc(r.t)}</option>`:""}</select><input type="number" data-gmb="${i}" data-gmbf="v" value="${r.v??""}" placeholder="+1" aria-label="Amount"><button data-gmbdel="${i}" aria-label="Remove bonus">×</button></div>`).join("")}<button data-gmbadd>+ Bonus</button></div>`:"")+
   `<label class="f" for="gmf-desc"><span>Description</span><textarea id="gmf-desc" data-gmk="Description" rows="5" placeholder="${esc(DESC[gtype]||"What it does, flavour text…")}">${esc(e.Description??e.Effect??"")}</textarea></label>`+
   (()=>{const u=usedBy(gtype,e.name),verb={Actions:"Granted by",Features:"Listed by",Origin_req:"Required by",Career_req:"Required by",Feat_req:"Required by",Apply:"Applied by"};
    return u.length?`<div class="sub gmused" style="margin:0">${[...new Set(u.map(x=>verb[x.field]))].map(v=>`${v} `+u.filter(x=>verb[x.field]===v).map(x=>`<button class="linkish" data-gmgo="${x.g}|${x.i}">${esc(x.e.name)}</button>`).join(", ")).join(" · ")}</div>`:""})()+
   (mine.length?`<div class="gmwarn">${mine.map(w=>`<div class="dn">!! ${esc(w.m)}</div>`).join("")}</div>`:`<div class="sub up" style="margin:6px 0 0">✓ The sheet reads this as written.</div>`)+`</div>`);
  // A textarea keeps what was typed when redrawn; set it when another entry is opened
  const ta=$("#gmf-desc");if(ta&&document.activeElement!==ta)ta.value=e.Description??e.Effect??""}
 $("#gmwcount").textContent=W.length?`${W.length} to look at`:"all clear";
 setHTML($("#gmwarn"),W.length?W.map(w=>`<div><button class="linkish" data-gmgo="${w.t}|${w.i}">${esc(draft()[w.t][w.i].name)}</button> <small>(${esc(ONE[w.t])})</small>: ${esc(w.m)}</div>`).join(""):"✓ Everything matches what the sheet reads.")}

// ---------- editing ----------
const select=(t,i)=>{gtype=t;gsel=i;rowsFor="";renaming=null;render()};
// Renaming: the name links point at, noted when an entry is opened (render). Links follow once the new name is
// finished (on leaving the field), not letter by letter, so a half-typed name can't grab another entry's links.
function finishRename(){const r=renaming;renaming=null;if(!r)return;const x=draft()[r.t][r.i];if(!x)return;
 const to=x.name.trim(),from=r.name;
 // A rename that can't stand puts the old name back, so the entry, its name and its links always agree
 const undo=m=>{x.name=from;saveDraft();render();msg(m)};
 if(!to){undo(`An entry needs a name, so it’s still called “${from}”.`);return}
 if(norm(to)===norm(from))return;
 if(draft()[r.t].some((y,j)=>j!==r.i&&norm(y.name)===norm(to))){undo(`Another ${ONE[r.t]} is already called “${to}”, so this one is still “${from}”. Pick a different name.`);return}
 const n=relink(r.t,from,to);saveDraft();render();
 msg(`Renamed “${from}” to “${to}”`+(n?`, and updated ${n} entr${n===1?"y that uses":"ies that use"} it.`:".")+(ON_SHEETS.has(r.t)?" Characters that already have it keep the old name on their sheets.":""))}
document.addEventListener("input",e=>{const t=e.target,d=t.dataset;if(!t.closest||!t.closest('[data-tab="gm"]'))return;
 if(t.id==="gmq"){render();return}
 const x=cur();if(!x)return;
 if(d.gmk&&d.gmt!=="bool"&&d.gmt!=="parent"&&d.gmt!=="choose"){
  if(d.gmk==="name"){x.name=t.value}
  else if(d.gmt==="number"){if(t.value==="")delete x[d.gmk];else x[d.gmk]=Number(t.value)}
  else if(d.gmk==="Description"){x.Description=t.value;delete x.Effect}
  else{if(t.value==="")delete x[d.gmk];else x[d.gmk]=t.value}
  saveDraft();render()}
 else if(d.gmb!==undefined){bRows[+d.gmb][d.gmbf]=t.value;writeBonuses();saveDraft();render()}
 else if(d.gmr!==undefined&&d.gmrf==="v"){rRows[+d.gmr].v=t.value;writeReqs();saveDraft();render()}});
document.addEventListener("change",e=>{const t=e.target,d=t.dataset;
 if(t.id==="gmmode"){LS.set(ON_KEY,t.checked);showTabBtn();if(!t.checked&&tab==="gm"){tab="char";showTab()}update();return}
 if(!t.closest||!t.closest('[data-tab="gm"]'))return;
 if(t.id==="gmf-name"){finishRename();return}
 if(t.id==="gmtype"){select(t.value,-1);return}
 if(t.id==="gmfile"){const f=t.files[0];t.value="";if(!f)return;
  f.text().then(s=>{let o;try{o=JSON.parse(s)}catch(err){msg(`Couldn’t read ${f.name}.`);return}
   // A library has at least one list of entries by type; a character file or anything else is turned away
   if(!o||typeof o!=="object"||Array.isArray(o)||!TYPES.some(([k])=>Array.isArray(o[k]))){msg(`${f.name} isn’t a library (it may be a character file).`);return}
   if(!confirm(`Replace the draft with ${f.name}?`))return;D=tidy(o);saveDraft();select(gtype,-1);msg(`Opened ${f.name}.`)});return}
 const x=cur();if(!x)return;
 // Revealed is kept as an explicit false: a missing flag means "revealed" for entries from the published library
 if(d.gmt==="bool"){if(t.checked)x[d.gmk]=true;else if(d.gmk==="Revealed")x[d.gmk]=false;else delete x[d.gmk]}
 else if(d.gmt==="choose"){if(t.value)x[d.gmk]=t.value;else delete x[d.gmk]}
 else if(d.gmt==="parent"){if(t.value)x[d.gmk]=[t.value];else delete x[d.gmk]}
 else if(d.gmpick){const s=new Set([].concat(x[d.gmpick]||[]).map(String));if(t.checked)s.add(t.value);else[...s].forEach(n=>{if(norm(n)===norm(t.value))s.delete(n)});
  if(s.size)x[d.gmpick]=[...s];else delete x[d.gmpick]}
 else if(d.gmb!==undefined){bRows[+d.gmb][d.gmbf]=t.value;writeBonuses()}
 else if(d.gmr!==undefined){const r=rRows[+d.gmr];r[d.gmrf]=t.value;if(d.gmrf==="k"){r.t="";r.v=""}writeReqs()}
 else return;
 saveDraft();render()});
document.addEventListener("click",e=>{const g=e.target.closest&&e.target.closest("[data-gmsel],[data-gmdel],[data-gmdup],[data-gmbadd],[data-gmbdel],[data-gmradd],[data-gmrdel],[data-gmgo],#gmnew,#gmtry,#gmdl,#gmbk,#gmreset,[data-go=\"gm\"]");
 if(!g)return;const d=g.dataset;
 if(d.go==="gm"){setTimeout(render);return}
 if(d.gmsel!==undefined){select(gtype,+d.gmsel);return}
 if(d.gmgo){const[t,i]=d.gmgo.split("|");$("#gmq").value="";select(t,+i);window.scrollTo(0,0);return}
 if(g.id==="gmnew"){const n={name:`New ${ONE[gtype]}`};if(gtype==="journal")n.Revealed=false;/* new journal entries start hidden */list().push(n);saveDraft();$("#gmq").value="";select(gtype,list().length-1);
  const f=$("#gmf-name");if(f){f.focus();f.select()}return}
 if(g.id==="gmtry"){const r=setLib(published());LIBSRC="GM draft, until the sheet is reopened";update();msg(`This sheet now uses the draft (${r.n} entries). Reopen the sheet to go back to the published library.`);return}
 if(g.id==="gmdl"){const W=checks().filter(w=>!/stays out of the download/.test(w.m));
  msg(`Downloaded ${download("library.json",published())}. Put it in the traveller-sheet folder and push.`+(W.length?` ${W.length} check${W.length===1?"":"s"} still to look at.`:""));return}
 if(g.id==="gmbk"){msg(`Downloaded ${download("library-draft.json",draft())}, including journal entries that aren’t revealed.`);return}
 if(g.id==="gmreset"){if(!confirm("Throw away the draft and start again from the library the site publishes?"))return;
  (async()=>{let o=null;try{const r=await fetch("library.json",{cache:"no-cache"});if(r.ok)o=JSON.parse(await r.text())}catch(err){}
   D=tidy(o||clone(L.by||{}));saveDraft();select(gtype,-1);msg(o?"Started again from the site’s library.":"Couldn’t reach the site, so started again from the library this sheet has.")})();return}
 const x=cur();if(!x)return;
 // Deleting something still in use names who uses it, and takes it out of them too so nothing is left pointing at it
 // (If another entry of this type has the same name, the links are still good for it, so they stay)
 if(d.gmdel!==undefined){const twin=list().some((y,j)=>j!==gsel&&norm(y.name)===norm(x.name)),u=twin?[]:usedBy(gtype,x.name);
  if(!confirm(u.length?`“${x.name}” is used by ${u.map(y=>y.e.name).join(", ")}. Delete it and take it out of ${u.length===1?"that entry":"those entries"}?`:`Delete “${x.name}” from the draft?`))return;
  const n=u.length?relink(gtype,x.name,""):0;list().splice(gsel,1);saveDraft();select(gtype,-1);
  msg(`Deleted ${x.name}`+(n?` and took it out of ${n} entr${n===1?"y":"ies"}.`:".")+(ON_SHEETS.has(gtype)?" Characters that already have it keep it on their sheets.":""));return}
 if(d.gmdup!==undefined){const c=clone(x);c.name=x.name+" copy";list().push(c);saveDraft();select(gtype,list().length-1);return}
 if(d.gmbadd!==undefined)bRows.push({t:"",v:""});
 else if(d.gmbdel!==undefined){bRows.splice(+d.gmbdel,1);writeBonuses()}
 else if(d.gmradd!==undefined)rRows.push(levelField()?{k:"Attribute",t:"",v:""}:{k:"Level",v:""});
 else if(d.gmrdel!==undefined){rRows.splice(+d.gmrdel,1);writeReqs()}
 saveDraft();render()});
document.addEventListener("keydown",e=>{const d=e.target.dataset;if((e.key==="Enter"||e.key===" ")&&d&&d.gmsel!==undefined){e.preventDefault();select(gtype,+d.gmsel)}});

// ---------- GM mode ----------
function showTabBtn(){const on=LS.get(ON_KEY)===true;$("#gmtab").hidden=!on;$("#gmmode").checked=on}
showTabBtn();
// The editor open in another tab or the installed app saved the draft: take its version instead of overwriting it later
window.addEventListener("storage",e=>{if(e.key!==DRAFT_KEY||!e.newValue)return;try{D=tidy(JSON.parse(e.newValue));edited=true;rowsFor="";renaming=null;render();msg("The draft was changed in another window; showing that version.")}catch(err){}});
})();
