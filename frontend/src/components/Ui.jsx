import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {getLanguage, MR_TERMS} from '../language';
import { publicMediaUrl } from '../utils/portalDefaults';

export function scrollMainToTop(){
 const jump=()=>{
  window.scrollTo(0,0);
  if(document.documentElement) document.documentElement.scrollTop=0;
  if(document.body) document.body.scrollTop=0;
  document.querySelectorAll('.content,.user-main,.user-page-main').forEach(el=>{el.scrollTop=0});
 };
 jump();
 requestAnimationFrame(jump);
}

export function PaginationBar({page=1,pages=1,total=0,limit=10,onPage,onLimit,limits=[10,25,50,100]}){
 if(!total) return null;
 const isMr=getLanguage()==='mr';
 const start=(page-1)*limit+1;
 const end=Math.min(page*limit,total);
 const window=[];
 const last=Math.max(1,pages);
 const from=Math.max(1,page-2);
 const to=Math.min(last,page+2);
 if(from>1) window.push(1);
 if(from>2) window.push('…');
 for(let n=from;n<=to;n+=1) window.push(n);
 if(to<last-1) window.push('…');
 if(to<last) window.push(last);
 const go=n=>{onPage(Math.max(1,Math.min(last,n)));scrollMainToTop();};
 return (
  <div className="global-pagination" aria-label={isMr?'पृष्ठांकन':'Pagination'}>
   <div className="pagination-meta">
    <div className="pagination-info">{isMr?`${total} पैकी ${start}–${end} दर्शवित आहे`:`Showing ${start}–${end} of ${total}`}</div>
    <label className="pagination-size">{isMr?'प्रति पृष्ठ ओळी':'Rows per page'}
     <select value={limit} onChange={e=>{onLimit(Number(e.target.value));onPage(1);scrollMainToTop();}}>
      {limits.map(n=><option key={n} value={n}>{n}</option>)}
     </select>
    </label>
   </div>
   <nav className="pagination-nav pagination-controls" aria-label={isMr?'पृष्ठे':'Pages'}>
    <button type="button" className="small-btn pag-edge pag-first" disabled={page<=1} onClick={()=>go(1)}>{isMr?'पहिले':'First'}</button>
    <button type="button" className="small-btn pag-step" disabled={page<=1} onClick={()=>go(page-1)}>{isMr?'मागील':'Previous'}</button>
    {window.map((n,i)=>n==='…'?<span key={`gap-${i}`} className="pagination-gap">…</span>:<button type="button" key={n} className={`small-btn pagination-page ${n===page?'is-current':''}`} onClick={()=>go(n)}>{n}</button>)}
    <button type="button" className="small-btn pag-step" disabled={page>=last} onClick={()=>go(page+1)}>{isMr?'पुढील':'Next'}</button>
    <button type="button" className="small-btn pag-edge pag-last" disabled={page>=last} onClick={()=>go(last)}>{isMr?'शेवटचे':'Last'}</button>
   </nav>
  </div>
 );
}

export function PageHeader({kicker,title,subtitle,action,children}){
 return <div className="page-header"><div className="page-header-title-box">{kicker&&<span className="page-kicker">{kicker}</span>}<h1>{title}</h1>{subtitle&&<p>{subtitle}</p>}</div>{action||children}</div>;
}
export function StatCard({label,value,hint,tone='',icon,badge,onClick}){
 const Tag=onClick?'button':'div';
 return (
  <Tag type={onClick?'button':undefined} className={`stat-card ${tone} ${onClick?'stat-card-link':''}`} onClick={onClick}>
   <div className="stat-card-top">
     <span>{label}</span>
     {icon && <div className="stat-card-icon-pill">{icon}</div>}
   </div>
   <div className="stat-card-val-row">
     <strong>{value??'—'}</strong>
     {badge && <em className="stat-card-badge">{badge}</em>}
   </div>
   {hint&&<small>{hint}</small>}
  </Tag>
 );
}
export function Empty({children}){
 const isMr=getLanguage()==='mr';
 return <div className="empty empty-pro"><div className="empty-mark" aria-hidden="true">◇</div><p>{children||(isMr?'कोणत्याही नोंदी आढळल्या नाहीत.':'No records found.')}</p></div>;
}
export function Loading({label}){
 const isMr=getLanguage()==='mr';
 const text=label||(isMr?'लोड होत आहे…':'Loading…');
 return <div className="loading loading-pro" role="status"><span className="spinner"/><span>{text}</span></div>;
}
export function ErrorBox({error}){
 useEffect(()=>{
  if(!error) return;
  window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:error}}));
 },[error]);
 return null;
}
export function StatusPill({children}){
  const raw=String(children||'').trim().toUpperCase();
  const isMr=getLanguage()==='mr';
  const isSubmitted=raw==='SUBMITTED'||raw==='OPEN';
  const fallbackLabel=isSubmitted?'Open':String(children||'—').replaceAll('_',' ');
  const label=isMr?(MR_TERMS[raw]||(isSubmitted?'खुली':fallbackLabel)):fallbackLabel;
  const k=isSubmitted?'open':raw.toLowerCase().replaceAll('_','-');
  return <span className={`pill pill-${k}`}>{label}</span>;
}
export function Modal({title,subtitle,onClose,children,wide=false,layer=1,footer,className=''}){
 useEffect(()=>{document.body.classList.add('modal-open');return()=>document.body.classList.remove('modal-open')},[]);
 const z = 100000 + (Number(layer) || 1) * 10;
 const node=<div className={`modal-backdrop ${layer>1?'modal-backdrop-stack':''}`} ref={el=>{if(el)el.style.setProperty('z-index',String(z),'important')}} onPointerDown={onClose}><div className={`modal ${wide?'modal-wide':''} ${footer?'modal-with-footer':''} ${className||''}`} role="dialog" aria-modal="true" aria-label={title||undefined} onPointerDown={e=>e.stopPropagation()}><div className="modal-header"><div><h2>{title}</h2>{subtitle?<span className="modal-subtitle">{subtitle}</span>:null}</div><button type="button" className="icon-btn" onClick={onClose}>×</button></div>{footer?(<><div className="modal-body">{children}</div><div className="modal-footer">{footer}</div></>):children}</div></div>;
 return typeof document!=='undefined'?createPortal(node,document.body):node;
}

