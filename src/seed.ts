import "dotenv/config";
import { connectDatabase, syncDatabase } from "./config/database";
import { logger } from "./config/logger";
import { Role } from "./models/Role";
import { RoleType } from "./interfaces/user.interface";

export const defaultRoles: Array<{
  id: number;
  name: RoleType;
}> = [
  {
    id: 1,
    name: "parent",
  },
  {
    id: 2,
    name: "child",
  },
  {
    id: 3,
    name: "admin",
  },
];

/**
 * Seeds default roles (parent, child, admin) into the database if not exist.
 */
export const seedRoles = async (): Promise<void> => {
  for (const roleData of defaultRoles) {
    const [role, created] = await Role.findOrCreate({
      where: { id: roleData.id },
      defaults: roleData,
    });

    if (!created && role.name !== roleData.name) {
      role.name = roleData.name;
      await role.save();
    }
  }
  logger.info("Default roles seeded successfully: 1: parent, 2: child, 3: admin");
};

export const runSeed = async (): Promise<void> => {
  try {
    await connectDatabase();
    await syncDatabase();
    await seedRoles();
    logger.info("Database seeding completed successfully");
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, "Seeding failed");
    process.exit(1);
  }
};

// If executed directly from command line (e.g. ts-node src/seed.ts)
if (require.main === module) {
  runSeed();
}

export default seedRoles;
