import express from 'express';
import { getEventsForUser } from '../events.js';
import { authenticateJWT } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticateJWT, async (req, res, next) => {
  try {
    const result = await getEventsForUser(req.user, req.query.after);
    if (!result) {
      return res.status(400).json({ error: 'Invalid event cursor.' });
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
