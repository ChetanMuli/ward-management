import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Navigate,NavLink,Route,Routes,useLocation,useNavigate} from 'react-router-dom';
import {api,clearSession,getUser} from './services/api';
import {can,isMaster,isSubMaster,isNagarsevak,isEmployee,roleOf,canModule,permissionsOf} from './rbac';
import {initLanguage,setLanguage as applyLanguage,switchLanguage,ensureCurrentLanguage} from './language';
import Login from './pages/Login'; import WardInformation from './pages/WardInformation'; import Register from './pages/Register'; import Users from './pages/Users'; import GovernmentVoterLists from './pages/GovernmentVoterLists'; import Dashboard from './pages/Dashboard'; import Houses from './pages/Houses'; import People from './pages/People'; import Families from './pages/Families'; import Shops from './pages/Shops'; import Hospitals from './pages/Hospitals'; import Voters from './pages/Voters'; import Complaints from './pages/Complaints'; import Birthdays from './pages/Birthdays'; import FollowUp18 from './pages/FollowUp18'; import Wards from './pages/Wards'; import Reports from './pages/Reports'; import RecycleBin from './pages/RecycleBin'; import Schemes from './pages/Schemes'; import Staff from './pages/Staff';
import Stakeholders from './pages/Stakeholders';
import Groups from './pages/Groups'; import Deaths from './pages/Deaths'; import SubAdmins from './pages/SubAdmins'; import WardUpdates from './pages/WardUpdates'; import UserPanel from './pages/UserPanel'; import UserComplaints from './pages/UserComplaints'; import ElectionData from './pages/ElectionData'; import WardActivation from './pages/WardActivation'; import NagarsevakSubscriptions from './pages/NagarsevakSubscriptions';
import ActivePanels from './pages/ActivePanels';
import Schedules from './pages/Schedules';
import Gallery from './pages/Gallery';
import PortalManagement from './pages/PortalManagement';
import ResidentRegistration from './pages/ResidentRegistration';
import Support from './pages/Support';
import NagarsevakPanelPicker from './components/NagarsevakPanelPicker';
import { savePanelId, getSavedPanelId, consumeNeedPanelPick, peekNeedPanelPick, markNeedPanelPick, activePanelsFromPortal } from './utils/panelChoice';
import {Modal,PaginationBar,ProfileAvatar,FaceAvatar,CirclePhotoField,scrollMainToTop} from './components/Ui';
import {notificationTarget} from './utils/notificationTarget';
import BrandIcon from './components/BrandIcon';
import { UsersIcon, MedicalIcon } from './components/Icons';
import {formatWardLabel, formatWardNumber} from './wardFormat';

function ScheduleNavIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', verticalAlign: '-1.5px' }}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  );
}

