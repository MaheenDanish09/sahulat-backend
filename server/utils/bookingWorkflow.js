/**
 * Strict, immutable booking status workflow:
 * Requested -> Accepted -> On the way -> In Progress -> Completed
 * Cancelled is permitted only before In Progress starts.
 */
export const ALLOWED_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed'],
  Completed: [],
  Cancelled: [],
};

export function validateStatusTransition(currentStatus, nextStatus, actorRole) {
  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    return {
      valid: false,
      reason: `Cannot transition booking from "${currentStatus}" to "${nextStatus}". Allowed next states: ${
        allowedNext.length ? allowedNext.join(', ') : 'None (terminal state)'
      }.`,
    };
  }

  // Enforce role permissions per transition
  if (['Accepted', 'On the way', 'In Progress', 'Completed'].includes(nextStatus)) {
    if (actorRole !== 'Provider' && actorRole !== 'Admin') {
      return {
        valid: false,
        reason: 'Only an assigned Provider or Admin can advance service execution status.',
      };
    }
  }

  if (nextStatus === 'Cancelled') {
    if (!['Customer', 'Provider', 'Admin'].includes(actorRole)) {
      return { valid: false, reason: 'Unauthorized role for cancellation.' };
    }
  }

  return { valid: true };
}
