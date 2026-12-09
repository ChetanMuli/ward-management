const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { User, Ward, Role, ChatUserState, Employee, EmployeeAreaAssignment, Person, Family, House, Area, VoterProfile } = require('../../models');
const Chat = require('../../services/chat.store');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');
const { success } = require('../../utils/apiResponse');
const { allowedWardIds, isWardAllowed } = require('../services/wardScope');
const { getVisibleNagarsevakIds, isNagarsevakVisibleInWard, syncWardCommunityMembership } = require('../../services/wardActivation.service');
const { nagarsevakPublicByIds } = require('../../utils/photo');
const { hydrateUsers } = require('../../services/accountStore');
const { formatWardLabel, formatWardNumber } = require('../../utils/wardFormat');
const { notifyUsers } = require('../../services/notify.service');

const uploadDir = path.resolve(process.env.CHAT_UPLOAD_DIR || path.join(__dirname, '..', '..', '..', 'uploads', 'chat'));
try { fs.mkdirSync(uploadDir, { recursive: true }); } catch (_) {}
const RETENTION_DAYS = 75;

// Automatically moves chat messages older than 75 days to the Recycle Bin (soft delete)
async function archiveOldChats(days = 75) {
  try {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const removed = await Chat.Message.destroy({
      where: { createdAt: { [Op.lt]: cutoff } },
    });
    if (removed) console.info(`[CHAT ARCHIVE] moved ${removed} chat message(s) older than ${days} days to recycle bin`);
    return removed;
  } catch (err) {
    console.error('Archive old chats error:', err.message);
    return 0;
  }
}

const cleanupOldMessages = archiveOldChats;

function asDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function loadChatState(groupId, userId) {
  try {
    return await ChatUserState.findOne({ where: { groupId, userId } });
  } catch (err) {
    console.error('[CHAT STATE READ]', err.message);
    return null;
  }
}

function parseHiddenIds(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }
  return [];
}

let hiddenColumnReady = false;
async function ensureHiddenMessageColumn() {
  if (hiddenColumnReady) return;
  try {
    const desc = await ChatUserState.describe();
    if (!desc.hiddenMessageIds && !desc.hidden_message_ids) {
      await ChatUserState.sequelize.query('ALTER TABLE chat_user_state ADD COLUMN hidden_message_ids JSON NULL');
    }
    hiddenColumnReady = true;
  } catch (err) {
    if (/duplicate column|exists/i.test(String(err.message || ''))) hiddenColumnReady = true;
    else console.error('[CHAT HIDDEN COL]', err.message);
  }
}

async function saveChatState(groupId, userId, patch) {
  try {
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'hiddenMessageIds')) {
      await ensureHiddenMessageColumn();
    }
    const [row] = await ChatUserState.findOrCreate({
      where: { groupId, userId },
      defaults: { id: crypto.randomUUID(), ...patch },
    });
    await row.update(patch);
    return row;
  } catch (err) {
    console.error('[CHAT STATE WRITE]', err.message);
    return null;
  }
}

async function hiddenIdsFor(groupId, userId) {
  await ensureHiddenMessageColumn();
  const state = await loadChatState(groupId, userId);
  return parseHiddenIds(state?.hiddenMessageIds);
}

async function clearedAtFor(groupId, userId, member = null) {
  const state = await loadChatState(groupId, userId);
  let mem = member;
  if (!mem) {
    try {
      mem = await Chat.Member.findOne({ where: { groupId, userId } });
    } catch (_) {}
  }
  const dates = [asDate(state?.lastClearedAt), asDate(mem?.lastClearedAt)].filter(Boolean);
  if (!dates.length) return null;
  return dates.sort((a, b) => a.getTime() - b.getTime()).pop();
}

async function ensureMembershipRow(groupId, userId) {
  let member = await Chat.Member.findOne({ where: { groupId, userId } });
  if (!member) {
    try {
      member = await Chat.Member.create({
        id: crypto.randomUUID(), groupId, userId, joinedAt: new Date(), lastReadAt: new Date()
      });
    } catch (error) {
      // A concurrent request or an old duplicate-safe insert may have created the
      // row between findOne() and create(). The membership operation is idempotent.
      if (error?.name !== 'SequelizeUniqueConstraintError') throw error;
      member = await Chat.Member.findOne({ where: { groupId, userId } });
      if (!member) throw error;
    }
  }
  if (member) {
    const state = await loadChatState(groupId, userId);
    const patch = {};
    if (!member.lastClearedAt && state?.lastClearedAt) patch.lastClearedAt = state.lastClearedAt;
    if (!member.lastReadAt && state?.lastReadAt) patch.lastReadAt = state.lastReadAt;
    if (Object.keys(patch).length) await member.update(patch);
  }
  return member;
}


async function ensureWardGroup(wardId) {
  if (!wardId) return null;
  const ward = await Ward.findByPk(wardId);
  if (!ward || ward.status !== 'ACTIVE') return null;
  const name = `${formatWardLabel(ward, 'Ward')} Community`;
  const [group] = await Chat.findOrCreate({
    where: { wardId, type: 'WARD', nagarsevakUserId: null },
    defaults: { id: crypto.randomUUID(), wardId, nagarsevakUserId: null, name, type:'WARD', createdByUserId:null, isActive:true, mode:'CHAT' }
  });
  if (!group.isActive || group.name !== name) await group.update({ name, isActive:true, mode:'CHAT' });
  await reconcileWardGroupMembers(wardId);
  return group;
}

async function archiveWardGroups(wardId) {
  if (!wardId) return;
  await Chat.update({ isActive:false }, { where:{ wardId } });
}

async function nagarsevakRoleId() {
  const role = await Role.findOne({ where: { name: 'NAGARSEVAK' }, attributes: ['id'] });
  return role?.id || null;
}

function memberIdsForGroup(group, users, nagarRoleId, visibleNagarsevakIds, employeeRoleId, employeeManagerMap = new Map()) {
  const visible = new Set((visibleNagarsevakIds || []).map(String));
  if ((group.type === 'NAGARSEVAK' || group.nagarsevakUserId) && nagarRoleId) {
    const ownerVisible = visible.has(String(group.nagarsevakUserId));
    if (!ownerVisible) {
      return users.filter(u => String(u.id) === String(group.nagarsevakUserId)).map(u => u.id);
    }
    return users
      .filter(u => {
        if (String(u.roleId) === String(nagarRoleId)) {
          return String(u.id) === String(group.nagarsevakUserId);
        }
        if (employeeRoleId && String(u.roleId) === String(employeeRoleId)) {
          const mgrId = employeeManagerMap.get(String(u.id));
          return !mgrId || String(mgrId) === String(group.nagarsevakUserId);
        }
        return true;
      })
      .map(u => u.id);
  }
  if (group.type === 'WARD' && nagarRoleId) {
    return users
      .filter(u => (String(u.roleId) !== String(nagarRoleId) || visible.has(String(u.id))))
      .map(u => u.id);
  }
  return users.map(u => u.id);
}

async function visibleIdsByWard(wardIds) {
  const map = new Map();
  for (const wardId of [...new Set((wardIds || []).filter(Boolean))]) {
    map.set(String(wardId), await getVisibleNagarsevakIds(wardId));
  }
  return map;
}

