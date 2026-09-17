import bcrypt from 'bcryptjs';
import Boom from '@hapi/boom';
import { AuthRepository } from '../repository/auth.repository';
import { IRegisterPayload, ILoginPayload, IAuthResponse } from '../interfaces';

const SALT_ROUNDS = 10;

export class AuthService {
    static async register(payload: IRegisterPayload): Promise<IAuthResponse> {
        const existing = await AuthRepository.findByEmail(payload.email);
        if (existing) {
            throw Boom.conflict('Email already registered');
        }

        const hashedPassword = await bcrypt.hash(payload.password, SALT_ROUNDS);

        const user = await AuthRepository.create({
            ...payload,
            password: hashedPassword,
        });

        const { password: _, ...safeUser } = user.toJSON();

        return {
            user: safeUser as IAuthResponse['user'],
            message: 'Registration successful',
        };
    }

    static async login(payload: ILoginPayload): Promise<IAuthResponse> {
        const user = await AuthRepository.findByEmail(payload.email);
        if (!user) {
            throw Boom.unauthorized('Invalid email or password');
        }

        const isValid = await bcrypt.compare(payload.password, user.password);
        if (!isValid) {
            throw Boom.unauthorized('Invalid email or password');
        }

        const { password: _, ...safeUser } = user.toJSON();

        return {
            user: safeUser as IAuthResponse['user'],
            message: 'Login successful',
        };
    }
}