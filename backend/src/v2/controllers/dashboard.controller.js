const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../../config/database');
const { House, Family, Person, PersonBirthday, VoterProfile, Complaint, Area, Ward, User, Role, Employee, Apartment, Hospital, Shop, WardNagarsevakSubscription } = require('../../models');
const { EmployeeUser } = require('../../models/roleLogins.model');
const { success } = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { loadTodayWardEvents } = require('../../services/wardDay.service');
const { nagarsevakPublicByIds } = require('../../utils/photo');
const { parseImageList } = require('../utils/complaintMedia');
const { isWardAllowed, allowedWardIds } = require('../services/wardScope');

const OPEN_STATUSES=['SUBMITTED','PENDING','ASSIGNED','IN_PROGRESS','REOPENED'];
const STATUS_LIST=['SUBMITTED','PENDING','ASSIGNED','IN_PROGRESS','RESOLVED','REOPENED','CLOSED'];
const EMPTY_ID='00000000-0000-0000-0000-000000000000';

async function countActivePeople({ areaIds, voterStatus, dobBetween } = {}) {
  const replacements = {};
  let sql = `SELECT COUNT(*) AS n
    FROM persons p
    INNER JOIN families f ON f.id = p.family_id AND f.deleted_at IS NULL
    INNER JOIN houses h ON h.id = f.house_id AND h.deleted_at IS NULL
    WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE'`;
  if (areaIds) {
    sql += ' AND h.area_id IN (:areaIds)';
    replacements.areaIds = areaIds.length ? areaIds : [EMPTY_ID];
  }
  if (voterStatus) {
    sql += ' AND EXISTS (SELECT 1 FROM voter_profiles vp WHERE vp.person_id = p.id AND vp.status = :voterStatus)';
    replacements.voterStatus = voterStatus;
  }
  if (dobBetween) {
    sql += ' AND p.dob BETWEEN :dobStart AND :dobEnd';
    replacements.dobStart = dobBetween[0];
    replacements.dobEnd = dobBetween[1];
  }
  const [row] = await sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
  return Number(row?.n || 0);
}

async function countFamiliesInAreas(areaIds) {
  const replacements = {};
  let sql = `SELECT COUNT(*) AS n
    FROM families f
    INNER JOIN houses h ON h.id = f.house_id AND h.deleted_at IS NULL
    WHERE f.deleted_at IS NULL`;
  if (areaIds) {
    sql += ' AND h.area_id IN (:areaIds)';
    replacements.areaIds = areaIds.length ? areaIds : [EMPTY_ID];
  }
  const [row] = await sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
  return Number(row?.n || 0);
}

function scopeWardIds(requestedWardId, accessibleWardIds){
  if(requestedWardId) return [requestedWardId];
  return accessibleWardIds;
}

function houseAreaInclude(){
  return [{
    model:House, as:'house', required:false,
    include:[{model:Area, as:'area', required:false, include:[{model:Ward, as:'ward', required:false, attributes:['id','wardNumber','name']}]}]
  }];
}

function applyComplaintWard(where, ids){
  if(ids===null) return where;
  const list=ids.length?ids:[EMPTY_ID];
  where[Op.and]=[...(where[Op.and]||[]), {[Op.or]:[{wardId:{[Op.in]:list}},{'$house.area.ward.id$':{[Op.in]:list}}]}];
  return where;
}

