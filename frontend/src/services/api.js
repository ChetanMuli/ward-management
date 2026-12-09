const API_BASE_URL=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/$/,'');
export const getToken=()=>localStorage.getItem('ward_token');
export const setSession=(token,user)=>{localStorage.setItem('ward_token',token);localStorage.setItem('ward_user',JSON.stringify(user));localStorage.setItem('ward_last_activity',String(Date.now()));localStorage.removeItem('ward_scope');};
export const clearSession=()=>{localStorage.removeItem('ward_token');localStorage.removeItem('ward_user');localStorage.removeItem('ward_scope');localStorage.removeItem('ward_last_activity');};
export const getUser=()=>{
 try{
  const raw=localStorage.getItem('ward_user'); const token=localStorage.getItem('ward_token');
  if(!raw||!token)return null;
  const part=token.split('.')[1]; if(!part)return null;
  const payload=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));
  if(Number(payload.exp)*1000<=Date.now()){clearSession();return null;}
  return JSON.parse(raw);
 }catch{return null}
};
export const getWardScope=()=>localStorage.getItem('ward_scope')||'';
export const setWardScope=id=>id?localStorage.setItem('ward_scope',id):localStorage.removeItem('ward_scope');

async function authorizedFetch(path,options={}){
 const headers={...(options.headers||{})};
 if(options.body && !(options.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type']='application/json';
 const token=getToken();
 const isPublicAuth=path.includes('/auth/');
 if(token&&!isPublicAuth) headers.Authorization=`Bearer ${token}`;
 let response;
 try {
   response=await fetch(`${API_BASE_URL}${path}`,{...options,headers});
 } catch (_) {
   throw new Error('Unable to reach the server. Please check your connection and try again.');
 }
 if(response.status===401){
  let payload=null; try{payload=await response.clone().json()}catch{}
  if(token){clearSession();window.dispatchEvent(new CustomEvent('ward:session-expired'));throw new Error('Session expired. Please sign in again.');}
  throw new Error(payload?.message||payload?.error||'Invalid credentials');
 }
 return response;
}
function extractErrorMessage(response,payload,fallback){
 const detail=Array.isArray(payload?.errors)
   ? payload.errors.map(x=>x.msg||x.message||x.path).filter(Boolean).join('; ')
   : (payload?.errors && typeof payload.errors==='object' ? Object.values(payload.errors).flat().join('; ') : '');
 const statusText=response.status===409?'This record already exists or conflicts with existing data.'
   : response.status===422?'Please check the highlighted information and try again.'
   : response.status===403?'You are not allowed to perform this action.'
   : response.status===404?'The requested record was not found.'
   : '';
 return [payload?.message||payload?.error||statusText||fallback||`Request failed (${response.status})`,detail].filter(Boolean).join(': ');
}
async function request(path,options={}){
 const response=await authorizedFetch(path,options);
 let payload=null; try{payload=await response.json()}catch{}
 if(!response.ok){
  throw new Error(extractErrorMessage(response,payload));
 }
 if(!options.silent && options.method && ['POST','PATCH','DELETE'].includes(String(options.method).toUpperCase()) && !path.includes('/auth/') && !path.includes('/chat/') && !path.endsWith('/read')){
   const message=payload?.message||actionSuccessMessage(path,String(options.method).toUpperCase());
   window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'success',message}}));
 }
 return payload;
}
function actionSuccessMessage(path,method){
 const parts=path.split('/').filter(Boolean);
  const names={wards:'ward',areas:'area',houses:'house',shops:'shop / office',apartments:'apartment',families:'family',persons:'citizen',voters:'voter status',complaints:'complaint',employees:'employee',corporators:'Nagarsevak',profile:'profile',notifications:'notification', 'maintenance':'maintenance', 'sub-admins':'Sub Master Admin', schemes:'scheme', deaths:'death record', 'ward-activations':'ward activation', 'nagarsevak-subscriptions':'Nagarsevak subscription', schedules:'schedule item'};
 const name=path.includes('/death')?'death record':(names[parts[2]]||names[parts[1]]||'record');
 if(method==='POST') return `${name.charAt(0).toUpperCase()+name.slice(1)} created successfully.`;
 if(method==='PATCH') return `${name.charAt(0).toUpperCase()+name.slice(1)} updated successfully.`;
 if(method==='DELETE') return `${name.charAt(0).toUpperCase()+name.slice(1)} deleted successfully.`;
 return 'Action completed successfully.';
}
const qs=p=>{const clean=Object.entries(p||{}).filter(([,v])=>v!==undefined&&v!==null&&v!=='');return clean.length?'?'+new URLSearchParams(clean):''};
const v2=(path,p={})=>request(`/v2${path}${qs(p)}`);
const v2Request=(path,options={})=>request(`/v2${path}`,options);