function optionSearchText(o){return [o.search,o.label,o.title,o.hint,o.badge].filter(Boolean).join(' ').toLowerCase()}
export function SearchableSelect({label, value, onChange, options=[], placeholder='Search or select…', searchPlaceholder='Type to search…', disabled=false, required=false, clearable=true, className='', loading=false, compact=false, icon=null}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[menuStyle,setMenuStyle]=useState({});
 const controlRef=useRef(null), menuRef=useRef(null), searchRef=useRef(null), optionsRef=useRef(null);
 const position=()=>{
  const wrap=controlRef.current;if(!wrap)return;
  const el=wrap.querySelector('.searchable-control')||wrap;
  const r=el.getBoundingClientRect();
  const mobile=window.innerWidth<=800;
  const viewportH=window.innerHeight;
  const width=Math.min(r.width,window.innerWidth-16);
  const left=Math.max(8,Math.min(r.left,window.innerWidth-width-8));
  const pad=10;
  const spaceBelow=Math.max(0,viewportH-r.bottom-pad);
  const spaceAbove=Math.max(0,r.top-pad);
  const desired=Math.min(mobile?Math.floor(viewportH*(compact?0.42:0.58)): compact?220:380, mobile? compact?300:480 : compact?220:380);
  let above=spaceBelow<Math.min(compact?160:220,desired)&&spaceAbove>spaceBelow;
  let available=above?spaceAbove:spaceBelow;
  if(available<160){above=false;available=viewportH-(pad*2);}
  const maxHeight=Math.max(compact?132:180,Math.min(desired,available));
  let top=above?r.top-maxHeight-6:r.bottom+6;
  if(top<pad)top=pad;
  if(top+maxHeight>viewportH-pad)top=Math.max(pad,viewportH-pad-maxHeight);
  setMenuStyle({position:'fixed',left,top,width,height:maxHeight,maxHeight,zIndex:200060,overflow:'hidden',display:'flex',flexDirection:'column',boxSizing:'border-box',touchAction:'auto','--picker-w':`${width}px`});
 };
 const selected=options.find(o=>String(o.value)===String(value));
 const filtered=options.filter(o=>optionSearchText(o).includes(query.trim().toLowerCase()));
 const choose=v=>{onChange(v);setQuery('');setOpen(false)};
 useLayoutEffect(()=>{if(!open)return;position();requestAnimationFrame(()=>{if(window.innerWidth>800) searchRef.current?.focus(); if(optionsRef.current) optionsRef.current.scrollTop=0});const s=()=>position();window.addEventListener('scroll',s,true);window.addEventListener('resize',s);return()=>{window.removeEventListener('scroll',s,true);window.removeEventListener('resize',s)}},[open,filtered.length]);
 useEffect(()=>{
  if(!open)return;
  const close=e=>{if(controlRef.current&&!controlRef.current.contains(e.target)&&menuRef.current&&!menuRef.current.contains(e.target)){setOpen(false);setQuery('')}};
  const esc=e=>{if(e.key==='Escape'){setOpen(false);setQuery('')}};
  const closeOverlay=()=>{setOpen(false);setQuery('')};
  document.addEventListener('pointerdown',close,true);document.addEventListener('keydown',esc);window.addEventListener('ward:close-overlays',closeOverlay);
  return()=>{document.removeEventListener('pointerdown',close,true);document.removeEventListener('keydown',esc);window.removeEventListener('ward:close-overlays',closeOverlay)};
 },[open]);
 const menu=open&&!disabled&&typeof document!=='undefined'?createPortal(
  <div ref={menuRef} className={`searchable-menu searchable-menu-portal ${className} ${compact?'is-compact-menu':''}`} style={menuStyle} role="listbox" onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()}>
   <div className="searchable-menu-search"><span>⌕</span><input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder={searchPlaceholder} autoComplete="off"/></div>
   <div ref={optionsRef} className="searchable-options">
    {loading?<div className="searchable-empty">Loading options…</div>:filtered.length?filtered.map(o=><button type="button" key={String(o.value)} className={`searchable-option ${o.badge?'has-badge':''} ${String(o.value)===String(value)?'selected':''}`} onClick={()=>choose(o.value)}>{o.badge&&<span className="option-badge">{o.badge}</span>}<span className="option-copy"><strong>{o.title||o.label}</strong>{o.hint&&<small>{o.hint}</small>}</span>{String(o.value)===String(value)&&<span className="option-check">✓</span>}</button>):<div className="searchable-empty">No matches found</div>}
   </div>
   {!loading&&<div className="searchable-menu-meta">{query?`${filtered.length} match${filtered.length===1?'':'es'}`:`${options.length} option${options.length===1?'':'s'}`}</div>}
  </div>,document.body):null;
 return <div className={`searchable-select ${className}`} ref={controlRef}>
  {label&&<div className="section-label">{label}{required?' *':''}</div>}
  <div className={`searchable-control ${open?'is-open':''} ${disabled?'is-disabled':''} ${icon?'has-leading-ico':''}`}>
   {icon && (
     <span className="searchable-leading-wrap">
       <span className="auth-ico searchable-auth-ico">{icon}</span>
       <span className="auth-split searchable-auth-split" aria-hidden="true"/>
     </span>
   )}
   <button type="button" className="searchable-display" disabled={disabled} onClick={()=>{setOpen(v=>!v);if(open)setQuery('')}} aria-expanded={open} aria-haspopup="listbox">
    <span className={selected?'has-value':'placeholder'}>{loading&&!selected?'Loading…':(selected?.label||placeholder)}</span></button><button type="button" className={`searchable-chevron ${open?'open':''}`} onClick={()=>{if(!disabled){setOpen(v=>!v);if(open)setQuery('')}}} aria-label={open?'Close options':'Open options'}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 7.5 4.5 4.5 4.5-4.5"/></svg>
    </button>
    {required&&<input className="searchable-required" type="text" required value={value||''} onChange={()=>{}} tabIndex={-1} aria-hidden="true"/>}
    {clearable&&value&&!disabled&&<button type="button" className="searchable-clear" onClick={()=>choose('')} aria-label="Clear selection">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8"/></svg>
    </button>}
  </div>{menu}
 </div>;
}
export function Field({label,children,className='',hint}){return <label className={className}>{label}{children}{hint?<small className="field-hint">{hint}</small>:null}</label>}
export function fmtDate(v){if(!v)return '—';return new Intl.DateTimeFormat('en-IN',{dateStyle:'medium'}).format(new Date(v))}
export function fmtDateTime(v){if(!v)return '—';return new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v))}
export function Toolbar({children,className=''}){return <div className={`toolbar filter-toolbar ${className}`.trim()}>{children}</div>}
export function EmptyState(){
  const isMr=getLanguage()==='mr';
  return <div className="empty-state">{isMr?'या फिल्टरसाठी कोणतीही माहिती उपलब्ध नाही.':'Nothing to show for these filters.'}</div>;
}