async function employeeRoleId() {
  const role = await Role.findOne({ where: { name: 'EMPLOYEE' }, attributes: ['id'] });
  return role?.id || null;
}

async function syncGroupMembers(group, users, nagarRoleId, visibleNagarsevakIds) {
  const empRole = await employeeRoleId();
  const staffIds = (users || []).map((u) => u.id).filter(Boolean);
  const empRows = staffIds.length
    ? await Employee.findAll({ where: { userId: { [Op.in]: staffIds } }, attributes: ['userId', 'managerUserId'] }).catch(() => [])
    : [];
  const employeeManagerMap = new Map(empRows.map(e => [String(e.userId), e.managerUserId]));
  const allowedUserIds = memberIdsForGroup(group, users, nagarRoleId, visibleNagarsevakIds, empRole, employeeManagerMap);
  for (const userId of allowedUserIds) {
    await ensureMembershipRow(group.id, userId);
  }
}

async function staffUsersForWard(wardId) {
  const nagarRoleId = await nagarsevakRoleId();
  const empRole = await employeeRoleId();
  const roleIds = [nagarRoleId, empRole].filter(Boolean);
  if (!wardId || !roleIds.length) return [];
  return User.findAll({
    where: { wardId, status: 'ACTIVE', roleId: { [Op.in]: roleIds } },
    attributes: ['id', 'roleId', 'wardId'],
    hooks: false,
  });
}

async function ensureNagarsevakGroup(nagarsevakUserId, options = {}) {
  const user = await User.findByPk(nagarsevakUserId);
  if (!user || !user.wardId) return null;
  const ward = options.wardId || user.wardId;
  const visible = await isNagarsevakVisibleInWard(ward, user.id);
  if (!visible || user.status !== 'ACTIVE') {
    await archiveNagarsevakGroup(user.id);
    return null;
  }
  const existing = await Chat.findOne({
    where: { nagarsevakUserId: user.id, type: 'NAGARSEVAK' }
  });
  const name = `Nagarsevak · ${user.name}`;
  const group = existing
    ? await existing.update({ wardId: ward, isActive: true, name, mode: 'CHAT' })
    : await Chat.create({
        wardId: ward,
        name,
        type: 'NAGARSEVAK',
        nagarsevakUserId: user.id,
        createdByUserId: null,
        isActive: true,
        mode: 'CHAT'
      });

  const [activeUsers, nagarRoleId, visibleIds] = await Promise.all([
    staffUsersForWard(ward),
    nagarsevakRoleId(),
    getVisibleNagarsevakIds(ward)
  ]);
  await syncGroupMembers(group, activeUsers, nagarRoleId, visibleIds);
  await ensureMembershipRow(group.id, user.id);
  return group;
}

async function ensureNagarsevakCommunityGroup(nagarsevakUserId, options = {}) {
  const user = await User.findByPk(nagarsevakUserId);
  if (!user || !user.wardId) return null;
  const ward = options.wardId || user.wardId;
  const visible = await isNagarsevakVisibleInWard(ward, user.id);
  if (!visible || user.status !== 'ACTIVE') {
    await archiveNagarsevakCommunityGroup(user.id);
    return null;
  }
  const existing = await Chat.findOne({
    where: { nagarsevakUserId: user.id, type: 'WARD' }
  });
  const name = `${user.name} • समुदाय गट`;
  const group = existing
    ? await existing.update({ wardId: ward, isActive: true, name, mode: 'CHAT' })
    : await Chat.create({
        wardId: ward,
        name,
        type: 'WARD',
        nagarsevakUserId: user.id,
        createdByUserId: null,
        isActive: true,
        mode: 'CHAT'
      });

  const [activeUsers, nagarRoleId, visibleIds] = await Promise.all([
    staffUsersForWard(ward),
    nagarsevakRoleId(),
    getVisibleNagarsevakIds(ward)
  ]);
  await syncGroupMembers(group, activeUsers, nagarRoleId, visibleIds);
  await ensureMembershipRow(group.id, user.id);
  return group;
}

async function archiveNagarsevakCommunityGroup(nagarsevakUserId) {
  await Chat.update(
    { isActive: false },
    { where: { nagarsevakUserId, type: 'WARD' } }
  );
}

async function ensureAllNagarsevakGroups(wardId) {
  if (!wardId) return;
  const nagarRoleId = await nagarsevakRoleId();
  if (!nagarRoleId) return;
  const [rows, visibleIds] = await Promise.all([
    User.findAll({
      where: { wardId, roleId: nagarRoleId },
      attributes: ['id', 'status'],
      hooks: false,
    }),
    getVisibleNagarsevakIds(wardId),
  ]);
  const visible = new Set(visibleIds.map(String));
  for (const row of rows) {
    if (visible.has(String(row.id)) && row.status === 'ACTIVE') {
      await ensureNagarsevakGroup(row.id, { wardId });
      await ensureNagarsevakCommunityGroup(row.id, { wardId });
    } else {
      await archiveNagarsevakGroup(row.id);
      await archiveNagarsevakCommunityGroup(row.id);
    }
  }
}

async function archiveNagarsevakGroup(nagarsevakUserId) {
  await Chat.update(
    { isActive: false },
    { where: { nagarsevakUserId, type: 'NAGARSEVAK' } }
  );
}

async function ensureMembership(groupId, userId, roleName = null) {
  const [group, user] = await Promise.all([
    Chat.findByPk(groupId),
    User.findByPk(userId),
  ]);
  if (!group || !user || user.status !== 'ACTIVE') throw new ApiError(404, 'Chat group or user not found');
  const reqLike = { user: { id: user.id, wardId: user.wardId, wardIds: user.wardIds, roleName } };
  if (group.wardId && !isWardAllowed(reqLike, group.wardId)) {
    throw new ApiError(403, 'This chat group is outside your ward');
  }
  if (roleName === 'CITIZEN' && group.wardId && String(group.wardId) !== String(user.wardId)) {
    throw new ApiError(403, 'You can only access chat groups in your registered ward');
  }
  const gNagarId = String(group.nagarsevakUserId || '');
  if (gNagarId && roleName === 'CITIZEN') {
    const visible = await isNagarsevakVisibleInWard(group.wardId, gNagarId);
    if (!visible) throw new ApiError(404, 'Chat group not found');
  }
  if (gNagarId && roleName === 'NAGARSEVAK' && gNagarId !== String(userId)) {
    throw new ApiError(403, 'You can access only your own Nagarsevak community group and direct chat.');
  }
  if (gNagarId && roleName === 'EMPLOYEE') {
    const emp = reqLike.user?.employeeProfile || await Employee.findOne({ where: { userId } }).catch(() => null);
    if (emp?.managerUserId && gNagarId !== String(emp.managerUserId)) {
      throw new ApiError(403, 'You can access only your managing Nagarsevak groups.');
    }
  }
  const member = await ensureMembershipRow(groupId, userId);
  return { group, member };
}