export const api={
 get:(path,p={})=>v2(path.startsWith('/v2')?path.slice(3):path,p),
 post:(path,d)=>v2Request(path.startsWith('/v2')?path.slice(3):path,{method:'POST',body:JSON.stringify(d)}),
 patch:(path,d)=>v2Request(path.startsWith('/v2')?path.slice(3):path,{method:'PATCH',body:JSON.stringify(d)}),
 delete:path=>v2Request(path.startsWith('/v2')?path.slice(3):path,{method:'DELETE'}),
 login:(identifier,password)=>v2Request('/auth/login',{method:'POST',body:JSON.stringify({identifier,password})}),
 forgotRequest:d=>v2Request('/auth/forgot/request',{method:'POST',body:JSON.stringify(d)}),
 forgotReset:d=>v2Request('/auth/forgot/reset',{method:'POST',body:JSON.stringify(d)}),
 registrationWards:(invite)=>v2('/auth/registration-wards',invite?{invite,t:Date.now()}:{t:Date.now()}),
 registerCitizen:d=>v2Request('/auth/register',{method:'POST',body:JSON.stringify(d)}),
 me:()=>v2('/me'),
 updateProfile:d=>v2Request('/profile',{method:'PATCH',body:JSON.stringify(d)}),
 changePassword:d=>v2Request('/profile/password',{method:'POST',body:JSON.stringify(d)}),
 subAdmins:()=>v2('/sub-admins'),
 createSubAdmin:d=>v2Request('/sub-admins',{method:'POST',body:JSON.stringify(d)}),
 updateSubAdmin:(id,d)=>v2Request(`/sub-admins/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 resetUserPassword:(userId,d)=>v2Request(`/staff/password-reset/${userId}`,{method:'POST',body:JSON.stringify(d)}),
 schemes:(p={})=>v2('/schemes',p),
 createScheme:d=>v2Request('/schemes',{method:'POST',body:JSON.stringify(d)}),
 updateScheme:(id,d)=>v2Request(`/schemes/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteScheme:id=>v2Request(`/schemes/${id}`,{method:'DELETE'}),
 deathRecords:(p={})=>v2('/death-records',p),
 restoreDeath:id=>v2Request(`/death-records/${id}/restore`,{method:'POST'}),
 governmentVoterLists:(p={})=>v2('/government-voter-lists',p),
 electionData:()=>v2('/election-data'),
 governmentVoterList:id=>v2(`/government-voter-lists/${id}`),
 uploadGovernmentVoterList:async(file,options={})=>{const f=new FormData();f.append('file',file);if(options.wardIds)f.append('wardIds',JSON.stringify(options.wardIds));if(options.assignmentMode)f.append('assignmentMode',options.assignmentMode);if(options.assignedNagarsevakIds)f.append('assignedNagarsevakIds',JSON.stringify(options.assignedNagarsevakIds));const r=await authorizedFetch('/v2/government-voter-lists',{method:'POST',body:f});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(extractErrorMessage(r,d,`Upload failed (${r.status})`));window.dispatchEvent(new CustomEvent('ward:toast',{detail:{type:'success',message:d?.message||'Government voter list uploaded successfully.'}}));return d;},
 extractGovernmentVoterList:id=>v2Request(`/government-voter-lists/${id}/extract`,{method:'POST'}),
 deleteGovernmentVoterList:id=>v2Request(`/government-voter-lists/${id}`,{method:'DELETE'}),
 downloadGovernmentVoterList:async id=>{const r=await authorizedFetch(`/v2/government-voter-lists/${id}/download`);if(!r.ok)throw new Error(extractErrorMessage(r,await r.json().catch(()=>null),`Download failed (${r.status})`));const blob=await r.blob();const cd=r.headers.get('content-disposition')||'';const match=cd.match(/filename=\"?([^\";]+)\"?/i);const filename=match?.[1]||'government-voter-list';const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);},
 governmentVoterListFileUrl:async id=>{const r=await authorizedFetch(`/v2/government-voter-lists/${id}/download`);if(!r.ok)throw new Error(extractErrorMessage(r,await r.json().catch(()=>null),`Could not open the original file (${r.status})`));const blob=await r.blob();return {url:URL.createObjectURL(blob),type:blob.type||'',filename:(r.headers.get('content-disposition')||'').match(/filename=\"?([^\";]+)\"?/i)?.[1]||'voter-list'};},
 createDeath:(personId,d)=>v2Request(`/persons/${personId}/death`,{method:'POST',body:JSON.stringify(d)}),
 wards:(p={})=>v2('/wards',p),
 createWard:d=>v2Request('/wards',{method:'POST',body:JSON.stringify(d)}),
 updateWard:(id,d)=>v2Request(`/wards/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteWard:id=>v2Request(`/wards/${id}`,{method:'DELETE'}),
 updateArea:(id,d)=>v2Request(`/areas/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteArea:id=>v2Request(`/areas/${id}`,{method:'DELETE'}),
 createArea:(wardId,d)=>v2Request(`/wards/${wardId}/areas`,{method:'POST',body:JSON.stringify(d)}),
 apartments:(p={})=>v2('/apartments',p),
 createApartment:d=>v2Request('/apartments',{method:'POST',body:JSON.stringify(d)}),
 updateApartment:(id,d)=>v2Request(`/apartments/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteApartment:id=>v2Request(`/apartments/${id}`,{method:'DELETE'}),
 dashboard:(p={})=>v2('/dashboard',p),
 houses:(p={})=>v2('/houses',p),
 house:id=>v2(`/houses/${id}`),
 createHouse:d=>v2Request('/houses',{method:'POST',body:JSON.stringify(d)}),
 updateHouse:(id,d)=>v2Request(`/houses/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteHouse:id=>v2Request(`/houses/${id}`,{method:'DELETE'}),
 shops:(p={})=>v2('/shops',p),
 shop:id=>v2(`/shops/${id}`),
 createShop:d=>v2Request('/shops',{method:'POST',body:JSON.stringify(d)}),
 updateShop:(id,d)=>v2Request(`/shops/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteShop:id=>v2Request(`/shops/${id}`,{method:'DELETE'}),
 hospitals:(p={})=>v2('/hospitals',p),
 hospital:id=>v2(`/hospitals/${id}`),
 createHospital:d=>v2Request('/hospitals',{method:'POST',body:JSON.stringify(d)}),
 updateHospital:(id,d)=>v2Request(`/hospitals/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteHospital:id=>v2Request(`/hospitals/${id}`,{method:'DELETE'}),
 medicals:(p={})=>v2('/medicals',p),
 medical:id=>v2(`/medicals/${id}`),
 createMedical:d=>v2Request('/medicals',{method:'POST',body:JSON.stringify(d)}),
 updateMedical:(id,d)=>v2Request(`/medicals/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteMedical:id=>v2Request(`/medicals/${id}`,{method:'DELETE'}),
 families:(p={})=>v2('/families',p),
 family:id=>v2(`/families/${id}`),
 createFamily:d=>v2Request('/families',{method:'POST',body:JSON.stringify(d)}),
 updateFamily:(id,d)=>v2Request(`/families/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteFamily:id=>v2Request(`/families/${id}`,{method:'DELETE'}),
 persons:(p={})=>v2('/persons',p),
 personKpis:(p={})=>v2('/persons/kpis',p),
 person:id=>v2(`/persons/${id}`),
 createPerson:d=>v2Request('/persons',{method:'POST',body:JSON.stringify(d)}),
 updatePerson:(id,d)=>v2Request(`/persons/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deletePerson:id=>v2Request(`/persons/${id}`,{method:'DELETE'}),
 voters:(p={})=>v2('/voters',p),
 updateVoter:(id,d)=>v2Request(`/voters/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 birthdays:(days=30,wardId,fromDays=0)=>v2('/birthdays',{days,wardId,fromDays}),
 upcoming18:(days=90,wardId,fromDays=0)=>v2('/18plus',{days,wardId,fromDays}),
 complaints:(p={})=>v2('/complaints',p),
 complaint:id=>v2(`/complaints/${id}`),
 createComplaint:d=>v2Request('/complaints',{method:'POST',body:JSON.stringify(d)}),
 assignComplaint:(id,d)=>v2Request(`/complaints/${id}/assign`,{method:'POST',body:JSON.stringify(d)}),
 updateComplaintStatus:(id,d)=>v2Request(`/complaints/${id}/status`,{method:'PATCH',body:JSON.stringify(d)}),
 notifications:()=>v2('/notifications'),
 stakeholders:()=>v2('/stakeholders'),
 createStakeholder:d=>v2Request('/stakeholders',{method:'POST',body:JSON.stringify(d)}),
 updateStakeholder:(id,d)=>v2Request(`/stakeholders/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteStakeholder:id=>v2Request(`/stakeholders/${id}`,{method:'DELETE'}),
 chatGroups:(params={})=>v2('/chat/groups',params),
 chatDirectConversations:(params={})=>v2('/chat/direct-conversations',params),
 createChatGroup:d=>v2Request('/chat/groups',{method:'POST',body:JSON.stringify(d)}),
 deleteChatGroup:id=>v2Request(`/chat/groups/${id}`,{method:'DELETE'}),
 joinChatGroup:id=>v2Request(`/chat/groups/${id}/join`,{method:'POST'}),
 leaveChatGroup:id=>v2Request(`/chat/groups/${id}/leave`,{method:'POST'}),
 chatMessages:(id,params={})=>v2(`/chat/groups/${id}/messages`,params),
 sendChatMessage:(id,d)=>v2Request(`/chat/groups/${id}/messages`,{method:'POST',body:JSON.stringify(d)}),
 chatImageUrl:(groupId,messageId)=>`${API_BASE_URL}/v2/chat/groups/${groupId}/messages/${messageId}/image`,
 chatAttachmentBlob:async(groupId,messageId)=>{const r=await authorizedFetch(`/v2/chat/groups/${groupId}/messages/${messageId}/image`);if(!r.ok)throw new Error(extractErrorMessage(r,await r.json().catch(()=>null),`Attachment unavailable (${r.status})`));const ct=r.headers.get('content-type')||'application/octet-stream';const raw=await r.blob();return URL.createObjectURL(new Blob([raw],{type:ct}));},
 deleteChatMessage:(groupId,messageId,scope='me')=>v2Request(`/chat/groups/${groupId}/messages/${messageId}?scope=${encodeURIComponent(scope)}`,{method:'DELETE',body:JSON.stringify({scope}),silent:true}),
 clearChat:(id)=>v2Request(`/chat/groups/${id}/clear`,{method:'PATCH',silent:true}),
 markChatRead:(id)=>v2Request(`/chat/groups/${id}/read`,{method:'PATCH',silent:true}),
 chatResidentDetails:(userId)=>v2(`/chat/resident-details/${userId}`),
 notificationRecipients:(audience,wardId)=>v2('/notifications/recipients',{audience,wardId}),
 markNotificationRead:id=>v2Request(`/notifications/${id}/read`,{method:'PATCH'}),
 markAllNotificationsRead:()=>v2Request('/notifications/read-all',{method:'PATCH'}),
clearNotifications:()=>v2Request('/notifications/clear',{method:'DELETE'}),
 deleteComplaint:id=>v2Request(`/complaints/${id}`,{method:'DELETE'}),
 recycleBin:(p={})=>v2('/recycle-bin',p),
 restore:(entity,id)=>v2Request(`/recycle-bin/${entity}/${id}/restore`,{method:'POST'}),
 clearRecycleBin:()=>v2Request('/maintenance/recycle/clear',{method:'POST'}),
 corporators:(p={})=>v2('/corporators',p),
 createCorporator:d=>v2Request('/corporators',{method:'POST',body:JSON.stringify(d)}),
 updateCorporator:(id,d)=>v2Request(`/corporators/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 convertCorporator:(id,d)=>v2Request(`/corporators/${id}/convert-to-community`,{method:'POST',body:JSON.stringify(d)}),
 deleteCorporator:id=>v2Request(`/corporators/${id}`,{method:'DELETE'}),
 users:(p={})=>v2('/users',p),
updateUser:(id,d)=>v2Request(`/users/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
deleteUser:id=>v2Request(`/users/${id}`,{method:'DELETE'}),
wardTeam:(wardId)=>v2('/ward-team',wardId?{wardId}:{}),
myWard:()=>v2('/me/ward'),
wardActivations:()=>v2('/ward-activations'),
setWardRegistrationOpen:(wardId,open)=>v2Request(`/ward-activations/${wardId}/registration`,{method:'PATCH',body:JSON.stringify({open})}),
createRegistrationInvite:(wardId,opts={})=>v2Request('/registration-invite',{method:'POST',body:JSON.stringify({...(wardId?{wardId}:{}),rotate:!!opts.rotate}),silent:true}),
nagarsevakSubscriptions:(p={})=>v2('/nagarsevak-subscriptions',p),
setWardActivation:(wardId,d)=>v2Request(`/ward-activations/${wardId}/ward`,{method:'PATCH',body:JSON.stringify(d)}),
setNagarsevakPurchase:(wardId,d)=>v2Request(`/ward-activations/${wardId}/nagarsevak`,{method:'PATCH',body:JSON.stringify(d)}),
setNagarsevakResidentVisible:(wardId,d)=>v2Request(`/ward-activations/${wardId}/nagarsevak-visible`,{method:'PATCH',body:JSON.stringify(d)}),
syncWardCommunity:(wardId)=>v2Request(`/ward-activations/${wardId}/sync`,{method:'POST'}),
wardUpdates:(p={})=>v2('/ward-updates',p),
createWardUpdate:d=>v2Request('/ward-updates',{method:'POST',body:JSON.stringify(d)}),
archiveWardUpdate:id=>v2Request(`/ward-updates/${id}/archive`,{method:'PATCH'}),
 employees:(p={})=>v2('/employees',p),
 createEmployee:d=>v2Request('/employees',{method:'POST',body:JSON.stringify(d)}),
 updateEmployee:(id,d)=>v2Request(`/employees/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 updateEmployeePermissions:(id,d)=>v2Request(`/employees/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteEmployee:id=>v2Request(`/employees/${id}`,{method:'DELETE'}),
 sendNotification:d=>v2Request('/notifications/send',{method:'POST',body:JSON.stringify(d)}),
 schemeRecipients:(schemeId)=>v2(`/notifications/scheme-recipients`,{schemeId}),
 sendSchemeNotification:d=>v2Request('/notifications/scheme',{method:'POST',body:JSON.stringify(d)}),
 schedules:(p={})=>v2('/schedules',p),
 createSchedule:d=>v2Request('/schedules',{method:'POST',body:JSON.stringify(d)}),
 updateSchedule:(id,d)=>v2Request(`/schedules/${id}`,{method:'PATCH',body:JSON.stringify(d)}),
 updateScheduleStatus:(id,d)=>v2Request(`/schedules/${id}/status`,{method:'PATCH',body:JSON.stringify(d)}),
 assignSchedule:(id,d)=>v2Request(`/schedules/${id}/assign`,{method:'PATCH',body:JSON.stringify(d)}),
 deleteSchedule:id=>v2Request(`/schedules/${id}`,{method:'DELETE'}),
 portalConfig:(p={})=>v2('/portal-config',p),
 updatePortalConfig:d=>v2Request('/portal-config',{method:'PATCH',body:JSON.stringify(d),silent:true}),
 uploadPortalMedia:async(file)=>{
  const body=new FormData();
  body.append('file',file);
  const response=await authorizedFetch('/v2/portal-media',{
    method:'POST',
    body,
  });
  let payload=null; try{payload=await response.json()}catch{}
  if(!response.ok) throw new Error(extractErrorMessage(response,payload,'Upload failed'));
  return payload;
 },
 galleryItems:(p={})=>v2('/gallery-items',p),
 createGalleryItem:d=>v2Request('/gallery-items',{method:'POST',body:JSON.stringify(d),silent:true}),
 updateGalleryItem:(id,d)=>v2Request(`/gallery-items/${id}`,{method:'PATCH',body:JSON.stringify(d),silent:true}),
 deleteGalleryItem:id=>v2Request(`/gallery-items/${id}`,{method:'DELETE'}),
 reorderGalleryItems:(items,wardId)=>v2Request('/gallery-items/reorder',{method:'POST',body:JSON.stringify({items,wardId}),silent:true}),
 exportCount:(type,params={})=>v2(`/export/${type}/count`,params),
 exportRows:(type,params={})=>v2(`/export/${type}`,{...params,format:'json'}),
 exportDownload:async(type,params={})=>{
  const query=qs(params);
  const r=await authorizedFetch(`/v2/export/${type}${query}`);
  if(!r.ok){
   const err=await r.json().catch(()=>null);
   throw new Error(extractErrorMessage(r,err,`Export failed (${r.status})`));
  }
  const blob=await r.blob();
  const cd=r.headers.get('content-disposition')||'';
  let filename=`ward-${type}.${params.format==='pdf'?'pdf':'xlsx'}`;
  const m=cd.match(/filename="?([^"]+)"?/);
  if(m&&m[1]) filename=m[1];
  const url=window.URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>window.URL.revokeObjectURL(url),1000);
 },
};
