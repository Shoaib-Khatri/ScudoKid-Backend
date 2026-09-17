import { Router } from 'express';
import exampleRoutes from '../modules/example/example.routes';
import authRoutes from '../modules/auth/routes/auth.routes';

const router = Router();

// Central route middleware: har module ka route yahan mount hota hai,
// isliye sab requests is router se guzarti hain (/api/...)

router.use('/example', exampleRoutes);
router.use('/auth', authRoutes);

export default router;