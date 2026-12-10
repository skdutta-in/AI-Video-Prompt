const CONFIG_FILES = ["settings","movements","transitions","compatibility","presets","prompt-templates"];
const state = {config:{}, actions:[], generated:"", timelineText:"", editingIndex:null};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const getMovement = id => state.config.movements.movements.find(m => m.id === id);
const optionLabel = value => String(value).replaceAll("_"," ").replace(/\b\w/g, c => c.toUpperCase());

async function loadConfig(){
  const loaded = await Promise.all(CONFIG_FILES.map(async name => {
    const response = await fetch(`config/${name}.json`);
    if(!response.ok) throw new Error(`Could not load config/${name}.json`);
    return [name.replaceAll("-","_"), await response.json()];
  }));
  loaded.forEach(([key,value]) => state.config[key] = value);
  init();
}
function init(){
  populatePresets(); populateCategories(); populateDurations(); buildGlobalSettings();
  $("naturalVariation").checked = state.config.settings.defaults.natural_movement_variation;
  $("includeNegative").addEventListener("change", renderNegative);
  $("categorySelect").addEventListener("change", populateMovements);
  $("movementSelect").addEventListener("change", renderAddOptions);
  $("addMovementBtn").addEventListener("click", addMovement);
  $("videoDuration").addEventListener("change", renderTimeline);
  $("loadPresetBtn").addEventListener("click", loadPreset);
  $("newSequenceBtn").addEventListener("click", newSequence);
  $("clearTimelineBtn").addEventListener("click", clearTimeline);
  $("generateBtn").addEventListener("click", generatePrompt);
  $("copyPromptBtn").addEventListener("click", () => copyText(state.generated));
  $("copyTimelineBtn").addEventListener("click", () => copyText(state.timelineText));
  $("exportJsonBtn").addEventListener("click", exportSequence);
  $("importJsonInput").addEventListener("change", importSequence);
  $("editForm").addEventListener("submit", saveEdit);
  renderTimeline();
}
function populatePresets(){
  $("presetSelect").innerHTML = '<option value="">Choose a preset…</option>' + state.config.presets.presets.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join("");
}
function populateCategories(){
  $("categorySelect").innerHTML = state.config.movements.categories.map(c=>`<option value="${c.id}">${esc(c.label)}</option>`).join("");
  populateMovements();
}
function populateMovements(){
  const cat = $("categorySelect").value;
  const list = state.config.movements.movements.filter(m=>m.category===cat);
  $("movementSelect").innerHTML = list.map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join("");
  renderAddOptions();
}
function populateDurations(){
  $("videoDuration").innerHTML = state.config.settings.video_durations_seconds.map(n=>`<option value="${n}" ${n===state.config.settings.defaults.video_duration_seconds?"selected":""}>${n} seconds</option>`).join("");
}
function buildGlobalSettings(){
  const groups = [
    ["movement_style","Movement style"],["movement_intensity","Movement intensity"],["movement_speed","Movement speed"],
    ["transition_smoothness","Transition smoothness"],["body_coordination","Body coordination"],["motion_realism","Motion realism"],
    ["action_continuity","Action continuity"]
  ];
  $("globalSettings").innerHTML = groups.map(([key,label])=>{
    const opts=state.config.settings.global_options[key];
    return `<label class="field">${label}<select data-setting="${key}">${opts.map(o=>`<option value="${o.id}" ${o.id===state.config.settings.defaults[key]?"selected":""}>${esc(o.label)}</option>`).join("")}</select></label>`;
  }).join("");
}
function optionValues(def){
  const values=Array.isArray(def)?def:(def?.values||[]);
  return values.map(v=>typeof v==="object"?v.value:v);
}
function renderOptionFields(container, movement, values={}){
  container.innerHTML = Object.entries(movement.options||{}).map(([key,def])=>{
    const vals=optionValues(def);
    if(!vals.length)return "";
    const selected=values[key] ?? vals[0];
    return `<label class="field">${esc(optionLabel(key))}<select data-action-option="${esc(key)}">${vals.map(v=>`<option value="${esc(v)}" ${String(v)===String(selected)?"selected":""}>${esc(optionLabel(v))}</option>`).join("")}</select></label>`;
  }).join("");
}
function readOptions(container){
  return Object.fromEntries([...container.querySelectorAll("[data-action-option]")].map(el=>[el.dataset.actionOption,el.value]));
}
function renderAddOptions(){
  const m=getMovement($("movementSelect").value);
  if(!m)return;
  $("movementDescription").textContent=m.description;
  renderOptionFields($("addOptions"),m);
}
function addMovement(){
  const m=getMovement($("movementSelect").value); if(!m)return;
  state.actions.push({movement_id:m.id,duration:m.duration.default,options:readOptions($("addOptions")),transition_id:state.config.transitions.default.id});
  renderTimeline(); clearGenerated();
}
function currentDuration(){return Number($("videoDuration").value);}
function getGlobalSettings(){
  return Object.fromEntries([...document.querySelectorAll("[data-setting]")].map(el=>[el.dataset.setting,el.value]));
}
function renderTimeline(){
  const total=state.actions.reduce((sum,a)=>sum+Number(a.duration),0);
  const max=currentDuration();
  $("totalDuration").textContent=`${total.toFixed(1)}s / ${max}s`;
  $("totalDuration").style.color=total>max?"#ad4336":"";
  $("actionCount").textContent=`${state.actions.length} action${state.actions.length===1?"":"s"}`;
  if(!state.actions.length){
    $("timelineTrack").innerHTML='<div class="empty-state"><div class="empty-icon">＋</div><strong>Your timeline is empty</strong><span>Add movements from the library or load a preset.</span></div>';
  } else {
    let cursor=0;
    $("timelineTrack").innerHTML=state.actions.map((a,i)=>{
      const m=getMovement(a.movement_id); const start=cursor; cursor+=Number(a.duration);
      const opts=Object.entries(a.options||{}).map(([k,v])=>`${optionLabel(k)}: ${optionLabel(v)}`).join(" · ");
      return `<article class="timeline-card"><div class="time-chip">${start.toFixed(1)}–${cursor.toFixed(1)}s</div><div class="action-main"><strong>${i+1}. ${esc(m?.name||a.movement_id)}</strong><small>${esc(opts||m?.description||"")}</small></div><div class="action-tools"><button class="icon-button" title="Move up" data-move-up="${i}" ${i===0?"disabled":""}>↑</button><button class="icon-button" title="Move down" data-move-down="${i}" ${i===state.actions.length-1?"disabled":""}>↓</button><button class="icon-button" title="Edit" data-edit="${i}">✎</button><button class="icon-button" title="Duplicate" data-duplicate="${i}">⧉</button><button class="icon-button" title="Delete" data-delete="${i}">×</button></div></article>`;
    }).join("");
    $("timelineTrack").querySelectorAll("[data-move-up]").forEach(b=>b.onclick=()=>moveAction(+b.dataset.moveUp,-1));
    $("timelineTrack").querySelectorAll("[data-move-down]").forEach(b=>b.onclick=()=>moveAction(+b.dataset.moveDown,1));
    $("timelineTrack").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>openEdit(+b.dataset.edit));
    $("timelineTrack").querySelectorAll("[data-duplicate]").forEach(b=>b.onclick=()=>duplicateAction(+b.dataset.duplicate));
    $("timelineTrack").querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteAction(+b.dataset.delete));
  }
  validateTimeline(total,max);
}
function moveAction(i,delta){const j=i+delta;if(j<0||j>=state.actions.length)return;[state.actions[i],state.actions[j]]=[state.actions[j],state.actions[i]];renderTimeline();clearGenerated();}
function duplicateAction(i){state.actions.splice(i+1,0,JSON.parse(JSON.stringify(state.actions[i])));renderTimeline();clearGenerated();}
function deleteAction(i){state.actions.splice(i,1);renderTimeline();clearGenerated();}
function validateTimeline(total,max){
  const messages=[]; const rules=state.config.compatibility.rules;
  if(total>max)messages.push({type:"error",text:`Timeline is ${ (total-max).toFixed(1)} seconds longer than the selected video duration. Shorten actions or increase the video duration.`});
  let posture="standing";
  state.actions.forEach((a,i)=>{
    const m=getMovement(a.movement_id); if(!m)return;
    const valid=m.starting_posture.includes(posture);
    if(!valid)messages.push({type:"warning",text:`Action ${i+1} — ${m.name}: expected ${m.starting_posture.join(" or ")} posture, but the previous action ends in ${posture}. Consider adding a prerequisite or changing the sequence.`});
    posture=(m.ending_posture||[posture])[0];
  });
  const conflicts=state.config.compatibility.conflict_groups;
  conflicts.forEach(group=>{
    const hits=state.actions.map((a,i)=>({a,i})).filter(x=>group.movement_ids.includes(x.a.movement_id));
    if(hits.length>1)messages.push({type:"warning",text:group.message});
  });
  if(!messages.length && state.actions.length)messages.push({type:"ok",text:"No timeline issues detected. Review the sequence for the movement you intend."});
  $("validationMessages").innerHTML=messages.map(m=>`<div class="validation ${m.type}">${esc(m.text)}</div>`).join("");
}
function openEdit(i){
  const a=state.actions[i],m=getMovement(a.movement_id);state.editingIndex=i;
  $("editTitle").textContent=m.name;$("editDescription").textContent=m.description;
  $("editDuration").value=a.duration;
  renderOptionFields($("editOptions"),m,a.options);
  $("editTransition").innerHTML=state.config.transitions.options.map(t=>`<option value="${t.id}" ${t.id===a.transition_id?"selected":""}>${esc(t.label)}</option>`).join("");
  $("editDialog").showModal();
}
function saveEdit(e){
  if(e.submitter?.value!=="save")return;
  e.preventDefault();
  const i=state.editingIndex,a=state.actions[i],m=getMovement(a.movement_id),d=Number($("editDuration").value);
  if(!Number.isFinite(d)||d<m.duration.min||d>m.duration.max){alert(`Duration must be between ${m.duration.min} and ${m.duration.max} seconds.`);return;}
  a.duration=d;a.options=readOptions($("editOptions"));a.transition_id=$("editTransition").value;
  $("editDialog").close();renderTimeline();clearGenerated();
}
function loadPreset(){
  const preset=state.config.presets.presets.find(p=>p.id===$("presetSelect").value);
  if(!preset){alert("Choose a preset first.");return;}
  state.actions=JSON.parse(JSON.stringify(preset.timeline));
  $("videoDuration").value=String(preset.duration_seconds);
  Object.entries(preset.global_settings||{}).forEach(([k,v])=>{const el=document.querySelector(`[data-setting="${k}"]`);if(el)el.value=v;});
  renderTimeline();clearGenerated();
}
function newSequence(){state.actions=[];$("presetSelect").value="";renderTimeline();clearGenerated();}
function clearTimeline(){if(!state.actions.length)return;if(confirm("Clear all timeline actions?"))newSequence();}
function getSettingInstruction(key,id){
  return state.config.settings.global_options[key].find(o=>o.id===id)?.instruction||"";
}
function actionOptionText(options){
  return Object.entries(options||{}).map(([k,v])=>`${optionLabel(k)}: ${optionLabel(v)}.`).join(" ");
}
function generatePrompt(){
  if(!state.actions.length){alert("Add at least one movement before generating a prompt.");return;}
  const total=state.actions.reduce((s,a)=>s+Number(a.duration),0),duration=currentDuration();
  if(total>duration){alert("The timeline exceeds the selected video duration. Please shorten it or choose a longer duration.");return;}
  const t=state.config.prompt_templates,settings=getGlobalSettings();
  const globalInstruction=`Overall movement style: ${settings.movement_style}. ${getSettingInstruction("movement_style",settings.movement_style)} Movement intensity: ${settings.movement_intensity}. ${getSettingInstruction("movement_intensity",settings.movement_intensity)} Movement pace: ${settings.movement_speed}. ${getSettingInstruction("movement_speed",settings.movement_speed)} Transition quality: ${settings.transition_smoothness}. ${getSettingInstruction("transition_smoothness",settings.transition_smoothness)} Body coordination: ${settings.body_coordination}. ${getSettingInstruction("body_coordination",settings.body_coordination)} Motion treatment: ${settings.motion_realism}. ${getSettingInstruction("motion_realism",settings.motion_realism)} ${getSettingInstruction("action_continuity",settings.action_continuity)}`;
  let cursor=0;const timeline=[];
  state.actions.forEach((a,i)=>{
    const m=getMovement(a.movement_id),start=cursor;cursor+=Number(a.duration);
    const speed=a.options?.speed||settings.movement_speed;
    const opts=actionOptionText(a.options);
    const instruction=`${m.prompt_instruction} ${opts}`.trim();
    const transition=state.config.transitions.options.find(x=>x.id===a.transition_id)||state.config.transitions.options[0];
    timeline.push({start,end:cursor,text:`${i+1}. ${start.toFixed(1)}–${cursor.toFixed(1)} seconds: ${instruction} Perform this action at a ${speed} pace, maintaining natural balance and realistic body mechanics.${i<state.actions.length-1?" "+transition.instruction:""}`});
  });
  const parts=[
    t.opening.replace("{duration}",duration),
    t.reference_preservation,
    globalInstruction,
    $("naturalVariation").checked?t.natural_variation:"",
    "MOVEMENT TIMELINE:\n"+timeline.map(x=>x.text).join("\n\n"),
    t.closing
  ].filter(Boolean);
  state.generated=parts.join("\n\n");
  state.timelineText=timeline.map(x=>x.text).join("\n\n");
  $("promptOutput").textContent=state.generated;
  $("outputStatus").textContent="Generated successfully";
  $("copyPromptBtn").disabled=false;$("copyTimelineBtn").disabled=false;
  renderNegative();
}
function renderNegative(){
  const include=$("includeNegative").checked;
  $("negativeOutput").classList.toggle("hidden",!include);
  $("negativeOutput").textContent=include?state.config.prompt_templates.negative_prompt:"";
}
function clearGenerated(){
  state.generated="";state.timelineText="";
  $("promptOutput").innerHTML='<div class="empty-output"><span>✦</span><strong>Your prompt will appear here</strong><small>Update your sequence, then generate your prompt.</small></div>';
  $("outputStatus").textContent="Not generated";$("copyPromptBtn").disabled=true;$("copyTimelineBtn").disabled=true;
}
async function copyText(text){
  if(!text)return;
  try{await navigator.clipboard.writeText(text);alert("Copied to clipboard.");}
  catch{const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand("copy");ta.remove();alert("Copied to clipboard.");}
}
function exportSequence(){
  const data={app:"MotionCraft",version:"1.0",video_duration_seconds:currentDuration(),global_settings:getGlobalSettings(),natural_movement_variation:$("naturalVariation").checked,timeline:state.actions};
  downloadFile("motioncraft-sequence.json",JSON.stringify(data,null,2),"application/json");
}
function downloadFile(name,content,type){
  const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
function importSequence(e){
  const file=e.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(reader.result);
      if(!Array.isArray(data.timeline))throw new Error("Missing timeline array.");
      data.timeline.forEach(a=>{if(!getMovement(a.movement_id))throw new Error(`Unknown movement: ${a.movement_id}`);});
      state.actions=data.timeline;
      if(data.video_duration_seconds)$("videoDuration").value=String(data.video_duration_seconds);
      Object.entries(data.global_settings||{}).forEach(([k,v])=>{const el=document.querySelector(`[data-setting="${k}"]`);if(el)el.value=v;});
      if(typeof data.natural_movement_variation==="boolean")$("naturalVariation").checked=data.natural_movement_variation;
      renderTimeline();clearGenerated();alert("Sequence imported.");
    }catch(err){alert("Could not import sequence: "+err.message);}
    e.target.value="";
  };
  reader.readAsText(file);
}
loadConfig().catch(err=>{
  document.body.innerHTML=`<main style="font:16px sans-serif;padding:40px"><h1>MotionCraft could not load its configuration</h1><p>${esc(err.message)}</p><p>Run this website through a local web server or deploy it to a static host. Opening index.html directly may block JSON loading in some browsers.</p></main>`;
});