export function SearchableMultiSelect({label,value=[],onChange,options=[],placeholder='Search and select…',className=''}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[menuStyle,setMenuStyle]=useState({});
 const controlRef=useRef(null),menuRef=useRef(null),searchRef=useRef(null),optionsRef=useRef(null);
 const selectedValues=Array.isArray(value)?value:[];
 const selected=options.filter(o=>selectedValues.map(String).includes(String(o.value)));
 const filtered=options.filter(o=>String(o.label||'').toLowerCase().includes(query.trim().toLowerCase()));
 const position=()=>{
  const wrap=controlRef.current;if(!wrap)return;
  const el=wrap.querySelector('.searchable-control')||wrap;
  const r=el.getBoundingClientRect();
  const mobile=window.innerWidth<=800;
  const viewportH=window.innerHeight;
  const width=Math.min(r.width,window.innerWidth-16);
  const left=Math.max(8,Math.min(r.left,window.innerWidth-width-8));
  const pad=10;
  const spaceBelow=Math.max(0,viewportH-r.bottom-pad);
  const spaceAbove=Math.max(0,r.top-pad);
  const desired=Math.min(mobile?Math.floor(viewportH*0.58):380,mobile?480:380);
  let above=spaceBelow<Math.min(220,desired)&&spaceAbove>spaceBelow;
  let available=above?spaceAbove:spaceBelow;
  if(available<200){above=false;available=viewportH-(pad*2);}
  const maxHeight=Math.max(180,Math.min(desired,available));
  let top=above?r.top-maxHeight-6:r.bottom+6;
  if(top<pad)top=pad;
  if(top+maxHeight>viewportH-pad)top=Math.max(pad,viewportH-pad-maxHeight);
  setMenuStyle({position:'fixed',left,top,width,height:maxHeight,maxHeight,zIndex:200060,overflow:'hidden',display:'flex',flexDirection:'column',boxSizing:'border-box',touchAction:'auto','--picker-w':`${width}px`});
 };
 useLayoutEffect(()=>{if(!open)return;position();requestAnimationFrame(()=>{if(window.innerWidth>800) searchRef.current?.focus(); if(optionsRef.current) optionsRef.current.scrollTop=0});const s=()=>position();window.addEventListener('scroll',s,true);window.addEventListener('resize',s);return()=>{window.removeEventListener('scroll',s,true);window.removeEventListener('resize',s)}},[open,filtered.length]);
 useEffect(()=>{if(!open)return;const close=e=>{if(!controlRef.current?.contains(e.target)&&!menuRef.current?.contains(e.target)){setOpen(false);setQuery('')}};const esc=e=>{if(e.key==='Escape'){setOpen(false);setQuery('')}};const closeOverlay=()=>{setOpen(false);setQuery('')};document.addEventListener('pointerdown',close,true);document.addEventListener('mousedown',close,true);document.addEventListener('keydown',esc);window.addEventListener('ward:close-overlays',closeOverlay);return()=>{document.removeEventListener('pointerdown',close,true);document.removeEventListener('mousedown',close,true);document.removeEventListener('keydown',esc);window.removeEventListener('ward:close-overlays',closeOverlay)}},[open]);
 const toggle=id=>{const key=String(id);const next=selectedValues.map(String).includes(key)?selectedValues.filter(x=>String(x)!==key):[...selectedValues,id];onChange(next)};
 const selectAll=()=>onChange(filtered.map(o=>o.value));
 const clearAll=()=>onChange([]);
 const menu=open?createPortal(<div ref={menuRef} className="searchable-menu searchable-menu-portal multi-select-menu" style={menuStyle} onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()} onTouchMove={e=>e.stopPropagation()}><div className="searchable-menu-search"><span>⌕</span><input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Type to search…" autoComplete="off"/></div><div className="multi-select-actions"><button type="button" className="small-btn" onClick={selectAll}>Select all shown</button><button type="button" className="small-btn" onClick={clearAll}>Clear all</button></div><div ref={optionsRef} className="searchable-options">{filtered.length?filtered.map(o=>{const checked=selectedValues.map(String).includes(String(o.value));return <button type="button" key={o.value} className={`searchable-option ${checked?'selected':''}`} onClick={()=>toggle(o.value)}><span>{o.label}</span><span>{checked?'✓':''}</span></button>}):<div className="searchable-empty">No matches found</div>}</div></div>,document.body):null;
 return <div className={`searchable-select ${className}`} ref={controlRef}><div className="section-label">{label}</div><div className={`searchable-control ${open?'is-open':''}`}><button type="button" className="searchable-display" onClick={()=>setOpen(v=>!v)} aria-expanded={open} aria-haspopup="listbox"><span className={selected.length?'has-value':'placeholder'}>{selected.length?`${selected.length} selected`:placeholder}</span></button><button type="button" className={`searchable-chevron ${open?'open':''}`} onClick={()=>setOpen(v=>!v)} aria-label={open?'Close options':'Open options'}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 7.5 4.5 4.5 4.5-4.5"/></svg>
    </button>{selected.length>0&&<button type="button" className="searchable-clear" onClick={()=>onChange([])} aria-label="Clear selection">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8"/></svg>
    </button>}</div>{menu}</div>;
}

export function isMobileOrTouch(){
 if(typeof window==='undefined') return false;
 return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
   (window.innerWidth <= 800 && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
}

export async function compressImageFile(file, maxDimension=1280, quality=0.72){
 if(!file) return null;
 if(!file.type || !file.type.startsWith('image/')){
  window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:'Please select a valid image file.'}}));
  return null;
 }
 if(file.size > 15 * 1024 * 1024){
  window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:'Image must be smaller than 15 MB.'}}));
  return null;
 }
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>{
   const img=new Image();
   img.onload=()=>{
    try{
     const origW=img.naturalWidth||img.width||1280;
     const origH=img.naturalHeight||img.height||720;
     const scale=Math.min(1, maxDimension / Math.max(origW, origH));
     const w=Math.max(1, Math.round(origW * scale));
     const h=Math.max(1, Math.round(origH * scale));
     const canvas=document.createElement('canvas');
     canvas.width=w;
     canvas.height=h;
     const ctx=canvas.getContext('2d');
     if(!ctx) return reject(new Error('Canvas unavailable'));
     ctx.drawImage(img,0,0,w,h);
     let out=canvas.toDataURL('image/jpeg',quality);
     if(out.length > 1400000) out=canvas.toDataURL('image/jpeg', Math.max(0.5, quality - 0.18));
     resolve(out);
    }catch(err){reject(err);}
   };
   img.onerror=()=>reject(new Error('Image decode failed'));
   img.src=String(reader.result||'');
  };
  reader.onerror=()=>reject(new Error('File read failed'));
  reader.readAsDataURL(file);
 });
}

