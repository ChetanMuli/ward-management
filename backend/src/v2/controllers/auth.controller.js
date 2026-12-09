const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const { User, Role, Ward, Employee } = require('../../models');
const ApiError = require('../../utils/ApiError');
const { success } = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveUserPermissions } = require('../utils/permissions');
const { syncWardCommunityMembership } = require('../../services/wardActivation.service');
const { listRegistrationOptions, resolveSignupWard } = require('../../services/registrationInvite.service');
const otpStore = require('../../services/otp.service');
const outbound = require('../../services/outbound.service');
const { sanitisePhoto } = require('../../utils/photo');
const { persistDataUrl } = require('../../utils/portalMedia');
const { syncLogin, ROLE_MODELS } = require('../../services/accountStore');

const COMPANY = 'KairoEdge Technologies PVT LTD';
const COMPANY_EMAIL = 'chetan.a2zithub@gmail.com';
const COMPANY_MOBILE = '8523697410';
const COMPANY_CONTACT = { name: COMPANY, email: COMPANY_EMAIL, mobile: COMPANY_MOBILE };
const STAFF_ROLES = new Set(['SUPER_ADMIN', 'SUB_MASTER_ADMIN', 'NAGARSEVAK', 'EMPLOYEE', 'SOCIAL_WORKER', 'CANDIDATE']);
const STAFF_RESET_MESSAGE = `Staff passwords are reset by ${COMPANY}. Nagarsevak, Employee, Sub Master Admin and Master Admin accounts cannot be recovered from this screen. Please contact our team.`;

function echoOtpEnabled() {
  return process.env.NODE_ENV !== 'production' || process.env.AUTH_OTP_ECHO === '1';
}

function maskDestination(value, channel) {
  const raw = String(value || '');
  if (channel === 'mobile') {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 4) return 'your registered mobile';
    return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
  }
  const [name, domain] = raw.split('@');
  if (!name || !domain) return 'your registered email';
  return `${name.slice(0, 2)}***@${domain}`;
}

async function findAccount(identifier) {
  const raw = String(identifier || '').trim();
  const email = raw.toLowerCase();
  const mobile = raw.replace(/\D/g, '');
  const clauses = [];
  if (email.includes('@')) clauses.push({ email });
  if (mobile.length === 10) clauses.push({ mobile });
  if (!clauses.length) {
    clauses.push({ email });
    if (mobile) clauses.push({ mobile });
  }
  return User.findOne({
    where: { [Op.or]: clauses },
    include: [{ model: Role }],
  });
}

function issueToken(user) {
  // The browser enforces the 30-minute inactivity policy. Keep the JWT long enough
  // that an actively working user is never signed out just because the original
  // 20-minute legacy JWT lifetime elapsed.
  const configured = String(process.env.JWT_EXPIRES_IN || '').trim();
  const expiresIn = configured && configured !== '20m' ? configured : '24h';
  return jwt.sign({ sub: user.id, role: user.Role?.name || user.accountKind || null }, process.env.JWT_SECRET, { expiresIn });
}

