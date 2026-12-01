import {parseSave, type SaveStore} from './save';
import {totalCaptured} from './garden';

/** Ordinary-web backup controls; imports never write until the separate confirmation action. */
export function mountSaveBackup(host: HTMLElement, store: SaveStore, changed: () => void, log: (type:string,state:unknown,error?:boolean)=>void) {
  const note=document.createElement('p');
  note.textContent='进度只保存在当前浏览器和站点。清理浏览器数据或更换设备前，请下载备份。导入会替换当前收藏、成绩、鱼池和设置，不会合并。';host.append(note);
  const message=document.createElement('p');message.setAttribute('role','status');
  function download(raw:string,filename:string){const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);log('save.exported',{filename,bytes:new TextEncoder().encode(raw).length,state:store.state});}
  const stamp=()=>new Date().toISOString().replace(/[:.]/g,'-');
  const exportButton=document.createElement('button');exportButton.textContent='下载当前进度备份';exportButton.onclick=()=>{download(JSON.stringify(store.data,null,2),`tidal-garden-${stamp()}.json`);message.textContent=store.state==='corrupt'?'已下载本次游玩的进度；这份文件不包含损坏原存档中无法读取的收藏。':'备份已交给浏览器下载，请妥善保存。';};host.append(exportButton);
  if(store.state==='corrupt'&&store.original!==null){const original=store.original;const raw=document.createElement('button');raw.textContent='下载损坏原存档';raw.onclick=()=>{download(original,`tidal-garden-damaged-${stamp()}.json`);message.textContent='已下载未经修改的损坏原存档，供排查使用。';};host.append(raw);}
  const label=document.createElement('label');label.textContent='选择备份文件';
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';label.append(input);host.append(label);
  const confirmation=document.createElement('div');host.append(confirmation,message);
  input.onchange=async()=>{
    confirmation.replaceChildren();message.textContent='';const file=input.files?.[0];if(!file)return;
    let raw:string;
    try{raw=await file.text();}catch(error){message.textContent='无法读取文件，请检查文件是否可访问。';log('save.import.read.failed',{name:file.name,error:String(error)},true);return;}
    let parsed;
    try{parsed=parseSave(raw);}catch(error){message.textContent=`备份无效，当前进度未改动：${String(error)}`;log('save.import.rejected',{name:file.name,bytes:file.size,error:String(error)});return;}
    const preview=document.createElement('p');preview.textContent=`备份包含 ${Object.keys(parsed.collection).filter(id=>parsed.collection[id as keyof typeof parsed.collection]).length} 种鱼、${totalCaptured(parsed.collection)} 条收藏，池中展示 ${parsed.display.filter(Boolean).length} 条鱼，累计 ${Math.floor(parsed.freeCatches/5)} 颗海星。当前有 ${totalCaptured(store.data.collection)} 条。确认后将覆盖当前进度，建议先下载当前备份。`;
    const confirm=document.createElement('button');confirm.textContent='确认覆盖并导入';confirm.onclick=()=>{if(store.restore(raw)){log('save.imported',{name:file.name,total:totalCaptured(store.data.collection)});changed();message.textContent='导入成功，收藏、成绩、鱼池和设置已替换。';confirmation.replaceChildren();input.value='';}else{message.textContent='导入未保存成功，当前游玩进度保留。请先下载备份并检查浏览器存储权限。';}};
    const cancel=document.createElement('button');cancel.textContent='取消导入';cancel.onclick=()=>{confirmation.replaceChildren();input.value='';message.textContent='已取消，当前进度未改动。';};confirmation.append(preview,confirm,cancel);
  };
}
