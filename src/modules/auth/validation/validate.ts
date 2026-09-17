import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import Boom from '@hapi/boom';

export const validate = (schema: Joi.ObjectSchema) => {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const { error, value } = schema.validate(req.body, {
            abortEarly: false,
            stripUnknown: true,
        });

        if (error) {
            const message = error.details.map((d) => d.message).join('; ');
            throw Boom.badRequest(message);
        }

        req.body = value;
        next();
    };
};