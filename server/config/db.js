const mongoose = require('mongoose');

async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/n4_kotoba';
  mongoose.set('strictQuery', true);

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!global.__n4KotobaMongoPromise) {
    global.__n4KotobaMongoPromise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: 12000,
        maxPoolSize: 5,
      })
      .then((m) => m.connection)
      .catch((err) => {
        global.__n4KotobaMongoPromise = null;
        throw err;
      });
  }

  return global.__n4KotobaMongoPromise;
}

module.exports = connectDB;
