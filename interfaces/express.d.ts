import { Locale } from '../src/i18n';

declare global {
    namespace Express {
        interface Request {
            lang?: Locale;
        }
        interface Locals {
            data?: any;
            message?: string;
        }
    }
}

export { };
