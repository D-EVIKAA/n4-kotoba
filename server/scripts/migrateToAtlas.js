/**
 * One-command migration script: copies all Lessons, Vocabulary, LearningProgress,
 * QuizResults, and Settings from local MongoDB (n4_kotoba) to MongoDB Atlas.
 *
 * Usage:
 *   node server/scripts/migrateToAtlas.js "mongodb+srv://user:pass@cluster.mongodb.net/n4_kotoba?retryWrites=true&w=majority"
 */
const mongoose = require('mongoose');

const LOCAL_URI = process.env.LOCAL_MONGODB_URI || 'mongodb://127.0.0.1:27017/n4_kotoba';
const ATLAS_URI = process.argv[2] || process.env.ATLAS_MONGODB_URI;

if (!ATLAS_URI || !ATLAS_URI.startsWith('mongodb')) {
  console.error('Please pass your MongoDB Atlas connection string as the first argument.');
  process.exit(1);
}

const COLLECTIONS = ['lessons', 'vocabularies', 'learningprogresses', 'quizresults', 'settings'];

async function migrate() {
  const localConn = await mongoose.createConnection(LOCAL_URI).asPromise();
  const atlasConn = await mongoose.createConnection(ATLAS_URI, {
    serverSelectionTimeoutMS: 15000,
  }).asPromise();

  console.log('Connected to LOCAL:', localConn.name);
  console.log('Connected to ATLAS:', atlasConn.name);

  for (const name of COLLECTIONS) {
    const docs = await localConn.db.collection(name).find({}).toArray();
    if (docs.length === 0) {
      console.log(`  ${name}: 0 documents (skipped)`);
      continue;
    }

    const target = atlasConn.db.collection(name);
    const ops = docs.map((doc) => ({
      replaceOne: {
        filter: { _id: doc._id },
        replacement: doc,
        upsert: true,
      },
    }));
    await target.bulkWrite(ops, { ordered: false });
    console.log(`  ${name}: synced ${docs.length} document(s)`);
  }

  console.log('\nMIGRATION COMPLETE!');
  console.log('Atlas lessons count:', await atlasConn.db.collection('lessons').countDocuments({}));
  console.log('Atlas vocab count:  ', await atlasConn.db.collection('vocabularies').countDocuments({}));

  await localConn.close();
  await atlasConn.close();
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
