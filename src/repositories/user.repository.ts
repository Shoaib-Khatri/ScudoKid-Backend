import Boom from "@hapi/boom";
import { User, Role } from "../models";

/**
 * Finds a user by ID, without their role association loaded.
 */
export const findUserById = async (userId: string): Promise<User | null> => {
  return (await User.findByPk(userId)) as User | null;
};

/**
 * Finds a user by ID with their role association eagerly loaded.
 */
export const findUserWithRoleById = async (userId: string): Promise<User | null> => {
  return (await User.findByPk(userId, {
    include: [{ model: Role, as: "role" }],
  })) as User | null;
};

/**
 * Finds a user by ID or throws a 404 Boom error.
 */
export const findUserOrThrow = async (userId: string): Promise<User> => {
  const user = await findUserById(userId);
  if (!user) {
    throw Boom.notFound("User not found");
  }
  return user;
};

export const UserRepository = {
  findUserById,
  findUserWithRoleById,
  findUserOrThrow,
};

export default UserRepository;
