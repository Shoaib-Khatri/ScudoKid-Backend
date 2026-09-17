import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/db_connection';

export interface IUserAttributes {
    id: string;
    name: string;
    email: string;
    password: string;
    role: 'admin' | 'teacher' | 'student';
}

export type IUserCreationAttributes = Optional<IUserAttributes, 'id' | 'password'>;

export class User extends Model<IUserAttributes, IUserCreationAttributes> implements IUserAttributes {
    public id!: string;
    public name!: string;
    public email!: string;
    public password!: string;
    public role!: 'admin' | 'teacher' | 'student';

    public readonly createdAt!: Date;
    public readonly updatedAt!: Date;
}

User.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        name: {
            type: DataTypes.STRING(100),
            allowNull: false,
        },
        email: {
            type: DataTypes.STRING(255),
            allowNull: false,
            unique: true,
            validate: {
                isEmail: true,
            },
        },
        password: {
            type: DataTypes.STRING(255),
            allowNull: false,
            defaultValue: '',
        },
        role: {
            type: DataTypes.ENUM('admin', 'teacher', 'student'),
            allowNull: false,
            defaultValue: 'student',
        },
    },
    {
        sequelize,
        tableName: 'users',
        modelName: 'user',
    }
);

export default User;