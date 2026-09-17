import { Request, Response } from 'express';
import Boom from '@hapi/boom';
import { asyncHandler } from '../../../middlewares/async';
import { User } from '../../../models';

export interface IDummyUser {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'teacher' | 'student';
}

/**
 * GET Endpoint (Wrapped with asyncHandler)
 */
export const getExample = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const dummyUsers: IDummyUser[] = [
        { id: 'usr_101', name: 'Ahmed Khan', email: 'ahmed@example.com', role: 'admin' },
        { id: 'usr_102', name: 'Sara Ali', email: 'sara@example.com', role: 'teacher' },
    ];

    res.locals.data = dummyUsers;
    res.locals.message = 'success';
});

/**
 * GET Sequelize Users Endpoint
 */
export const getUsers = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const users = await User.findAll();
    res.locals.data = users;
    res.locals.message = '';
});

/**
 * POST Sequelize Create User Endpoint (validates via Sequelize model validators)
 */
export const createUser = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = await User.create({
        name: req.body.name,
        email: req.body.email,
        role: req.body.role,
    });

    res.locals.data = user.toJSON();
    res.locals.message = 'User created successfully';
    res.statusCode = 201;
});

/**
 * DELETE Endpoint (Wrapped with asyncHandler)
 */
export const deleteExample = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    res.locals.message = 'User record deleted successfully from database';
});

/**
 * POST File Upload Endpoint (Wrapped with asyncHandler)
 */
export const uploadFileExample = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const uploadedFileData = {
        filename: req.file!.filename,
        originalname: req.file!.originalname,
        mimetype: req.file!.mimetype,
        size: req.file!.size,
        path: req.file!.path.replace(/\\/g, '/'),
    };

    res.locals.data = uploadedFileData;
    res.locals.message = 'success';
    res.statusCode = 201;
});

/**
 * Trigger Error Endpoint demonstrating automatic Boom error handling via asyncHandler
 */
export const triggerErrorExample = asyncHandler(async (): Promise<void> => {
    throw Boom.internal('Test internal error caught automatically by asyncHandler wrapper');
});