const login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier ?? req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!identifier || !password) throw new ApiError(400, 'Email/mobile and password are required');
  const mobileDigits = identifier.replace(/\D/g, '');
  const where = identifier.includes('@') || !mobileDigits
    ? { email: identifier }
    : { [Op.or]: [{ email: identifier }, { mobile: mobileDigits }] };
  const user = await User.findOne({
    where,
    include: [
      { model: Role },
      { model: Ward, as: 'ward' },
      { model: Employee, as: 'employeeProfile', include: [{ model: User, as: 'manager', attributes: ['id', 'name', 'email', 'mobile', 'wardId'] }] },
    ],
  });
  if (!user) throw new ApiError(401, 'Invalid credentials');

  const roleName = user.Role?.name;
  let storedHash = user.passwordHash;
  if (!storedHash && roleName && ROLE_MODELS[roleName]) {
    const roleLogin = await ROLE_MODELS[roleName].findByPk(user.id).catch(() => null);
    storedHash = roleLogin?.passwordHash || null;
  }
  if (!storedHash) throw new ApiError(401, 'Invalid credentials');
  const passwordMatches = await bcrypt.compare(password, storedHash);
  if (!passwordMatches) throw new ApiError(401, 'Invalid credentials');

  const employee = user.employeeProfile;
  if (roleName === 'EMPLOYEE' && !employee) {
    throw new ApiError(403, 'Employee profile is missing for this account. Please contact your Nagarsevak or admin.');
  }
  const { assertNagarsevakLoginAllowed, assertEmployeeLoginAllowed } = require('../../services/wardActivation.service');
  if (roleName === 'NAGARSEVAK') await assertNagarsevakLoginAllowed(user);
  if (roleName === 'EMPLOYEE') await assertEmployeeLoginAllowed(employee);
  if (user.status !== 'ACTIVE') throw new ApiError(403, 'Account is not active');
  const permissions = resolveUserPermissions(roleName, user.permissions, employee?.permissions);
  const wardIds = roleName === 'SUB_MASTER_ADMIN' ? (Array.isArray(user.wardIds) ? user.wardIds : []) : [];
  const wardId = (roleName === 'SUPER_ADMIN' || roleName === 'SUB_MASTER_ADMIN') ? null : (user.wardId || employee?.wardId);
  if (!['SUPER_ADMIN','SUB_MASTER_ADMIN'].includes(roleName) && !wardId) throw new ApiError(403, 'Your account is not assigned to a ward');

  user.lastLoginAt = new Date();
  await User.update({ lastLoginAt: user.lastLoginAt }, { where: { id: user.id }, hooks: false }).catch(() => {});

  let nagarsevakProfile = null;
  if (roleName === 'NAGARSEVAK') {
    nagarsevakProfile = {
      id: user.id,
      name: user.name,
      mobile: user.mobile,
      wardSeat: user.getDataValue('wardSeat') || null,
      partyName: user.getDataValue('partyName') || null,
      photo: user.getDataValue('photo') || null,
    };
  } else if (roleName === 'EMPLOYEE') {
    const mgr = employee?.manager;
    let nagarData = null;
    if (mgr?.id) {
      const { NagarsevakUser } = require('../../models/roleLogins.model');
      nagarData = await NagarsevakUser.findByPk(mgr.id);
    }
    if (nagarData) {
      nagarsevakProfile = {
        id: nagarData.id,
        name: nagarData.name || mgr.name,
        mobile: nagarData.mobile || mgr.mobile,
        wardSeat: nagarData.wardSeat || null,
        partyName: nagarData.partyName || null,
        photo: nagarData.photo || null,
      };
    } else if (mgr) {
      nagarsevakProfile = {
        id: mgr.id,
        name: mgr.name,
        mobile: mgr.mobile,
        wardSeat: null,
        partyName: null,
        photo: null,
      };
    }
  }

  return success(res, {
    message: 'Login successful',
    data: {
      token: issueToken(user),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        role: roleName,
        wardId,
        wardIds,
        ward: user.ward,
        employeeProfile: employee || null,
        permissions,
        photo: user.getDataValue('photo') || null,
        wardSeat: roleName === 'NAGARSEVAK' ? (user.getDataValue('wardSeat') || null) : null,
        partyName: roleName === 'NAGARSEVAK' ? (user.getDataValue('partyName') || null) : null,
        officialAddress: roleName === 'NAGARSEVAK' ? (user.getDataValue('officialAddress') || null) : null,
        bio: roleName === 'NAGARSEVAK' ? (user.getDataValue('bio') || null) : null,
        officeTimings: roleName === 'NAGARSEVAK' ? (user.getDataValue('officeTimings') || null) : null,
        whatsapp: roleName === 'NAGARSEVAK' ? (user.getDataValue('whatsapp') || null) : null,
        gallery: roleName === 'NAGARSEVAK' ? (user.getDataValue('gallery') || null) : null,
        achievements: roleName === 'NAGARSEVAK' ? (user.getDataValue('achievements') || null) : null,
        socialLinks: roleName === 'NAGARSEVAK' ? (user.getDataValue('socialLinks') || null) : null,
        nagarsevak: nagarsevakProfile,
      },
    },
  });
});

const registrationWards = asyncHandler(async (req, res) => {
  const invite = String(req.query.invite || req.query.token || '').trim();
  const options = await listRegistrationOptions(invite);
  return success(res, {
    data: options.wards,
    meta: {
      source: options.source,
      locked: options.locked,
      invitedBy: options.invitedBy,
    },
  });
});

