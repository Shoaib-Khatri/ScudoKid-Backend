import { Router } from 'express';
import {
    getExample,
    getUsers,
    createUser,
    deleteExample,
    uploadFileExample,
    triggerErrorExample,
} from './example.controller';
import { uploadSingle } from '../../../middlewares/upload';

const router = Router();

// GET Endpoint returning data
router.get('/test', getExample);

// DELETE Endpoint returning message only
router.delete('/test/:id', deleteExample);

// POST Upload Endpoint (expects file under field name "img")
router.post('/upload', uploadSingle('img'), uploadFileExample);

// GET Error Endpoint demonstrating Boom error stack trace
router.get('/error', triggerErrorExample);

// GET Sequelize: list users
router.get('/users', getUsers);

// POST Sequelize: create user (validation error -> 400, duplicate -> 409)
router.post('/users', createUser);

export default router;