function CameraModal({open,onClose,onCapture,cameraLabel='Camera',initialFacing='environment'}){
 const videoRef=useRef(null),canvasRef=useRef(null);
 const deviceCamRef=useRef(null),fileInputRef=useRef(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[facing,setFacing]=useState(initialFacing);
 const [hasStream,setHasStream]=useState(false);
 const activeStreamRef=useRef(null);

 const stopStream=()=>{
  if(activeStreamRef.current?.getTracks){
   activeStreamRef.current.getTracks().forEach(t=>{try{t.stop();}catch(_){}});
   activeStreamRef.current=null;
  }
  if(videoRef.current)videoRef.current.srcObject=null;
  setHasStream(false);
 };

 const initCamera=async(mode=facing)=>{
  stopStream();
  setError('');
  setBusy(true);
  if(!navigator.mediaDevices?.getUserMedia){
   setError('NOT_SUPPORTED');
   setBusy(false);
   return;
  }
  try{
   let stream;
   const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 800 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
   const constraints = isMobile
     ? { video: { facingMode: mode ? { ideal: mode } : 'environment' }, audio: false }
     : { video: { facingMode: mode ? { ideal: mode } : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
   try{
    stream=await navigator.mediaDevices.getUserMedia(constraints);
   }catch(_){
    stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
   }
   activeStreamRef.current=stream;
   if(videoRef.current){
    videoRef.current.srcObject=stream;
    videoRef.current.setAttribute('playsinline', 'true');
    videoRef.current.setAttribute('webkit-playsinline', 'true');
    videoRef.current.muted = true;
    await videoRef.current.play().catch(()=>{});
    setHasStream(true);
   }
   setBusy(false);
  }catch(err){
   const denied=err?.name==='NotAllowedError'||err?.name==='PermissionDeniedError';
   const notFound=err?.name==='NotFoundError'||err?.name==='DevicesNotFoundError';
   setError(denied?'PERMISSION_DENIED':(notFound?'NOT_FOUND':(err?.message||'Unable to start camera.')));
   setBusy(false);
  }
 };

 useEffect(()=>{
  if(!open)return;
  initCamera(facing);
  return()=>{
   stopStream();
  };
 },[open,facing]);

 const snap=()=>{
  const video=videoRef.current;if(!video||video.readyState<2)return;
  const canvas=canvasRef.current||document.createElement('canvas');canvasRef.current=canvas;
  const max=1280,scale=Math.min(1,max/Math.max(video.videoWidth||1280,video.videoHeight||720));
  canvas.width=Math.max(1,Math.round((video.videoWidth||1280)*scale));canvas.height=Math.max(1,Math.round((video.videoHeight||720)*scale));
  const ctx=canvas.getContext('2d');if(!ctx)return;
  if(facing==='user'){
   ctx.translate(canvas.width,0);
   ctx.scale(-1,1);
  }
  ctx.drawImage(video,0,0,canvas.width,canvas.height);
  let data=canvas.toDataURL('image/jpeg',.78);if(data.length>1450000)data=canvas.toDataURL('image/jpeg',.62);
  onCapture(data);onClose();
 };

 const handleFileCapture=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
   const data=await compressImageFile(file,1280,.75);
   if(data){onCapture(data);onClose();}
  }catch(err){
   window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:err?.message||'Could not read image'}}));
  }
  e.target.value='';
 };

 if(!open)return null;

 return <div className="camera-modal-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="camera-modal" onPointerDown={e=>e.stopPropagation()}>
   <div className="camera-modal-head">
    <strong>{cameraLabel}</strong>
    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">×</button>
   </div>
   {error ? (
    <div className="camera-error" style={{padding:'20px 16px',textAlign:'center'}}>
     {error==='PERMISSION_DENIED' ? (
      <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:'12px'}}>
       <span style={{fontSize:'36px'}}>📷</span>
       <strong style={{fontSize:'16px',color:'#991b1b'}}>Camera Permission Required / कॅमेरा परवानगी आवश्यक आहे</strong>
       <p style={{margin:'0',fontSize:'13px',color:'#4b5563',lineHeight:'1.5',maxWidth:'360px'}}>
        थेट ब्राउझर कॅमेऱ्याला परवानगी मिळाली नाही. फोनच्या कॅमेऱ्याने थेट फोटो काढण्यासाठी खालील निळे बटण दाबा:
       </p>
       <button type="button" className="primary-btn" style={{minHeight:'46px',width:'100%',maxWidth:'340px',padding:'12px 18px',cursor:'pointer',fontWeight:'bold',fontSize:'15px',background:'#0284c7',borderColor:'#0284c7',boxShadow:'0 2px 8px rgba(2,132,199,0.3)',display:'flex',alignItems:'center',justifyContent:'center',gap:'8px'}} onClick={()=>deviceCamRef.current?.click()}>
        📸 फोन कॅमेऱ्याने फोटो काढा (Use Phone Camera)
       </button>
       <div style={{display:'flex',gap:'8px',flexWrap:'wrap',justifyContent:'center',marginTop:'4px'}}>
        <button type="button" className="small-btn" style={{minHeight:'36px',padding:'6px 14px',cursor:'pointer'}} onClick={()=>fileInputRef.current?.click()}>
         📁 गॅलरी / फाईलमधून निवडा (Choose File)
        </button>
       </div>
      </div>
     ) : (
      <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:'12px'}}>
       <p style={{margin:'0',fontSize:'14px',color:'#b42318',lineHeight:'1.5'}}>{error==='NOT_FOUND'?'कोणताही कॅमेरा आढळला नाही (No camera detected).':(error==='NOT_SUPPORTED'?'Web camera preview is not supported on this browser.':error)}</p>
       <button type="button" className="primary-btn" style={{minHeight:'46px',width:'100%',maxWidth:'340px',padding:'12px 18px',cursor:'pointer',fontWeight:'bold',fontSize:'15px',background:'#0284c7',borderColor:'#0284c7',boxShadow:'0 2px 8px rgba(2,132,199,0.3)'}} onClick={()=>deviceCamRef.current?.click()}>
        📸 फोन कॅमेऱ्याने फोटो काढा (Phone Camera)
       </button>
       <div style={{display:'flex',gap:'10px',justifyContent:'center',flexWrap:'wrap'}}>
        <button type="button" className="ghost-btn" style={{minHeight:'38px',padding:'8px 16px',cursor:'pointer'}} onClick={()=>fileInputRef.current?.click()}>
         📁 फाईल निवडा (Choose file)
        </button>
       </div>
      </div>
     )}
    </div>
   ) : (
    <div className="camera-preview-wrap">
     <video ref={videoRef} playsInline muted autoPlay/>
     <span className="camera-frame"/>
    </div>
   )}
   <div className="camera-actions" style={{display:'flex',gap:'8px',justifyContent:'space-between',flexWrap:'wrap',alignItems:'center',marginTop:'12px'}}>
    <div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>
     {!error && hasStream && (
      <button type="button" className="small-btn" onClick={()=>setFacing(f=>f==='environment'?'user':'environment')}>
       🔄 Switch camera
      </button>
     )}
     <button type="button" className="small-btn" onClick={()=>deviceCamRef.current?.click()}>
      📱 Device camera
     </button>
     <button type="button" className="small-btn" onClick={()=>fileInputRef.current?.click()}>
      📁 Choose file
     </button>
    </div>
    <div style={{display:'flex',gap:'8px'}}>
     <button type="button" className="ghost-btn" onClick={onClose}>Cancel</button>
     {!error && (
      <button type="button" className="primary-btn" disabled={busy || !hasStream} onClick={snap}>
       {busy ? 'Starting…' : 'Capture photo'}
      </button>
     )}
    </div>
   </div>
   <input ref={deviceCamRef} type="file" accept="image/*" capture="environment" className="camera-hidden-input" onChange={handleFileCapture}/>
   <input ref={fileInputRef} type="file" accept="image/*" className="camera-hidden-input" onChange={handleFileCapture}/>
  </div>
 </div>;
}

export function ImageField({label,value,onChange,optional=true,cameraLabel='Take photo'}){
 const [cameraOpen,setCameraOpen]=useState(false);
 const cameraInputRef=useRef(null);
 const fileInputRef=useRef(null);

 const handleFile=async e=>{
  const file=e.target.files?.[0];
  if(!file)return;
  try{
   const data=await compressImageFile(file,1280,.75);
   if(data) onChange(data);
  }catch(err){
   window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:err?.message||'Could not process image.'}}));
  }
  e.target.value='';
 };

 const handleCameraClick=()=>{
  const canUseWebcam = typeof navigator!=='undefined' && !!navigator.mediaDevices?.getUserMedia && (window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  if(canUseWebcam){
   setCameraOpen(true);
  } else {
   cameraInputRef.current?.click();
  }
 };

 return (
  <div className="image-field">
   <div className="section-label">{label}{optional?' (optional)':''}</div>
   <div className="image-input-actions">
    <button type="button" className="upload-btn camera-upload" onClick={handleCameraClick}>
     <span>{cameraLabel}</span>
    </button>
    <button type="button" className="upload-btn secondary-upload" onClick={()=>fileInputRef.current?.click()}>
     <span>Choose from device</span>
    </button>
    <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="camera-hidden-input" onChange={handleFile}/>
    <input ref={fileInputRef} type="file" accept="image/*" className="camera-hidden-input" onChange={handleFile}/>
   </div>
   {value && (
    <div className="image-preview">
     <img src={value} alt={`${label} preview`}/>
     <button type="button" className="small-btn danger" onClick={()=>onChange('')}>Remove</button>
    </div>
   )}
   <CameraModal open={cameraOpen} onClose={()=>setCameraOpen(false)} onCapture={data=>onChange(data)} cameraLabel={cameraLabel}/>
  </div>
 );
}