async function syncActiveWardMembers(groupRows) {
  const targetGroups = groupRows.filter(g => ['WARD','CUSTOM','NAGARSEVAK'].includes(g.type));
  const wardIds = [...new Set(targetGroups.map(g => g.wardId).filter(Boolean))];
  if (!wardIds.length) return;
  const [nagarRoleId, empRole, visibleMap] = await Promise.all([
    nagarsevakRoleId(),
    employeeRoleId(),
    visibleIdsByWard(wardIds)
  ]);
  const roleIds = [nagarRoleId, empRole].filter(Boolean);
  const activeUsers = roleIds.length
    ? await User.findAll({
      where: { wardId: { [Op.in]: wardIds }, status: 'ACTIVE', roleId: { [Op.in]: roleIds } },
      attributes: ['id','wardId','roleId'],
      hooks: false,
    })
    : [];
  const usersByWard = new Map();
  for (const u of activeUsers) {
    const key = String(u.wardId);
    if (!usersByWard.has(key)) usersByWard.set(key, []);
    usersByWard.get(key).push(u);
  }
  for (const group of targetGroups) {
    await syncGroupMembers(group, usersByWard.get(String(group.wardId)) || [], nagarRoleId, visibleMap.get(String(group.wardId)) || []);
  }
}

async function reconcileWardGroupMembers(wardId) {
  if (!wardId) return;
  const groups = await Chat.findAll({
    where: { wardId, isActive: true, type: { [Op.in]: ['WARD', 'CUSTOM', 'NAGARSEVAK'] } },
    attributes: ['id', 'type', 'nagarsevakUserId', 'wardId']
  });
  if (!groups.length) return;
  const [activeUsers, nagarRoleId, visibleIds] = await Promise.all([
    staffUsersForWard(wardId),
    nagarsevakRoleId(),
    getVisibleNagarsevakIds(wardId)
  ]);
  for (const group of groups) await syncGroupMembers(group, activeUsers, nagarRoleId, visibleIds);
}

async function ensureUserGroups(user) {
  if (!user.wardId) return;
  if (user.roleName === 'CITIZEN') {
    await ensureAllNagarsevakGroups(user.wardId);
    return;
  }
  if (user.roleName === 'EMPLOYEE') {
    const emp = user.employeeProfile || await Employee.findOne({ where: { userId: user.id } }).catch(() => null);
    if (emp?.managerUserId) {
      const nagarGroup = await Chat.findOne({ where: { nagarsevakUserId: emp.managerUserId, type: 'NAGARSEVAK', isActive: true } });
      if (nagarGroup) await ensureMembershipRow(nagarGroup.id, user.id);
      const commGroup = await Chat.findOne({ where: { nagarsevakUserId: emp.managerUserId, type: 'WARD', isActive: true } });
      if (commGroup) await ensureMembershipRow(commGroup.id, user.id);
    }
    return;
  }
  if (user.roleName === 'NAGARSEVAK') {
    await ensureNagarsevakGroup(user.id);
    await ensureNagarsevakCommunityGroup(user.id);
  }
}

async function unreadCountForGroup(group, userId, options = {}) {
  const groupId = typeof group === 'object' ? group.id : group;
  const groupType = typeof group === 'object' ? group.type : null;
  const kind = await Chat.resolveKind(groupId);
  if (!kind) return 0;
  const Message = kind === 'all' ? Chat.AllChatMessage : Chat.GroupChatMessage;
  const Member = kind === 'all' ? Chat.AllChatMember : Chat.GroupChatMember;
  const member = await Member.findOne({ where: { groupId, userId } });
  const state = await loadChatState(groupId, userId);
  const sinceDates = [
    asDate(member?.lastReadAt),
    asDate(state?.lastReadAt),
    asDate(member?.lastClearedAt),
    asDate(state?.lastClearedAt),
  ].filter(Boolean);
  const since = sinceDates.sort((a, b) => a.getTime() - b.getTime()).pop()
    || asDate(options.userCreatedAt)
    || new Date(0);
  const where = {
    groupId,
    senderUserId: { [Op.ne]: userId },
    createdAt: { [Op.gt]: since },
  };
  if (options.isCitizen && groupType === 'NAGARSEVAK') {
    where[Op.or] = [{ senderUserId: userId }, { recipientUserId: userId }];
  }
  const hiddenIds = await hiddenIdsFor(groupId, userId);
  if (hiddenIds.length) where.id = { [Op.notIn]: hiddenIds };
  return Message.count({ where });
}

