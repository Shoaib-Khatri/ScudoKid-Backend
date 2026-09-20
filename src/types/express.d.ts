declare global {
    namespace Express {
        interface Locals {
            data?: any;
            message?: string;
        }
    }
}

export { };