export function MultiImageField({label,values=[],onChange,optional=true,max=5,cameraLabel='Open camera'}){
 const [cameraOpen,setCameraOpen]=useState(false);
 const cameraInputRef=useRef(null);
 const fileInputRef=useRef(null);
 const photos=(values||[]).filter(Boolean).slice(0,max);

 const addFiles=async files=>{
  const list=Array.from(files||[]).filter(f=>f&&f.type&&f.type.startsWith('image/'));
  if(!list.length)return;
  const next=[...photos];
  for(const file of list){
   if(next.length>=max)break;
   try{
    const data=await compressImageFile(file,1100,.68);
    if(data) next.push(data);
   }catch(_){}
  }
  onChange(next);
 };

 const handleNativeCapture=async e=>{
  if(photos.length>=max){
   window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:`Maximum ${max} photos reached.`}}));
   return;
  }
  await addFiles(e.target.files);
  e.target.value='';
 };

 const handleCameraClick=()=>{
  if(photos.length>=max){
   window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:`Maximum ${max} photos reached.`}}));
   return;
  }
  const canUseWebcam = typeof navigator!=='undefined' && !!navigator.mediaDevices?.getUserMedia && (window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  if(canUseWebcam){
   setCameraOpen(true);
  } else {
   cameraInputRef.current?.click();
  }
 };

 const isMax=photos.length>=max;

 return (
  <div className="image-field">
   <div className="section-label">
    {label}{optional?' (optional)':''}{photos.length?` · ${photos.length}/${max}`:''}
   </div>
   <div className="image-input-actions">
    <button type="button" className={`upload-btn camera-upload ${isMax?'is-disabled':''}`} disabled={isMax} onClick={handleCameraClick}>
     <span>{cameraLabel}</span>
    </button>
    <button type="button" className={`upload-btn secondary-upload ${isMax?'is-disabled':''}`} disabled={isMax} onClick={()=>fileInputRef.current?.click()}>
     <span>Choose from device</span>
    </button>
    <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" disabled={isMax} className="camera-hidden-input" onChange={handleNativeCapture}/>
    <input ref={fileInputRef} type="file" accept="image/*" multiple disabled={isMax} className="camera-hidden-input" onChange={handleNativeCapture}/>
   </div>
   {photos.length>0&&(
    <div className="image-preview-grid">
     {photos.map((src,i)=>(
      <div className="image-preview" key={`${i}-${src.slice(-12)}`}>
       <img src={src} alt={`${label} ${i+1}`}/>
       <button type="button" className="small-btn danger" onClick={()=>onChange(photos.filter((_,idx)=>idx!==i))}>Remove</button>
      </div>
     ))}
    </div>
   )}
   {photos.length<max&&(
    <p className="muted" style={{marginTop:8}}>Add photos of the problem (up to {max} photos).</p>
   )}
   <CameraModal open={cameraOpen} onClose={()=>setCameraOpen(false)} onCapture={data=>{if(photos.length<max)onChange([...photos,data]);}} cameraLabel={cameraLabel}/>
  </div>
 );
}

