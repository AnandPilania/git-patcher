import { Router } from 'express';
import { isGpgAvailable } from '@git-patcher/core';

export const systemRouter = Router();

systemRouter.get('/gpg-available', async (req, res, next) => {
  try {
    const available = await isGpgAvailable();
    res.json({ available });
  } catch (err) {
    next(err);
  }
});