const navSections=[
 {id:'overview',en:'Overview',mr:'आढावा',items:[
  ['/dashboard','Dashboard','⌂','DASHBOARD']
 ]},
 {id:'setup',en:'Ward setup',mr:'वॉर्ड मांडणी',items:[
  ['/wards','Wards & Areas','▦','WARDS'],
  ['/ward-information','Ward Information','⌖','WARD_INFORMATION'],
  ['/portal-management','Portal Management','🌐','PORTAL_MANAGEMENT']
 ]},
 {id:'people',en:'People & houses',mr:'नागरिक व घरे',items:[
  ['/houses','Houses','⌂','HOUSES'],
  ['/families','Families',<UsersIcon key="fam-icon" size={15} />,'FAMILIES'],
  ['/shops','Shops & Offices','▣','SHOPS'],
  ['/hospitals','Hospitals & Medicals','✚','HOSPITALS'],
  ['/medicals', 'Medical Stores', <MedicalIcon key="med-icon" size={15} />, 'MEDICALS'],
  ['/people','All Citizens','●','PEOPLE'],
  ['/voters','Voter / Non-Voter','✓','VOTERS'],
  ['/users','Registered Users','●','USERS'],
  ['/resident-registration','Resident registration','◎','RESIDENT_REGISTRATION']
 ]},
 {id:'work',en:'Daily work',mr:'दैनंदिन काम',items:[
   ['/schedules','Daily Schedule',<ScheduleNavIcon key="sched-icon" />,'SCHEDULES'],
   ['/complaints','Complaints','⚑','COMPLAINTS'],
  ['__WARD_UPDATES__','Ward Updates & Events','▣','WARD_UPDATES_GROUP'],
  ['/schemes','Schemes & Benefits','◇','SCHEMES'],
  ['/birthdays','Birthdays','★','BIRTHDAYS'],
  ['/follow-up-18','18+ Follow-up','18','FOLLOWUP'],
  ['/deaths','Death Records','†','DEATH']
 ]},
 {id:'election',en:'Election',mr:'निवडणूक',items:[
  ['/government-voter-lists','Government Voter Lists','▤','GOVERNMENT_VOTER_LISTS'],
  ['/election-data','Election Data','◉','ELECTION_DATA']
 ]},
 {id:'team',en:'Team & access',mr:'टीम व प्रवेश',items:[
  ['/staff','Nagarsevak & Employees','♙','STAFF'],
  ['/ward-activation','Ward activation','●','WARD_ACTIVATION'],
  ['/active-panels','Active Nagarsevak panels','◎','ACTIVE_PANELS'],
  ['/nagarsevak-subscriptions','Nagarsevak subscriptions','◷','NAGARSEVAK_SUBSCRIPTIONS'],
  ['/stakeholders','Community Members','◈','STAKEHOLDERS'],
  ['/sub-admins','Sub Master Admins','♙','SUBADMINS']
 ]},
 {id:'tools',en:'Tools',mr:'साधने',items:[
  ['/groups','All chat & Groups','▣','CHAT'],
  ['/reports','Reports & Export','⇩','REPORTS'],
  ['/recycle-bin','Recycle Bin','♻','RECYCLE']
 ]}
];
const mrNav={'Daily Schedule':'दैनिक वेळापत्रक','All chat & Groups':'ऑल चॅट व गट','Groups & Chat':'गट व चॅट',Dashboard:'डॅशबोर्ड','Wards & Areas':'वॉर्ड व परिसर','Ward Information':'वॉर्डची संपूर्ण माहिती','Nagarsevak & Employees':'नगरसेवक व कर्मचारी','Nagarsevak / Emp':'नगरसेवक / कर्मचारी','Ward activation':'वॉर्ड सक्रियता','Active Nagarsevak panels':'सक्रिय नगरसेवक पॅनेल','Nagarsevak subscriptions':'नगरसेवक सदस्यता','Community Members':'समुदाय सदस्य','Registered Users':'नोंदणीकृत वापरकर्ते','Resident registration':'नागरिक नोंदणी','Sub Master Admins':'सब मास्टर अ‍ॅडमिन','Houses':'घरे','Families':'कुटुंबे','Shops & Offices':'दुकाने व कार्यालये','Hospitals & Medicals':'हॉस्पिटल्स व मेडिकल',Hospitals:'हॉस्पिटल्स व मेडिकल','Medical Stores':'मेडिकल स्टोअर्स','All Citizens':'सर्व नागरिक','Voter / Non-Voter':'मतदार / अमतदार','Government Voter Lists':'शासकीय मतदार यादी','Election Data':'निवडणूक माहिती','Birthdays':'वाढदिवस','18+ Follow-up':'१८+ फॉलो-अप','Death Records':'मृत्यू नोंद','Complaints':'तक्रारी','Schemes & Benefits':'योजना व लाभ','Reports & Export':'अहवाल व एक्सपोर्ट','Audit Logs':'ऑडिट लॉग','Ward Updates & Events':'वॉर्ड अपडेट्स व कार्यक्रम','All Ward Updates':'सर्व वॉर्ड अपडेट्स','New Update / Event':'नवीन अपडेट / कार्यक्रम','Recycle Bin':'रिसायकल बिन',Gallery:'गॅलरी','Ward Gallery':'प्रभाग विकास गॅलरी','Portal Management':'पोर्टल व्यवस्थापन'};
const pageTitles={
 '/': 'Dashboard','/login':'Resident login','/register':'Resident registration','/admin':'Admin login','/dashboard':'Dashboard','/schedules':'Daily Schedule & Action Plan','/wards':'Wards & Areas','/ward-information':'Ward Information','/portal-management':'Portal Management','/staff':'Nagarsevak & Employees','/ward-activation':'Ward activation','/active-panels':'Active Nagarsevak panels','/nagarsevak-subscriptions':'Nagarsevak subscriptions','/stakeholders':'Community Members','/users':'Registered Ward Users','/sub-admins':'Sub Master Admins','/houses':'Houses','/families':'Families','/shops':'Shops & Offices','/hospitals':'Hospitals & Medicals','/medicals':'Medical Stores','/people':'All Citizens','/voters':'Voter / Non-Voter','/government-voter-lists':'Government Voter Lists','/election-data':'Election Data','/ward-updates':'Ward Updates & Events','/ward-updates/new':'Create Ward Update / Event','/birthdays':'Birthdays','/follow-up-18':'18+ Follow-up','/deaths':'Death Records','/complaints':'Complaints','/schemes':'Schemes & Benefits','/reports':'Reports & Export','/groups':'All chat & Groups','/recycle-bin':'Recycle Bin', '/gallery':'Ward Development Gallery','/support':'Support','/resident-registration':'Resident registration'
};
const mrPageTitles={
 '/': 'डॅशबोर्ड',
 '/gallery': 'प्रभाग विकास गॅलरी',
 '/support': 'सपोर्ट',
 '/login': 'नागरिक लॉगिन',
 '/register': 'नागरिक नोंदणी',
 '/admin': 'प्रशासकीय लॉगिन',
 '/dashboard': 'डॅशबोर्ड',
 '/schedules': 'दैनिक वेळापत्रक व कृती आराखडा',
 '/wards': 'वॉर्ड व परिसर',
 '/ward-information': 'वॉर्डची संपूर्ण माहिती',
 '/portal-management': 'पोर्टल व्यवस्थापन',
 '/staff': 'नगरसेवक व कर्मचारी',
 '/ward-activation': 'वॉर्ड सक्रियता',
 '/active-panels': 'सक्रिय नगरसेवक पॅनेल',
 '/nagarsevak-subscriptions': 'नगरसेवक सदस्यता',
 '/stakeholders': 'समुदाय सदस्य',
 '/users': 'नोंदणीकृत वापरकर्ते',
 '/resident-registration': 'नागरिक नोंदणी',
 '/sub-admins': 'सब मास्टर अ‍ॅडमिन',
 '/houses': 'घरे',
 '/families': 'कुटुंबे',
 '/shops': 'दुकाने व कार्यालये',
 '/hospitals': 'हॉस्पिटल्स व मेडिकल',
  '/medicals': 'मेडिकल स्टोअर्स',
 '/people': 'सर्व नागरिक',
 '/voters': 'मतदार / अमतदार',
 '/government-voter-lists': 'शासकीय मतदार यादी',
 '/election-data': 'निवडणूक माहिती',
 '/ward-updates': 'वॉर्ड अपडेट्स व कार्यक्रम',
 '/ward-updates/new': 'नवीन अपडेट / कार्यक्रम',
 '/birthdays': 'वाढदिवस',
 '/follow-up-18': '१८+ फॉलो-अप',
 '/deaths': 'मृत्यू नोंद',
 '/complaints': 'तक्रारी',
 '/schemes': 'योजना व लाभ',
 '/reports': 'अहवाल व एक्सपोर्ट',
 '/groups': 'ऑल चॅट व गट',
 '/recycle-bin': 'रिसायकल बिन'
};
const pageTitle=(path,user,language='en')=>{
 if(language==='mr'){
  if(path==='/staff' && !(isMaster(user)||isSubMaster(user))) return 'कर्मचारी';
  return mrPageTitles[path]||mrNav[pageTitles[path]]||pageTitles[path]||'वॉर्ड सेतू';
 }
 if(path==='/staff' && !(isMaster(user)||isSubMaster(user))) return 'Employees';
 return pageTitles[path]||'WardSetu';
};
const ROLE_LABELS={SUPER_ADMIN:'Master Admin',SUB_MASTER_ADMIN:'Sub Master Admin',NAGARSEVAK:'Nagarsevak',EMPLOYEE:'Field Employee',CITIZEN:'Resident',SOCIAL_WORKER:'Social Worker',CANDIDATE:'Election Candidate'};
const MR_ROLE_LABELS={SUPER_ADMIN:'मास्टर अ‍ॅडमिन',SUB_MASTER_ADMIN:'सब मास्टर अ‍ॅडमिन',NAGARSEVAK:'नगरसेवक',EMPLOYEE:'कर्मचारी',CITIZEN:'नागरिक',SOCIAL_WORKER:'सामाजिक कार्यकर्ते',CANDIDATE:'निवडणूक उमेदवार'};
function prettyRole(u,language='en'){
 const r=String(typeof u==='string'?u:(u?.role||u?.roleName||'')).toUpperCase();
 if(language==='mr') return MR_ROLE_LABELS[r]||ROLE_LABELS[r]||(r?r.replaceAll('_',' '):'वापरकर्ता');
 return ROLE_LABELS[r]||(r?r.replaceAll('_',' '):'User');
}
const roleName=u=>String(u?.role||u?.roleName||'').toUpperCase();
const NAV_VIEW={
 DASHBOARD:['VIEW_DASHBOARD'],
 WARDS:['VIEW_WARDS'],
 WARD_INFORMATION:['VIEW_WARD_INFORMATION'],
 HOUSES:['VIEW_HOUSES'],
 FAMILIES:['VIEW_FAMILIES'],
 SHOPS:['VIEW_HOUSES'],
 HOSPITALS:['VIEW_HOSPITALS'],
  MEDICALS:['VIEW_MEDICALS'],
 PEOPLE:['VIEW_CITIZENS'],
 VOTERS:['VIEW_VOTERS'],
 USERS:['VIEW_USERS'],
 COMPLAINTS:['VIEW_COMPLAINTS'],
 WARD_UPDATES:['VIEW_WARD_UPDATES'],
 WARD_UPDATES_GROUP:['VIEW_WARD_UPDATES'],
 SCHEMES:['VIEW_SCHEMES'],
 BIRTHDAYS:['VIEW_BIRTHDAYS'],
 FOLLOWUP:['VIEW_18PLUS'],
 DEATH:['VIEW_DEATH_RECORDS'],
 STAFF:['VIEW_STAFF'],
 CHAT:['VIEW_CHAT'],
 REPORTS:['EXPORT_DATA'],
 RECYCLE:['VIEW_RECYCLE_BIN'],
 GOVERNMENT_VOTER_LISTS:['VIEW_GOVERNMENT_VOTER_LISTS'],
 ELECTION_DATA:['VIEW_ELECTION_DATA'],
 NOTIFICATIONS:['VIEW_NOTIFICATIONS'],
 SCHEDULES:['VIEW_SCHEDULES']
};
const allowed=(key,u)=>{
 if(!u) return false;
 if(isMaster(u)) return true;
 if(key==='SUBADMINS') return false;
 if(key==='PORTAL_MANAGEMENT') return isMaster(u) || isSubMaster(u) || isNagarsevak(u);
 if(key==='WARD_ACTIVATION') return false;
 if(key==='ACTIVE_PANELS') return isSubMaster(u);
 if(key==='NAGARSEVAK_SUBSCRIPTIONS') return isSubMaster(u);
 if(key==='STAKEHOLDERS') return false;
 if(key==='USERS' && isEmployee(u)) return false;
 if(key==='RESIDENT_REGISTRATION') return isMaster(u) || isSubMaster(u) || isNagarsevak(u) || isEmployee(u);
 if(key==='STAFF' && isEmployee(u)) return false;
 if(key==='SCHEDULES') {
  if (isSubMaster(u)) return true;
  if (isNagarsevak(u) || isEmployee(u)) {
    const ps = permissionsOf(u).map((p) => String(p).toUpperCase());
    const hasScheduleKeys = ps.some((p) => p.includes('SCHEDULES'));
    return hasScheduleKeys ? (can('VIEW_SCHEDULES', u) || can('CREATE_SCHEDULES', u) || can('EDIT_SCHEDULES', u)) : true;
  }
  return false;
 }
 const needed=NAV_VIEW[key];
 if(needed) return needed.some(p=>can(p,u));
 return canModule(key,'VIEW',u);
};
const staffNavLabel=(u)=>(isMaster(u)||isSubMaster(u))?'Nagarsevak & Employees':'Employees';
function AdminNavItem({to,label,icon,itemKey,language,user,updatesOpen,setUpdatesOpen,navRef,sidebarScrollKey,sidebarGo,chatUnread=0}){
 if(itemKey==='WARD_UPDATES_GROUP') return (
  <div className={`nav-group ${updatesOpen?'open':''}`}>
   <button type="button" className="nav-group-toggle" onClick={()=>{const pos=navRef.current?.scrollTop||0;try{sessionStorage.setItem(sidebarScrollKey,String(pos))}catch{};setUpdatesOpen(v=>!v);requestAnimationFrame(()=>{if(navRef.current)navRef.current.scrollTop=pos})}} aria-expanded={updatesOpen}>
    <span className="nav-icon">{icon}</span><span className="nav-group-label">{language==='mr'?'वॉर्ड अपडेट्स व कार्यक्रम':'Ward Updates & Events'}</span><span className={`nav-chevron ${updatesOpen?'expanded':''}`} aria-hidden="true"></span>
   </button>
   {updatesOpen&&<div className="nav-group-menu">
    <NavLink to="/ward-updates" onClick={e=>sidebarGo(e,'/ward-updates')}><span>•</span><span>{language==='mr'?'सर्व अपडेट्स व कार्यक्रम':'All Updates & Events'}</span></NavLink>
    {!String(user?.role||'').toUpperCase().includes('CITIZEN')&&<NavLink to="/ward-updates/new" onClick={e=>sidebarGo(e,'/ward-updates/new')}><span>＋</span><span>{language==='mr'?'नवीन अपडेट / कार्यक्रम':'Create Update / Event'}</span></NavLink>}
   </div>}
  </div>
 );
 return <NavLink to={to} end={to==='/dashboard'} onClick={e=>sidebarGo(e,to)}><span className="nav-icon">{icon}</span><span>{itemKey==='STAFF'?(language==='mr'?((isMaster(user)||isSubMaster(user))?'नगरसेवक व कर्मचारी':'कर्मचारी'):staffNavLabel(user)):(language==='mr'?(mrNav[label]||label):label)}</span>{itemKey==='CHAT'&&chatUnread>0&&<span className="nav-chat-badge notranslate" translate="no">{chatUnread>99?'99+':chatUnread}</span>}</NavLink>;
}
function HomeEntry(){
  const u=getUser(); 
  if(!u) return <Login mode="user"/>; 
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const isPreview = Boolean(search && (/preview=citizen|preview=true|plain=1|plain=true/.test(search)));
  if(String(u.role||'').toUpperCase()==='CITIZEN' && peekNeedPanelPick()) return <Navigate to="/login" replace/>;
  if(String(u.role||'').toUpperCase()==='CITIZEN' || isPreview) return <CitizenShell><UserPanel/></CitizenShell>; 
  return <Navigate to="/dashboard" replace/>;
}
function sessionLoginPath(){
 let role='';
 try{role=String(JSON.parse(localStorage.getItem('ward_user')||'{}')?.role||'').toUpperCase()}catch{}
 return role==='CITIZEN'?'/login':'/admin';
}
function expireSessionHard(){
 const path=sessionLoginPath();
 sessionStorage.setItem('ward_session_expired','1');
 clearSession();
 window.location.replace(path);
}
function AdminEntry(){const u=getUser(); if(!u) return <Login mode="admin"/>; if(String(u.role||'').toUpperCase()==='CITIZEN') return <Navigate to="/" replace/>; return <Navigate to="/dashboard" replace/>}
function CitizenShell({children}){
 const navigate=useNavigate(),location=useLocation();
 const [userVersion,setUserVersion]=useState(0);
 const user=useMemo(()=>getUser(),[userVersion,location.pathname]);
 const [menu,setMenu]=useState(false),[mobileNav,setMobileNav]=useState(false),[notifications,setNotifications]=useState([]),[language,setLanguage]=useState(()=>localStorage.getItem('ward_language')||'en'),[accountOpen,setAccountOpen]=useState(false),[welcome,setWelcome]=useState(false),[showNotifications,setShowNotifications]=useState(false),[noteToast,setNoteToast]=useState(null);
 const receivedNotifications=useMemo(()=>(notifications||[]).filter(n=>n.direction!=='SENT'&&n.type!=='CHAT_MESSAGE'&&String(n.senderUserId||'')!==String(user?.id||'')),[notifications,user?.id]);
 const unread=useMemo(()=>receivedNotifications.filter(n=>!n.isRead).length,[receivedNotifications]);
 const [chatUnread,setChatUnread]=useState(0);
 const [panelList,setPanelList]=useState([]);
 const [panelOpen,setPanelOpen]=useState(false);
 const [panelRequired,setPanelRequired]=useState(false);
 const [panelSelected,setPanelSelected]=useState('');
 const panelListRef=useRef([]);
 const pathnameRef=useRef(location.pathname);
 pathnameRef.current=location.pathname;
 const accountRef=React.useRef(null);
 const notificationRef=useRef(null);
 const mobileMenuRef=useRef(null);
 useEffect(()=>{const close=e=>{if(accountRef.current&&!accountRef.current.contains(e.target))setMenu(false);if(notificationRef.current&&!notificationRef.current.contains(e.target))setShowNotifications(false);if(e.target.closest('.user-bottom-more')||e.target.closest('.user-mobile-menu')||e.target.closest('.user-quick-menu-popover'))return;if(mobileMenuRef.current&&!mobileMenuRef.current.contains(e.target))setMobileNav(false)};document.addEventListener('pointerdown',close,true);return()=>document.removeEventListener('pointerdown',close,true)},[]);
 useEffect(()=>{
  document.body.classList.toggle('user-menu-open',mobileNav);
  document.documentElement.classList.toggle('user-menu-open',mobileNav);
  return()=>{
   document.body.classList.remove('user-menu-open');
   document.documentElement.classList.remove('user-menu-open');
  };
 },[mobileNav]);
 useEffect(()=>{
  let live=true;
  const load=()=>api.notifications().then(r=>{
   if(!live)return;
   const rows=(r.data||[]).filter(n=>n.direction!=='SENT'&&n.type!=='CHAT_MESSAGE'&&String(n.senderUserId||'')!==String(user?.id||''));
   setNotifications(rows);
  }).catch(()=>{});
  const tick=()=>{if(document.visibilityState==='hidden')return;load();};
  load();
  const t=setInterval(tick,60000);
  const onFocus=()=>tick();
  const onVis=()=>{if(document.visibilityState==='visible')load();};
  window.addEventListener('focus',onFocus);
  document.addEventListener('visibilitychange',onVis);
  return()=>{live=false;clearInterval(t);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onVis)};
 },[]);
 useEffect(()=>{initLanguage();applyLanguage(language)},[language]);
 useEffect(()=>{
  document.title=`${pageTitle(location.pathname,user)} · WardSetu`;
  const redirectToLogin=()=>{const target=sessionLoginPath();sessionStorage.setItem('ward_session_expired','1');clearSession();window.location.replace(target);};
  window.addEventListener('ward:session-expired',redirectToLogin);
  const token=localStorage.getItem('ward_token');
  if(!token) return ()=>window.removeEventListener('ward:session-expired',redirectToLogin);
  let timer;
  try{
   const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   const ms=Number(payload.exp)*1000-Date.now();
   if(ms<=0){redirectToLogin();return ()=>window.removeEventListener('ward:session-expired',redirectToLogin);}
   timer=setTimeout(redirectToLogin,ms+250);
  }catch{
   redirectToLogin();
  }
  return()=>{clearTimeout(timer);window.removeEventListener('ward:session-expired',redirectToLogin)};
 },[location.pathname]);
 useEffect(()=>{
  let live=true;
  const loadChat=()=>{
   if(document.visibilityState==='hidden')return;
   const activePanel=getSavedPanelId(user?.wardId);
   api.chatGroups({summary:1,...(activePanel?{nagarsevakUserId:activePanel}:{})}).then(r=>{
    if(!live)return;
    setChatUnread((r.data||[]).reduce((n,g)=>n+Number(g.unreadCount||0),0));
   }).catch(()=>{});
  };
  loadChat();
  const t=setInterval(loadChat,45000);
  const onFocus=()=>loadChat();
  const onVis=()=>{if(document.visibilityState==='visible')loadChat();};
  window.addEventListener('focus',onFocus);
  window.addEventListener('ward:chat-refresh',onFocus);
  window.addEventListener('ward:portal-updated',onFocus);
  document.addEventListener('visibilitychange',onVis);
  return()=>{live=false;clearInterval(t);window.removeEventListener('focus',onFocus);window.removeEventListener('ward:chat-refresh',onFocus);window.removeEventListener('ward:portal-updated',onFocus);document.removeEventListener('visibilitychange',onVis)};
 },[location.pathname,user?.wardId]);
 useEffect(()=>{
  let live=true;
  const syncUser=()=>{
   api.me().then(r=>{
    if(!live)return;
    const next=r?.data?.user;
    const cur=getUser();
    if(!next||!cur)return;
    const updated={...cur,...next,role:next.roleName||next.role||cur.role,roleName:next.roleName||cur.roleName||cur.role};
    localStorage.setItem('ward_user',JSON.stringify(updated));
    if(cur.photo!==next.photo||cur.name!==next.name||cur.email!==next.email||cur.mobile!==next.mobile){
     setUserVersion(v=>v+1);
    }
   }).catch(()=>{});
  };
  syncUser();
  const onUserUpdated=()=>setUserVersion(v=>v+1);
  window.addEventListener('ward:user-updated',onUserUpdated);
  return()=>{live=false;window.removeEventListener('ward:user-updated',onUserUpdated)};
 },[]);
 useEffect(()=>{if(!noteToast)return;const t=setTimeout(()=>setNoteToast(null),5000);return()=>clearTimeout(t)},[noteToast]);
 useEffect(()=>{
  const handler=e=>{
   const d=e.detail||{};
   if (pathnameRef.current.startsWith('/groups') && (d.message?.includes('Chat') || d.message?.includes('chat') || d.title?.includes('Chat'))) return;
    setNoteToast({title:d.type==='error'?'Action failed':(d.title||'Success'),message:d.message||'',type:d.type||'success'});
  };
  window.addEventListener('ward:toast',handler);
  return()=>window.removeEventListener('ward:toast',handler);
 },[]);
 useEffect(()=>{if(location.state?.welcome){setWelcome(true);navigate(location.pathname,{replace:true,state:null});setTimeout(()=>setWelcome(false),4500);}},[location.pathname,location.state,navigate]);
 useEffect(()=>{
  if(String(user?.role||'').toUpperCase()!=='CITIZEN') return undefined;
  const wardId=new URLSearchParams(location.search).get('wardId')||user?.wardId;
  let live=true;
  const applyPanels=(rows)=>{
   if(!live) return;
   const list=Array.isArray(rows)?rows.filter(n=>n&&n.id):[];
   panelListRef.current=list;
   setPanelList(list);
   const saved=getSavedPanelId(wardId);
   const valid=list.some(n=>String(n.id)===String(saved));
   setPanelSelected(valid?saved:(list[0]?.id||''));
   const force=peekNeedPanelPick();
   if(list.length<=1){
    consumeNeedPanelPick();
    if(list.length===1) savePanelId(wardId,list[0].id);
    setPanelOpen(false);
    setPanelRequired(false);
    return;
   }
   if(force||!valid){
    markNeedPanelPick();
    setPanelOpen(false);
    setPanelRequired(false);
    return;
   }
   setPanelOpen(false);
   setPanelRequired(false);
  };
  api.portalConfig(wardId?{wardId}:{}).then(r=>applyPanels(activePanelsFromPortal(r.data))).catch(()=>applyPanels([]));
  const openPicker=()=>{
   if(panelListRef.current.length<=1){
    window.dispatchEvent(new CustomEvent('ward:toast',{detail:{message:language==='mr'?'या वॉर्डात एकच सक्रिय पॅनेल आहे.':'This ward has only one active panel.'}}));
    return;
   }
   setPanelRequired(false);
   setPanelOpen(true);
  };
  window.addEventListener('ward:open-panel-picker',openPicker);
  return()=>{live=false;window.removeEventListener('ward:open-panel-picker',openPicker)};
 },[user?.id,user?.wardId,location.search,language]);
 useEffect(()=>{
  setMobileNav(false);setMenu(false);setShowNotifications(false);
  scrollMainToTop();
  ensureCurrentLanguage();
  const t=setTimeout(scrollMainToTop,80);
  return()=>clearTimeout(t);
 },[location.pathname]);
 const logout=()=>{if(!window.confirm(language==='mr'?'तुम्ही साइन आउट करू इच्छिता?':'Sign out of your ward account?'))return;clearSession();window.location.replace('/login')}; const toggleLanguage=()=>switchLanguage(language==='en'?'mr':'en');
 const isCitizenRole = String(user?.role || '').toUpperCase() === 'CITIZEN';
 const queryWard = new URLSearchParams(location.search).get('wardId');
 const isPlainView = location.pathname.startsWith('/citizen-default') || location.pathname === '/plain';
 const homePath = isCitizenRole
   ? '/'
   : (isPlainView ? '/citizen-default' : `/citizen-portal${queryWard ? `?wardId=${queryWard}&preview=citizen` : '?preview=citizen'}`);
 const go=p=>{
  setMenu(false);setMobileNav(false);setShowNotifications(false);
  if(p==='/'){ navigate(homePath); return; }
  navigate(p);
 };
 const markNotification=async(id)=>{try{await api.markNotificationRead(id);setNotifications(xs=>xs.map(n=>n.id===id?{...n,isRead:true}:n));}catch(e){window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:e.message}}))}};
 const openNotification=async(n)=>{try{if(n?.direction!=='SENT'&&!n?.isRead)await api.markNotificationRead(n.id);setNotifications(xs=>xs.map(x=>x.id===n.id?{...x,isRead:true}:x));setShowNotifications(false);navigate(notificationTarget(n,'citizen'));}catch(e){window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:e.message}}))}};
 useEffect(()=>{
  const openNotes=()=>setShowNotifications(true);
  const openProfile=()=>setAccountOpen(true);
  window.addEventListener('ward:open-notifications',openNotes);
  window.addEventListener('ward:open-profile',openProfile);
  return()=>{window.removeEventListener('ward:open-notifications',openNotes);window.removeEventListener('ward:open-profile',openProfile)};
 },[]);
 const markAllNotifications=async()=>{try{await api.markAllNotificationsRead();setNotifications(xs=>xs.map(n=>n.direction==='SENT'?n:{...n,isRead:true}));}catch(e){window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:e.message}}))}};
 const clearAllNotifications=async()=>{try{await api.clearNotifications();setNotifications([])}catch(e){window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:e.message}}))}};
 const accountFirstName=String(user?.name||'Citizen').trim().split(/\s+/).filter(Boolean)[0]||'Citizen';
 if(isCitizenRole && peekNeedPanelPick()){
  return <Navigate to="/login" replace/>;
 }
 return <div className="user-portal">
   {!isCitizenRole && (
     <aside className="citizen-preview-bar" aria-label="Preview banner">
       <div className="preview-bar-left">
         <span className="preview-badge">{language === 'mr' ? 'नागरिक पूर्वावलोकन' : 'Citizen preview'}</span>
         <span className="preview-sub">{isPlainView ? (language === 'mr' ? 'मुलभूत दृश्य' : 'Default view') : (language === 'mr' ? 'थेट नागरिक दृश्य' : 'Resident view')}</span>
       </div>
       <div className="preview-bar-actions">
         <button type="button" className="preview-btn" onClick={() => navigate('/portal-management')}>
           {language === 'mr' ? 'पोर्टल व्यवस्थापन' : 'Portal'}
         </button>
         <button type="button" className="preview-btn ghost" onClick={() => navigate('/dashboard')}>
           {language === 'mr' ? 'डॅशबोर्ड' : 'Dashboard'}
         </button>
       </div>
     </aside>
   )}
   <header className="user-topbar">
    <div className="user-brand" onClick={()=>go('/')} role="button" tabIndex={0}>
      <div className="user-brand-mark notranslate" translate="no">
        <BrandIcon size={30} variant="light" />
      </div>
      <div className="user-brand-text">
        <strong className="notranslate" translate="no">WardSetu</strong>
        <span>Your Ward · Digital Services</span>
      </div>
    </div>

    <nav className="user-nav" aria-label="Citizen navigation">
      <button className={`user-nav-link ${location.pathname==='/'?'active':''}`} onClick={()=>go('/')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        <span className="user-nav-link-text">{language==='mr'?'मुख्यपृष्ठ':'Home'}</span>
      </button>
      <button className={`user-nav-link ${location.pathname.startsWith('/gallery')?'active':''}`} onClick={()=>go('/gallery')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
        <span className="user-nav-link-text">{language==='mr'?'गॅलरी':'Gallery'}</span>
      </button>
      <button className={`user-nav-link ${location.pathname.startsWith('/ward-updates')?'active':''}`} onClick={()=>go('/ward-updates')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
        <span className="user-nav-link-text">{language==='mr'?'अपडेट्स':'Updates'}</span>
      </button>
      <button className={`user-nav-link ${location.pathname.startsWith('/schemes')?'active':''}`} onClick={()=>go('/schemes')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg>
        <span className="user-nav-link-text">{language==='mr'?'योजना':'Schemes'}</span>
      </button>
      <button className={`user-nav-link ${location.pathname.startsWith('/hospitals') || location.pathname.startsWith('/medicals') ? 'active' : ''}`} onClick={() => go('/hospitals')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>
        <span className="user-nav-link-text">{language === 'mr' ? 'हॉस्पिटल्स व मेडिकल' : 'Hospitals & Medicals'}</span>
      </button>
      <button className={`user-nav-link ${location.pathname.startsWith('/my-complaints')?'active':''}`} onClick={()=>go('/my-complaints')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="m9 14 2 2 4-4"/></svg>
        <span className="user-nav-link-text">{language==='mr'?'तक्रारी':'Complaints'}</span>
      </button>
      <button className={`user-nav-link ${location.pathname.startsWith('/groups')?'active':''}`} onClick={()=>go('/groups')}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>
        <span className="user-nav-link-text">{language==='mr'?'गट व चॅट':'Chat'}</span>
        {chatUnread>0&&<span className="user-nav-badge chat-unread notranslate" translate="no">{chatUnread>99?'99+':chatUnread}</span>}
      </button>
    </nav>
  

    <div className="user-actions">
      <button type="button" className="user-language-btn notranslate" translate="no" onClick={toggleLanguage} title={language==='en'?'मराठी भाषेत वापरा':'Switch to English'}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
        <span>{language==='en'?'मराठी':'EN'}</span>
      </button>

      <div className="user-notification-wrap" ref={notificationRef}>
        <button type="button" className="user-icon-btn" onClick={()=>{setMenu(false);setMobileNav(false);setShowNotifications(v=>!v)}} aria-label="Notifications" title="Notifications">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{display:'inline-block',verticalAlign:'middle'}}><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
          {unread>0&&<span className="user-notification-dot">{unread>9?'9+':unread}</span>}
        </button>
        {showNotifications&&<div className="user-notification-popover"><div className="user-notification-head"><strong>{language==='mr'?'सूचना':'Notifications'}</strong><div>{unread>0&&<button type="button" onClick={markAllNotifications}>{language==='mr'?'सर्व वाचले':'Mark all read'}</button>}<button type="button" onClick={clearAllNotifications}>{language==='mr'?'साफ करा':'Clear'}</button></div></div>{!receivedNotifications.length?<div className="user-notification-empty">{language==='mr'?'कोणत्याही सूचना नाहीत':'No notifications'}</div>:receivedNotifications.map(n=><button type="button" key={n.id} className={`user-notification-item ${n.isRead?'read':''}`} onClick={()=>openNotification(n)}><strong>{n.title||'Notification'}</strong><span>{n.message||''}</span><small>{n.sender?.name?`From: ${n.sender.name} · `:''}{n.createdAt?new Date(n.createdAt).toLocaleString('en-IN'):''}</small></button>)}</div>}
      </div>

      <div className="user-account-wrap" ref={accountRef}>
        <button className="user-account" onClick={()=>{setMobileNav(false);setShowNotifications(false);setMenu(v=>!v)}} aria-label="Account menu" aria-expanded={menu}>
          <ProfileAvatar name={user?.name} photo={user?.photo} size="sm"/>
          <span className="user-account-text">
            <b title={user?.name||'Citizen'}>{accountFirstName}</b>
            <small>{formatWardNumber(user?.ward?.wardNumber)||'My Ward'}</small>
          </span>
          <span className="user-account-chevron" aria-hidden="true">▾</span>
        </button>
        {menu&&<div className="user-account-menu" role="menu">
          <div className="user-menu-summary">
            <ProfileAvatar name={user?.name} photo={user?.photo} size="sm"/>
            <div>
              <strong>{user?.name}</strong>
              <span>{user?.email||user?.mobile||''}</span>
              <small>{formatWardLabel(user?.ward,'')}</small>
            </div>
          </div>
          <button type="button" className="user-menu-action" onClick={()=>{setMenu(false);setAccountOpen(true)}}>
            <span className="user-menu-ico" aria-hidden="true">👤</span>
            {language==='mr'?'माझे प्रोफाइल':'My profile'}
          </button>
          <button type="button" className="user-menu-action" onClick={()=>{setMenu(false);window.dispatchEvent(new CustomEvent('ward:open-panel-picker'));}}>
            <span className="user-menu-ico" aria-hidden="true">⇄</span>
            {language==='mr'?'नगरसेवक पॅनेल बदला':'Switch Nagarsevak panel'}
          </button>
          <button type="button" className="user-menu-action" onClick={()=>go('/support')}>
            <span className="user-menu-ico" aria-hidden="true">🛟</span>
            {language==='mr'?'सपोर्ट':'Support'}
          </button>
          <button type="button" className="user-menu-action danger-link" onClick={()=>{setMenu(false);logout()}}>
            <span className="user-menu-ico" aria-hidden="true">⎋</span>
            {language==='mr'?'साइन आउट':'Sign out'}
          </button>
        </div>}
      </div>

      <div className="user-mobile-menu-wrap" ref={mobileMenuRef}>
        <button type="button" className={`user-mobile-menu ${mobileNav?'is-active':''}`} onClick={(e)=>{e.preventDefault();e.stopPropagation();setMenu(false);setShowNotifications(false);setMobileNav(v=>!v)}} aria-label={mobileNav?'Close navigation menu':'Open navigation menu'} aria-expanded={mobileNav}>{mobileNav?'✕':'☰'}</button>
        
      </div>
    </div>
   </header>
  <main className={`user-main user-page-main ${location.pathname.startsWith('/groups') ? 'user-main-chat' : ''}`}>{children}</main>
  <nav className="user-bottom-nav" aria-label={language==='mr'?'मुख्य मेनू':'Main menu'}>
    <button type="button" className={location.pathname==='/'?'active':''} onClick={()=>go('/')}>
      <span className="user-bottom-ico" aria-hidden="true">⌂</span>
      <span>{language==='mr'?'होम':'Home'}</span>
    </button>
    <button type="button" className={location.pathname.startsWith('/gallery')?'active':''} onClick={()=>go('/gallery')}>
      <span className="user-bottom-ico" aria-hidden="true">▣</span>
      <span>{language==='mr'?'गॅलरी':'Gallery'}</span>
    </button>
    <button type="button" className={location.pathname.startsWith('/my-complaints')?'active':''} onClick={()=>go('/my-complaints')}>
      <span className="user-bottom-ico" aria-hidden="true">✎</span>
      <span>{language==='mr'?'तक्रार':'Complaints'}</span>
    </button>
    <button type="button" className={location.pathname.startsWith('/groups')?'active':''} onClick={()=>go('/groups')}>
      <span className="user-bottom-ico" aria-hidden="true">💬</span>
      <span>{language==='mr'?'चॅट':'Chat'}</span>
      {chatUnread>0&&<b className="user-bottom-dot">{chatUnread>9?'9+':chatUnread}</b>}
    </button>
    <button type="button" className={`user-bottom-more ${mobileNav?'active':''}`} onClick={(e)=>{e.preventDefault();e.stopPropagation();setMenu(false);setShowNotifications(false);setMobileNav((v)=>!v)}} aria-expanded={mobileNav} aria-label={mobileNav?(language==='mr'?'मेनू बंद करा':'Close menu'):(language==='mr'?'अधिक':'More')}>
      <span className="user-bottom-ico" aria-hidden="true">{mobileNav?'✕':'☰'}</span>
      <span>{mobileNav?(language==='mr'?'बंद':'Close'):(language==='mr'?'अधिक':'More')}</span>
    </button>
  </nav>
  {mobileNav&&<><div className="user-mobile-scrim" onPointerDown={(e)=>{e.stopPropagation();setMobileNav(false)}} onClick={(e)=>{e.stopPropagation();setMobileNav(false)}}/><div className="user-quick-menu-popover" role="menu" onPointerDown={(e)=>e.stopPropagation()}><div className="user-quick-menu-header"><ProfileAvatar name={user?.name} photo={user?.photo} size="sm"/><div className="user-quick-menu-user"><strong>{user?.name||'Citizen'}</strong><span>{user?.email||user?.mobile||'Registered resident'}</span><small>{user?.ward?formatWardLabel(user.ward):'Ward Citizen'}</small></div><button type="button" className="user-quick-close-btn" onClick={()=>setMobileNav(false)} aria-label={language==='mr'?'मेनू बंद करा':'Close menu'}>✕</button></div><div className="user-quick-menu-links"><button type="button" className={`user-quick-menu-item ${location.pathname.startsWith('/ward-updates')?'active':''}`} onClick={()=>go('/ward-updates')}><span className="quick-text">{language==='mr'?'वॉर्ड अपडेट्स':'Updates & Events'}</span></button><button type="button" className={`user-quick-menu-item ${location.pathname.startsWith('/schemes')?'active':''}`} onClick={()=>go('/schemes')}><span className="quick-text">{language==='mr'?'शासकीय योजना':'Government Schemes'}</span></button><button type="button" className={`user-quick-menu-item ${location.pathname.startsWith('/hospitals')||location.pathname.startsWith('/medicals')?'active':''}`} onClick={()=>go('/hospitals')}><span className="quick-text">{language==='mr'?'हॉस्पिटल्स व मेडिकल':'Hospitals & Medicals'}</span></button><button type="button" className="user-quick-menu-item" onClick={()=>{setMobileNav(false);setAccountOpen(true)}}><span className="quick-text">{language==='mr'?'माझे प्रोफाइल':'My profile'}</span></button><button type="button" className="user-quick-menu-item" onClick={()=>{setMobileNav(false);window.dispatchEvent(new CustomEvent('ward:open-panel-picker'));}}><span className="quick-text">{language==='mr'?'नगरसेवक पॅनेल बदला':'Switch Nagarsevak panel'}</span></button><button type="button" className={`user-quick-menu-item ${location.pathname.startsWith('/support')?'active':''}`} onClick={()=>go('/support')}><span className="quick-text">{language==='mr'?'सपोर्ट':'Support'}</span></button><button type="button" className="user-quick-menu-item user-quick-signout" onClick={()=>{setMobileNav(false);logout()}}><span className="quick-text">{language==='mr'?'साइन आउट':'Sign out'}</span></button></div></div></>}
  {noteToast&&<div className={`global-toast ${noteToast.type==='error'?'global-toast-error':'global-toast-success'}`} role={noteToast.type==='error'?'alert':'status'}><div><strong>{noteToast.title}</strong><div>{noteToast.message}</div></div><button type="button" onClick={()=>setNoteToast(null)} aria-label="Close">×</button></div>}
  {welcome&&<div className="global-toast global-toast-success user-welcome-toast" role="status"><div><strong>{language==='mr'?'यशस्वी':'Success'}</strong><div>{language==='mr'?`पुन्हा स्वागत आहे, ${user?.name||'वापरकर्ता'}`:`Welcome back, ${user?.name||'User'}`}</div></div><button type="button" onClick={()=>setWelcome(false)} aria-label="Close">×</button></div>}
  <NagarsevakPanelPicker
    open={panelOpen}
    list={panelList}
    selectedId={panelSelected}
    required={panelRequired}
    language={language}
    onClose={()=>setPanelOpen(false)}
    onSelect={(n)=>{
      const wardId=queryWard||user?.wardId;
      savePanelId(wardId,n.id);
      setPanelSelected(n.id);
      setPanelOpen(false);
      setPanelRequired(false);
      consumeNeedPanelPick();
      window.dispatchEvent(new CustomEvent('ward:portal-updated'));
    }}
  />
  <footer className="user-footer"><span>© {new Date().getFullYear()} KairoEdge Technologies PVT LTD</span><span>Secure registered ward account</span></footer>{accountOpen&&<Modal wide className="profile-modal" title={language==='mr'?'माझे प्रोफाइल':'My profile'} subtitle={language==='mr'?'तुमचा फोटो, संपर्क माहिती आणि पासवर्ड अद्ययावत करा':'Update your photo, contact details and password'} onClose={()=>setAccountOpen(false)}><ProfileEditor user={user} role="CITIZEN" onClose={()=>setAccountOpen(false)} onSaved={(u)=>{const latest={...(getUser()||{}),...u};localStorage.setItem('ward_user',JSON.stringify(latest));setUserVersion(v=>v+1);setAccountOpen(false);window.dispatchEvent(new CustomEvent('ward:user-updated'));window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'success',message:language==='mr'?'प्रोफाइल यशस्वीरित्या अद्ययावत केले':'Profile updated successfully'}}));}}/></Modal>}
 </div>;
}