const listGroups = asyncHandler(async (req, res) => {
  const allowedForGroups = allowedWardIds(req);
  const requestedWard = String(req.query.wardId || '').trim();
  const isSuperOrSub = req.user.roleName === 'SUPER_ADMIN' || req.user.roleName === 'SUB_MASTER_ADMIN';
  const focusWardId = requestedWard || (!isSuperOrSub ? (req.user.wardId || '') : '');

  // Scope query where possible to avoid full database scans
  const chatWhere = { isActive: true };
  if (focusWardId) {
    chatWhere.wardId = focusWardId;
  } else if (!isSuperOrSub && allowedForGroups && allowedForGroups.length) {
    chatWhere.wardId = { [Op.in]: allowedForGroups };
  }

  // Ensure all Nagarsevak community groups and direct chats exist for this ward
  if (focusWardId && (req.user.roleName === 'SUPER_ADMIN' || isWardAllowed(req, focusWardId))) {
    try {
      await ensureWardGroup(focusWardId);
      await ensureAllNagarsevakGroups(focusWardId);
    } catch (err) {
      console.error('[CHAT ENSURE]', err.message);
    }
  }

  let rows = await Chat.findAll({
    where: chatWhere,
    include: [
      { model: Ward, as: 'ward', attributes: ['id', 'wardNumber', 'name'] },
      { model: User, as: 'nagarsevak', attributes: ['id', 'name', 'mobile', 'roleId', 'photo'] },
      { model: User, as: 'createdBy', attributes: ['id', 'name'] },
    ],
    order: [['type', 'ASC'], ['name', 'ASC']],
  });

  const wardIds = [...new Set(rows.map(g => g.wardId).filter(Boolean))];
  const visibleMap = await visibleIdsByWard(wardIds);
  const citizenVisible = req.user.roleName === 'CITIZEN' && req.user.wardId
    ? new Set((visibleMap.get(String(req.user.wardId)) || []).map(String))
    : null;
  const allowed = allowedForGroups;
  const reqNagarId = String(req.query.nagarsevakUserId || req.query.panelId || '').trim();

  const memberships = await Chat.Member.findAll({ where: { userId: req.user.id }, attributes: ['groupId'] });
  const memberGroupIds = new Set(memberships.map(x => String(x.groupId)));
  const wardsWithNagarCommunity = new Set(
    rows.filter(g => g.type === 'WARD' && g.nagarsevakUserId).map(g => String(g.wardId))
  );

  const visibleRows = rows.filter(g => {
    const inWard = req.user.roleName === 'SUPER_ADMIN' || String(g.wardId) === String(req.user.wardId || '') || (allowed && allowed.map(String).includes(String(g.wardId)));
    if (!inWard) return false;
    const gNagarId = String(g.nagarsevakUserId || '');
    if (gNagarId) {
      const visible = new Set((visibleMap.get(String(g.wardId)) || []).map(String));
      if (!visible.has(gNagarId)) return false;
    }
    // Avoid showing duplicate legacy ward-wide room alongside Nagarsevak community rooms in the same ward
    if (g.type === 'WARD' && !gNagarId && wardsWithNagarCommunity.has(String(g.wardId))) {
      return false;
    }
    if (req.user.roleName === 'NAGARSEVAK') {
      if (g.type === 'WARD') return gNagarId === String(req.user.id);
      if (g.type === 'NAGARSEVAK') return gNagarId === String(req.user.id);
      return String(g.createdByUserId) === String(req.user.id) || memberGroupIds.has(String(g.id));
    }
    if (req.user.roleName === 'EMPLOYEE') {
      if (String(g.wardId) !== String(req.user.wardId)) return false;
      const managerId = req.user.employeeProfile?.managerUserId;
      if (g.type === 'WARD') {
        return managerId ? gNagarId === String(managerId) : !gNagarId;
      }
      if (g.type === 'NAGARSEVAK') {
        return !managerId || gNagarId === String(managerId);
      }
      return g.type === 'CUSTOM';
    }
    if (req.user.roleName === 'CITIZEN') {
      if (String(g.wardId) !== String(req.user.wardId)) return false;
      if (reqNagarId) {
        if (g.type === 'WARD') return gNagarId === reqNagarId;
        if (g.type === 'NAGARSEVAK') return gNagarId === reqNagarId;
        return false;
      }
      if (g.type === 'WARD') return gNagarId ? citizenVisible.has(gNagarId) : !wardsWithNagarCommunity.has(String(g.wardId));
      if (g.type === 'NAGARSEVAK') return citizenVisible.has(gNagarId);
      return false;
    }
    return true;
  });

  const ids = new Set([...memberGroupIds]);
  if (req.user.roleName === 'SUPER_ADMIN' || req.user.roleName === 'SUB_MASTER_ADMIN' || req.user.roleName === 'CITIZEN' || req.user.roleName === 'NAGARSEVAK') {
    visibleRows.forEach((g) => {
      if (g.type !== 'CUSTOM' || String(g.createdByUserId) === String(req.user.id)) {
        ids.add(String(g.id));
      }
    });
  }
  if (req.user.roleName === 'EMPLOYEE') {
    const managerId = req.user.employeeProfile?.managerUserId;
    visibleRows.forEach((g) => {
      if (g.type === 'WARD') ids.add(String(g.id));
      if (g.type === 'NAGARSEVAK' && (!managerId || String(g.nagarsevakUserId) === String(managerId))) {
        ids.add(String(g.id));
      }
    });
  }
  const observer = req.user.roleName === 'SUPER_ADMIN' || req.user.roleName === 'SUB_MASTER_ADMIN';
  const isCitizenUser = req.user.roleName === 'CITIZEN';
  const summary = String(req.query.summary || '') === '1';
  const [unreadEntries, lastMessageEntries] = await Promise.all([
    Promise.all(visibleRows.map(async (g) => {
      try {
        return [g.id, await unreadCountForGroup(g, req.user.id, { observer, isCitizen: isCitizenUser, userCreatedAt: req.user.createdAt })];
      } catch (err) {
        console.error('[CHAT UNREAD]', err.message);
        return [g.id, 0];
      }
    })),
    summary ? Promise.resolve([]) : Promise.all(visibleRows.map(async (g) => {
      try {
        const kind = await Chat.resolveKind(g.id);
        const Message = kind === 'all' ? Chat.AllChatMessage : Chat.GroupChatMessage;
        const clearedAt = await clearedAtFor(g.id, req.user.id);
        const where = { groupId: g.id };
        if (clearedAt) {
          where.createdAt = { [Op.gt]: clearedAt };
        }
        if (isCitizenUser && g.type === 'NAGARSEVAK') {
          where[Op.or] = [{ senderUserId: req.user.id }, { recipientUserId: req.user.id }];
        }
        const hiddenIds = await hiddenIdsFor(g.id, req.user.id);
        if (hiddenIds.length) {
          where.id = { [Op.notIn]: hiddenIds };
        }
        const msg = await Message.findOne({
          where,
          order: [['createdAt', 'DESC']],
          attributes: ['id', 'groupId', 'senderUserId', 'recipientUserId', 'messageType', 'content', 'createdAt'],
        });
        return [g.id, msg ? (msg.toJSON ? msg.toJSON() : msg) : null];
      } catch (err) {
        return [g.id, null];
      }
    })),
  ]);
  const unreadMap = Object.fromEntries(unreadEntries);
  const lastMessageMap = Object.fromEntries(lastMessageEntries);
  const nagarProfiles = summary
    ? new Map()
    : await nagarsevakPublicByIds(visibleRows.map(g => g.nagarsevakUserId || g.nagarsevak?.id));
  const data = visibleRows.map(g => {
    const row = g.toJSON();
    const extra = nagarProfiles.get(String(g.nagarsevakUserId || row.nagarsevak?.id || ''));
    if (row.nagarsevak || extra) {
      row.nagarsevak = {
        id: row.nagarsevak?.id || extra?.id,
        name: row.nagarsevak?.name || extra?.name,
        mobile: row.nagarsevak?.mobile || extra?.mobile || null,
        partyName: extra?.partyName || row.nagarsevak?.partyName || null,
        photo: extra?.photo || (typeof g.nagarsevak?.getDataValue === 'function' ? g.nagarsevak.getDataValue('photo') : null) || row.nagarsevak?.photo || null,
      };
    }
    const canSubAdminManage = req.user.roleName === 'SUB_MASTER_ADMIN' && g.type === 'CUSTOM' && isWardAllowed(req, g.wardId);
    return {
      ...row,
      lastMessage: lastMessageMap[g.id] || null,
      unreadCount: Number(unreadMap[g.id] || 0),
      isMember: ids.has(String(g.id)),
      canClear: true,
      canManage: req.user.roleName === 'SUPER_ADMIN' || canSubAdminManage || (g.type === 'CUSTOM' && String(g.createdByUserId) === String(req.user.id)),
    };
  });
  return success(res, { data });
});

const createGroup = asyncHandler(async (req, res) => {
  if (!['SUPER_ADMIN', 'SUB_MASTER_ADMIN', 'NAGARSEVAK'].includes(req.user.roleName)) throw new ApiError(403, 'Only Admin or Nagarsevak can create groups');
  const name = String(req.body.name || '').trim();
  const mode = String(req.body.mode || 'CHAT').toUpperCase();
  if (!name) throw new ApiError(400, 'Group name is required');
  if (!['CHAT','BROADCAST'].includes(mode)) throw new ApiError(400, 'Invalid group mode');
  const wardId = String(req.body.wardId || req.user.wardId || '').trim();
  if (!wardId || !isWardAllowed(req, wardId)) throw new ApiError(403, 'You can create groups only in an accessible ward');
  const ward = await Ward.findByPk(wardId);
  if (!ward) throw new ApiError(404, 'Ward not found');

  const group = await Chat.create({
    wardId,
    name,
    mode,
    type: 'CUSTOM',
    createdByUserId: req.user.id,
    isActive: true,
  });

  const activeUsers = await staffUsersForWard(wardId);
  const members = activeUsers.map(u => ({ id: crypto.randomUUID(), groupId: group.id, userId: u.id, joinedAt: new Date() }));
  if (!members.some(m => String(m.userId) === String(req.user.id))) members.push({ id: crypto.randomUUID(), groupId: group.id, userId: req.user.id, joinedAt: new Date() });
  if (members.length) await Chat.Member.bulkCreate(members, { ignoreDuplicates: true });

  return success(res, { statusCode: 201, message: 'Group created.', data: { ...group.toJSON(), memberCount: members.length } });
});

