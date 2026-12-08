const jwt = require('jsonwebtoken');
const { User, Role, Employee, Ward } = require('../../models');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveUserPermissions } = require('../utils/permissions');

const authenticateV2 = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw new ApiError(401, 'Authentication token is required');

  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch (_) { throw new ApiError(401, 'Invalid or expired token'); }

  const user = await User.findByPk(payload.sub, {
    include: [
      { model: Role },
      { model: Ward, as: 'ward' },
      { model: Employee, as: 'employeeProfile', include: [{ model: User, as: 'manager', attributes: ['id','name','email','mobile','wardId'] }] },
    ],
  });
  if (!user || user.status !== 'ACTIVE') throw new ApiError(401, 'Account is not active');

  const roleName = user.Role.name;
  const employee = user.employeeProfile;
  const permissions = resolveUserPermissions(roleName, user.permissions, employee?.permissions);
  const wardIds = roleName === 'SUB_MASTER_ADMIN' ? (Array.isArray(user.wardIds) ? user.wardIds : []) : [];
  const wardId = (roleName === 'SUPER_ADMIN' || roleName === 'SUB_MASTER_ADMIN') ? null : (user.wardId || employee?.wardId || null);
  if (!['SUPER_ADMIN','SUB_MASTER_ADMIN'].includes(roleName) && !wardId) {
    throw new ApiError(403, 'Your account is not assigned to a ward');
  }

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

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    mobile: user.mobile,
    roleName,
    personId: user.personId,
    wardId,
    wardIds,
    ward: user.ward || (employee?.ward || null),
    employeeProfile: employee || null,
    permissions,
    photo: roleName === 'NAGARSEVAK' ? (user.getDataValue('photo') || null) : null,
    wardSeat: roleName === 'NAGARSEVAK' ? (user.getDataValue('wardSeat') || null) : null,
    partyName: roleName === 'NAGARSEVAK' ? (user.getDataValue('partyName') || null) : null,
    nagarsevak: nagarsevakProfile,
  };
  next();
});

function requireV2Role(...roles) {
  const allowed = roles.map((r) => String(r).toUpperCase());
  return (req, res, next) => {
    const role = String(req.user?.roleName || '').toUpperCase();
    if (!allowed.includes(role)) throw new ApiError(403, 'You do not have permission for this action');
    next();
  };
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user.permissions.includes(permission)) throw new ApiError(403, `Permission '${permission}' is required`);
    next();
  };
}

module.exports = { authenticateV2, requireV2Role, requirePermission };