function ProfileEditor({user,role,onClose,onSaved}){
 const roleKey=String(role||user?.role||user?.roleName||'').toUpperCase();
 const isNagarRole=roleKey==='NAGARSEVAK';
 const [form,setForm]=useState({
  name:String(user?.name||'').trim(),
  email:String(user?.email||'').trim(),
  mobile:String(user?.mobile||'').replace(/\D/g,'').slice(0,10),
  officialAddress:String(user?.officialAddress||'').trim(),
  officeTimings:String(user?.officeTimings||'').trim(),
  whatsapp:String(user?.whatsapp||'').replace(/\D/g,'').slice(0,10),
  bio:String(user?.bio||'').trim(),
  currentPassword:'',password:'',confirmPassword:'',
  photo:user?.photo||''
 });
 const [showPw,setShowPw]=useState({cur:false,nw:false,cf:false});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  api.me().then(r=>{
   const next=r?.data?.user||{};
   setForm(f=>({
    ...f,
    photo:f.photo||next.photo||'',
    name:f.name||next.name||'',
    email:f.email||next.email||'',
    mobile:f.mobile||String(next.mobile||'').replace(/\D/g,'').slice(0,10),
    officialAddress:f.officialAddress||next.officialAddress||'',
    officeTimings:f.officeTimings||next.officeTimings||'',
    whatsapp:f.whatsapp||String(next.whatsapp||'').replace(/\D/g,'').slice(0,10),
    bio:f.bio||next.bio||''
   }));
  }).catch(()=>{});
 },[]);
 async function save(e){
  e.preventDefault();setBusy(true);setError('');
  try{
   const payload={name:form.name.trim(),email:form.email.trim(),mobile:form.mobile.trim(),photo:form.photo||null};
   if(isNagarRole){
    payload.officialAddress=form.officialAddress.trim()||null;
    payload.officeTimings=form.officeTimings.trim()||null;
    payload.whatsapp=form.whatsapp.trim()||null;
    payload.bio=form.bio.trim()||null;
   }
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) throw new Error('Please enter a valid email address.');
   if(payload.mobile && !/^\d{10}$/.test(payload.mobile)) throw new Error('Mobile number must be exactly 10 digits.');
   if(isNagarRole && payload.whatsapp && !/^\d{10}$/.test(payload.whatsapp)) throw new Error('WhatsApp number must be 10 digits.');
   if(form.password){
    if(!form.currentPassword) throw new Error('Please enter your current password.');
    if(form.password.length<8) throw new Error('New password must be at least 8 characters.');
    if(form.password!==form.confirmPassword) throw new Error('New password and confirm password do not match.');
   }
   const r=await api.updateProfile(payload);
   if(form.password) await api.changePassword({currentPassword:form.currentPassword,password:form.password,confirmPassword:form.confirmPassword});
   onSaved(r.data);
  }catch(e){
   setError(e.message);
   window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:e.message}}));
  }finally{setBusy(false)}
 }
 const isMr=(localStorage.getItem('ward_language')||'en')==='mr';
 const roleLabel=prettyRole(role||user?.role||user?.roleName, isMr?'mr':'en');
 const wardText=user?.ward?formatWardLabel(user.ward):((user?.wardIds||[]).length?`${user.wardIds.length} ${isMr?'नियुक्त वॉर्ड':'assigned wards'}`:(isMr?'सर्व वॉर्ड':'All wards'));
 const wardDetail=user?.ward?.name?`${wardText} · ${user.ward.name}`:wardText;
 const pwStrength=(pw)=>{
  if(!pw) return null;
  let score=0;
  if(pw.length>=8) score++;
  if(/[A-Z]/.test(pw)&&/[a-z]/.test(pw)) score++;
  if(/\d/.test(pw)&&/[^A-Za-z0-9]/.test(pw)) score++;
  if(score<=1) return {label:isMr?'कमकुवत':'Weak',cls:'is-weak'};
  if(score===2) return {label:isMr?'मध्यम':'Good',cls:'is-good'};
  return {label:isMr?'मजबूत':'Strong',cls:'is-strong'};
 };
 const strength=pwStrength(form.password);
 const EyeIcon=({open})=>(
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
   {open ? (
    <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></>
   ) : (
    <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>
   )}
  </svg>
 );
 const pwField=(key,label,val,onChange,auto,req,minLen)=>(
  <label className="profile-pw-label">
   <span>{label}</span>
   <span className="profile-pw-input-wrap">
    <input type={showPw[key]?'text':'password'} autoComplete={auto} required={req} minLength={minLen} value={val} onChange={onChange} placeholder={minLen?(isMr?'किमान ८ अक्षरे':'Min 8 characters'):'••••••••'}/>
    <button type="button" className="profile-pw-toggle" onClick={()=>setShowPw(p=>({...p,[key]:!p[key]}))} aria-label={showPw[key]?'Hide password':'Show password'}>
     <EyeIcon open={showPw[key]}/>
    </button>
   </span>
  </label>
 );
 return (
  <div className="profile-editor">
   {error&&<div className="error-inline">{error}</div>}
   <form className="profile-edit-form" onSubmit={save}>
    <section className="profile-id-card profile-id-card-pro">
     <div className="profile-id-banner" aria-hidden="true"/>
     <div className="profile-id-body">
      <FaceAvatar name={form.name||user?.name} photo={form.photo} className="profile-hero-face"/>
      <div className="profile-hero-copy">
       <div className="profile-hero-name-row">
        <strong>{form.name||user?.name||(isMr?'तुमचे प्रोफाइल':'Your profile')}</strong>
        <span className="profile-status-dot" title="Active">{isMr?'सक्रिय':'Active'}</span>
       </div>
       <div className="profile-hero-pills">
        <span className="profile-role-pill">{roleLabel}</span>
        {wardText ? <span className="profile-ward-pill">{wardText}</span> : null}
        {user?.employeeProfile?.designation ? <span className="profile-ward-pill">{user.employeeProfile.designation}</span> : null}
        {isNagarRole && user?.wardSeat ? <span className="profile-ward-pill">Seat {user.wardSeat}</span> : null}
       </div>
       <small>{[form.email||user?.email, form.mobile||user?.mobile].filter(Boolean).join(' · ') || '—'}</small>
      </div>
     </div>
    </section>
    <section className="profile-card">
     <header className="profile-card-head">
      <div className="profile-card-title-row">
       <span className="profile-section-badge">01</span>
       <span>{isMr?'प्रोफाइल फोटो':'Profile photo'}</span>
      </div>
      <p>{isMr?'तुमच्या प्रोफाइल आणि डॅशबोर्डवर दिसणारा फोटो जोडा किंवा बदला.':'Add, crop, change, or remove the photo shown on your account and header.'}</p>
     </header>
     <CirclePhotoField label="" name={form.name||user?.name} value={form.photo} onChange={v=>setForm(f=>({...f,photo:v}))}/>
    </section>
    <section className="profile-card">
     <header className="profile-card-head">
      <div className="profile-card-title-row">
       <span className="profile-section-badge">02</span>
       <span>{isMr?'वैयक्तिक व संपर्क माहिती':'Personal & contact details'}</span>
      </div>
     </header>
     <div className="profile-fields">
      <label>{isMr?'पूर्ण नाव':'Full name'}<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>{isMr?'ईमेल':'Email'}<input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
      <label>{isMr?'मोबाईल':'Mobile'}<input required maxLength="10" inputMode="numeric" value={form.mobile} onChange={e=>setForm({...form,mobile:e.target.value.replace(/\D/g,'').slice(0,10)})}/></label>
      <label>{isMr?'वॉर्ड':'Ward'}<input readOnly value={wardDetail} /></label>
     </div>
    </section>
    {isNagarRole && (
     <section className="profile-card">
      <header className="profile-card-head">
       <div className="profile-card-title-row">
        <span className="profile-section-badge">03</span>
        <span>{isMr?'कार्यालय व जनसंपर्क माहिती':'Office & public desk details'}</span>
       </div>
       <p>{isMr?'डॅशबोर्ड व नागरिक पोर्टलवर दिसणारी कार्यालयीन वेळ आणि पत्ता.':'Shown on your dashboard info card and ward citizen portal.'}</p>
      </header>
      <div className="profile-fields">
       <label>{isMr?'कार्यालयीन वेळ':'Office timings'}<input value={form.officeTimings} onChange={e=>setForm({...form,officeTimings:e.target.value})} placeholder={isMr?'उदा. सकाळी ९ ते रात्री ९':'e.g. Mon–Sat 10 AM – 6 PM'}/></label>
       <label>{isMr?'व्हॉट्सअॅप नंबर':'WhatsApp number'}<input maxLength="10" inputMode="numeric" value={form.whatsapp} onChange={e=>setForm({...form,whatsapp:e.target.value.replace(/\D/g,'').slice(0,10)})} placeholder="10-digit WhatsApp"/></label>
       <label className="span-2">{isMr?'कार्यालय पत्ता':'Office address'}<input value={form.officialAddress} onChange={e=>setForm({...form,officialAddress:e.target.value})} placeholder={isMr?'जनसंपर्क कार्यालयाचा पत्ता':'Office / Sampark Karyalaya address'}/></label>
       <label className="span-2">{isMr?'संदेश / परिचय':'Public bio / vision'}<textarea rows="2" value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})} placeholder={isMr?'नागरिकांसाठी संक्षिप्त परिचय…':'Short public introduction for citizens…'}/></label>
      </div>
     </section>
    )}
    <section className="profile-card">
     <header className="profile-card-head">
      <div className="profile-card-title-row">
       <span className="profile-section-badge">{isNagarRole?'04':'03'}</span>
       <span>{isMr?'सुरक्षा व पासवर्ड':'Security & password'}</span>
      </div>
      <p>{isMr?'सध्याचा पासवर्ड ठेवण्यासाठी रिक्त ठेवा. नवीन पासवर्ड किमान ८ अक्षरांचा असावा.':'Leave blank to keep your current password. New password must be at least 8 characters.'}</p>
     </header>
     <div className="profile-fields">
      {pwField('cur', isMr?'सध्याचा पासवर्ड':'Current password', form.currentPassword, e=>setForm({...form,currentPassword:e.target.value}), 'current-password', Boolean(form.password))}
      {pwField('nw', isMr?'नवीन पासवर्ड':'New password', form.password, e=>setForm({...form,password:e.target.value}), 'new-password', false, 8)}
      {pwField('cf', isMr?'पासवर्ड पुष्टी करा':'Confirm password', form.confirmPassword, e=>setForm({...form,confirmPassword:e.target.value}), 'new-password', false, 8)}
      {strength && (
       <div className="profile-pw-meter">
        <div className={`profile-pw-bar ${strength.cls}`}><span/></div>
        <small>{isMr?'पासवर्ड क्षमता: ':'Password strength: '}<b>{strength.label}</b>{form.confirmPassword && (form.password===form.confirmPassword ? (isMr?' · ✓ जुळतो':' · ✓ Matches') : (isMr?' · जुळत नाही':' · Does not match'))}</small>
       </div>
      )}
     </div>
    </section>
    <section className="profile-card">
     <header className="profile-card-head">
      <div className="profile-card-title-row">
       <span className="profile-section-badge">{isNagarRole?'05':'04'}</span>
       <span>{isMr?'खाते व प्रवेश':'Account & access'}</span>
      </div>
     </header>
     <div className="profile-access-grid">
      <div><small>{isMr?'भूमिका':'Role'}</small><b>{roleLabel}</b></div>
      <div><small>{isMr?'वॉर्ड':'Ward'}</small><b>{wardDetail}</b></div>
      {user?.employeeProfile?.designation ? <div><small>{isMr?'पदनाम':'Designation'}</small><b>{user.employeeProfile.designation}</b></div> : null}
      <div><small>{isMr?'लॉगिन':'Login'}</small><b>{user?.email||form.email||'—'}</b></div>
      {roleKey==='CITIZEN' ? <div><small>{isMr?'प्रकार':'Account'}</small><b>{isMr?'नोंदणीकृत नागरिक':'Registered resident'}</b></div> : null}
     </div>
    </section>
    <div className="profile-actions">
     <button type="button" className="ghost-btn" onClick={onClose}>{isMr?'रद्द करा':'Cancel'}</button>
     <button className="primary-btn" disabled={busy}>{busy?(isMr?'जतन करत आहे…':'Saving…'):(isMr?'प्रोफाइल जतन करा':'Save profile')}</button>
    </div>
   </form>
  </div>
 );
}

