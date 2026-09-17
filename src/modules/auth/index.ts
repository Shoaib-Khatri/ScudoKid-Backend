export { register, login } from './controller/auth.controller';
export { registerSchema, loginSchema } from './validation/auth.validation';
export { validate } from './validation/validate';
export { AuthService } from './service/auth.service';
export { AuthRepository } from './repository/auth.repository';
export { IRegisterPayload, ILoginPayload, IAuthResponse } from './interfaces';
export { default as authRoutes } from './routes/auth.routes';