import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // The portal has its own ADMIN_TOKEN sign-in; Neon Auth is not used.
  auth: false,
  // Private attachments bucket that branches with the database (declared so `neon deploy`
  // manages it and `neon env pull` keeps the branch's AWS_* variables up to date).
  buckets: {
    receipts: { access: "private" },
  },
  functions: {
    api: {
      name: "Masjid finance API",
      // uv project (pyproject.toml + uv.lock) that serves the FastAPI backend.
      source: "backend",
      runtime: "python314",
      entrypoint: "app.main:app",
      // Secrets are uploaded from the file passed with `neon deploy --env <file>`.
      // DATABASE_URL and the AWS_* Object Storage keys are injected by Neon automatically.
      env: {
        ADMIN_TOKEN: { value: process.env.ADMIN_TOKEN, required: true },
        LEDGER_HASH_SALT: { value: process.env.LEDGER_HASH_SALT, required: true },
        MASJID_NAME: { value: process.env.MASJID_NAME, required: false, type: "config" },
        CORS_ORIGINS: { value: process.env.CORS_ORIGINS, required: false, type: "config" },
        CLOUDINARY_CLOUD_NAME: { value: process.env.CLOUDINARY_CLOUD_NAME, required: false },
        CLOUDINARY_API_KEY: { value: process.env.CLOUDINARY_API_KEY, required: false },
        CLOUDINARY_API_SECRET: { value: process.env.CLOUDINARY_API_SECRET, required: false },
      },
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
