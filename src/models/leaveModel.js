const db = require('../db/db');

const leaveModel = {
  // Create a new leave request
  // Change your leaveModel.js createRequest to this:
createRequest: async (data) => {
  const { userId, managerId, flowType, startDate, endDate, reason, status } = data;
  const query = `
    INSERT INTO leave_requests (user_id, manager_id, flow_type, start_date, end_date, reason, status)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *;
  `;
  // Use the status passed from controller, or default to PENDING_MANAGER
  const values = [userId, managerId, flowType, startDate, endDate, reason, status || 'PENDING_MANAGER'];
  const result = await db.query(query, values);
  return result.rows[0];
},

  // Find a request by ID (and include employee/manager emails for notifications)
  findById: async (id) => {
    const query = `
      SELECT lr.*, 
             u.email as employee_email, 
             m.email as manager_email
      FROM leave_requests lr
      JOIN users u ON lr.user_id = u.id
      JOIN users m ON lr.manager_id = m.id
      WHERE lr.id = $1;
    `;
    const result = await db.query(query, [id]);
    return result.rows[0];
  },

  // Update status and manager comments
  updateManagerAction: async (id, status, comment) => {
    const query = `
      UPDATE leave_requests 
      SET status = $1, manager_comment = $2, manager_action_date = CURRENT_TIMESTAMP
      WHERE id = $3 RETURNING *;
    `;
    const result = await db.query(query, [status, comment, id]);
    return result.rows[0];
  },

  // Update HR action
  updateHRAction: async (id, hrId, status, comment) => {
    const query = `
      UPDATE leave_requests 
      SET status = $1, hr_comment = $2, hr_id = $3, hr_action_date = CURRENT_TIMESTAMP
      WHERE id = $4 RETURNING *;
    `;
    const result = await db.query(query, [status, comment, hrId, id]);
    return result.rows[0];
  },

  // Get all HR users (to notify them in multi-step flow)
  getHRUsers: async () => {
    const result = await db.query("SELECT email FROM users WHERE role = 'HR'");
    return result.rows;
  }
};

module.exports = leaveModel;