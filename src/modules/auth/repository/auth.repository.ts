import { User } from '../../../../models/User';
import { IRegisterPayload } from '../interfaces';

export class AuthRepository {
    static async findByEmail(email: string): Promise<User | null> {
        return User.findOne({ where: { email } });
    }

    static async findById(id: string): Promise<User | null> {
        return User.findByPk(id);
    }

    static async create(data: IRegisterPayload & { password: string }): Promise<User> {
        return User.create({
            ...data,
            role: data.role ?? 'student',
        });
    }
}