function GlobalPagination(){
 const location=useLocation();
 const [state,setState]=useState({root:null,count:0});
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(10);

 useEffect(()=>{
  setPage(1);
  scrollMainToTop();
  let active=true;
  const scan=()=>{
   if(!active)return;
   const selectors=['.table-wrap tbody','.ward-grid','.family-grid','.scheme-grid','.birthday-grid'];
   let root=null;
   for(const sel of selectors){
    const candidates=[...document.querySelectorAll(sel)].filter(el=>!el.closest('.modal') && el.offsetParent!==null);
    const found=candidates.find(el=>el.children.length>0);
    if(found){root=found;break;}
   }
   const count=root?[...root.children].filter(el=>!(el.matches?.('tr') && el.querySelector('td[colspan], th[colspan]'))).length:0;
   setState(prev=>prev.root===root&&prev.count===count?prev:{root,count});
  };
  scan();
  const observer=new MutationObserver(scan);
  observer.observe(document.querySelector('.content')||document.body,{childList:true,subtree:true});
  window.addEventListener('resize',scan);
  return()=>{active=false;observer.disconnect();window.removeEventListener('resize',scan)};
 },[location.pathname]);

 useEffect(()=>{
  const root=state.root;
  if(!root||!state.count)return;
  const items=[...root.children];
  const totalPages=Math.max(1,Math.ceil(items.length/pageSize));
  const safePage=Math.min(page,totalPages);
  if(safePage!==page){setPage(safePage);return;}
  items.forEach((el,i)=>{el.style.display=(i>=(safePage-1)*pageSize&&i<safePage*pageSize)?'':'none';});
  return()=>items.forEach(el=>{el.style.display='';});
 },[state.root,state.count,page,pageSize]);

 if(['/groups','/messages','/deaths','/people','/voters','/complaints','/government-voter-lists','/staff','/users','/houses','/families','/shops','/hospitals','/nagarsevak-subscriptions','/ward-activation','/stakeholders','/sub-admins','/recycle-bin','/schemes','/follow-up-18','/schedules'].includes(location.pathname)||!state.count)return null;
 const totalPages=Math.max(1,Math.ceil(state.count/pageSize));
 const current=Math.min(page,totalPages);
 const go=p=>setPage(Math.max(1,Math.min(totalPages,p)));
 return <PaginationBar page={current} pages={totalPages} total={state.count} limit={pageSize} onPage={go} onLimit={n=>{setPageSize(n);setPage(1)}}/>;
}
function Shell({children}){
 const navigate=useNavigate(),location=useLocation(),navRef=useRef(null),[open,setOpen]=useState(false),[language,setLanguage]=useState(()=>localStorage.getItem('ward_language')||'en'),[notifications,setNotifications]=useState([]),[showNotifications,setShowNotifications]=useState(false),[showProfile,setShowProfile]=useState(false),[toast,setToast]=useState(null),[updatesOpen,setUpdatesOpen]=useState(()=>location.pathname.startsWith('/ward-updates')),[chatUnread,setChatUnread]=useState(0),[userVersion,setUserVersion]=useState(0);
 const user=getUser();
 void userVersion;
 const receivedNotifications=useMemo(()=>notifications.filter(n=>n.direction!=='SENT'),[notifications]);
 const sidebarScrollKey='ward_sidebar_scroll_top';
 const rememberSidebar=()=>{ window.dispatchEvent(new CustomEvent('ward:close-overlays')); setOpen(false); if(navRef.current){ const value=navRef.current.scrollTop; try{sessionStorage.setItem(sidebarScrollKey,String(value))}catch{} } };
 const sidebarGo=(e,to)=>{
  e.preventDefault();
  rememberSidebar();
  e.currentTarget.blur();
  navigate(to,{replace:true});
 };
 useEffect(()=>{
  setUpdatesOpen(location.pathname.startsWith('/ward-updates'));
  setOpen(false);setShowNotifications(false);setShowProfile(false);
  scrollMainToTop();
  ensureCurrentLanguage();
  const restore=()=>{
   if(!navRef.current)return;
   let value=0; try{value=Number(sessionStorage.getItem(sidebarScrollKey)||0)}catch{}
   if(Number.isFinite(value)) navRef.current.scrollTop=Math.max(0,value);
  };
  requestAnimationFrame(()=>{scrollMainToTop();restore();});
  const t=setTimeout(()=>{scrollMainToTop();restore();},80);
  return()=>clearTimeout(t);
 },[location.pathname]);
 useEffect(()=>{
  const nav=navRef.current;if(!nav)return;
  const save=()=>{try{sessionStorage.setItem(sidebarScrollKey,String(nav.scrollTop))}catch{}};
  nav.addEventListener('scroll',save,{passive:true});
  return()=>nav.removeEventListener('scroll',save);
 },[]);
 useEffect(()=>{const onKey=e=>{if(e.key==='Escape'){setOpen(false);setShowNotifications(false);setShowProfile(false)}};document.addEventListener('keydown',onKey);return()=>document.removeEventListener('keydown',onKey)},[]);
 useEffect(()=>{document.title=`${pageTitle(location.pathname,user,language)} · WardSetu`},[location.pathname,user,language]);
 useEffect(()=>{
  let live=true;
  const syncUser=()=>{
   api.me().then(r=>{
    if(!live) return;
    const next=r?.data?.user;
    const cur=getUser();
    if(!next||!cur) return;
    const prevPerms=JSON.stringify(cur.permissions||[]);
    const nextPerms=JSON.stringify(next.permissions||[]);
    const updated={
     ...cur,
     ...next,
     permissions:next.permissions??cur.permissions,
     role:next.roleName||next.role||cur.role,
     roleName:next.roleName||next.roleName||cur.role
    };
    localStorage.setItem('ward_user',JSON.stringify(updated));
    if(prevPerms!==nextPerms||cur.name!==next.name||cur.photo!==next.photo||cur.email!==next.email||cur.mobile!==next.mobile||cur.role!==(next.roleName||next.role)){
     setUserVersion(v=>v+1);
    }
   }).catch(()=>{});
  };
  syncUser();
  const t=setInterval(()=>{if(document.visibilityState==='hidden')return;syncUser();},60000);
  const onFocus=()=>syncUser();
  const onPermChange=()=>syncUser();
  const onVis=()=>{if(document.visibilityState==='visible')syncUser();};
  const onOpenProfile=()=>setShowProfile(true);
  window.addEventListener('focus',onFocus);
  window.addEventListener('ward:permissions-updated',onPermChange);
  window.addEventListener('ward:open-profile',onOpenProfile);
  document.addEventListener('visibilitychange',onVis);
  return()=>{
   live=false;
   clearInterval(t);
   window.removeEventListener('focus',onFocus);
   window.removeEventListener('ward:permissions-updated',onPermChange);
   window.removeEventListener('ward:open-profile',onOpenProfile);
   document.removeEventListener('visibilitychange',onVis);
  };
 },[]);
 useEffect(()=>{
  let live=true;
  let primed=false;
  let seen=new Set();
  const load=()=>api.notifications().then(r=>{
   if(!live)return;
   const rows=(r.data||[]).filter(n=>n.direction!=='SENT');
   if(primed){
    const fresh=rows.find(n=>!n.isRead && !seen.has(n.id) && /COMPLAINT|SCHEME|NAGARSEVAK_ACTIVATED|WARD_|DEATH_|BIRTHDAY_|SCHEDULE/.test(String(n.type||'').toUpperCase()));
    if(fresh) window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'success',message:`${fresh.title}: ${fresh.message}`}}));
   }
   primed=true;
   seen=new Set(rows.map(n=>n.id));
   setNotifications(rows);
  }).catch(()=>{});
  const tick=()=>{if(document.visibilityState==='hidden')return;load();};
  load();
  const t=setInterval(tick,60000);
  const onFocus=()=>tick();
  const onVis=()=>{if(document.visibilityState==='visible')load();};
  window.addEventListener('focus',onFocus);
  document.addEventListener('visibilitychange',onVis);
  return()=>{live=false;clearInterval(t);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onVis)};
 },[]);
 useEffect(()=>{
  let live=true;
  const loadChat=()=>{
   if(document.visibilityState==='hidden')return;
   const activePanel=getSavedPanelId(user?.wardId);
   api.chatGroups({summary:1,...(activePanel?{nagarsevakUserId:activePanel}:{})}).then(r=>{
    if(!live)return;
    setChatUnread((r.data||[]).reduce((n,g)=>n+Number(g.unreadCount||0),0));
   }).catch(()=>{});
  };
  loadChat();
  const t=setInterval(loadChat,45000);
  const onFocus=()=>loadChat();
  const onVis=()=>{if(document.visibilityState==='visible')loadChat();};
  window.addEventListener('focus',onFocus);
  window.addEventListener('ward:chat-refresh',onFocus);
  window.addEventListener('ward:portal-updated',onFocus);
  document.addEventListener('visibilitychange',onVis);
  return()=>{live=false;clearInterval(t);window.removeEventListener('focus',onFocus);window.removeEventListener('ward:chat-refresh',onFocus);window.removeEventListener('ward:portal-updated',onFocus);document.removeEventListener('visibilitychange',onVis)};
 },[location.pathname,user?.wardId]);
 useEffect(()=>{
  let live=true;
  const syncUser=()=>{
   api.me().then(r=>{
    if(!live)return;
    const next=r?.data?.user;
    const cur=getUser();
    if(!next||!cur)return;
    const updated={...cur,...next,role:next.roleName||next.role||cur.role,roleName:next.roleName||cur.roleName||cur.role};
    localStorage.setItem('ward_user',JSON.stringify(updated));
    if(cur.photo!==next.photo||cur.name!==next.name||cur.email!==next.email||cur.mobile!==next.mobile){
     setUserVersion(v=>v+1);
    }
   }).catch(()=>{});
  };
  syncUser();
  const onUserUpdated=()=>setUserVersion(v=>v+1);
  window.addEventListener('ward:user-updated',onUserUpdated);
  return()=>{live=false;window.removeEventListener('ward:user-updated',onUserUpdated)};
 },[]);
 useEffect(()=>{
  const handler=e=>setToast(e.detail||null);
  window.addEventListener('ward:toast',handler);
  return()=>window.removeEventListener('ward:toast',handler);
 },[]);
 useEffect(()=>{
  if(location.state?.signedOut){setToast({type:'success',message:'You have been signed out successfully.'});navigate('/admin',{replace:true,state:null});return;}
  if(location.state?.sessionExpired){setToast({type:'error',message:'Your 30-minute inactive session has expired. Please sign in again.'});navigate('/admin',{replace:true,state:null});return;}
  if(location.state?.welcome){
   setToast({type:'success',message:`Welcome back, ${user?.name||'User'}`});
   navigate(location.pathname,{replace:true,state:null});
  }
 },[location.pathname,location.state,user?.name,navigate]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(null),4500);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{
  const expire=()=>{sessionStorage.setItem('ward_session_expired','1');clearSession();setShowNotifications(false);setShowProfile(false);navigate('/admin',{replace:true})};
  window.addEventListener('ward:session-expired',expire);
  const token=localStorage.getItem('ward_token'); if(!token)return()=>window.removeEventListener('ward:session-expired',expire);
  let timer;
  try{const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));const ms=(Number(payload.exp)*1000)-Date.now();if(ms<=0)expire();else timer=setTimeout(expire,ms+250);}catch{}
  return()=>{clearTimeout(timer);window.removeEventListener('ward:session-expired',expire)};
 },[navigate]);
 useEffect(()=>{initLanguage();},[]);
 useEffect(()=>{applyLanguage(language)},[language]);
 useEffect(()=>{
  const labelTables=()=>{
   document.querySelectorAll('table').forEach(table=>{
    table.classList.add('responsive-table');
    const heads=[...table.querySelectorAll('thead th')].map(th=>th.textContent.trim());
    table.querySelectorAll('tbody tr').forEach(tr=>{
     [...tr.children].forEach((td,i)=>{
      if(td.tagName!=='TD')return;
      const existing=String(td.getAttribute('data-label')||'').trim();
      const fromHead=heads[i]||'';
      const hasAction=!!td.querySelector('button,a,.card-actions,.staff-action-grid,.staff-actions');
      const label=fromHead||existing||(hasAction?'Actions':'');
      if(label) td.setAttribute('data-label',label);
      else td.removeAttribute('data-label');
     });
    });
   });
  };
  labelTables();
  const observer=new MutationObserver(labelTables);
  observer.observe(document.body,{childList:true,subtree:true});
  return()=>observer.disconnect();
 },[]);
 useEffect(()=>{document.body.classList.toggle('nav-open',open);return()=>document.body.classList.remove('nav-open')},[open]);
 useEffect(()=>{if(showProfile||showNotifications)document.body.classList.add('modal-open');else document.body.classList.remove('modal-open');return()=>document.body.classList.remove('modal-open')},[showProfile,showNotifications]);
 useEffect(()=>{
  if(!showNotifications)return;
  const close=e=>{if(!e.target.closest('.notification-wrap'))setShowNotifications(false)};
  document.addEventListener('pointerdown',close);
  return()=>document.removeEventListener('pointerdown',close);
 },[showNotifications]);
 const openNotification=async(n)=>{try{if(!n.isRead){await api.markNotificationRead(n.id);setNotifications(x=>x.map(a=>a.id===n.id?{...a,isRead:true}:a))}setShowNotifications(false);navigate(notificationTarget(n,'staff'));}catch(e){window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'error',message:e.message}}))}};
 const logout=()=>{if(!window.confirm(language==='mr'?'तुम्हाला खात्री आहे की तुम्ही साइन आउट करू इच्छिता?':'Are you sure you want to sign out?'))return;clearSession();setOpen(false);setShowNotifications(false);setShowProfile(false);window.location.replace('/admin')}; const role=roleOf(user);
 const visibleSections=navSections.map(s=>({...s,items:s.items.filter(([, , ,key])=>allowed(key,user))})).filter(s=>s.items.length);
 const pretty=prettyRole(user);
 const chipName=String(user?.name||'').trim()||pretty;
 const chipRole=chipName.toLowerCase()===String(pretty||'').trim().toLowerCase()?'':pretty;
  return <div className={`app-shell ${isNagarsevak(user) ? 'is-nagarsevak-shell' : ''} ${isEmployee(user) ? 'is-employee-shell' : ''}`}><a className="skip-link" href="#main-content">Skip to content</a><aside className={`sidebar ${open?'open':''}`}><div className="brand"><div className="brand-header-left"><div className="brand-mark notranslate" translate="no"><BrandIcon size={32} variant="light" /></div><div><strong className="notranslate" translate="no">WardSetu</strong><span>Municipal workspace</span></div></div><button type="button" className="sidebar-close-btn" onClick={()=>setOpen(false)} aria-label="Close menu">✕</button></div><nav ref={navRef} aria-label="Main">{visibleSections.map(section=><div className="nav-section" key={section.id}><div className="nav-section-label">{language==='mr'?section.mr:section.en}</div>{section.items.map(([to,label,icon,key])=><AdminNavItem key={key} to={to} label={label} icon={icon} itemKey={key} language={language} user={user} updatesOpen={updatesOpen} setUpdatesOpen={setUpdatesOpen} navRef={navRef} sidebarScrollKey={sidebarScrollKey} sidebarGo={sidebarGo} chatUnread={chatUnread}/>)}</div>)}</nav><div className="sidebar-footer"><button className="logout-btn" onClick={logout}>{language==='mr'?'साइन आउट':'Sign out'}</button></div></aside>{open&&<button className="scrim" onClick={()=>setOpen(false)}/>}<main className="main"><header className="topbar"><div className="admin-mobile-brand notranslate" translate="no" aria-hidden="true"><BrandIcon size={26} variant="light" /></div><button className="menu-btn" onClick={()=>setOpen(v=>!v)}>☰</button><div className="topbar-context"><div className="topbar-title">{pageTitle(location.pathname, user, language)}</div></div><div className="topbar-actions"><button type="button" className="language-btn notranslate" translate="no" onClick={()=>switchLanguage(language==='en'?'mr':'en')} title="Change language">{language==='en'?'मराठी':'English'}</button><div className="notification-wrap"><button className="notification-btn" onClick={()=>setShowNotifications(v=>!v)} aria-label="Notifications" title="Notifications"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{display:'inline-block',verticalAlign:'middle'}}><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>{receivedNotifications.filter(n=>!n.isRead).length>0&&<span className="notification-count">{receivedNotifications.filter(n=>!n.isRead).length}</span>}</button>{showNotifications&&<><button type="button" className="notification-scrim" onClick={()=>setShowNotifications(false)} aria-label="Close notifications"/><div className="notification-popover"><div className="notification-popover-head"><strong>{language==='mr'?'सूचना':'Notifications'}</strong>{notifications.length>0&&<div className="card-actions">{notifications.some(n=>!n.isRead)&&<button type="button" className="small-btn" onClick={async()=>{await api.markAllNotificationsRead();setNotifications(x=>x.map(a=>a.direction==='SENT'?a:{...a,isRead:true}))}}>{language==='mr'?'सर्व वाचले':'Mark all read'}</button>}<button type="button" className="small-btn danger" onClick={async()=>{if(!window.confirm(language==='mr'?'सर्व सूचना साफ करायच्या आहेत का?':'Clear all notifications?'))return;await api.clearNotifications();setNotifications([])}}>{language==='mr'?'साफ करा':'Clear'}</button></div>}</div>{!notifications.length?<div className="muted notification-empty">{language==='mr'?'कोणत्याही सूचना नाहीत':'No notifications'}</div>:notifications.map(n=><button key={n.id} className={`notification-item ${n.isRead?'read':''} ${/SCHEDULE/.test(n.type)?'notification-item-schedule':''}`} onClick={()=>openNotification(n)}><div className="notification-item-title-row"><strong>{n.title}</strong>{/SCHEDULE/.test(n.type)&&<span className="notification-schedule-tag">Schedule</span>}</div><span>{n.message}</span><small>From: {n.sender?.name||'System'} · {n.type?.replaceAll('_',' ')||'Notification'} · {n.createdAt?new Date(n.createdAt).toLocaleString('en-IN'):''}</small></button>)}</div></>}</div><button className="user-chip user-chip-button" onClick={()=>setShowProfile(true)} aria-label="Open profile"><FaceAvatar name={chipName} photo={user?.photo} className="user-chip-face"/><div className="user-text notranslate" translate="no"><strong>{chipName}</strong>{chipRole?<span>{chipRole}</span>:null}</div></button></div></header><div className={`content ${location.pathname.startsWith('/groups') ? 'content-chat' : ''}`} id="main-content">{children}<GlobalPagination/><footer className="app-footer"><span>© {new Date().getFullYear()} KairoEdge Technologies PVT LTD</span></footer></div>{toast&&<div className={`global-toast ${toast.type==='error'?'global-toast-error':'global-toast-success'}`} role={toast.type==='error'?'alert':'status'}><div><strong>{toast.type==='error'?'Action failed':'Success'}</strong><div>{toast.message}</div></div><button type="button" onClick={()=>setToast(null)} aria-label="Close">×</button></div>}{showProfile&&<div className="modal-backdrop" onPointerDown={()=>setShowProfile(false)}><div className="modal profile-modal" role="dialog" aria-modal="true" aria-label={language==='mr'?'माझे प्रोफाईल':'My profile'} onPointerDown={e=>e.stopPropagation()}><div className="modal-header profile-modal-header"><div><h2>{language==='mr'?'माझे प्रोफाईल':'My profile'}</h2><span>{language==='mr'?'तुमचा फोटो, संपर्क माहिती आणि पासवर्ड बदला':'Update your photo, contact details and password'}</span></div><button type="button" className="icon-btn" onClick={()=>setShowProfile(false)}>×</button></div><ProfileEditor user={user} role={role} onClose={()=>setShowProfile(false)} onSaved={(u)=>{const latest={...(getUser()||user),...u};localStorage.setItem('ward_user',JSON.stringify(latest));setUserVersion(v=>v+1);setShowProfile(false);window.dispatchEvent(new CustomEvent('ward:user-updated'));window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'success',message:language==='mr'?'प्रोफाइल यशस्वीरित्या अद्ययावत केले':'Profile updated successfully'}}));}}/></div></div>}</main></div>
}
function PortalRoute({plainMode=false}){
  const u=getUser();
  if(!u) return <Navigate to="/login" replace/>;
  if(String(u.role||'').toUpperCase()==='CITIZEN' && peekNeedPanelPick()) return <Navigate to="/login" replace/>;
  return <CitizenShell><UserPanel plainMode={plainMode}/></CitizenShell>;
}
function CitizenOnly({children}){
  const u=getUser();
  if(!u) return <Navigate to="/login" replace/>;
  const search=typeof window!=='undefined'?window.location.search:'';
  const isPreview=Boolean(search&&/preview=citizen|preview=true/.test(search));
  if(String(u.role||'').toUpperCase()!=='CITIZEN'&&!isPreview) return <Navigate to="/dashboard" replace/>;
  return <CitizenShell>{children}</CitizenShell>;
}
function Guard({permission,children}){
 const u=getUser();
 if(roleName(u)==='CITIZEN') return <Navigate to="/" replace/>;
 const ok=allowed(permission,u);
 return ok?children:<Navigate to="/dashboard" replace/>;
}
function AdminOnly({children}){
 const u=getUser();
 if(!u)return <Navigate to="/admin" replace/>;
 if(String(u.role||'').toUpperCase()==='CITIZEN')return <Navigate to="/" replace/>;

 return <Shell>{children}</Shell>;
}
function RolePage({citizen,admin}){
 const u=getUser();
 if(!u)return <Navigate to={admin?'/admin':'/login'} replace/>;
 if(String(u.role||'').toUpperCase()==='CITIZEN')return citizen;
 return admin;
}
function Fallback(){
 const u=getUser();
 if(u&&String(u.role||'').toUpperCase()==='CITIZEN')return <Navigate to="/" replace/>; return <Navigate to="/dashboard" replace/>;
}
class AppErrorBoundary extends React.Component {
 constructor(props){ super(props); this.state={error:null}; }
 static getDerivedStateFromError(error){ return {error}; }
 componentDidCatch(error,info){ console.error('WardSetu UI error',error,info); }
 render(){
  if(this.state.error){
   return <div className="app-crash-screen"><div className="app-crash-card"><div className="brand-mark"><BrandIcon size={36} variant="light" /></div><span className="eyebrow">WARD DESK</span><h1>Something went wrong</h1><p>The page could not be rendered. Your saved data and session are still protected.</p><pre>{this.state.error?.message||'Unexpected UI error'}</pre><div className="card-actions"><button className="primary-btn" onClick={()=>window.location.reload()}>Reload page</button><button className="ghost-btn" onClick={()=>{this.setState({error:null});window.history.back()}}>Go back</button></div></div></div>;
  }
  return this.props.children;
 }
}

