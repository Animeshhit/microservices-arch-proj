import { type Db, MongoClient, type MongoClientOptions } from 'mongodb';

export interface MongoConnectionOptions {
  uri: string;
  dbName?: string;
  clientOptions?: MongoClientOptions;
}

export interface MongoConnection {
  client: MongoClient;
  db: Db;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export async function connectMongo(options: MongoConnectionOptions): Promise<MongoConnection> {
  const { uri, dbName, clientOptions } = options;

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10_000,
    ...clientOptions,
  });

  try {
    await client.connect();
    const db = client.db(dbName);
    await db.command({ ping: 1 });

    return {
      client,
      db,

      async ping(): Promise<boolean> {
        const result = await db.command({ ping: 1 });
        return result.ok === 1;
      },

      async close(): Promise<void> {
        await client.close();
      },
    };
  } catch (err) {
    await client.close().catch(() => undefined);
    throw err;
  }
}
