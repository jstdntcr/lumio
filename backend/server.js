require('dotenv').config();
const app = require('./app');
const db = require('./models');
const PORT = process.env.PORT || 5000;

async function start() {
  try {
    require('./config/auth')();
    await db.sequelize.authenticate();
    console.log('✓ PostgreSQL connected');
    app.listen(PORT, () =>
      console.log(`✓ Server running → http://localhost:${PORT}`)
    );
  } catch (err) {
    console.error('✗ Startup error:', err.message);
    process.exit(1);
  }
}

start();