function signedInHome(){
 const u=getUser();
 if(!u) return '';
 return String(u.role||'').toUpperCase()==='CITIZEN'?'/':'/dashboard';
}
function bounceAuthPagesIfSignedIn(){
 const dest=signedInHome();
 if(!dest) return;
 const path=window.location.pathname;
 const loginView=typeof document!=='undefined'&&document.querySelector('.login-page-v2');
 if(path==='/login'||path==='/register'||path.startsWith('/r/')||path==='/admin/login'||(loginView&&(path==='/'||path==='/admin'))){
  if(path==='/login' && dest==='/' && peekNeedPanelPick()) return;
  if(path===dest&&!loginView) return;
  window.history.replaceState(null,'',dest);
  window.location.replace(dest);
 }
}

export default function App(){
 useEffect(()=>{
  bounceAuthPagesIfSignedIn();
  const onShow=e=>{if(e.persisted) bounceAuthPagesIfSignedIn();};
  window.addEventListener('pageshow',onShow);
  window.addEventListener('popstate',bounceAuthPagesIfSignedIn);
  return()=>{window.removeEventListener('pageshow',onShow);window.removeEventListener('popstate',bounceAuthPagesIfSignedIn);};
 },[]);
 useEffect(()=>{
  const IDLE_MS=30*60*1000, KEY='ward_last_activity';
  const token=localStorage.getItem('ward_token');
  if(!token)return;
  let tokenIssuedAt=0;
  try{const part=token.split('.')[1];const payload=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));tokenIssuedAt=Number(payload.iat)*1000||0;}catch{}
  let last=Number(localStorage.getItem(KEY)||0);
  if(!Number.isFinite(last)||last<=0) last=tokenIssuedAt||Date.now();
  if(!localStorage.getItem(KEY)) localStorage.setItem(KEY,String(last));
  const expire=()=>expireSessionHard();
  const activity=()=>{const now=Date.now();if(now-last>1000){last=now;localStorage.setItem(KEY,String(now));}};
  const events=['pointerdown','pointermove','mousemove','keydown','touchstart','scroll','click'];
  events.forEach(e=>window.addEventListener(e,activity,{passive:true}));
  const check=()=>{if(Date.now()-last>=IDLE_MS)expire();};
  check(); const timer=setInterval(check,15000);
  return()=>{clearInterval(timer);events.forEach(e=>window.removeEventListener(e,activity));};
 },[]);
 return <AppErrorBoundary><Routes>
  <Route path="/" element={<HomeEntry/>}/>
  <Route path="/citizen-portal" element={<PortalRoute/>}/>
  <Route path="/portal" element={<PortalRoute/>}/>
  <Route path="/citizen-default" element={<PortalRoute plainMode={true}/>}/>
  <Route path="/plain" element={<PortalRoute plainMode={true}/>}/>
  <Route path="/admin" element={<AdminEntry/>}/>
  <Route path="/login" element={getUser()?(String(getUser()?.role||'').toUpperCase()==='CITIZEN'?(peekNeedPanelPick()?<Login mode="user"/>:<Navigate to="/" replace/>):<Navigate to="/dashboard" replace/>):<Login mode="user"/>}/>
  <Route path="/admin/login" element={<Navigate to="/admin" replace/>}/>
  <Route path="/register" element={getUser()?<Navigate to="/" replace/>:<Register/>}/>
  <Route path="/r/:code" element={getUser()?<Navigate to="/" replace/>:<Register/>}/>

  {/* Shared URLs: the same path serves the citizen portal for citizens and the administration page for staff. */}
  <Route path="/ward-updates" element={<RolePage citizen={<CitizenShell><WardUpdates/></CitizenShell>} admin={<AdminOnly><Guard permission="WARD_UPDATES"><WardUpdates/></Guard></AdminOnly>}/>} />
  <Route path="/ward-updates/new" element={<AdminOnly><Guard permission="WARD_UPDATES"><WardUpdates autoOpen/></Guard></AdminOnly>}/>
  <Route path="/gallery" element={<RolePage citizen={<CitizenShell><Gallery/></CitizenShell>} admin={<AdminOnly><Gallery/></AdminOnly>}/>} />
  <Route path="/schemes" element={<RolePage citizen={<CitizenShell><Schemes/></CitizenShell>} admin={<AdminOnly><Guard permission="SCHEMES"><Schemes/></Guard></AdminOnly>}/>} />
  <Route path="/hospitals" element={<RolePage citizen={<CitizenShell><Hospitals/></CitizenShell>} admin={<AdminOnly><Guard permission="HOSPITALS"><Hospitals/></Guard></AdminOnly>}/>} />
  <Route path="/medicals" element={<Navigate to="/hospitals?tab=medicals" replace />} />
  <Route path="/messages" element={<Navigate to="/groups" replace/>}/>
  <Route path="/groups" element={<RolePage citizen={<CitizenShell><Groups/></CitizenShell>} admin={<AdminOnly><Guard permission="CHAT"><Groups/></Guard></AdminOnly>}/>} />
  <Route path="/my-complaints" element={<CitizenOnly><UserComplaints language={(localStorage.getItem('ward_language')||'en')}/></CitizenOnly>}/>
  <Route path="/support" element={<RolePage citizen={<CitizenShell><Support/></CitizenShell>} admin={<AdminOnly><Support/></AdminOnly>}/>} />


  {/* Administration */}
  <Route path="/dashboard" element={<AdminOnly><Dashboard/></AdminOnly>}/>
  <Route path="/schedules" element={<AdminOnly><Guard permission="SCHEDULES"><Schedules/></Guard></AdminOnly>}/>
  <Route path="/wards" element={<AdminOnly><Guard permission="WARDS"><Wards/></Guard></AdminOnly>}/>
  <Route path="/ward-information" element={<AdminOnly><Guard permission="WARD_INFORMATION"><WardInformation/></Guard></AdminOnly>}/>
  <Route path="/portal-management" element={<AdminOnly>{(isMaster(getUser()) || isSubMaster(getUser()) || isNagarsevak(getUser())) ? <PortalManagement/> : <Navigate to="/dashboard" replace/>}</AdminOnly>}/>
  <Route path="/election-data" element={<AdminOnly><Guard permission="ELECTION_DATA"><ElectionData/></Guard></AdminOnly>}/>
  <Route path="/stakeholders" element={<AdminOnly>{isMaster(getUser()) ? <Stakeholders/> : <Navigate to="/dashboard" replace/>}</AdminOnly>}/>
  <Route path="/staff" element={<AdminOnly><Guard permission="STAFF"><Staff/></Guard></AdminOnly>}/>
  <Route path="/ward-activation" element={<AdminOnly>{isMaster(getUser()) ? <WardActivation/> : <Navigate to="/dashboard" replace/>}</AdminOnly>}/>
  <Route path="/active-panels" element={<AdminOnly>{(isMaster(getUser()) || isSubMaster(getUser())) ? <ActivePanels/> : <Navigate to="/dashboard" replace/>}</AdminOnly>}/>
  <Route path="/nagarsevak-subscriptions" element={<AdminOnly><Guard permission="NAGARSEVAK_SUBSCRIPTIONS"><NagarsevakSubscriptions/></Guard></AdminOnly>}/>
  <Route path="/users" element={<AdminOnly><Guard permission="USERS"><Users/></Guard></AdminOnly>}/>
  <Route path="/resident-registration" element={<AdminOnly>{(isMaster(getUser()) || isSubMaster(getUser()) || isNagarsevak(getUser()) || isEmployee(getUser())) ? <ResidentRegistration/> : <Navigate to="/dashboard" replace/>}</AdminOnly>}/>
  <Route path="/sub-admins" element={<AdminOnly>{isMaster(getUser()) ? <SubAdmins/> : <Navigate to="/dashboard" replace/>}</AdminOnly>}/>
  <Route path="/houses" element={<AdminOnly><Guard permission="HOUSES"><Houses/></Guard></AdminOnly>}/>
  <Route path="/families" element={<AdminOnly><Guard permission="FAMILIES"><Families/></Guard></AdminOnly>}/>
  <Route path="/shops" element={<AdminOnly><Guard permission="SHOPS"><Shops/></Guard></AdminOnly>}/>
  <Route path="/people" element={<AdminOnly><Guard permission="PEOPLE"><People/></Guard></AdminOnly>}/>
  <Route path="/voters" element={<AdminOnly><Guard permission="VOTERS"><Voters/></Guard></AdminOnly>}/>
  <Route path="/government-voter-lists" element={<AdminOnly><Guard permission="GOVERNMENT_VOTER_LISTS"><GovernmentVoterLists/></Guard></AdminOnly>}/>
  <Route path="/birthdays" element={<AdminOnly><Guard permission="BIRTHDAYS"><Birthdays/></Guard></AdminOnly>}/>
  <Route path="/follow-up-18" element={<AdminOnly><Guard permission="FOLLOWUP"><FollowUp18/></Guard></AdminOnly>}/>
  <Route path="/deaths" element={<AdminOnly><Guard permission="DEATH"><Deaths/></Guard></AdminOnly>}/>
  <Route path="/complaints" element={<AdminOnly><Guard permission="COMPLAINTS"><Complaints/></Guard></AdminOnly>}/>
  <Route path="/reports" element={<AdminOnly><Guard permission="REPORTS"><Reports/></Guard></AdminOnly>}/>
  <Route path="/recycle-bin" element={<AdminOnly><Guard permission="RECYCLE"><RecycleBin/></Guard></AdminOnly>}/>
  <Route path="*" element={<Fallback/>}/>
 </Routes></AppErrorBoundary>;
}
