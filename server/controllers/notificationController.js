import { store } from '../db/store.js';
import { asPlainString } from '../middleware/auth.js';

export async function getMyNotifications(req, res) {
  try {
    const data = await store.listNotifications(req.user._id);
    res.json(data);
  } catch {
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
}

export async function markNotificationAsRead(req, res) {
  try {
    const updated = await store.markNotificationRead(
      asPlainString(req.params.id),
      req.user._id
    );
    if (!updated) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    res.json({ notification: updated });
  } catch {
    res.status(500).json({ error: 'Failed to mark notification read.' });
  }
}

export async function markAllNotificationsAsRead(req, res) {
  try {
    await store.markAllNotificationsRead(req.user._id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
}
