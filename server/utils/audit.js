// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
const AuditLog = require('../models/AuditLog');

module.exports = async function audit(req, action) {
  try {
    await AuditLog.create({ adminId: req.user._id, adminName: req.user.name, action });
  } catch (err) {
    console.error('Audit log failed:', action, err.message);
  }
};