const registerCitizen = asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const mobile = String(req.body.mobile || '').replace(/\D/g, '');
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');
  const requestedWardId = String(req.body.wardId || '').trim();
  const invite = String(req.body.invite || '').trim();

  if (!name) throw new ApiError(400, 'Full name is required');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid email address');
  }
  if (!/^\d{10}$/.test(mobile)) {
    throw new ApiError(400, 'Mobile must be exactly 10 digits');
  }
  if (password.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters');
  }
  if (password !== confirmPassword) {
    throw new ApiError(400, 'Password and confirm password do not match');
  }

  const resolved = await resolveSignupWard({ inviteToken: invite, requestedWardId: requestedWardId || null });
  const ward = resolved.ward;
  const wardId = ward.id;

  const citizenRole = await Role.findOne({ where: { name: 'CITIZEN' } });
  if (!citizenRole) throw new ApiError(500, 'Citizen role is not configured');

  const [existingEmail, existingMobile] = await Promise.all([
    User.findOne({ where: { email } }),
    User.findOne({ where: { mobile } })
  ]);
  if (existingEmail) throw new ApiError(409, 'This email / login ID is already registered');
  if (existingMobile) throw new ApiError(409, 'This mobile number is already registered');

  const user = await User.create({
    name,
    email,
    mobile,
    passwordHash: await bcrypt.hash(password, 12),
    roleId: citizenRole.id,
    personId: null,
    wardId: ward.id,
    status: 'ACTIVE'
  });

  await syncWardCommunityMembership(ward.id).catch(() => {});

  return success(res, {
    statusCode: 201,
    message: 'Registration successful. You can now sign in.',
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: 'CITIZEN',
      ward: { id: ward.id, wardNumber: ward.wardNumber, name: ward.name }
    }
  });
});

const changePassword = asyncHandler(async(req,res)=>{
  const user=await User.findByPk(req.user.id);
  if(!user) throw new ApiError(404,'Account not found');
  const currentPassword=String(req.body.currentPassword||'');
  if(!currentPassword) throw new ApiError(400,'Current password is required');
  if(!user.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))){
    throw new ApiError(401,'Current password is incorrect');
  }
  const password=String(req.body.password||'');
  if(password.length<8) throw new ApiError(400,'New password must be at least 8 characters');
  if(req.body.confirmPassword!==undefined && password!==String(req.body.confirmPassword)) throw new ApiError(400,'New password and confirm password do not match');
  await user.update({passwordHash:await bcrypt.hash(password,12)});
  return success(res,{message:'Password changed successfully'});
});

const updateProfile = asyncHandler(async(req,res)=>{
  const user=await User.findByPk(req.user.id);
  if(!user) throw new ApiError(404,'Account not found');
  const patch={};
  if('name' in req.body) patch.name=String(req.body.name??'').trim();
  if('email' in req.body) patch.email=String(req.body.email??'').trim().toLowerCase();
  if('mobile' in req.body) patch.mobile=String(req.body.mobile??'').replace(/\D/g,'');
  if(!patch.name || !String(patch.name).trim()) throw new ApiError(400,'Name is required');
  if(patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(patch.email))) throw new ApiError(400,'Please enter a valid email');
  if(patch.mobile && !/^\d{10}$/.test(String(patch.mobile))) throw new ApiError(400,'Mobile must be exactly 10 digits');
  if(patch.email && patch.email!==user.email){const exists=await User.findOne({where:{email:patch.email,id:{[Op.ne]:user.id}},paranoid:false});if(exists)throw new ApiError(409,'This email / login ID is already in use');}
  if(patch.mobile && patch.mobile!==user.mobile){const exists=await User.findOne({where:{mobile:patch.mobile,id:{[Op.ne]:user.id}},paranoid:false});if(exists)throw new ApiError(409,'This mobile number is already in use');}

  if (Object.prototype.hasOwnProperty.call(req.body, 'photo')) {
    const cleanPhoto = sanitisePhoto(req.body.photo);
    patch.photo = cleanPhoto && cleanPhoto.startsWith('data:image/')
      ? persistDataUrl(cleanPhoto, `profile-${user.id}`)
      : cleanPhoto;
    user.setDataValue('photo', patch.photo);
  }

  const canNagar = req.user.roleName === 'NAGARSEVAK';
  if (canNagar) {
    for (const k of ['bio', 'officeTimings', 'whatsapp', 'gallery', 'achievements', 'socialLinks', 'officialAddress', 'partyName', 'wardSeat']) {
      if (Object.prototype.hasOwnProperty.call(req.body, k)) {
        patch[k] = req.body[k];
        user.setDataValue(k, req.body[k]);
      }
    }
  }
  await user.update(patch);
  await syncLogin(user, Role).catch(() => {});
  return success(res,{
    data:{
      id:user.id,name:user.name,email:user.email,mobile:user.mobile,
      photo:user.getDataValue('photo')||null,
      bio:canNagar?(user.getDataValue('bio')||null):null,
      officeTimings:canNagar?(user.getDataValue('officeTimings')||null):null,
      whatsapp:canNagar?(user.getDataValue('whatsapp')||null):null,
      gallery:canNagar?(user.getDataValue('gallery')||null):null,
      achievements:canNagar?(user.getDataValue('achievements')||null):null,
      socialLinks:canNagar?(user.getDataValue('socialLinks')||null):null,
      officialAddress:canNagar?(user.getDataValue('officialAddress')||null):null,
      partyName:canNagar?(user.getDataValue('partyName')||null):null,
      wardSeat:canNagar?(user.getDataValue('wardSeat')||null):null,
    },
    message:'Profile updated'
  });
});

