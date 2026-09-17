import { IUserAttributes } from '../../../../models/User';

export interface IRegisterPayload {
    name: string;
    email: string;
    password: string;
    role?: 'admin' | 'teacher' | 'student';
}

export interface ILoginPayload {
    email: string;
    password: string;
}

export interface IAuthResponse {
    user: Omit<IUserAttributes, 'password'>;
    message: string;
}