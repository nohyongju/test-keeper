import "reflect-metadata";
import { DataSource } from "typeorm";

const isDev = process.env.NODE_ENV !== "production";

export const AppDataSource = new DataSource({
  type: "oracle",
  host: process.env.ORACLE_HOST,
  port: process.env.ORACLE_PORT ? Number(process.env.ORACLE_PORT) : 1521,
  serviceName: process.env.ORACLE_SERVICE_NAME,
  username: process.env.ORACLE_USER,
  password: process.env.ORACLE_PASSWORD,
  synchronize: false,
  logging: isDev ? ["error", "warn", "schema"] : ["error"],
  entities: ["src/lib/db/entities/*.ts"],
  migrations: ["src/lib/db/migrations/*.ts"],
});

let initializing: Promise<DataSource> | null = null;

export async function getDataSource(): Promise<DataSource> {
  if (AppDataSource.isInitialized) return AppDataSource;
  if (!initializing) {
    initializing = AppDataSource.initialize().catch((err) => {
      initializing = null;
      throw err;
    });
  }
  return initializing;
}
