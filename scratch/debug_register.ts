import "dotenv/config";
import { app } from "../src/index";
import { Server } from "node:http";

async function test() {
  const server = app.listen(5099, async () => {
    console.log("Debug server running on 5099");
    try {
      const email = `debug_${Date.now()}@example.com`;
      console.log("Sending POST /api/v1/auth/register for", email);
      const res = await fetch("http://localhost:5099/api/v1/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": "i3jH3zuwZhpfYqaJhRDcrOGksWEaYsr8",
        },
        body: JSON.stringify({
          email,
          password: "Password123!",
          role: "parent",
        }),
      });

      console.log("Status:", res.status);
      console.log("Headers:", Object.fromEntries(res.headers.entries()));
      const text = await res.text();
      console.log("Body:", text);
    } catch (err) {
      console.error("Test failed:", err);
    } finally {
      server.close();
      process.exit(0);
    }
  });
}

test();
