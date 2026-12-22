import { Router } from 'express';
import { InviteController } from '../controllers/inviteController';

export function buildInviteRoutes(
  controller: InviteController,
  authenticateToken: ReturnType<typeof import('../middlewares/auth').createAuthMiddleware>
): Router {
  const router = Router();

  router.get('/validate/:code', controller.validateReferralCode);

  router.use(authenticateToken);
  router.get('/my-info', controller.getMyInviteInfo);
  router.post('/track-share', controller.trackShareAction);

  return router;
}