export function initialsOf(name='User'){return String(name||'User').split(/\s+/).filter(Boolean).map(x=>x[0]).join('').slice(0,2).toUpperCase()||'U'}
export function isDataImage(value){return typeof value==='string' && /^data:image\//i.test(value.trim())}
export function isUsablePhoto(value){
 const src=typeof value==='string'?value.trim():'';
 if(!src||src==='null'||src==='undefined') return false;
 return /^(data:image\/[a-z0-9.+-]+;base64,|blob:|https?:\/\/|\/(?!\/))/i.test(src);
}
function cropToast(message, type='error'){
  window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type,message}}));
}
function blobToDataUrl(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result||''));
    reader.onerror=()=>reject(new Error('Could not read image'));
    reader.readAsDataURL(blob);
  });
}
async function ensureLocalImageSrc(input){
  const raw=String(input||'').trim();
  if(!raw) return '';
  if(raw.startsWith('data:image/')) return raw;
  const url=raw.startsWith('blob:') ? raw : publicMediaUrl(raw);
  const res=await fetch(url,{credentials:'same-origin',cache:'no-store'});
  if(!res.ok) throw new Error('Could not load image for crop');
  const blob=await res.blob();
  if(!blob || !blob.size) throw new Error('Not an image');
  return blobToDataUrl(blob);
}
export function ImageCropField({
  label='Image',
  value='',
  onChange,
  aspect=2.4,
  outputWidth=1200,
  hint='',
  uploadLabel='Upload image',
  adjustLabel='Adjust crop',
  variant='',
}){
  const shown=publicMediaUrl(value);
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => { setImgFailed(false); }, [shown]);
  const fileRef=useRef(null),stageRef=useRef(null),dragRef=useRef(null),natRef=useRef({w:1,h:1}),posRef=useRef({x:0,y:0}),zoomRef=useRef(1.25),stageSizeRef=useRef({w:640,h:267});
  const [liveAspect,setLiveAspect]=useState(()=>Number(aspect)||16/9);
  useEffect(()=>{
    if(variant!=='hero') return undefined;
    const sync=()=>setLiveAspect(2.4);
    sync();
    window.addEventListener('resize',sync);
    return()=>window.removeEventListener('resize',sync);
  },[variant]);
  const ratio=Math.max(0.5, variant==='hero' ? liveAspect : (Number(aspect)||2.4));
  const MIN_Z=1, MAX_Z=4, START_Z=1.25;
  const [open,setOpen]=useState(false),[src,setSrc]=useState(''),[zoom,setZoom]=useState(START_Z),[pos,setPos]=useState({x:0,y:0}),[nat,setNat]=useState({w:1,h:1}),[ready,setReady]=useState(false),[stageSize,setStageSize]=useState({w:640,h:Math.round(640/ratio)});
  const STAGE_W=Math.max(160, stageSize.w||640);
  const STAGE_H=Math.max(80, stageSize.h||Math.round(STAGE_W/ratio));
  const cover=Math.max(STAGE_W/(nat.w||1), STAGE_H/(nat.h||1));
  const scale=cover*zoom;
  const dw=(nat.w||1)*scale, dh=(nat.h||1)*scale;
  function clamp(next, w=nat.w, h=nat.h, z=zoom, sw=STAGE_W, sh=STAGE_H){
    const c=Math.max(sw/(w||1), sh/(h||1));
    const s=c*z;
    const maxX=Math.max(0,((w||1)*s-sw)/2);
    const maxY=Math.max(0,((h||1)*s-sh)/2);
    return {x:Math.min(maxX,Math.max(-maxX,next.x||0)),y:Math.min(maxY,Math.max(-maxY,next.y||0))};
  }
  function setZoomSafe(next){
    const z=Math.min(MAX_Z, Math.max(MIN_Z, Number(next)||MIN_Z));
    zoomRef.current=z;
    setZoom(z);
  }
  async function openCrop(data){
    try{
      const local=await ensureLocalImageSrc(data);
      if(!local){ cropToast('Could not open this image for cropping.'); return; }
      setSrc(local);setZoomSafe(START_Z);setPos({x:0,y:0});posRef.current={x:0,y:0};setNat({w:1,h:1});natRef.current={w:1,h:1};setReady(false);setOpen(true);
    }catch{
      if (typeof data === 'string' && data) {
        setSrc(data);setZoomSafe(START_Z);setPos({x:0,y:0});posRef.current={x:0,y:0};setNat({w:1,h:1});natRef.current={w:1,h:1};setReady(false);setOpen(true);
      } else {
        cropToast('Could not load this image for cropping. Please upload it again.');
      }
    }
  }
  function readFile(file){
    if(!file)return;
    if(!file.type.startsWith('image/')){cropToast('Please select an image file.');return;}
    if(file.size>15*1024*1024){cropToast('Image must be under 15MB.');return;}
    const reader=new FileReader();
    reader.onload=()=>openCrop(String(reader.result||''));
    reader.onerror=()=>cropToast('Could not read that file.');
    reader.readAsDataURL(file);
  }
  useEffect(()=>{posRef.current=pos;},[pos]);
  useEffect(()=>{zoomRef.current=zoom;setPos(p=>clamp(p,nat.w,nat.h,zoom));},[zoom,nat.w,nat.h,STAGE_W,STAGE_H]);
  useEffect(()=>{stageSizeRef.current={w:STAGE_W,h:STAGE_H};},[STAGE_W,STAGE_H]);
  useEffect(()=>{
    if(!open)return;
    const el=stageRef.current;
    if(!el)return;
    const measure=()=>{
      const w=Math.round(el.clientWidth), h=Math.round(el.clientHeight);
      if(w>40 && h>40) setStageSize({w,h});
    };
    measure();
    requestAnimationFrame(measure);
    const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;
    ro?.observe(el);
    window.addEventListener('resize',measure);
    const onWheel=(e)=>{
      e.preventDefault();
      setZoomSafe(zoomRef.current+(e.deltaY<0?0.1:-0.1));
    };
    const onDown=(e)=>{
      if(e.button!=null && e.button!==0) return;
      e.preventDefault();
      e.stopPropagation();
      dragRef.current={x:e.clientX-posRef.current.x,y:e.clientY-posRef.current.y};
    };
    const onMove=(e)=>{
      if(!dragRef.current)return;
      e.preventDefault();
      const box=stageSizeRef.current;
      const next=clamp({x:e.clientX-dragRef.current.x,y:e.clientY-dragRef.current.y},natRef.current.w,natRef.current.h,zoomRef.current,box.w,box.h);
      posRef.current=next;setPos(next);
    };
    const onUp=()=>{dragRef.current=null};
    el.addEventListener('wheel',onWheel,{passive:false});
    el.addEventListener('pointerdown',onDown);
    window.addEventListener('pointermove',onMove,{passive:false});
    window.addEventListener('pointerup',onUp);
    window.addEventListener('pointercancel',onUp);
    return()=>{
      ro?.disconnect();
      window.removeEventListener('resize',measure);
      el.removeEventListener('wheel',onWheel);
      el.removeEventListener('pointerdown',onDown);
      window.removeEventListener('pointermove',onMove);
      window.removeEventListener('pointerup',onUp);
      window.removeEventListener('pointercancel',onUp);
    };
  },[open]);
  function apply(){
    if(!src||!ready)return;
    const img=new Image();
    img.onload=()=>{
      try{
        const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
        const box=stageSizeRef.current;
        const sw=Math.max(1,box.w), sh=Math.max(1,box.h);
        const outW=outputWidth, outH=Math.max(1, Math.round(outW/ratio));
        const canvas=document.createElement('canvas');canvas.width=outW;canvas.height=outH;
        const ctx=canvas.getContext('2d');if(!ctx)return;
        const z=zoomRef.current, p=posRef.current;
        const s=(Math.max(sw/w, sh/h))*z;
        const left=(sw-w*s)/2+p.x;
        const top=(sh-h*s)/2+p.y;
        ctx.fillStyle='#0b1624';ctx.fillRect(0,0,outW,outH);
        ctx.drawImage(img, -left/s, -top/s, sw/s, sh/s, 0, 0, outW, outH);
        let data=canvas.toDataURL('image/jpeg',0.82);
        if(data.length>350000) data=canvas.toDataURL('image/jpeg',0.70);
        if(data.length>500000) data=canvas.toDataURL('image/jpeg',0.58);
        if(!data || !data.startsWith('data:image/')) throw new Error('empty crop');
        onChange(data);setOpen(false);setSrc('');
      }catch{
        cropToast('Could not crop this image. Please upload it again.');
      }
    };
    img.onerror=()=>cropToast('Could not crop this image. Please upload it again.');
    img.src=src;
  }
  const node=open?(
    <div className="photo-crop-backdrop" style={{zIndex:200040}} onMouseDown={e=>{if(e.target===e.currentTarget){setOpen(false);setSrc('');}}}>
      <div className="photo-crop-modal banner-crop-modal" onMouseDown={e=>e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Adjust image</h2>
            <span>Zoom and drag the photo. This frame is what residents see.</span>
          </div>
          <button type="button" className="icon-btn" onClick={()=>{setOpen(false);setSrc('')}}>×</button>
        </div>
        <div
          ref={stageRef}
          className={`banner-crop-stage${variant==='hero'?' hero-live-stage citizen-banner-frame':''}${variant==='pageBanner'?' page-banner-stage':''}`}
          style={{aspectRatio:`${ratio} / 1`}}
        >
          {src&&<img src={src} alt="" draggable="false" onLoad={e=>{const w=e.currentTarget.naturalWidth||1,h=e.currentTarget.naturalHeight||1;natRef.current={w,h};setNat({w,h});setReady(true);setPos(p=>clamp(p,w,h,zoomRef.current));}} style={{width:dw,height:dh,left:(STAGE_W-dw)/2+pos.x,top:(STAGE_H-dh)/2+pos.y}}/>}
          <span className="banner-crop-frame" aria-hidden="true"/>
        </div>
        <label className="photo-crop-zoom">Zoom
          <input type="range" min={MIN_Z} max={MAX_Z} step="0.02" value={zoom} onChange={e=>setZoomSafe(Number(e.target.value))}/>
        </label>
        <div className="modal-actions">
          <button type="button" className="ghost-btn" onClick={()=>{setOpen(false);setSrc('')}}>Cancel</button>
          <button type="button" className="primary-btn" disabled={!ready} onClick={apply}>{ready?'Use this crop':'Loading…'}</button>
        </div>
      </div>
    </div>
  ):null;
  return (
    <div className={`banner-crop-field${variant==='pageBanner'?' page-banner-crop':''}`}>
      {label?<div className="section-label">{label}</div>:null}
      {shown && variant==='hero'?(
        <div className="user-hero user-hero-pro has-portal-banner has-custom-hero has-photo admin-hero-live citizen-banner-frame">
          <div className="user-hero-media" aria-hidden="true">
            {!imgFailed ? (
              <img
                key={shown}
                className="user-hero-bg-photo"
                src={shown}
                alt=""
                decoding="async"
                draggable="false"
                onLoad={() => {
                  setImgFailed(false);
                }}
                onError={() => {
                  setImgFailed(true);
                }}
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0b1624', color: '#94a3b8', fontSize: 13, gap: 6, zIndex: 1 }}>
                <span style={{ fontSize: 28 }}>🖼️</span>
                <span>Image preview unavailable. Click "Replace" to choose a new photo.</span>
              </div>
            )}
          </div>
          <div className="user-hero-shade" aria-hidden="true"/>
        </div>
      ):shown?(
        <div
          key={shown}
          className={`banner-crop-preview${variant==='pageBanner'?' page-banner-preview':''}`}
          style={{
            aspectRatio:`${ratio} / 1`,
            backgroundImage: !imgFailed ? `url("${String(shown).replace(/"/g, '')}")` : 'none',
            backgroundColor: '#0b1624',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {imgFailed && (
            <div style={{ color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: 12 }}>
              🖼️ Image preview unavailable. Click "Replace" to choose a new photo.
            </div>
          )}
        </div>
      ):null}
      <div className="banner-crop-actions">
        <button type="button" className="small-btn" onClick={()=>fileRef.current?.click()}>{shown?'Replace':uploadLabel}</button>
        {shown?<button type="button" className="small-btn" onClick={()=>openCrop(shown)}>{adjustLabel}</button>:null}
        {shown?<button type="button" className="small-btn danger" onClick={()=>onChange('')}>Remove</button>:null}
      </div>
      {hint?<p className="muted" style={{margin:'6px 0 0'}}>{hint}</p>:null}
      <input ref={fileRef} type="file" accept="image/*" className="camera-hidden-input" onChange={e=>{readFile(e.target.files?.[0]);e.target.value='';}}/>
      {typeof document!=='undefined'&&node?createPortal(node,document.body):node}
    </div>
  );
}

export function FaceAvatar({name='User',photo,className=''}){
 const src=typeof photo==='string'?photo.trim():'';
 const [broken,setBroken]=useState(false);
 useEffect(()=>{setBroken(false)},[src]);
 if(isUsablePhoto(src)&&!broken){
  return <img className={`user-avatar user-avatar-photo notranslate ${className}`.trim()} src={src} alt={name||'Profile'} translate="no" onError={()=>setBroken(true)}/>;
 }
 return <div className={`user-avatar user-avatar-fallback notranslate ${className}`.trim()} aria-hidden="true" translate="no"><span>{initialsOf(name)}</span></div>;
}
export function CirclePhotoField({label='Profile photo',name,value,onChange,optional=true,allowCamera=true}){
 const STAGE=260;
 const fileRef=useRef(null),cameraRef=useRef(null),dragRef=useRef(null),natRef=useRef({w:1,h:1}),posRef=useRef({x:0,y:0}),zoomRef=useRef(1),stageRef=useRef(null),canvasRef=useRef(null),previewImgRef=useRef(null);
 const [open,setOpen]=useState(false),[src,setSrc]=useState(''),[zoom,setZoom]=useState(1),[pos,setPos]=useState({x:0,y:0}),[nat,setNat]=useState({w:1,h:1}),[ready,setReady]=useState(false);
 const [liveCameraOpen,setLiveCameraOpen]=useState(false);
 function clamp(next, w=natRef.current.w, h=natRef.current.h, z=zoomRef.current){
  const s=(STAGE/Math.min(w||1,h||1))*z;
  const maxX=Math.max(0,((w||1)*s-STAGE)/2);
  const maxY=Math.max(0,((h||1)*s-STAGE)/2);
  return {x:Math.min(maxX,Math.max(-maxX,next.x||0)),y:Math.min(maxY,Math.max(-maxY,next.y||0))};
 }
 function drawCrop(){
  const canvas=canvasRef.current, img=previewImgRef.current;
  if(!canvas||!img) return;
  const w=img.naturalWidth||img.width||1, h=img.naturalHeight||img.height||1;
  const z=zoomRef.current, p=posRef.current;
  const s=(STAGE/Math.min(w,h))*z;
  const left=(STAGE-w*s)/2+p.x;
  const top=(STAGE-h*s)/2+p.y;
  const dpr=typeof window!=='undefined'?Math.min(2, window.devicePixelRatio||1):1;
  if(canvas.width!==STAGE*dpr || canvas.height!==STAGE*dpr){
    canvas.width=STAGE*dpr;
    canvas.height=STAGE*dpr;
  }
  const ctx=canvas.getContext('2d');
  if(!ctx) return;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,STAGE,STAGE);
  ctx.fillStyle='#0b1624';
  ctx.fillRect(0,0,STAGE,STAGE);
  ctx.save();
  ctx.beginPath();
  ctx.arc(STAGE/2,STAGE/2,STAGE/2,0,Math.PI*2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, left, top, w*s, h*s);
  ctx.restore();
 }
 function setZoomSafe(next){
  const z=Math.min(3, Math.max(1, Number(next)||1));
  zoomRef.current=z;
  setZoom(z);
  const kept=clamp(posRef.current);
  posRef.current=kept;
  setPos(kept);
 }
 async function openCrop(data){
  try{
    const local=await ensureLocalImageSrc(data);
    if(!local){ cropToast('Could not open this photo for cropping.'); return; }
    const img=new Image();
    img.onload=()=>{
      const w=img.naturalWidth||img.width||1, h=img.naturalHeight||img.height||1;
      previewImgRef.current=img;
      natRef.current={w,h};
      setNat({w,h});
      setSrc(local);
      zoomRef.current=1;
      setZoom(1);
      posRef.current={x:0,y:0};
      setPos({x:0,y:0});
      setReady(true);
      setOpen(true);
    };
    img.onerror=()=>cropToast('Could not load this photo for cropping. Please upload it again.');
    img.src=local;
  }catch{
    cropToast('Could not load this photo for cropping. Please upload it again.');
  }
 }
 function readFile(file){
  if(!file)return;
  if(!file.type.startsWith('image/')){window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:'Please select an image file.'}}));return;}
  const reader=new FileReader();
  reader.onload=()=>openCrop(String(reader.result||''));
  reader.readAsDataURL(file);
 }
 useEffect(()=>{posRef.current=pos;},[pos]);
 useEffect(()=>{natRef.current=nat;},[nat]);
 useEffect(()=>{
  if(!open || !ready) return;
  drawCrop();
  const t=window.requestAnimationFrame(drawCrop);
  return ()=>window.cancelAnimationFrame(t);
 },[open,src,ready,zoom,pos,nat.w,nat.h]);
 useEffect(()=>{
  if(!open)return;
  const el=stageRef.current;
  const move=e=>{
   if(!dragRef.current)return;
   e.preventDefault();
   const next=clamp({x:e.clientX-dragRef.current.x,y:e.clientY-dragRef.current.y});
   posRef.current=next;
   setPos(next);
  };
  const up=()=>{dragRef.current=null};
  const onWheel=e=>{
    e.preventDefault();
    setZoomSafe(zoomRef.current+(e.deltaY<0?0.08:-0.08));
  };
  window.addEventListener('pointermove',move,{passive:false});
  window.addEventListener('pointerup',up);
  window.addEventListener('pointercancel',up);
  el?.addEventListener('wheel',onWheel,{passive:false});
  return()=>{
    window.removeEventListener('pointermove',move);
    window.removeEventListener('pointerup',up);
    window.removeEventListener('pointercancel',up);
    el?.removeEventListener('wheel',onWheel);
  };
 },[open]);
 function onPointerDown(e){
  e.preventDefault();e.stopPropagation();
  dragRef.current={x:e.clientX-posRef.current.x,y:e.clientY-posRef.current.y};
 }
 function apply(){
  const img=previewImgRef.current;
  if(!img||!ready)return;
  try{
    const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
    const size=400,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const z=zoomRef.current, p=posRef.current;
    const s=(STAGE/Math.min(w,h))*z;
    const left=(STAGE-w*s)/2+p.x;
    const top=(STAGE-h*s)/2+p.y;
    const scaleOut=size/STAGE;
    ctx.fillStyle='#0b1624';ctx.fillRect(0,0,size,size);
    ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.closePath();ctx.clip();
    ctx.drawImage(img, left*scaleOut, top*scaleOut, w*s*scaleOut, h*s*scaleOut);
    let data=canvas.toDataURL('image/jpeg',.78);
    if(data.length>400000) data=canvas.toDataURL('image/jpeg',.62);
    onChange(data);setOpen(false);setSrc('');
  }catch{
    cropToast('Could not crop this photo. Please upload it again.');
  }
 }

 const handleCameraClick=()=>{
  const canUseWebcam = typeof navigator!=='undefined' && !!navigator.mediaDevices?.getUserMedia && (window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  if(canUseWebcam){
   setLiveCameraOpen(true);
  } else {
   cameraRef.current?.click();
  }
 };

 const node=open?(
  <div className="photo-crop-backdrop" style={{zIndex:200040}} onPointerDown={()=>{setOpen(false);setSrc('')}}>
   <div className="photo-crop-modal" onPointerDown={e=>e.stopPropagation()}>
    <div className="modal-header"><div><h2>Adjust profile photo</h2><span>Drag to centre the face, then zoom until it fills the circle.</span></div><button type="button" className="icon-btn" onClick={()=>{setOpen(false);setSrc('')}}>×</button></div>
    <div
      ref={stageRef}
      className="photo-crop-stage circle-crop-canvas-stage"
      onPointerDown={onPointerDown}
    >
     <canvas ref={canvasRef} width={STAGE} height={STAGE} aria-hidden="true"/>
     <span className="photo-crop-ring" aria-hidden="true"/>
    </div>
    <label className="photo-crop-zoom">Zoom<input type="range" min="1" max="3" step="0.02" value={zoom} onChange={e=>setZoomSafe(Number(e.target.value))}/></label>
    <div className="modal-actions">
     <button type="button" className="ghost-btn" onClick={()=>{setOpen(false);setSrc('')}}>Cancel</button>
     <button type="button" className="primary-btn" disabled={!ready} onClick={apply}>{ready?'Use this photo':'Loading…'}</button>
    </div>
   </div>
  </div>
 ):null;
 return (
  <div className="circle-photo-field">
   <div className="section-label">{label}{optional?' (optional)':''}</div>
   <div className="circle-photo-row">
    <FaceAvatar name={name||'User'} photo={value} className="staff-face-lg"/>
    <div className="circle-photo-actions">
     {allowCamera ? (
      <button type="button" className="small-btn" onClick={handleCameraClick}>
       Take photo
      </button>
     ) : null}
     <button type="button" className="small-btn" onClick={()=>fileRef.current?.click()}>{value?'Change photo':'Choose photo'}</button>
     {value?<button type="button" className="small-btn" onClick={()=>openCrop(value)}>Adjust photo</button>:null}
     {value?<button type="button" className="small-btn danger" onClick={()=>onChange('')}>Remove</button>:null}
     <p className="muted">Crop the face into the circle. This photo is used on the ward dashboard and birthday card.</p>
    </div>
    {allowCamera ? <input ref={cameraRef} type="file" accept="image/*" capture="user" className="camera-hidden-input" onChange={e=>{readFile(e.target.files?.[0]);e.target.value=''}}/> : null}
    <input ref={fileRef} type="file" accept="image/*" className="camera-hidden-input" onChange={e=>{readFile(e.target.files?.[0]);e.target.value=''}}/>
   </div>
   {allowCamera ? <CameraModal open={liveCameraOpen} onClose={()=>setLiveCameraOpen(false)} onCapture={data=>openCrop(data)} initialFacing="user" cameraLabel="Take Profile Photo"/> : null}
   {typeof document!=='undefined'&&node?createPortal(node,document.body):node}
  </div>
 );
}
export function ProfileAvatar({name='User',photo,size='md',className=''}){
 const src=typeof photo==='string'?photo.trim():'';
 const [broken,setBroken]=useState(false);
 useEffect(()=>{setBroken(false)},[src]);
 if(isUsablePhoto(src)&&!broken){
  return (
   <span className={`user-profile-avatar ${size==='lg'?'large':size==='sm'?'small':''} ${className}`.trim()} role="img" aria-label={name}>
    <img src={src} alt={name||'Profile'} onError={()=>setBroken(true)} style={{width:'100%',height:'100%',objectFit:'cover',borderRadius:'50%'}}/>
   </span>
  );
 }
 return (
  <span className={`user-profile-avatar ${size==='lg'?'large':size==='sm'?'small':''} ${className}`.trim()} role="img" aria-label={name}>
   <svg className="user-profile-logo" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="24" cy="24" r="24" fill="#0c1422"/>
    <circle cx="24" cy="18.2" r="7.4" fill="#e8eef6"/>
    <path d="M10.2 40.8c2.2-8.2 7.9-12.6 13.8-12.6s11.6 4.4 13.8 12.6" fill="#e8eef6"/>
   </svg>
  </span>
 );
}

