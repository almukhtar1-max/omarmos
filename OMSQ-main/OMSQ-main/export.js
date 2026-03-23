const { MongoClient } = require("mongodb");
const fs = require("fs");
const path = require("path");

const uri = "mongodb+srv://OMSQ:OMSQ@omsq.3tyvp.mongodb.net/omsq?retryWrites=true&w=majority";
const outputDir = "backup";

async function exportCluster() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    console.log("✅ Connected to MongoDB Atlas");

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir);
    }

    // Get all databases
    const adminDb = client.db().admin();
    const { databases } = await adminDb.listDatabases();

    for (const dbInfo of databases) {
      const dbName = dbInfo.name;

      // Skip internal databases (optional)
      if (["admin", "local", "config"].includes(dbName)) continue;

      console.log(`📦 Exporting database: ${dbName}`);

      const db = client.db(dbName);
      const collections = await db.collections();

      const dbDir = path.join(outputDir, dbName);
      if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir);

      for (const collection of collections) {
        const colName = collection.collectionName;
        console.log(`  ├─ Exporting collection: ${colName}`);

        const filePath = path.join(dbDir, `${colName}.json`);
        const stream = fs.createWriteStream(filePath);

        stream.write("[\n");
        let first = true;

        const cursor = collection.find({});
        for await (const doc of cursor) {
          if (!first) stream.write(",\n");
          stream.write(JSON.stringify(doc));
          first = false;
        }

        stream.write("\n]");
        stream.end();
      }
    }

    console.log("\n🎉 FULL CLUSTER EXPORT COMPLETED");
  } catch (err) {
    console.error("❌ Error:", err);
  } finally {
    await client.close();
  }
}

exportCluster();