const forgotRequest = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || '').trim();
  const audience = String(req.body.audience || 'citizen').toLowerCase() === 'staff' ? 'staff' : 'citizen';
  if (!identifier) throw new ApiError(400, 'Email is required');

  if (audience === 'staff') {
    return success(res, {
      message: STAFF_RESET_MESSAGE,
      data: { requiresSupport: true, company: COMPANY_CONTACT },
    });
  }

  const user = await findAccount(identifier);
  const roleName = user?.Role?.name || '';
  if (user && STAFF_ROLES.has(roleName)) {
    return success(res, {
      message: STAFF_RESET_MESSAGE,
      data: { requiresSupport: true, company: COMPANY_CONTACT },
    });
  }

  const cleanMob = identifier.replace(/\D/g, '');
  if (!identifier.includes('@') && cleanMob.length !== 10) {
    throw new ApiError(400, 'Enter your registered email or 10-digit mobile number');
  }

  const generic = 'If an account exists, we sent a verification code to the registered email.';
  if (!user || roleName !== 'CITIZEN' || user.status !== 'ACTIVE') {
    return success(res, { message: generic, data: { sent: true, channel: 'email' } });
  }

  const targetEmail = user.email || (identifier.includes('@') ? identifier : null);
  if (!targetEmail) {
    throw new ApiError(400, 'No registered email found for this account. Please contact ward support.');
  }

  const otp = await otpStore.issue(`${user.id}:email`, { userId: user.id, channel: 'email' });
  const delivered = await outbound.deliverOtp({
    channel: 'email',
    email: targetEmail,
    otp,
    name: user.name,
  });
  if (!delivered?.ok) {
    console.warn(`[auth] password reset email code was not delivered for ${targetEmail}`);
    return success(res, {
      message: `We could not send a verification code to your email. Please contact ${COMPANY} at ${COMPANY_EMAIL} or ${COMPANY_MOBILE}.`,
      data: {
        sent: false,
        mailFailed: true,
        requiresSupport: true,
        company: COMPANY_CONTACT,
      },
    });
  }
  const showDemo = echoOtpEnabled();
  if (showDemo) {
    console.info(`[auth] password reset email code for ${targetEmail}: ${otp}`);
  }
  return success(res, {
    message: `${generic} Check ${maskDestination(targetEmail, 'email')}.`,
    data: {
      sent: true,
      channel: 'email',
      destination: maskDestination(targetEmail, 'email'),
      ...(showDemo ? { debugOtp: otp } : {}),
    },
  });
});

const forgotReset = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || '').trim();
  const otp = String(req.body.otp || '').trim();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');
  if (password.length < 8) throw new ApiError(400, 'New password must be at least 8 characters');
  if (password !== confirmPassword) throw new ApiError(400, 'New password and confirm password do not match');

  const user = await findAccount(identifier);
  if (!user || user.Role?.name !== 'CITIZEN') {
    throw new ApiError(400, 'Invalid verification code.');
  }
  const checked = await otpStore.consume(`${user.id}:email`, otp);
  if (!checked.ok) throw new ApiError(400, checked.reason);
  await user.update({ passwordHash: await bcrypt.hash(password, 12) });
  return success(res, { message: 'Password updated. You can now sign in.' });
});

module.exports = { login, updateProfile, changePassword, registrationWards, registerCitizen, forgotRequest, forgotReset };
