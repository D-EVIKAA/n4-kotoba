const connectDB = require('../server/config/db');
const { createApp } = require('../server/server');

const app = createApp();

module.exports = async (req, res) => {
  try {
    await connectDB(process.env.MONGODB_URI);
  } catch (err) {
    console.error('MongoDB connection error in Vercel function:', err.message);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        success: false,
        message: 'Database connection failed: ' + err.message,
      })
    );
    return;
  }
  return app(req, res);
};