const deleteGroup = asyncHandler(async (req, res) => {
  const group = await Chat.findByPk(req.params.id);
  if (!group || !group.isActive) throw new ApiError(404, 'Chat group not found');
  if (group.type !== 'CUSTOM') throw new ApiError(400, 'System groups cannot be deleted');
  const canSubAdminManage = req.user.roleName === 'SUB_MASTER_ADMIN' && isWardAllowed(req, group.wardId);
  if (req.user.roleName !== 'SUPER_ADMIN' && !canSubAdminManage && group.createdByUserId !== req.user.id) {
    throw new ApiError(403, 'Only the group creator or Admin can delete this group');
  }
  await group.update({ isActive: false });
  return success(res, { message: 'Group archived.' });
});

const listMessages = asyncHandler(async (req, res) => {
  await cleanupOldMessages();
  const { group, member } = await ensureMembership(req.params.id, req.user.id, req.user.roleName);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const before = req.query.before ? new Date(req.query.before) : null;
  const after = req.query.after ? new Date(req.query.after) : null;
  const where = { groupId: group.id };
  if (group.type === 'NAGARSEVAK') {
    const isCitizen = req.user.roleName === 'CITIZEN';
    const citizenId = req.query.citizenId || req.query.userId || (isCitizen ? req.user.id : null);
    if (citizenId) {
      where[Op.and] = where[Op.and] || [];
      where[Op.and].push({
        [Op.or]: [
          { senderUserId: citizenId },
          { recipientUserId: citizenId },
        ]
      });
    }
  }
  const clearedAt = await clearedAtFor(group.id, req.user.id, member);
  const effectiveAfter = [asDate(after), clearedAt].filter(Boolean)
    .sort((a, b) => a.getTime() - b.getTime()).pop() || null;
  if (before && !Number.isNaN(before.getTime()) && effectiveAfter && !Number.isNaN(effectiveAfter.getTime())) {
    where.createdAt = { [Op.gt]: effectiveAfter, [Op.lt]: before };
  } else if (before && !Number.isNaN(before.getTime())) {
    where.createdAt = { [Op.lt]: before };
  } else if (effectiveAfter && !Number.isNaN(effectiveAfter.getTime())) {
    where.createdAt = { [Op.gt]: effectiveAfter };
  }
  const rows = await Chat.Message.findAll({
    where,
    include: [{
      model: User,
      as: 'sender',
      attributes: ['id', 'name', 'mobile', 'roleId', 'personId'],
      include: [
        { model: Role, attributes: ['name'] },
        { model: Person, as: 'person', attributes: ['id', 'fullName', 'mobile', 'gender'] },
      ],
    }],
    order: [['createdAt', 'DESC']],
    limit,
  });
  rows.reverse();
  const hiddenIds = new Set(await hiddenIdsFor(group.id, req.user.id));
  const visibleRows = hiddenIds.size ? rows.filter((m) => !hiddenIds.has(String(m.id))) : rows;
  await hydrateUsers(visibleRows.map(m => m.sender).filter(Boolean), Role).catch(() => {});
  const senderPhotos = await nagarsevakPublicByIds(visibleRows.map(m => m.senderUserId));
  const userRole = String(req.user?.roleName || '').toUpperCase();
  const isReqUserCitizen = userRole === 'CITIZEN' || (!['SUPER_ADMIN', 'SUB_MASTER_ADMIN', 'NAGARSEVAK', 'EMPLOYEE'].includes(userRole));
  const data = visibleRows.map(m => {
    const json = typeof m.toJSON === 'function' ? m.toJSON() : m;
    if (json.imagePath) {
      json.imageUrl = `/api/v2/chat/groups/${group.id}/messages/${json.id}/image`;
      json.image = json.imageUrl;
    }
    const extra = senderPhotos.get(String(m.senderUserId));
    if (json.sender) {
      const hydratedPhoto = typeof m.sender?.getDataValue === 'function' ? m.sender.getDataValue('photo') : null;
      json.sender.photo = extra?.photo || hydratedPhoto || json.sender.photo || null;
      if (!json.sender.name && json.sender.person?.fullName) {
        json.sender.name = json.sender.person.fullName;
      }
      const senderRole = String(json.sender.Role?.name || '').toUpperCase();
      const isSenderNagarsevak = senderRole === 'NAGARSEVAK' || String(json.senderUserId) === String(group.nagarsevakUserId);
      // Privacy rule: Citizens can ONLY see Nagarsevak's mobile number
      if (isReqUserCitizen && !isSenderNagarsevak && String(json.senderUserId) !== String(req.user.id)) {
        json.sender.mobile = null;
        if (json.sender.person) json.sender.person.mobile = null;
      }
    }
    return json;
  });
  return success(res, { data });
});

