const leaveModel = require('../models/leaveModel');
const userModel = require('../models/userModel');
const { sendLeaveNotification } = require('../services/emailService');

const applyLeave = async (req, res) => {
  try {
    const { email, startDate, endDate, reason, flowType, targetRole } = req.body;

    // 1. Get employee details to find their manager_id
    const employee = await userModel.findByEmail(email);
    if (!employee) return res.json({ success: false, message: "User not found" });
    if (!employee.manager_id) return res.json({ success: false, message: "No manager assigned to this employee" });

    // SINGLE flow: route to either Manager or HR only
    if (flowType === 'SINGLE') {
      if (targetRole === 'MANAGER') {
        const request = await leaveModel.createRequest({
          userId: employee.id,
          managerId: employee.manager_id,
          flowType: 'SINGLE',
          startDate,
          endDate,
          reason,
          status: 'PENDING_MANAGER'
        });

        const manager = await userModel.findById(employee.manager_id);
        await sendLeaveNotification(
          manager.email,
          'Leave Request',
          `You have a new single-approval leave request from ${email} for ${startDate} to ${endDate}.`
        );

        return res.json({ success: true, message: 'Sent to Manager for single approval', requestId: request.id });
      }

      if (targetRole === 'HR') {
        const request = await leaveModel.createRequest({
          userId: employee.id,
          managerId: employee.manager_id,
          flowType: 'SINGLE',
          startDate,
          endDate,
          reason,
          status: 'PENDING_HR'
        });

        const hrs = await leaveModel.getHRUsers();
        hrs.forEach(hr => {
          sendLeaveNotification(hr.email, 'Leave Request', `New single-approval request for HR from ${email}.`);
        });

        return res.json({ success: true, message: 'Sent to HR for single approval', requestId: request.id });
      }
    }

    // Default behavior for MULTI / other flow types: create and notify manager
    const request = await leaveModel.createRequest({
      userId: employee.id,
      managerId: employee.manager_id,
      flowType,
      startDate,
      endDate,
      reason
    });

    const manager = await userModel.findById(employee.manager_id);
    await sendLeaveNotification(
      manager.email,
      'New Leave Request Pending',
      `Employee ${email} has requested leave from ${startDate} to ${endDate}. Please log in to take action.`
    );

    return res.json({ success: true, message: 'Leave applied and Manager notified', requestId: request.id });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const handleAction = async (req, res) => {
  try {
    const { actorEmail, requestId, action, comment } = req.body;
    const actor = await userModel.findByEmail(actorEmail);
    const leaveRequest = await leaveModel.findById(requestId);

    if (!leaveRequest) return res.json({ success: false, message: "Request not found" });

    // FIX: Use the uppercase version for safe comparison
    const actorRole = actor.role.toUpperCase(); 

    // --- MANAGER LOGIC ---
    // Changed 'actor.role' to 'actorRole'
    if (actorRole === 'MANAGER' && leaveRequest.status === 'PENDING_MANAGER') {
      if (action === 'REJECT') {
        await leaveModel.updateManagerAction(requestId, 'REJECTED', comment);
        await sendLeaveNotification(leaveRequest.employee_email, "Leave Rejected", `Manager rejected your leave: ${comment}`);
        return res.json({ success: true, message: "Rejected and employee notified" });
      }

      if (action === 'APPROVE') {
        if (leaveRequest.flow_type === 'SINGLE') {
          await leaveModel.updateManagerAction(requestId, 'APPROVED', comment);
          await sendLeaveNotification(leaveRequest.employee_email, "Leave Approved", "Your leave has been approved by the Manager.");
          return res.json({ success: true, message: "Approved (Single Flow complete)" });
        } else {
          await leaveModel.updateManagerAction(requestId, 'PENDING_HR', comment);
          const hrs = await leaveModel.getHRUsers();
          hrs.forEach(hr => {
            sendLeaveNotification(hr.email, "Action Required", "Pending final HR approval.");
          });
          return res.json({ success: true, message: "Manager approved. Forwarded to HR." });
        }
      }
    }

    // --- HR LOGIC ---
    // Changed 'actor.role' to 'actorRole'
    if (actorRole === 'HR' && leaveRequest.status === 'PENDING_HR') {
      const finalStatus = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      await leaveModel.updateHRAction(requestId, actor.id, finalStatus, comment);

      const msg = `Leave request ${requestId} has been ${finalStatus} by HR. Comment: ${comment}`;
      await sendLeaveNotification(leaveRequest.employee_email, `Leave ${finalStatus}`, msg);
      await sendLeaveNotification(leaveRequest.manager_email, "Update: HR Decision", msg);

      return res.json({ success: true, message: `Final decision ${finalStatus} saved.` });
    }

    // If it reaches here, it means actorRole didn't match the status
    res.json({ success: false, message: "Unauthorized or Invalid Status for this action" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { applyLeave, handleAction };