const summary = asyncHandler(async (req, res) => {
  const requestedWardId = req.query.wardId || (req.user.roleName==='SUPER_ADMIN'||req.user.roleName==='SUB_MASTER_ADMIN' ? null : req.user.wardId);
  if(requestedWardId && !isWardAllowed(req,requestedWardId)) return res.status(403).json({success:false,message:'You do not have access to this ward',errors:null});
  const accessibleWardIds=allowedWardIds(req);
  let ward = null;
  if (requestedWardId) {
    ward = await Ward.findByPk(requestedWardId);
    if (!ward) return res.status(400).json({ success:false, message:'Ward not found', errors:null });
  }

  const areaWhere = requestedWardId
    ? { wardId: requestedWardId }
    : (accessibleWardIds===null?{}:{wardId:{[Op.in]:accessibleWardIds.length?accessibleWardIds:[EMPTY_ID]}});
  const areas = await Area.findAll({ where: areaWhere, attributes:['id'] });
  const areaIds = areas.map(a=>a.id);
  const needsAreaScope = Boolean(requestedWardId) || accessibleWardIds!==null;
  const areaFilter = needsAreaScope
    ? { areaId:{[Op.in]:areaIds.length?areaIds:[EMPTY_ID]} }
    : {};

  const complaintScope={};
  if(req.user.roleName==='EMPLOYEE'){
    if(!req.user.employeeProfile?.id) return res.status(403).json({success:false,message:'Employee profile is missing',errors:null});
    complaintScope.assignedEmployeeId=req.user.employeeProfile.id;
  }
  applyComplaintWard(complaintScope, scopeWardIds(requestedWardId, accessibleWardIds));
  const complaintInclude=houseAreaInclude();
  const countOpts={ include:complaintInclude, distinct:true, subQuery:false };
  const whereWith=(extra)=>({[Op.and]:[complaintScope, extra]});

  const statusCounts={};
  const apartmentWhere = requestedWardId
    ? { wardId: requestedWardId }
    : (accessibleWardIds===null?{}:{wardId:{[Op.in]:accessibleWardIds.length?accessibleWardIds:[EMPTY_ID]}});
  const bdayPairs=[];
  const now=new Date();
  for(let i=0;i<=30;i+=1){
    const d=new Date(now.getFullYear(), now.getMonth(), now.getDate()+i);
    bdayPairs.push({ birthMonth:d.getMonth()+1, birthDay:d.getDate() });
  }
  const turn18Start=new Date(now.getFullYear()-18, now.getMonth(), now.getDate());
  const turn18End=new Date(turn18Start); turn18End.setDate(turn18End.getDate()+90);
  const bdayWardWhere=requestedWardId
    ? { wardId:requestedWardId }
    : (accessibleWardIds===null?{}:{wardId:{[Op.in]:accessibleWardIds.length?accessibleWardIds:[EMPTY_ID]}});

  const hospitalWhere = requestedWardId
    ? { wardId: requestedWardId }
    : (accessibleWardIds===null?{}:{wardId:{[Op.in]:accessibleWardIds.length?accessibleWardIds:[EMPTY_ID]}});
  const [houses,apartments,families,persons,voters,nonVoters,complaints,openComplaints,managedEmployees,corporatorCount,birthdayCount,upcomingCount,hospitals,shops] = await Promise.all([
    House.count({ where:areaFilter }),
    Apartment.count({ where:apartmentWhere }),
    countFamiliesInAreas(needsAreaScope ? areaIds : null),
    countActivePeople({ areaIds: needsAreaScope ? areaIds : null }),
    countActivePeople({ areaIds: needsAreaScope ? areaIds : null, voterStatus: 'VOTER' }),
    countActivePeople({ areaIds: needsAreaScope ? areaIds : null, voterStatus: 'NON_VOTER' }),
    Complaint.count({ where:complaintScope, ...countOpts }),
    Complaint.count({ where:whereWith({status:{[Op.in]:OPEN_STATUSES}}), ...countOpts }),
    req.user.roleName==='NAGARSEVAK' ? Employee.count({where:{managerUserId:req.user.id,status:'ACTIVE'}}) : Promise.resolve(0),
    ['SUPER_ADMIN','SUB_MASTER_ADMIN'].includes(req.user.roleName) ? (async()=>{const r=await Role.findOne({where:{name:'NAGARSEVAK'}});const wardWhere=requestedWardId?{wardId:requestedWardId}:accessibleWardIds===null?{}:{wardId:{[Op.in]:accessibleWardIds.length?accessibleWardIds:[EMPTY_ID]}};return r?User.count({where:{roleId:r.id,status:'ACTIVE',...wardWhere}}):0})() : Promise.resolve(0),
    PersonBirthday.count({ where:{ status:'ACTIVE', ...bdayWardWhere, [Op.or]:bdayPairs } }).catch(()=>0),
    countActivePeople({
      areaIds: needsAreaScope ? areaIds : null,
      dobBetween: [turn18Start.toISOString().slice(0,10), turn18End.toISOString().slice(0,10)],
    }),
    Hospital.count({ where: hospitalWhere }).catch(()=>0),
    Shop.count({
      include: [{ model: Area, as: 'area', where: needsAreaScope ? areaWhere : undefined, required: needsAreaScope, attributes: [] }],
      distinct: true,
    }).catch(()=>0),
  ]);

  STATUS_LIST.forEach((status) => { statusCounts[status] = 0; });
  try {
    const wardList = scopeWardIds(requestedWardId, accessibleWardIds);
    let sql = `SELECT c.status AS status, COUNT(DISTINCT c.id) AS c
      FROM complaints c
      LEFT JOIN houses h ON h.id = c.house_id AND h.deleted_at IS NULL
      LEFT JOIN areas ar ON ar.id = h.area_id
      WHERE c.deleted_at IS NULL`;
    const replacements = {};
    if (req.user.roleName === 'EMPLOYEE' && req.user.employeeProfile?.id) {
      sql += ' AND c.assigned_employee_id = :empId';
      replacements.empId = req.user.employeeProfile.id;
    }
    if (wardList !== null) {
      sql += ' AND (c.ward_id IN (:wardIds) OR ar.ward_id IN (:wardIds))';
      replacements.wardIds = wardList.length ? wardList : [EMPTY_ID];
    }
    sql += ' GROUP BY c.status';
    const grouped = await sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
    grouped.forEach((row) => { if (row.status) statusCounts[row.status] = Number(row.c) || 0; });
  } catch (err) {
    console.error('[DASHBOARD STATUS GROUP]', err.message);
  }

  const recentWhere=whereWith({
    status: { [Op.in]: ['SUBMITTED','OPEN','PENDING','ASSIGNED','IN_PROGRESS','REOPENED'] }
  });
  const recent=await Complaint.findAll({
    where:recentWhere,
    include:[
      { model:Person, as:'citizen', required:false, attributes:['id','fullName','mobile'] },
      { model:User, as:'submittedBy', required:false, attributes:['id','name','email','mobile'] },
      { model:Ward, as:'ward', required:false, attributes:['id','wardNumber','name'] },
      { model:User, as:'assignedNagarsevak', required:false, attributes:['id','name','mobile','roleId'] },
      { model:Employee, as:'assignedEmployee', required:false, include:[{model:User,as:'User',attributes:['id','name','mobile']},{model:User,as:'manager',attributes:['id','name','mobile']}] },
      ...houseAreaInclude(),
    ],
    order:[['createdAt','DESC']], limit:20, subQuery:false,
  });
  const recentPhotos=await nagarsevakPublicByIds(recent.map(c=>c.assignedNagarsevakUserId||c.assignedNagarsevak?.id));
  const recentData=recent.map(c=>{
    const json=typeof c.toJSON==='function'?c.toJSON():c;
    const extra=recentPhotos.get(String(json.assignedNagarsevak?.id||json.assignedNagarsevakUserId||''));
    if(json.assignedNagarsevak&&extra?.photo) json.assignedNagarsevak.photo=extra.photo;
    json.reportedImages = parseImageList(json.reportedImage);
    return json;
  });

  let todayEvents=[];
  const eventWardIds=requestedWardId
    ? [requestedWardId]
    : (accessibleWardIds===null?null:accessibleWardIds);
  try{
    todayEvents=await loadTodayWardEvents(eventWardIds);
  }catch(err){
    console.error('[DASHBOARD TODAY EVENTS]', err.message);
  }
  const todayBirthdays=todayEvents.filter(ev=>ev.kind==='BIRTHDAY').length;
  const todayDahava=todayEvents.filter(ev=>ev.kind==='DAHAVA').length;
  const todayVarshashraddha=0;
  const todayDeaths=todayDahava;
  let extraUser = null;
  let subInfo = null;
  if (req.user.roleName === 'NAGARSEVAK') {
    const [pMap, sub] = await Promise.all([
      nagarsevakPublicByIds([req.user.id]),
      req.user.wardId
        ? WardNagarsevakSubscription.findOne({
            where: { nagarsevakUserId: req.user.id, wardId: req.user.wardId },
            attributes: ['isPurchased', 'residentVisible', 'expiresAt', 'notes']
          }).catch(() => null)
        : null
    ]);
    extraUser = pMap.get(String(req.user.id));
    subInfo = sub;
  }
  const userInfo = {
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    mobile: req.user.mobile,
    role: req.user.roleName,
    wardId: req.user.wardId,
    ward: req.user.ward,
    wardSeat: extraUser?.wardSeat || req.user.wardSeat || null,
    partyName: extraUser?.partyName || req.user.partyName || null,
    officialAddress: extraUser?.officialAddress || req.user.officialAddress || null,
    officeTimings: extraUser?.officeTimings || null,
    whatsapp: extraUser?.whatsapp || null,
    bio: extraUser?.bio || null,
    residentVisible: subInfo ? Boolean(subInfo.residentVisible) : null,
    photo: extraUser?.photo || req.user.photo || null
  };

  let employeeInfo = null;
  if (req.user.employeeProfile) {
    const emp = await Employee.findByPk(req.user.employeeProfile.id, {
      include: [{ model: User, as: 'manager', attributes: ['id', 'name', 'mobile', 'email'] }]
    });
    const rawAreaIds = (emp?.assignedAreaIds || req.user.employeeProfile.assignedAreaIds || []);
    let areaIds = [];
    if (Array.isArray(rawAreaIds)) {
      areaIds = rawAreaIds;
    } else if (typeof rawAreaIds === 'string' && rawAreaIds.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawAreaIds);
        if (Array.isArray(parsed)) areaIds = parsed;
      } catch (_) {}
    }
    let assignedAreas = [];
    if (areaIds.length) {
      assignedAreas = await Area.findAll({
        where: { id: { [Op.in]: areaIds } },
        attributes: ['id', 'name', 'landmark', 'city', 'pincode', 'status'],
        order: [['name', 'ASC']]
      });
    }
    let managerExtra = null;
    if (emp?.managerUserId) {
      const mMap = await nagarsevakPublicByIds([emp.managerUserId]);
      managerExtra = mMap.get(String(emp.managerUserId));
    }
    employeeInfo = {
      id: emp?.id || req.user.employeeProfile.id,
      designation: emp?.designation || req.user.employeeProfile.designation,
      status: emp?.status || req.user.employeeProfile.status,
      managerUserId: emp?.managerUserId || req.user.employeeProfile.managerUserId,
      manager: emp?.manager ? {
        id: emp.manager.id,
        name: emp.manager.name,
        mobile: emp.manager.mobile,
        email: emp.manager.email,
        partyName: managerExtra?.partyName || null,
        wardSeat: managerExtra?.wardSeat || null,
        officialAddress: managerExtra?.officialAddress || null,
        officeTimings: managerExtra?.officeTimings || null,
        whatsapp: managerExtra?.whatsapp || null,
        photo: managerExtra?.photo || null,
      } : null,
      assignedAreaIds: areaIds,
      assignedAreas,
      permissions: emp?.permissions || req.user.employeeProfile.permissions || []
    };
  }

  let myEmployees = [];
  if (req.user.roleName === 'NAGARSEVAK') {
    const rawEmps = await Employee.findAll({
      where: { managerUserId: req.user.id, status: 'ACTIVE' },
      include: [{ model: User, as: 'User', attributes: ['id', 'name', 'mobile', 'email'] }],
      order: [['createdAt', 'DESC']]
    });
    const empIds = rawEmps.map(e => e.User?.id || e.userId).filter(Boolean);
    const empLogins = empIds.length ? await EmployeeUser.findAll({ where: { id: empIds }, attributes: ['id', 'photo'] }).catch(() => []) : [];
    const empPhotoById = new Map(empLogins.map(x => [String(x.id), x.photo || null]));
    myEmployees = rawEmps.map(e => ({
      id: e.id,
      name: e.User?.name || 'Employee',
      mobile: e.User?.mobile || '',
      photo: empPhotoById.get(String(e.User?.id || e.userId)) || null,
      designation: e.designation || 'Field Employee',
      assignedAreaIds: e.assignedAreaIds || []
    }));
  }

  const nagarRole=await Role.findOne({where:{name:'NAGARSEVAK'}});
  const empRole=await Role.findOne({where:{name:'EMPLOYEE'}});
  const citizenRole=await Role.findOne({where:{name:'CITIZEN'}});
  const staffWardWhere=requestedWardId
    ? {wardId:requestedWardId}
    : (accessibleWardIds===null?{}:{wardId:{[Op.in]:accessibleWardIds.length?accessibleWardIds:[EMPTY_ID]}});
  const employeeCount=empRole?await User.count({where:{roleId:empRole.id,status:'ACTIVE',...staffWardWhere}}):0;
  const citizenUsers=citizenRole?await User.count({where:{roleId:citizenRole.id,status:{[Op.ne]:'DELETED'},...staffWardWhere}}):0;
  let teamNagarsevaks=[];
  let teamEmployees=[];
  if(requestedWardId){
    [teamNagarsevaks,teamEmployees]=await Promise.all([
      nagarRole?User.findAll({where:{roleId:nagarRole.id,wardId:requestedWardId,status:'ACTIVE'},attributes:['id','name','mobile','roleId'],order:[['name','ASC']]}):[],
      empRole?User.findAll({where:{roleId:empRole.id,wardId:requestedWardId,status:'ACTIVE'},attributes:['id','name','mobile','roleId'],include:[{model:Employee,as:'employeeProfile',attributes:['designation']}],order:[['name','ASC']]}):[],
    ]);
    const nagarPhotos=await nagarsevakPublicByIds(teamNagarsevaks.map(u=>u.id));
    teamNagarsevaks=teamNagarsevaks.map(u=>{
      const extra=nagarPhotos.get(String(u.id));
      return {id:u.id,name:u.name,mobile:u.mobile,photo:extra?.photo||u.getDataValue?.('photo')||null};
    });
  }

  return success(res,{data:{
    wardId:requestedWardId, ward, user:userInfo, employee:employeeInfo, myEmployees,
    houses,apartments,families,persons,voters,nonVoters,hospitals,shops,citizenUsers,complaints,openComplaints,
    birthdaysNext30:birthdayCount,upcoming18Next90:upcomingCount,
    todayEvents,todayBirthdays,todayDahava,todayVarshashraddha,todayDeaths,
    managedEmployees,corporatorCount,employeeCount,statusCounts,
    teamNagarsevaks,teamEmployees,
    recentComplaints:recentData,
    generatedAt:new Date().toISOString(),
  }});
});
module.exports={summary};