export function RowMenu({items=[], menuOnly=false}){
 const [open,setOpen]=useState(false);
 const ref=useRef(null);
 const toggleRef=useRef(null);
 const popRef=useRef(null);
 const visible=(items||[]).filter(Boolean);
 const rest=menuOnly?visible:visible.slice(1);
 function place(){
  const btn=toggleRef.current;
  const pop=popRef.current;
  if(!btn||!pop)return;
  const r=btn.getBoundingClientRect();
  const vw=window.innerWidth;
  const vh=window.innerHeight;
  const pad=10;
  if(r.bottom<pad||r.top>vh-pad) return;
  const mobile=vw<=800;
  const width=mobile?Math.min(vw-pad*2,Math.max(r.width,220)):Math.min(220,Math.max(188,vw-24));
  let left=mobile?Math.min(Math.max(pad,r.left),vw-width-pad):r.right-width;
  if(left<pad)left=pad;
  if(left+width>vw-pad) left=Math.max(pad,vw-width-pad);
  const itemH=mobile?44:36;
  const estH=Math.min(vh*0.6,12+rest.length*itemH);
  const spaceBelow=vh-r.bottom-pad;
  const spaceAbove=r.top-pad;
  const openUp=spaceBelow<Math.min(estH,140)&&spaceAbove>spaceBelow;
  const maxH=Math.max(96,Math.min(estH,openUp?spaceAbove-6:spaceBelow-6));
  const top=openUp?Math.max(pad,r.top-maxH-6):Math.min(r.bottom+6,Math.max(pad,vh-maxH-pad));
  const set=(k,v)=>pop.style.setProperty(k,v,'important');
  set('position','fixed');
  set('top',`${Math.round(top)}px`);
  set('left',`${Math.round(left)}px`);
  set('width',`${Math.round(width)}px`);
  set('max-width',`${Math.round(width)}px`);
  set('max-height',`${Math.round(maxH)}px`);
  set('bottom','auto');
  set('right','auto');
  set('z-index','200050');
 }
 useLayoutEffect(()=>{if(open)place();},[open,rest.length]);
 useEffect(()=>{
  if(!open)return;
  const close=e=>{if(ref.current&&!ref.current.contains(e.target)&&!e.target.closest('.row-menu-pop'))setOpen(false)};
  const onMove=()=>{
   if(onMove.raf) cancelAnimationFrame(onMove.raf);
   onMove.raf=requestAnimationFrame(()=>{
    const btn=toggleRef.current;
    if(!btn)return;
    const r=btn.getBoundingClientRect();
    if(r.bottom<8||r.top>window.innerHeight-8){setOpen(false);return;}
    place();
   });
  };
  document.addEventListener('pointerdown',close,true);
  window.addEventListener('resize',onMove);
  window.addEventListener('scroll',onMove,true);
  document.addEventListener('scroll',onMove,true);
  document.documentElement.addEventListener('scroll',onMove);
  window.visualViewport?.addEventListener('resize',onMove);
  window.visualViewport?.addEventListener('scroll',onMove);
  return()=>{
   if(onMove.raf) cancelAnimationFrame(onMove.raf);
   document.removeEventListener('pointerdown',close,true);
   window.removeEventListener('resize',onMove);
   window.removeEventListener('scroll',onMove,true);
   document.removeEventListener('scroll',onMove,true);
   document.documentElement.removeEventListener('scroll',onMove);
   window.visualViewport?.removeEventListener('resize',onMove);
   window.visualViewport?.removeEventListener('scroll',onMove);
  };
 },[open,rest.length]);
 if(!visible.length)return null;
 const [primary]=visible;
 return (
  <div className={`row-menu ${open?'is-open':''} ${menuOnly?'is-menu-only':''}`} ref={ref}>
   {!menuOnly && primary ? (
     <button type="button" className={primary.danger?'small-btn danger':(primary.className||'small-btn view-btn')} onClick={primary.onClick}><span>{primary.label}</span></button>
   ) : null}
   {(menuOnly || rest.length>0)&&(
    <>
     <button type="button" ref={toggleRef} className="small-btn row-menu-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span>{getLanguage() === 'mr' ? 'अधिक' : 'More'}</span></button>
     {open&&createPortal(
      <>
       <div className="row-menu-scrim" onPointerDown={()=>setOpen(false)}/>
       <div className="row-menu-pop" role="menu" ref={node=>{popRef.current=node;if(node)place();}}>
        {rest.map((item,i)=>(
         item.node
          ? <div key={item.label||i} className={`row-menu-node ${item.danger?'danger':''}`}>{item.node}</div>
          : <button type="button" key={item.label||i} className={item.danger?'danger':''} onClick={()=>{setOpen(false);item.onClick?.()}}>{item.label}</button>
        ))}
       </div>
      </>
     ,document.body)}
    </>
   )}
  </div>
 );
}
