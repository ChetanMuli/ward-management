'use strict';

const { DataTypes } = require('sequelize');

/**
 * Idempotently ensures all critical database tables, columns, and indexes exist.
 * This guarantees zero downtime and prevents "Unknown column" errors when code
 * is deployed without manually running database migrations.
 */
async function ensureDatabaseSchema(sequelize) {
  try {
    const queryInterface = sequelize.getQueryInterface();
    const rawTables = await queryInterface.showAllTables();
    const tables = rawTables.map((t) =>
      String(typeof t === 'string' ? t : t.tableName || t.name || '').toLowerCase()
    );

    // 0. hospitals table
    if (!tables.includes('hospitals')) {
      console.log('[SCHEMA-SYNC] Creating table hospitals...');
      await queryInterface.createTable('hospitals', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        ward_id: { type: DataTypes.UUID, allowNull: false },
        area_id: { type: DataTypes.UUID, allowNull: true },
        name: { type: DataTypes.STRING, allowNull: false },
        type: {
          type: DataTypes.ENUM('GOVERNMENT', 'PRIVATE', 'TRUST', 'CLINIC', 'PHC', 'AYUSH', 'OTHER'),
          allowNull: false,
          defaultValue: 'PRIVATE',
        },
        address: { type: DataTypes.TEXT, allowNull: false },
        landmark: { type: DataTypes.STRING, allowNull: true },
        phone: { type: DataTypes.STRING, allowNull: true },
        emergency_phone: { type: DataTypes.STRING, allowNull: true },
        opening_hours: { type: DataTypes.STRING, allowNull: true },
        facilities: { type: DataTypes.TEXT, allowNull: true },
        latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        notes: { type: DataTypes.TEXT, allowNull: true },
        status: {
          type: DataTypes.ENUM('ACTIVE', 'INACTIVE'),
          allowNull: false,
          defaultValue: 'ACTIVE',
        },
        created_by_user_id: { type: DataTypes.UUID, allowNull: true },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
        deleted_at: { type: DataTypes.DATE, allowNull: true },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('hospitals', ['ward_id']).catch(() => {});
      await queryInterface.addIndex('hospitals', ['area_id']).catch(() => {});
      await queryInterface.addIndex('hospitals', ['status']).catch(() => {});
    } else {
      const hospitalCols = await queryInterface.describeTable('hospitals').catch(() => ({}));
      if (hospitalCols.address && hospitalCols.address.allowNull === false) {
        await sequelize.query('ALTER TABLE hospitals MODIFY COLUMN address TEXT NULL').catch(() => {});
      }
    }
    if (tables.includes('hospitals')) {
      const addHospitalIndex = async (fields, name) => {
        await queryInterface.addIndex('hospitals', fields, { name }).catch(() => {});
      };
      await addHospitalIndex(['ward_id', 'status', 'deleted_at'], 'idx_hospitals_ward_status_del');
      await addHospitalIndex(['ward_id', 'type', 'status', 'deleted_at'], 'idx_hospitals_ward_type_status');
      await addHospitalIndex(['area_id', 'status', 'deleted_at'], 'idx_hospitals_area_status_del');
      await addHospitalIndex(['name'], 'idx_hospitals_name');
      await addHospitalIndex(['phone'], 'idx_hospitals_phone');
      await addHospitalIndex(['deleted_at'], 'idx_hospitals_deleted');
    }

    // 0b. medical_stores table
    if (!tables.includes('medical_stores')) {
      console.log('[SCHEMA-SYNC] Creating table medical_stores...');
      await queryInterface.createTable('medical_stores', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        ward_id: { type: DataTypes.UUID, allowNull: false },
        area_id: { type: DataTypes.UUID, allowNull: true },
        name: { type: DataTypes.STRING, allowNull: false },
        type: {
          type: DataTypes.ENUM('ALLOPATHIC', 'AYURVEDIC', 'HOMOEOPATHIC', 'GENERIC', 'WHOLESALE_RETAIL', 'OTHER'),
          allowNull: false,
          defaultValue: 'ALLOPATHIC',
        },
        address: { type: DataTypes.TEXT, allowNull: true },
        landmark: { type: DataTypes.STRING, allowNull: true },
        phone: { type: DataTypes.STRING, allowNull: true },
        emergency_phone: { type: DataTypes.STRING, allowNull: true },
        opening_hours: { type: DataTypes.STRING, allowNull: true },
        is_24x7: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
        home_delivery: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
        facilities: { type: DataTypes.TEXT, allowNull: true },
        latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
        notes: { type: DataTypes.TEXT, allowNull: true },
        status: {
          type: DataTypes.ENUM('ACTIVE', 'INACTIVE'),
          allowNull: false,
          defaultValue: 'ACTIVE',
        },
        created_by_user_id: { type: DataTypes.UUID, allowNull: true },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
        deleted_at: { type: DataTypes.DATE, allowNull: true },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('medical_stores', ['ward_id']).catch(() => {});
      await queryInterface.addIndex('medical_stores', ['area_id']).catch(() => {});
      await queryInterface.addIndex('medical_stores', ['status']).catch(() => {});
      await queryInterface.addIndex('medical_stores', ['is_24x7']).catch(() => {});
    }
    if (tables.includes('medical_stores')) {
      const addMedicalIndex = async (fields, name) => {
        await queryInterface.addIndex('medical_stores', fields, { name }).catch(() => {});
      };
      await addMedicalIndex(['ward_id', 'status', 'deleted_at'], 'idx_medicals_ward_status_del');
      await addMedicalIndex(['ward_id', 'is_24x7', 'status'], 'idx_medicals_ward_24x7');
      await addMedicalIndex(['area_id', 'status', 'deleted_at'], 'idx_medicals_area_status_del');
      await addMedicalIndex(['name'], 'idx_medicals_name');
      await addMedicalIndex(['phone'], 'idx_medicals_phone');
      await addMedicalIndex(['deleted_at'], 'idx_medicals_deleted');
    }

    // 1. nagarsevak_schedules table
    if (!tables.includes('nagarsevak_schedules')) {
      console.log('[SCHEMA-SYNC] Creating table nagarsevak_schedules...');
      await queryInterface.createTable('nagarsevak_schedules', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        nagarsevak_user_id: { type: DataTypes.UUID, allowNull: false },
        created_by_user_id: { type: DataTypes.UUID, allowNull: false },
        ward_id: { type: DataTypes.UUID, allowNull: true },
        title: { type: DataTypes.STRING(255), allowNull: false },
        description: { type: DataTypes.TEXT, allowNull: true },
        scheduled_date: { type: DataTypes.DATEONLY, allowNull: false },
        scheduled_time: { type: DataTypes.STRING(50), allowNull: true },
        location: { type: DataTypes.STRING(255), allowNull: true },
        category: {
          type: DataTypes.ENUM('VISIT', 'MEETING', 'INSPECTION', 'EVENT', 'CITIZEN_HEARING', 'OTHER'),
          allowNull: false,
          defaultValue: 'VISIT',
        },
        priority: {
          type: DataTypes.ENUM('URGENT', 'HIGH', 'MEDIUM', 'LOW'),
          allowNull: false,
          defaultValue: 'MEDIUM',
        },
        status: {
          type: DataTypes.ENUM('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'),
          allowNull: false,
          defaultValue: 'PENDING',
        },
        completed_at: { type: DataTypes.DATE, allowNull: true },
        completed_by_user_id: { type: DataTypes.UUID, allowNull: true },
        assigned_employee_user_id: { type: DataTypes.UUID, allowNull: true },
        assigned_to_type: {
          type: DataTypes.ENUM('NAGARSEVAK', 'EMPLOYEE'),
          allowNull: false,
          defaultValue: 'NAGARSEVAK',
        },
        completion_note: { type: DataTypes.TEXT, allowNull: true },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
        deleted_at: { type: DataTypes.DATE, allowNull: true },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });

      await queryInterface.addIndex('nagarsevak_schedules', ['nagarsevak_user_id', 'scheduled_date']).catch(() => {});
      await queryInterface.addIndex('nagarsevak_schedules', ['assigned_employee_user_id']).catch(() => {});
      await queryInterface.addIndex('nagarsevak_schedules', ['ward_id', 'scheduled_date']).catch(() => {});
      await queryInterface.addIndex('nagarsevak_schedules', ['status']).catch(() => {});
    } else {
      const desc = await queryInterface.describeTable('nagarsevak_schedules').catch(() => ({}));

      if (!desc.assigned_employee_user_id) {
        console.log('[SCHEMA-SYNC] Adding missing column nagarsevak_schedules.assigned_employee_user_id...');
        await queryInterface.addColumn('nagarsevak_schedules', 'assigned_employee_user_id', {
          type: DataTypes.UUID,
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn assigned_employee_user_id:', e.message));
        await queryInterface.addIndex('nagarsevak_schedules', ['assigned_employee_user_id']).catch(() => {});
      }

      if (!desc.assigned_to_type) {
        console.log('[SCHEMA-SYNC] Adding missing column nagarsevak_schedules.assigned_to_type...');
        await queryInterface.addColumn('nagarsevak_schedules', 'assigned_to_type', {
          type: DataTypes.ENUM('NAGARSEVAK', 'EMPLOYEE'),
          allowNull: false,
          defaultValue: 'NAGARSEVAK',
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn assigned_to_type:', e.message));
      }

      if (!desc.completion_note) {
        console.log('[SCHEMA-SYNC] Adding missing column nagarsevak_schedules.completion_note...');
        await queryInterface.addColumn('nagarsevak_schedules', 'completion_note', {
          type: DataTypes.TEXT,
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn completion_note:', e.message));
      }
    }

    // 2. nagarsevak_schedule_assignments table
    if (!tables.includes('nagarsevak_schedule_assignments')) {
      console.log('[SCHEMA-SYNC] Creating table nagarsevak_schedule_assignments...');
      await queryInterface.createTable('nagarsevak_schedule_assignments', {
        id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
        schedule_id: {
          type: DataTypes.UUID,
          allowNull: false,
        },
        from_type: { type: DataTypes.ENUM('NAGARSEVAK', 'EMPLOYEE', 'UNASSIGNED'), allowNull: false },
        from_user_id: { type: DataTypes.UUID, allowNull: true },
        to_type: { type: DataTypes.ENUM('NAGARSEVAK', 'EMPLOYEE', 'UNASSIGNED'), allowNull: false },
        to_user_id: { type: DataTypes.UUID, allowNull: true },
        assigned_by_user_id: { type: DataTypes.UUID, allowNull: false },
        note: { type: DataTypes.STRING(255), allowNull: true },
        created_at: { type: DataTypes.DATE, allowNull: false },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });

      await queryInterface.addIndex('nagarsevak_schedule_assignments', ['schedule_id', 'created_at'], { name: 'idx_sched_assign_schedule' }).catch(() => {});
      await queryInterface.addIndex('nagarsevak_schedule_assignments', ['to_user_id'], { name: 'idx_sched_assign_to' }).catch(() => {});
    }

    // 3. Ensure complaints category is VARCHAR(100) and description is nullable
    await sequelize.query("ALTER TABLE complaints MODIFY COLUMN category VARCHAR(100) NOT NULL DEFAULT 'OTHER'").catch(() => {});
    await sequelize.query("ALTER TABLE complaints MODIFY COLUMN description TEXT NULL").catch(() => {});

    // 4. Ensure soft-delete deleted_at columns exist across all critical tables
    for (const table of ['death_records', 'ward_updates', 'schemes', 'apartments', 'shops_and_offices', 'hospitals', 'medical_stores', 'nagarsevak_schedules', 'government_voter_lists', 'all_chat_messages', 'group_chat_messages', 'ward_chat_messages']) {
      if (tables.includes(table)) {
        const desc = await queryInterface.describeTable(table).catch(() => ({}));
        if (!desc.deleted_at && !desc.deletedAt) {
          console.log(`[SCHEMA-SYNC] Adding deleted_at column to ${table}...`);
          await queryInterface.addColumn(table, 'deleted_at', {
            type: DataTypes.DATE,
            allowNull: true,
          }).catch((e) => console.warn(`[SCHEMA-SYNC] addColumn deleted_at to ${table}:`, e.message));
          await queryInterface.addIndex(table, ['deleted_at']).catch(() => {});
        }
      }
    }

    // 4b. Ensure schemes has created_by_user_id
    if (tables.includes('schemes')) {
      const desc = await queryInterface.describeTable('schemes').catch(() => ({}));
      if (!desc.created_by_user_id && !desc.createdByUserId) {
        console.log('[SCHEMA-SYNC] Adding missing column schemes.created_by_user_id...');
        await queryInterface.addColumn('schemes', 'created_by_user_id', {
          type: DataTypes.UUID,
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn created_by_user_id to schemes:', e.message));
        await queryInterface.addIndex('schemes', ['created_by_user_id']).catch(() => {});
      }
    }

    // 5. Ensure shops_and_offices has property_owner_name, property_owner_mobile, and ownership
    if (tables.includes('shops_and_offices')) {
      const desc = await queryInterface.describeTable('shops_and_offices').catch(() => ({}));
      if (!desc.property_owner_name) {
        console.log('[SCHEMA-SYNC] Adding missing column shops_and_offices.property_owner_name...');
        await queryInterface.addColumn('shops_and_offices', 'property_owner_name', {
          type: DataTypes.STRING(255),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn property_owner_name:', e.message));
      }
      if (!desc.property_owner_mobile) {
        console.log('[SCHEMA-SYNC] Adding missing column shops_and_offices.property_owner_mobile...');
        await queryInterface.addColumn('shops_and_offices', 'property_owner_mobile', {
          type: DataTypes.STRING(50),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn property_owner_mobile:', e.message));
      }
      if (!desc.ownership) {
        console.log('[SCHEMA-SYNC] Adding missing column shops_and_offices.ownership...');
        await queryInterface.addColumn('shops_and_offices', 'ownership', {
          type: DataTypes.ENUM('OWN', 'RENT', 'OTHER'),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn ownership:', e.message));
      }
    }

    // 6. Ensure houses has owner_name and owner_mobile
    if (tables.includes('houses')) {
      const desc = await queryInterface.describeTable('houses').catch(() => ({}));
      if (!desc.owner_name) {
        console.log('[SCHEMA-SYNC] Adding missing column houses.owner_name...');
        await queryInterface.addColumn('houses', 'owner_name', {
          type: DataTypes.STRING(255),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn houses.owner_name:', e.message));
      }
      if (!desc.owner_mobile) {
        console.log('[SCHEMA-SYNC] Adding missing column houses.owner_mobile...');
        await queryInterface.addColumn('houses', 'owner_mobile', {
          type: DataTypes.STRING(50),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn houses.owner_mobile:', e.message));
      }
    }

    // 7. Ensure families has native_village, native_taluka, native_district, native_state
    if (tables.includes('families')) {
      const desc = await queryInterface.describeTable('families').catch(() => ({}));
      for (const col of ['native_village', 'native_taluka', 'native_district', 'native_state']) {
        if (!desc[col]) {
          console.log(`[SCHEMA-SYNC] Adding missing column families.${col}...`);
          await queryInterface.addColumn('families', col, {
            type: DataTypes.STRING(255),
            allowNull: true,
          }).catch((e) => console.warn(`[SCHEMA-SYNC] addColumn families.${col}:`, e.message));
        }
      }
    }

    if (tables.includes('persons')) {
      const desc = await queryInterface.describeTable('persons').catch(() => ({}));
      if (!desc.is_retired && !desc.isRetired) {
        await queryInterface.addColumn('persons', 'is_retired', {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn persons.is_retired:', e.message));
      }
      if (!desc.retired_from && !desc.retiredFrom) {
        await queryInterface.addColumn('persons', 'retired_from', {
          type: DataTypes.STRING(255),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn persons.retired_from:', e.message));
      }
      if (!desc.retired_service && !desc.retiredService) {
        await queryInterface.addColumn('persons', 'retired_service', {
          type: DataTypes.STRING(255),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn persons.retired_service:', e.message));
      }
    }

    // 8. ward_portal_configs table
    if (!tables.includes('ward_portal_configs')) {
      console.log('[SCHEMA-SYNC] Creating table ward_portal_configs...');
      await queryInterface.createTable('ward_portal_configs', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        ward_id: { type: DataTypes.UUID, allowNull: true },
        hero_banner_url: { type: DataTypes.TEXT('long'), allowNull: true },
        hero_title_en: { type: DataTypes.STRING(255), allowNull: true, defaultValue: 'Welcome' },
        hero_title_mr: { type: DataTypes.STRING(255), allowNull: true, defaultValue: 'स्वागत आहे' },
        hero_subtitle_en: { type: DataTypes.TEXT, allowNull: true },
        hero_subtitle_mr: { type: DataTypes.TEXT, allowNull: true },
        hero_badge_en: { type: DataTypes.STRING(255), allowNull: true, defaultValue: 'OFFICIAL 24/7 WARD DESK · LIVE' },
        hero_badge_mr: { type: DataTypes.STRING(255), allowNull: true, defaultValue: '२४/७ अधिकृत प्रभाग सेवा कक्ष · थेट सक्रिय' },
        cta_primary_text_en: { type: DataTypes.STRING(100), allowNull: true, defaultValue: 'Raise a complaint' },
        cta_primary_text_mr: { type: DataTypes.STRING(100), allowNull: true, defaultValue: 'तक्रार नोंदवा' },
        cta_primary_link: { type: DataTypes.STRING(255), allowNull: true, defaultValue: '/my-complaints' },
        cta_secondary_text_en: { type: DataTypes.STRING(100), allowNull: true, defaultValue: 'View Work' },
        cta_secondary_text_mr: { type: DataTypes.STRING(100), allowNull: true, defaultValue: 'विकास कामे पहा' },
        cta_secondary_link: { type: DataTypes.STRING(255), allowNull: true, defaultValue: '/gallery' },
        show_gallery_preview: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        minimal_work_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 2 },
        meta: { type: DataTypes.JSON, allowNull: true },
        updated_by: { type: DataTypes.UUID, allowNull: true },
        featured_nagarsevak_user_id: { type: DataTypes.UUID, allowNull: true },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('ward_portal_configs', ['ward_id'], { name: 'idx_portal_config_ward' }).catch(() => {});
    } else {
      const portalDesc = await queryInterface.describeTable('ward_portal_configs').catch(() => ({}));
      if (!portalDesc.featured_nagarsevak_user_id) {
        await queryInterface.addColumn('ward_portal_configs', 'featured_nagarsevak_user_id', {
          type: DataTypes.UUID,
          allowNull: true,
        }).catch(() => {});
      }
      await queryInterface.addIndex('ward_portal_configs', ['ward_id'], { unique: true, name: 'uq_portal_config_ward' }).catch(() => {});
      await sequelize.query(`
        UPDATE ward_portal_configs
        SET meta = CAST(JSON_UNQUOTE(meta) AS JSON)
        WHERE meta IS NOT NULL AND JSON_TYPE(meta) = 'STRING'
      `).catch(() => {});
    }

    // 9. ward_gallery_items table
    if (!tables.includes('ward_gallery_items')) {
      console.log('[SCHEMA-SYNC] Creating table ward_gallery_items...');
      await queryInterface.createTable('ward_gallery_items', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        ward_id: { type: DataTypes.UUID, allowNull: true },
        nagarsevak_user_id: { type: DataTypes.UUID, allowNull: true },
        title: { type: DataTypes.STRING(255), allowNull: false },
        title_mr: { type: DataTypes.STRING(255), allowNull: true },
        category: { type: DataTypes.STRING(100), allowNull: false, defaultValue: 'DEVELOPMENT' },
        category_label: { type: DataTypes.STRING(100), allowNull: true },
        category_label_mr: { type: DataTypes.STRING(100), allowNull: true },
        media_type: { type: DataTypes.ENUM('image', 'video'), allowNull: false, defaultValue: 'image' },
        media_url: { type: DataTypes.TEXT('long'), allowNull: false },
        video_url: { type: DataTypes.TEXT, allowNull: true },
        duration: { type: DataTypes.STRING(50), allowNull: true },
        date: { type: DataTypes.STRING(50), allowNull: true },
        date_formatted: { type: DataTypes.STRING(100), allowNull: true },
        date_formatted_mr: { type: DataTypes.STRING(100), allowNull: true },
        location: { type: DataTypes.STRING(255), allowNull: true },
        badge: { type: DataTypes.STRING(100), allowNull: true },
        description: { type: DataTypes.TEXT, allowNull: true },
        description_mr: { type: DataTypes.TEXT, allowNull: true },
        status: { type: DataTypes.ENUM('PUBLISHED', 'DRAFT'), allowNull: false, defaultValue: 'PUBLISHED' },
        order_index: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
        deleted_at: { type: DataTypes.DATE, allowNull: true },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('ward_gallery_items', ['ward_id', 'status']).catch(() => {});
      await queryInterface.addIndex('ward_gallery_items', ['nagarsevak_user_id']).catch(() => {});
      await queryInterface.addIndex('ward_gallery_items', ['order_index']).catch(() => {});
    }

    if (tables.includes('ward_gallery_items')) {
      const desc = await queryInterface.describeTable('ward_gallery_items').catch(() => ({}));
      if (!desc.nagarsevak_user_id) {
        console.log('[SCHEMA-SYNC] Adding missing column ward_gallery_items.nagarsevak_user_id...');
        await queryInterface.addColumn('ward_gallery_items', 'nagarsevak_user_id', {
          type: DataTypes.UUID,
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn nagarsevak_user_id:', e.message));
        await queryInterface.addIndex('ward_gallery_items', ['nagarsevak_user_id']).catch(() => {});
      }
      if (!desc.show_on_dashboard) {
        console.log('[SCHEMA-SYNC] Adding missing column ward_gallery_items.show_on_dashboard...');
        await queryInterface.addColumn('ward_gallery_items', 'show_on_dashboard', {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn show_on_dashboard:', e.message));
        await queryInterface.addIndex('ward_gallery_items', ['show_on_dashboard']).catch(() => {});
      }
    }

    if (tables.includes('complaints')) {
      const complaintDesc = await queryInterface.describeTable('complaints').catch(() => ({}));
      if (!complaintDesc.assigned_nagarsevak_user_id) {
        console.log('[SCHEMA-SYNC] Adding complaints.assigned_nagarsevak_user_id...');
        await queryInterface.addColumn('complaints', 'assigned_nagarsevak_user_id', {
          type: DataTypes.UUID,
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn assigned_nagarsevak_user_id:', e.message));
        await queryInterface.addIndex('complaints', ['assigned_nagarsevak_user_id'], { name: 'idx_complaints_assigned_nagarsevak' }).catch(() => {});
      }
    }

    if (tables.includes('wards')) {
      const wardDesc = await queryInterface.describeTable('wards').catch(() => ({}));
      if (!wardDesc.registration_open) {
        console.log('[SCHEMA-SYNC] Adding wards.registration_open...');
        await queryInterface.addColumn('wards', 'registration_open', {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn registration_open:', e.message));
      }
      if (!wardDesc.registration_invite_code) {
        console.log('[SCHEMA-SYNC] Adding wards.registration_invite_code...');
        await queryInterface.addColumn('wards', 'registration_invite_code', {
          type: DataTypes.STRING(12),
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn registration_invite_code:', e.message));
        await queryInterface.addIndex('wards', ['registration_invite_code'], {
          unique: true,
          name: 'uq_wards_registration_invite_code',
        }).catch(() => {});
      }
      await sequelize.query('ALTER TABLE wards DROP INDEX uq_wards_registration_open').catch(() => {});
      await sequelize.query('ALTER TABLE wards DROP INDEX wards_registration_open_unique').catch(() => {});
    }

    if (!tables.includes('ward_portal_banners')) {
      console.log('[SCHEMA-SYNC] Creating table ward_portal_banners...');
      await queryInterface.createTable('ward_portal_banners', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        ward_id: { type: DataTypes.UUID, allowNull: false },
        home_banner_url: { type: DataTypes.TEXT('long'), allowNull: true },
        complaints_banner_url: { type: DataTypes.TEXT('long'), allowNull: true },
        gallery_banner_url: { type: DataTypes.TEXT('long'), allowNull: true },
        updated_by: { type: DataTypes.UUID, allowNull: true },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('ward_portal_banners', ['ward_id'], { unique: true, name: 'uq_portal_banners_ward' }).catch(() => {});
    }

    if (!tables.includes('ward_home_works')) {
      console.log('[SCHEMA-SYNC] Creating table ward_home_works...');
      await queryInterface.createTable('ward_home_works', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
        ward_id: { type: DataTypes.UUID, allowNull: false },
        gallery_item_id: { type: DataTypes.UUID, allowNull: false },
        order_index: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        created_at: { type: DataTypes.DATE, allowNull: false },
        updated_at: { type: DataTypes.DATE, allowNull: false },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('ward_home_works', ['ward_id', 'order_index'], { name: 'idx_home_works_ward_order' }).catch(() => {});
      await queryInterface.addIndex('ward_home_works', ['ward_id', 'gallery_item_id'], { unique: true, name: 'uq_home_works_ward_item' }).catch(() => {});
    }

    const profileCols = [
      ['bio', { type: DataTypes.TEXT, allowNull: true }],
      ['office_timings', { type: DataTypes.STRING(255), allowNull: true }],
      ['whatsapp', { type: DataTypes.STRING(50), allowNull: true }],
      ['gallery', { type: DataTypes.TEXT('long'), allowNull: true }],
      ['achievements', { type: DataTypes.TEXT('long'), allowNull: true }],
      ['social_links', { type: DataTypes.TEXT('long'), allowNull: true }],
    ];
    for (const table of ['nagarsevak_users', 'users']) {
      if (!tables.includes(table)) continue;
      const desc = await queryInterface.describeTable(table).catch(() => ({}));
      for (const [col, spec] of profileCols) {
        if (!desc[col]) {
          console.log(`[SCHEMA-SYNC] Adding ${table}.${col}...`);
          await queryInterface.addColumn(table, col, spec)
            .catch((e) => console.warn(`[SCHEMA-SYNC] addColumn ${table}.${col}:`, e.message));
        }
      }
    }

    if (tables.includes('ward_nagarsevak_subscriptions')) {
      const subDesc = await queryInterface.describeTable('ward_nagarsevak_subscriptions').catch(() => ({}));
      if (!subDesc.resident_visible) {
        console.log('[SCHEMA-SYNC] Adding ward_nagarsevak_subscriptions.resident_visible...');
        await queryInterface.addColumn('ward_nagarsevak_subscriptions', 'resident_visible', {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn resident_visible:', e.message));
        await sequelize.query(
          "UPDATE ward_nagarsevak_subscriptions SET resident_visible = 1 WHERE status = 'ACTIVE'"
        ).catch((e) => console.warn('[SCHEMA-SYNC] backfill resident_visible:', e.message));
      }
    }

    if (!tables.includes('chat_user_state')) {
      console.log('[SCHEMA-SYNC] Creating table chat_user_state...');
      await queryInterface.createTable('chat_user_state', {
        id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
        group_id: { type: DataTypes.UUID, allowNull: false },
        user_id: { type: DataTypes.UUID, allowNull: false },
        last_read_at: { type: DataTypes.DATE, allowNull: true },
        last_cleared_at: { type: DataTypes.DATE, allowNull: true },
        hidden_message_ids: { type: DataTypes.JSON, allowNull: true },
      }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      await queryInterface.addIndex('chat_user_state', ['group_id', 'user_id'], { unique: true, name: 'chat_user_state_unique' }).catch(() => {});
      await queryInterface.addIndex('chat_user_state', ['user_id'], { name: 'chat_user_state_user_idx' }).catch(() => {});
    }
    for (const table of ['chat_user_state', 'all_chat_members', 'group_chat_members']) {
      if (!tables.includes(table) && table !== 'chat_user_state') continue;
      const desc = await queryInterface.describeTable(table).catch(() => ({}));
      if (!desc || !Object.keys(desc).length) continue;
      if (!desc.last_read_at && !desc.lastReadAt) {
        await queryInterface.addColumn(table, 'last_read_at', { type: DataTypes.DATE, allowNull: true })
          .catch((e) => console.warn(`[SCHEMA-SYNC] addColumn ${table}.last_read_at:`, e.message));
      }
      if (!desc.last_cleared_at && !desc.lastClearedAt) {
        await queryInterface.addColumn(table, 'last_cleared_at', { type: DataTypes.DATE, allowNull: true })
          .catch((e) => console.warn(`[SCHEMA-SYNC] addColumn ${table}.last_cleared_at:`, e.message));
      }
      if (table === 'chat_user_state' && !desc.hidden_message_ids && !desc.hiddenMessageIds) {
        await queryInterface.addColumn(table, 'hidden_message_ids', { type: DataTypes.JSON, allowNull: true })
          .catch((e) => console.warn(`[SCHEMA-SYNC] addColumn ${table}.hidden_message_ids:`, e.message));
      }
    }

    const addNamedIndex = async (table, fields, name) => {
      if (!tables.includes(table)) return;
      await queryInterface.addIndex(table, fields, { name }).catch(() => {});
    };
    // Large ALTER INDEX on XAMPP MariaDB 10.4 can crash mysqld (families/persons).
    // Apply only when explicitly enabled; production can use sequelize migrations instead.
    const applyScaleIndexes = String(process.env.SCHEMA_SYNC_PRODUCTION_INDEXES || '').trim() === '1'
      || String(process.env.NODE_ENV || '').trim() === 'production';
    if (applyScaleIndexes) {
    await addNamedIndex('notifications', ['user_id', 'created_at'], 'idx_notif_user_created');
    await addNamedIndex('notifications', ['sender_user_id', 'created_at'], 'idx_notif_sender_created');
    await addNamedIndex('notifications', ['user_id', 'is_read'], 'idx_notif_user_read');
    await addNamedIndex('complaints', ['ward_id', 'status'], 'idx_complaints_ward_status');
    await addNamedIndex('complaints', ['submitted_by_user_id', 'created_at'], 'idx_complaints_submitter');
    await addNamedIndex('complaints', ['assigned_employee_id', 'status'], 'idx_complaints_emp_status');
    await addNamedIndex('complaints', ['assigned_nagarsevak_user_id'], 'idx_complaints_nagar');
    await addNamedIndex('users', ['ward_id', 'role_id', 'status'], 'idx_users_ward_role_status');
    await addNamedIndex('nagarsevak_users', ['ward_id', 'status'], 'idx_nagar_users_ward_status');
    await addNamedIndex('group_chats', ['ward_id', 'is_active'], 'idx_group_chats_ward_active');
    await addNamedIndex('all_chats', ['ward_id', 'is_active'], 'idx_all_chats_ward_active');
    await addNamedIndex('group_chat_messages', ['group_id', 'created_at'], 'idx_gcm_group_created');
    await addNamedIndex('all_chat_messages', ['group_id', 'created_at'], 'idx_acm_group_created');
    await addNamedIndex('group_chat_members', ['user_id'], 'idx_gcm_user');
    await addNamedIndex('group_chat_members', ['group_id', 'user_id'], 'idx_gcm_group_user');
    await addNamedIndex('all_chat_members', ['user_id'], 'idx_acm_user');
    await addNamedIndex('all_chat_members', ['group_id', 'user_id'], 'idx_acm_group_user');
    await addNamedIndex('chat_user_state', ['user_id'], 'idx_chat_state_user');
    await addNamedIndex('persons', ['status', 'deleted_at'], 'idx_persons_status_deleted');
    await addNamedIndex('persons', ['family_id', 'status', 'deleted_at'], 'idx_persons_family_status_del');
    await addNamedIndex('persons', ['status', 'dob', 'deleted_at'], 'idx_persons_status_dob');
    await addNamedIndex('persons', ['mobile', 'deleted_at'], 'idx_persons_mobile_del');
    await addNamedIndex('families', ['house_id', 'status', 'deleted_at'], 'idx_families_house_status_del');
    await addNamedIndex('houses', ['area_id', 'status', 'deleted_at'], 'idx_houses_area_status_del');
    await addNamedIndex('voter_profiles', ['status', 'person_id'], 'idx_voters_status_person');
    await addNamedIndex('complaints', ['ward_id', 'status', 'created_at'], 'idx_complaints_ward_status_created');
    await addNamedIndex('users', ['ward_id', 'role_id', 'status', 'deleted_at'], 'idx_users_ward_role_status_del');
    await addNamedIndex('person_birthdays', ['ward_id', 'status', 'birth_month', 'birth_day'], 'idx_bday_ward_md');
    await addNamedIndex('ward_nagarsevak_subscriptions', ['ward_id', 'status'], 'idx_wns_ward_status');
    await addNamedIndex('shops_and_offices', ['area_id', 'status', 'deleted_at'], 'idx_shops_area_status_del');
    await addNamedIndex('shops_and_offices', ['kind', 'status', 'deleted_at'], 'idx_shops_kind_status_del');
    await addNamedIndex('shops_and_offices', ['name'], 'idx_shops_name');
    await addNamedIndex('users', ['name'], 'idx_users_name');
    } else {
      console.log('[SCHEMA-SYNC] Skipping production-scale indexes.');
    }

    // Restore official corporator names (a demo script had overwritten several W-03 accounts as Borkar).
    if (String(process.env.SCHEMA_SYNC_RESTORE_CORPORATORS || '').trim() === '1') {
    try {
      const { CORPORATORS } = require('../migrations/20260910000036-amc-corporator-directory-and-nagarsevak-permissions');
      if (Array.isArray(CORPORATORS) && tables.includes('users')) {
        for (const [, wardSeat, name, mobile, partyName, officialAddress] of CORPORATORS) {
          if (!mobile || !name) continue;
          await sequelize.query(
            'UPDATE users SET name = :name WHERE mobile = :mobile AND deleted_at IS NULL',
            { replacements: { name, mobile } }
          ).catch(() => {});
          if (tables.includes('nagarsevak_users')) {
            await sequelize.query(
              `UPDATE nagarsevak_users
               SET name = :name, ward_seat = :wardSeat, party_name = :partyName, official_address = :officialAddress
               WHERE mobile = :mobile AND deleted_at IS NULL`,
              { replacements: { name, mobile, wardSeat: wardSeat || null, partyName: partyName || null, officialAddress: officialAddress || null } }
            ).catch(() => {});
          }
        }
        console.log('[SCHEMA-SYNC] Corporator directory names restored by mobile.');
      }
    } catch (err) {
      console.warn('[SCHEMA-SYNC] Corporator name restore skipped:', err.message);
    }
    }

    const repairOrphans = String(process.env.SCHEMA_SYNC_REPAIR_ORPHANS || '').trim() === '1';
    if (repairOrphans) {
      await repairAllForeignKeyOrphans(sequelize);
      await repairChatUserForeignKeys(sequelize, tables);
    } else {
      console.log('[SCHEMA-SYNC] Skipping FK orphan repair (set SCHEMA_SYNC_REPAIR_ORPHANS=1 to run).');
    }

    // Demo gallery is served from the API default template, not copied into every ward.

    // 10b. Ensure photo column exists on all role login tables
    for (const loginTable of ['admin_users', 'sub_admin_users', 'nagarsevak_users', 'employee_users', 'citizen_users', 'community_users']) {
      if (!tables.includes(loginTable)) continue;
      const desc = await queryInterface.describeTable(loginTable).catch(() => ({}));
      if (!desc.photo) {
        console.log(`[SCHEMA-SYNC] Adding ${loginTable}.photo...`);
        await queryInterface.addColumn(loginTable, 'photo', {
          type: DataTypes.TEXT('long'),
          allowNull: true,
        }).catch((e) => console.warn(`[SCHEMA-SYNC] addColumn ${loginTable}.photo:`, e.message));
      }
    }

    // 10c. Ensure all_chats supports per-Nagarsevak community rooms without unique ward collision
    if (tables.includes('all_chats')) {
      const desc = await queryInterface.describeTable('all_chats').catch(() => ({}));
      if (!desc.nagarsevak_user_id && !desc.nagarsevakUserId) {
        console.log('[SCHEMA-SYNC] Adding all_chats.nagarsevak_user_id...');
        await queryInterface.addColumn('all_chats', 'nagarsevak_user_id', {
          type: DataTypes.UUID,
          allowNull: true,
        }).catch((e) => console.warn('[SCHEMA-SYNC] addColumn all_chats.nagarsevak_user_id:', e.message));
        await queryInterface.addIndex('all_chats', ['nagarsevak_user_id']).catch(() => {});
      }
      await sequelize.query('ALTER TABLE `all_chats` DROP INDEX `all_chats_ward_unique`').catch(() => {});
      await queryInterface.addIndex('all_chats', ['ward_id'], { name: 'idx_all_chats_ward_id' }).catch(() => {});
    }

    // 11. Register migrations in SequelizeMeta table if present
    if (tables.includes('sequelizemeta')) {
      const migrationsToRegister = [
        '20260922000064-nagarsevak-daily-schedule.js',
        '20260924000065-schedule-assigned-employee.js',
        '20260924000066-schedule-assignments.js',
        '20260928000067-chat-recycle-retention-and-75day-lifecycle.js',
        '20260929000068-shop-property-owner.js',
        '20261001000069-ward-portal-cms.js',
        '20261001000070-ward-portal-cms-tables.js',
        '20261002000071-ward-portal-banners-and-home-works.js',
        '20261004000073-ward-public-registration-open.js',
        '20261004000074-ward-registration-invite-code.js',
        '20261016000078-chat-user-fk-cascade.js',
        '20261021000079-live-resident-visible-and-gallery-owner.js',
      ];
      for (const mName of migrationsToRegister) {
        await sequelize.query('INSERT IGNORE INTO SequelizeMeta (name) VALUES (:name)', {
          replacements: { name: mName },
        }).catch(() => {});
      }
    }

    console.log('[SCHEMA-SYNC] Database schema check completed successfully.');
    return true;
  } catch (err) {
    console.error('[SCHEMA-SYNC ERROR]', err.message);
    return false;
  }
}

async function repairAllForeignKeyOrphans(sequelize) {
  const fks = await sequelize.query(
    `SELECT k.TABLE_NAME AS child_table, k.COLUMN_NAME AS child_column,
            k.REFERENCED_TABLE_NAME AS parent_table, k.REFERENCED_COLUMN_NAME AS parent_column,
            c.IS_NULLABLE AS is_nullable
     FROM information_schema.KEY_COLUMN_USAGE k
     JOIN information_schema.COLUMNS c
       ON c.TABLE_SCHEMA = k.TABLE_SCHEMA AND c.TABLE_NAME = k.TABLE_NAME AND c.COLUMN_NAME = k.COLUMN_NAME
     WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
    { type: sequelize.QueryTypes.SELECT }
  );
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const fk of fks) {
    const nullable = String(fk.is_nullable || '').toUpperCase() === 'YES';
    const sql = nullable
      ? `UPDATE \`${fk.child_table}\` c
         LEFT JOIN \`${fk.parent_table}\` p ON p.\`${fk.parent_column}\` = c.\`${fk.child_column}\`
         SET c.\`${fk.child_column}\` = NULL
         WHERE c.\`${fk.child_column}\` IS NOT NULL AND p.\`${fk.parent_column}\` IS NULL`
      : `DELETE c FROM \`${fk.child_table}\` c
         LEFT JOIN \`${fk.parent_table}\` p ON p.\`${fk.parent_column}\` = c.\`${fk.child_column}\`
         WHERE c.\`${fk.child_column}\` IS NOT NULL AND p.\`${fk.parent_column}\` IS NULL`;
    await sequelize.query(sql).catch(() => {});
  }
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
}

async function repairChatUserForeignKeys(sequelize, tables) {
  if (!tables.includes('users')) return;

  const cleanups = [
    tables.includes('all_chat_messages') &&
      `DELETE m FROM all_chat_messages m LEFT JOIN users u ON u.id = m.sender_user_id WHERE u.id IS NULL`,
    tables.includes('all_chat_messages') &&
      `DELETE m FROM all_chat_messages m LEFT JOIN users u ON u.id = m.recipient_user_id WHERE m.recipient_user_id IS NOT NULL AND u.id IS NULL`,
    tables.includes('all_chat_members') &&
      `DELETE m FROM all_chat_members m LEFT JOIN users u ON u.id = m.user_id WHERE u.id IS NULL`,
    tables.includes('group_chat_messages') &&
      `DELETE m FROM group_chat_messages m LEFT JOIN users u ON u.id = m.sender_user_id WHERE u.id IS NULL`,
    tables.includes('group_chat_messages') &&
      `DELETE m FROM group_chat_messages m LEFT JOIN users u ON u.id = m.recipient_user_id WHERE m.recipient_user_id IS NOT NULL AND u.id IS NULL`,
    tables.includes('group_chat_members') &&
      `DELETE m FROM group_chat_members m LEFT JOIN users u ON u.id = m.user_id WHERE u.id IS NULL`,
    tables.includes('chat_user_state') &&
      `DELETE s FROM chat_user_state s LEFT JOIN users u ON u.id = s.user_id WHERE u.id IS NULL`,
    tables.includes('notifications') &&
      `DELETE n FROM notifications n LEFT JOIN users u ON u.id = n.user_id WHERE u.id IS NULL`,
    tables.includes('employee_users') &&
      `DELETE e FROM employee_users e LEFT JOIN users u ON u.id = e.id WHERE u.id IS NULL`,
    tables.includes('citizen_users') &&
      `DELETE c FROM citizen_users c LEFT JOIN users u ON u.id = c.id WHERE u.id IS NULL`,
    tables.includes('employees') &&
      `DELETE e FROM employees e LEFT JOIN users u ON u.id = e.user_id WHERE u.id IS NULL`,
  ].filter(Boolean);

  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const sql of cleanups) {
    await sequelize.query(sql).catch(() => {});
  }
  await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

  const fkFixes = [
    tables.includes('all_chat_messages') && {
      table: 'all_chat_messages',
      column: 'sender_user_id',
      name: 'all_chat_messages_sender_user_fk',
      onDelete: 'CASCADE',
    },
    tables.includes('all_chat_messages') && {
      table: 'all_chat_messages',
      column: 'recipient_user_id',
      name: 'all_chat_messages_recipient_user_fk',
      onDelete: 'SET NULL',
    },
    tables.includes('group_chat_messages') && {
      table: 'group_chat_messages',
      column: 'sender_user_id',
      name: 'group_chat_messages_sender_user_fk',
      onDelete: 'CASCADE',
    },
    tables.includes('group_chat_messages') && {
      table: 'group_chat_messages',
      column: 'recipient_user_id',
      name: 'group_chat_messages_recipient_user_fk',
      onDelete: 'SET NULL',
    },
  ].filter(Boolean);

  for (const fk of fkFixes) {
    const rows = await sequelize.query(
      `SELECT CONSTRAINT_NAME AS name
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = :table
         AND COLUMN_NAME = :column
         AND REFERENCED_TABLE_NAME = 'users'`,
      { replacements: { table: fk.table, column: fk.column }, type: sequelize.QueryTypes.SELECT }
    );
    for (const row of rows) {
      if (!row?.name) continue;
      await sequelize.query(`ALTER TABLE \`${fk.table}\` DROP FOREIGN KEY \`${row.name}\``).catch(() => {});
    }
    await sequelize.query(
      `ALTER TABLE \`${fk.table}\`
       ADD CONSTRAINT \`${fk.name}\`
       FOREIGN KEY (\`${fk.column}\`) REFERENCES users (\`id\`)
       ON DELETE ${fk.onDelete} ON UPDATE CASCADE`
    ).catch((err) => {
      if (!/Duplicate|already exists/i.test(err.message)) {
        console.warn(`[SCHEMA-SYNC] ${fk.table}.${fk.column} FK:`, err.message);
      }
    });
  }
}

module.exports = { ensureDatabaseSchema, repairChatUserForeignKeys, repairAllForeignKeyOrphans };