const sendMessage = asyncHandler(async (req, res) => {
  await cleanupOldMessages();
  const { group } = await ensureMembership(req.params.id, req.user.id, req.user.roleName);
  if (req.user.roleName === 'CITIZEN' && group.nagarsevakUserId) {
    const visible = await isNagarsevakVisibleInWard(group.wardId, group.nagarsevakUserId);
    if (!visible) throw new ApiError(403, 'This Nagarsevak is not available for chat.');
  }
  if (group.mode === 'BROADCAST') {
    const canSubAdminBroadcast = req.user.roleName === 'SUB_MASTER_ADMIN' && isWardAllowed(req, group.wardId);
    if (req.user.roleName !== 'SUPER_ADMIN' && !canSubAdminBroadcast && group.createdByUserId !== req.user.id) {
      throw new ApiError(403, 'Only the group owner or Admin can send in a broadcast group');
    }
  }

  const rawData = String(req.body.imageData || req.body.image || '').trim();
  let type = String(req.body.messageType || '').toUpperCase();
  if (!type) {
    if (rawData) {
      if (/^data:video\//i.test(rawData)) type = 'VIDEO';
      else if (/^data:application\/pdf/i.test(rawData)) type = 'PDF';
      else type = 'IMAGE';
    } else {
      type = 'TEXT';
    }
  }
  if (!['TEXT', 'IMAGE', 'PDF', 'VIDEO'].includes(type)) throw new ApiError(400, 'Invalid message type');
  const content = String(req.body.content || '').trim();
  if (type === 'TEXT' && !content) throw new ApiError(400, 'Message cannot be empty');
  if (type !== 'TEXT' && !rawData && !content) throw new ApiError(400, 'Attachment or message content is required');

  let imagePath = null, imageMime = null;
  if (type === 'IMAGE' || type === 'PDF' || type === 'VIDEO') {
    const data = rawData;
    imageMime = String(req.body.imageMime || '').toLowerCase();
    let imageMatch = data.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
    const pdfMatch = data.match(/^data:application\/pdf;base64,(.+)$/i);
    const docMatch = data.match(/^data:(application\/(pdf|msword|vnd\.openxmlformats-officedocument\.\S+|vnd\.ms-excel|vnd\.ms-powerpoint|octet-stream)|text\/(plain|csv));base64,(.+)$/i);
    const videoMatch = data.match(/^data:video\/(mp4|webm|quicktime);base64,(.+)$/i);

    if (type === 'IMAGE') {
      if (!imageMatch && !data.startsWith('data:')) {
        imageMatch = [null, 'jpg', data];
      }
      if (!imageMatch) throw new ApiError(400, 'Only JPG, PNG or WEBP images are allowed');
    }
    if (type === 'PDF' && !pdfMatch && !docMatch) throw new ApiError(400, 'Only PDF or document files are allowed');
    if (type === 'VIDEO' && !videoMatch) throw new ApiError(400, 'Only MP4, WEBM or MOV videos are allowed');
    if (data.length > 17 * 1024 * 1024) throw new ApiError(413, 'Attachment is too large. Maximum 12 MB.');

    let ext = 'pdf';
    if (type === 'VIDEO') {
      ext = videoMatch[1].toLowerCase() === 'quicktime' ? 'mov' : videoMatch[1].toLowerCase();
    } else if (type === 'IMAGE') {
      ext = (imageMatch[1] || 'jpg').toLowerCase() === 'jpeg' ? 'jpg' : (imageMatch[1] || 'jpg').toLowerCase();
    } else {
      const origExt = path.extname(content || '').replace('.', '').toLowerCase();
      ext = origExt && ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv'].includes(origExt) ? origExt : 'pdf';
    }
    const payload = type === 'PDF'
      ? (pdfMatch ? pdfMatch[1] : docMatch ? docMatch[4] : (data.split(';base64,')[1] || data))
      : (type === 'VIDEO' ? videoMatch[2] : (imageMatch ? imageMatch[2] : data));
    imagePath = `${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(uploadDir, imagePath), Buffer.from(payload, 'base64'));
    imageMime = type === 'PDF'
      ? (imageMime || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'))
      : type === 'VIDEO'
        ? (imageMime || `video/${ext === 'mov' ? 'quicktime' : ext}`)
        : (imageMime || `image/${ext === 'jpg' ? 'jpeg' : ext}`);
  }
  let recipientUserId = req.body.recipientUserId || null;
  if (group.type === 'NAGARSEVAK') {
    if (req.user.roleName === 'CITIZEN') {
      recipientUserId = group.nagarsevakUserId;
    } else {
      recipientUserId = req.body.recipientUserId || req.body.citizenId || null;
    }
  }

  const row = await Chat.Message.create({
    groupId: group.id,
    senderUserId: req.user.id,
    recipientUserId,
    messageType: type,
    content: content || null,
    imageMime: imageMime || null,
    imagePath: imagePath || null
  });
  const full = await Chat.Message.findByPk(row.id, {
    include: [{
      model: User,
      as: 'sender',
      attributes: ['id', 'name', 'mobile', 'roleId', 'personId'],
      include: [
        { model: Role, attributes: ['name'] },
        { model: Person, as: 'person', attributes: ['id', 'fullName', 'mobile', 'gender'] },
      ]
    }]
  });
  const json = typeof full?.toJSON === 'function' ? full.toJSON() : full;
  const senderPhotos = await nagarsevakPublicByIds([req.user.id]);
  const extra = senderPhotos.get(String(req.user.id));
  if (json?.sender) {
    json.sender.photo = extra?.photo || req.user.photo || json.sender.photo || null;
    if (!json.sender.name && json.sender.person?.fullName) {
      json.sender.name = json.sender.person.fullName;
    }
  }
  if (json && json.imagePath) {
    json.imageUrl = `/api/v2/chat/groups/${group.id}/messages/${json.id}/image`;
    json.image = json.imageUrl;
  }
  if (group.wardId) {
    await reconcileWardGroupMembers(group.wardId).catch(() => {});
  }
  const members = await Chat.Member.findAll({ where: { groupId: group.id }, attributes: ['userId'] });
  const preview = type === 'TEXT'
    ? content.slice(0, 120)
    : type === 'IMAGE' ? 'Sent a photo' : type === 'VIDEO' ? 'Sent a video' : 'Sent a file';
  const groupLabel = group.type === 'WARD'
    ? (formatWardNumber(group.ward?.wardNumber) || group.name || 'All chat')
    : (group.name || 'Group');
  const otherMemberIds = (group.type === 'NAGARSEVAK' && recipientUserId)
    ? [recipientUserId].filter(id => String(id) !== String(req.user.id))
    : members.map((m) => m.userId).filter(id => String(id) !== String(req.user.id));
  if (otherMemberIds.length > 0) {
    notifyUsers(otherMemberIds, {
      senderUserId: req.user.id,
      type: 'CHAT_MESSAGE',
      title: `New message · ${groupLabel}`,
      message: `${req.user.name || 'Someone'}: ${preview}`,
      actionUrl: `/groups?group=${group.id}`,
    }).catch((err) => console.error('[CHAT NOTIFY]', err.message));
  }
  return success(res, { statusCode: 201, data: json });
});

const image = asyncHandler(async (req, res) => {
  const { group } = await ensureMembership(req.params.id, req.user.id, req.user.roleName);
  const row = await Chat.Message.findOne({ where: { id: req.params.messageId, groupId: group.id, messageType: { [Op.in]: ['IMAGE', 'PDF', 'VIDEO'] } } });
  if (!row || !row.imagePath) throw new ApiError(404, 'Attachment not found');
  const file = path.join(uploadDir, path.basename(row.imagePath));
  if (!fs.existsSync(file)) throw new ApiError(404, 'Attachment file not found');
  const fallbackMime = row.messageType === 'PDF' ? 'application/pdf' : row.messageType === 'VIDEO' ? 'video/mp4' : 'image/jpeg';
  res.set('Content-Type', row.imageMime || fallbackMime);
  if (row.messageType === 'PDF') {
    const filename = String(row.content || `Document_${String(row.id).slice(0, 8)}.pdf`).replace(/[\r\n"]/g, '_');
    const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_') || `Document_${String(row.id).slice(0, 8)}.pdf`;
    res.set('Content-Disposition', `inline; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
  }
  res.set('Accept-Ranges', 'bytes');
  res.set('Cache-Control', 'private, max-age=3600');
  return res.sendFile(file);
});

const deleteMessage = asyncHandler(async (req, res) => {
  const { group } = await ensureMembership(req.params.id, req.user.id, req.user.roleName);
  const row = await Chat.Message.findOne({ where: { id: req.params.messageId, groupId: group.id } });
  if (!row) throw new ApiError(404, 'Message not found');
  const own = String(row.senderUserId) === String(req.user.id);
  const scopeRaw = String(req.body?.scope || req.query?.scope || 'me').toLowerCase();
  const everyone = scopeRaw === 'everyone' || scopeRaw === 'all';
  if (everyone) {
    if (!own) throw new ApiError(403, 'You can delete only your own messages for everyone.');
    await row.destroy();
    await Chat.Message.destroy({ where: { id: row.id, groupId: group.id } }).catch(() => {});
    return success(res, { message: 'Message deleted for everyone.', scope: 'everyone' });
  }
  const current = await hiddenIdsFor(group.id, req.user.id);
  if (!current.includes(String(row.id))) current.push(String(row.id));
  const state = await saveChatState(group.id, req.user.id, { hiddenMessageIds: current });
  if (!state) throw new ApiError(500, 'Could not delete this message for you.');
  return success(res, { message: 'Message deleted for you.', scope: 'me' });
});

const joinGroup = asyncHandler(async (req, res) => {
  const group = await Chat.findByPk(req.params.id);
  if (!group || !group.isActive) throw new ApiError(404, 'Chat group not found');
  if (req.user.roleName !== 'SUPER_ADMIN' && !isWardAllowed(req, group.wardId)) throw new ApiError(403, 'You can join only groups in an accessible ward');
  if (group.type === 'NAGARSEVAK' && req.user.roleName === 'CITIZEN') {
    const visible = await isNagarsevakVisibleInWard(group.wardId, group.nagarsevakUserId);
    if (!visible) throw new ApiError(404, 'Chat group not found');
  }
  if (group.type === 'NAGARSEVAK' && req.user.roleName === 'NAGARSEVAK' && String(group.nagarsevakUserId) !== String(req.user.id)) {
    throw new ApiError(403, 'You can access only your Nagarsevak group and the ward community.');
  }
  if (group.type === 'NAGARSEVAK' && req.user.roleName === 'EMPLOYEE') {
    const emp = req.user.employeeProfile || await Employee.findOne({ where: { userId: req.user.id } }).catch(() => null);
    if (emp?.managerUserId && String(group.nagarsevakUserId) !== String(emp.managerUserId)) {
      throw new ApiError(403, 'You can access only your managing Nagarsevak group and the ward community.');
    }
  }
  await Chat.Member.findOrCreate({ where: { groupId: group.id, userId: req.user.id }, defaults: { joinedAt: new Date() } });
  return success(res, { message: 'Joined group' });
});

const leaveGroup = asyncHandler(async (req, res) => {
  const group = await Chat.findByPk(req.params.id);
  if (!group) throw new ApiError(404, 'Chat group not found');
  if (group.type === 'WARD' || group.type === 'NAGARSEVAK') throw new ApiError(400, 'Ward community and Nagarsevak groups cannot be left');
  if (group.type === 'CUSTOM' && group.createdByUserId === req.user.id) throw new ApiError(400, 'Group creator cannot leave their own group. Archive it instead.');
  await Chat.Member.destroy({ where: { groupId: group.id, userId: req.user.id } });
  return success(res, { message: 'Left group' });
});

const clearChat = asyncHandler(async (req, res) => {
  const { group, member } = await ensureMembership(req.params.id, req.user.id, req.user.roleName);
  const now = new Date(Date.now() + 1000);
  if (member) {
    await member.update({ lastClearedAt: now, lastReadAt: now });
  }
  await Chat.Member.update(
    { lastClearedAt: now, lastReadAt: now },
    { where: { groupId: group.id, userId: req.user.id } }
  );
  await saveChatState(group.id, req.user.id, { lastClearedAt: now, lastReadAt: now });
  return success(res, { message: 'Chat cleared for your account.' });
});

const markRead = asyncHandler(async (req, res) => {
  const { group, member } = await ensureMembership(req.params.id, req.user.id, req.user.roleName);
  const now = new Date();
  if (member) {
    await member.update({ lastReadAt: now }).catch(() => {});
  }
  await Chat.Member.update(
    { lastReadAt: now },
    { where: { groupId: group.id, userId: req.user.id } }
  ).catch(() => {});
  await saveChatState(group.id, req.user.id, { lastReadAt: now });
  return success(res, { success: true });
});

const getResidentDetails = asyncHandler(async (req, res) => {
  const allowedRoles = ['SUPER_ADMIN', 'SUB_MASTER_ADMIN', 'NAGARSEVAK', 'EMPLOYEE'];
  if (!allowedRoles.includes(String(req.user.roleName || '').toUpperCase())) {
    throw new ApiError(403, 'Access denied. Only ward officials and staff can view full resident details.');
  }

  const { userId } = req.params;
  const targetUser = await User.findByPk(userId, {
    attributes: ['id', 'name', 'email', 'mobile', 'roleId', 'personId', 'wardId', 'status', 'createdAt'],
    include: [
      { model: Role, attributes: ['name'] },
      { model: Ward, as: 'ward', attributes: ['id', 'wardNumber', 'name'] },
      {
        model: Person,
        as: 'person',
        include: [
          {
            model: Family,
            as: 'family',
            include: [{ model: House, as: 'house', include: [{ model: Area, as: 'area' }] }]
          },
          { model: VoterProfile, as: 'voterProfile' }
        ]
      }
    ]
  });

  if (!targetUser) throw new ApiError(404, 'Resident account not found');
  if (req.user.roleName !== 'SUPER_ADMIN' && targetUser.wardId && !isWardAllowed(req, targetUser.wardId)) {
    throw new ApiError(403, 'You can view details only for residents in your ward');
  }

  let person = targetUser.person;
  if (!person && targetUser.mobile) {
    person = await Person.findOne({
      where: { mobile: targetUser.mobile },
      include: [
        {
          model: Family,
          as: 'family',
          include: [{ model: House, as: 'house', include: [{ model: Area, as: 'area' }] }]
        },
        { model: VoterProfile, as: 'voterProfile' }
      ]
    });
  }

  let employee = null;
  const isTargetStaff = ['EMPLOYEE', 'FIELD_EMPLOYEE'].includes(String(targetUser.Role?.name || '').toUpperCase());
  if (isTargetStaff) {
    try {
      employee = await Employee.findOne({
        where: { userId: targetUser.id },
        include: [
          { model: EmployeeAreaAssignment, as: 'areaAssignments', include: [{ model: Area, as: 'area' }] }
        ]
      });
    } catch (_) {}
  }

  const data = {
    userId: targetUser.id,
    name: person?.fullName || targetUser.name,
    mobile: targetUser.mobile || person?.mobile || '',
    email: targetUser.email || person?.email || '',
    role: targetUser.Role?.name || 'CITIZEN',
    ward: targetUser.ward || (person?.family?.house?.wardId ? { id: person.family.house.wardId } : null),
    status: targetUser.status,
    registeredAt: targetUser.createdAt,
    person: person ? {
      id: person.id,
      fullName: person.fullName,
      gender: person.gender,
      dob: person.dob,
      age: person.age,
      mobile: person.mobile,
      alternateMobile: person.alternateMobile,
      email: person.email,
      occupation: person.occupation,
      occupationType: person.occupationType,
      companyName: person.companyName,
      businessName: person.businessName,
      businessAddress: person.businessAddress,
      relationshipToHead: person.relationshipToHead,
      residenceStatus: person.residenceStatus,
      presenceStatus: person.presenceStatus,
      currentCity: person.currentCity,
      status: person.status,
      verificationStatus: person.verificationStatus,
      family: person.family ? {
        id: person.family.id,
        familyName: person.family.familyName,
        nativeVillage: person.family.nativeVillage,
        nativeTaluka: person.family.nativeTaluka,
        nativeDistrict: person.family.nativeDistrict,
        nativeState: person.family.nativeState,
      } : null,
      house: person.family?.house ? {
        id: person.family.house.id,
        houseNumber: person.family.house.houseNumber,
        address: person.family.house.address,
        area: person.family.house.area?.name,
        pinCode: person.family.house.pinCode || person.family.house.pincode,
      } : null,
      voterProfile: person.voterProfile ? {
        id: person.voterProfile.id,
        status: person.voterProfile.status,
        epicNumber: person.voterProfile.epicNumber,
        constituency: person.voterProfile.constituency,
        votingWard: person.voterProfile.votingWard,
        voterCenter: person.voterProfile.voterCenter,
        voterRoom: person.voterProfile.voterRoom,
      } : null,
    } : null,
    employeeProfile: employee ? {
      designation: employee.designation,
      department: employee.department,
      employeeCode: employee.employeeCode,
      areas: (employee.areaAssignments || []).map(a => a.area?.name).filter(Boolean),
    } : null,
  };

  return success(res, { data });
});

const listDirectConversations = asyncHandler(async (req, res) => {
  const allowedRoles = ['SUPER_ADMIN', 'SUB_MASTER_ADMIN', 'NAGARSEVAK', 'EMPLOYEE'];
  if (!allowedRoles.includes(String(req.user.roleName || '').toUpperCase())) {
    throw new ApiError(403, 'Access denied. Only ward officials and staff can view direct citizen conversations.');
  }

  let nagarId = req.user.id;
  if (req.user.roleName === 'EMPLOYEE') {
    const emp = req.user.employeeProfile || await Employee.findOne({ where: { userId: req.user.id } }).catch(() => null);
    if (emp?.managerUserId) nagarId = emp.managerUserId;
  } else if (['SUPER_ADMIN', 'SUB_MASTER_ADMIN'].includes(req.user.roleName) && req.query.nagarsevakUserId) {
    nagarId = req.query.nagarsevakUserId;
  }

  const wardId = req.query.wardId || req.user.wardId;
  if (wardId && !isWardAllowed(req, wardId)) {
    throw new ApiError(403, 'You do not have access to this ward');
  }
  const whereGroup = { type: 'NAGARSEVAK', nagarsevakUserId: nagarId, isActive: true };
  if (wardId) whereGroup.wardId = wardId;

  let group = await Chat.findOne({ where: whereGroup });
  if (!group && wardId) {
    group = await ensureNagarsevakGroup(nagarId, { wardId });
  }

  if (!group) {
    return success(res, { data: [], meta: { group: null } });
  }

  const messages = await Chat.Message.findAll({
    where: { groupId: group.id },
    order: [['createdAt', 'DESC']],
    attributes: ['id', 'groupId', 'senderUserId', 'recipientUserId', 'messageType', 'content', 'createdAt'],
  });

  const allSenderIds = [...new Set(messages.flatMap(m => [m.senderUserId, m.recipientUserId]).filter(Boolean).map(String))];
  const involvedUsers = allSenderIds.length
    ? await User.findAll({
        where: { id: { [Op.in]: allSenderIds } },
        attributes: ['id', 'name', 'mobile', 'email', 'roleId', 'personId'],
        include: [
          { model: Role, attributes: ['name'] },
          {
            model: Person,
            as: 'person',
            attributes: ['id', 'fullName', 'mobile', 'gender'],
            include: [
              {
                model: Family,
                as: 'family',
                attributes: ['id', 'familyName'],
                include: [{ model: House, as: 'house', attributes: ['id', 'houseNumber', 'address'], include: [{ model: Area, as: 'area', attributes: ['id', 'name'] }] }]
              }
            ]
          }
        ]
      })
    : [];
  await hydrateUsers(involvedUsers, Role).catch(() => {});
  const userMap = new Map(involvedUsers.map(u => [String(u.id), u]));

  const citizenMap = new Map();
  for (const msg of messages) {
    const json = typeof msg.toJSON === 'function' ? msg.toJSON() : msg;
    const senderUser = userMap.get(String(json.senderUserId));
    const senderRole = String(senderUser?.Role?.name || '').toUpperCase();
    const isCitizenSender = senderRole === 'CITIZEN';
    const citizenId = isCitizenSender ? String(json.senderUserId) : String(json.recipientUserId || '');
    if (!citizenId || citizenId === String(nagarId)) continue;
    const targetUser = userMap.get(citizenId);
    if (targetUser && String(targetUser.Role?.name || '').toUpperCase() !== 'CITIZEN') continue;

    if (!citizenMap.has(citizenId)) {
      citizenMap.set(citizenId, {
        citizenId,
        lastMessage: json,
        messagesCount: 1,
      });
    } else {
      const entry = citizenMap.get(citizenId);
      entry.messagesCount += 1;
    }
  }

  const citizenIds = [...citizenMap.keys()];
  if (!citizenIds.length) {
    return success(res, { data: [], meta: { group: { id: group.id, name: group.name, wardId: group.wardId } } });
  }

  const results = [];
  for (const cid of citizenIds) {
    const u = userMap.get(cid);
    const meta = citizenMap.get(cid);
    const person = u?.person;
    const name = person?.fullName || u?.name || 'Citizen';
    const mobile = u?.mobile || person?.mobile || '';
    const house = person?.family?.house;
    const areaName = house?.area?.name || '';
    const houseNo = house?.houseNumber || '';

    const addrParts = [];
    if (houseNo) addrParts.push(`House #${houseNo}`);
    if (areaName) addrParts.push(areaName);

    const userPhoto = typeof u?.getDataValue === 'function' ? u.getDataValue('photo') : null;
    results.push({
      id: `${group.id}_${cid}`,
      groupId: group.id,
      groupName: group.name,
      type: 'DIRECT_CITIZEN',
      citizenId: cid,
      citizenName: name,
      citizenMobile: mobile,
      citizenPhoto: userPhoto || u?.photo || null,
      address: addrParts.join(', '),
      lastMessage: meta.lastMessage,
      unreadCount: 0,
      updatedAt: meta.lastMessage?.createdAt,
    });
  }

  results.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

  return success(res, {
    data: results,
    meta: { group: { id: group.id, name: group.name, wardId: group.wardId } }
  });
});

module.exports = { listGroups, listDirectConversations, createGroup, deleteGroup, listMessages, sendMessage, deleteMessage, image, clearChat, markRead, joinGroup, leaveGroup, archiveOldChats, cleanupOldMessages, ensureNagarsevakGroup, archiveNagarsevakGroup, reconcileWardGroupMembers, ensureWardGroup, archiveWardGroups, ensureAllNagarsevakGroups, getResidentDetails };
