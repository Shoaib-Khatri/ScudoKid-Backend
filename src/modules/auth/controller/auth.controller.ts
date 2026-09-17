import { Request, Response } from 'express';
import { asyncHandler } from '../../../../middlewares/async';
import { AuthService } from '../service/auth.service';

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const result = await AuthService.register(req.body);

    res.locals.data = result;
    res.locals.message = result.message;
    res.statusCode = 201;
});

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const result = await AuthService.login(req.body);

    res.locals.data = result;
    res.locals.message = result.message;
});