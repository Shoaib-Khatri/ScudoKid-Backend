import "dotenv/config";
import { sequelize } from "../src/config/database";

async function check() {
  const [users] = await sequelize.query(`SELECT email, "createdAt" FROM users ORDER BY "createdAt" DESC LIMIT 5;`);
  console.log("Recent users in database:", users);
  process.exit(0);
}
check();
