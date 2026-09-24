declare global {
  namespace Express {
    interface Locals {
      data?: any;
      message?: string;
    }

    interface Request {
      user?: import("../helpers/auth").IAuthenticatedUser;
    }
  }
}

export {};
