require('dotenv').config();

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');

const tutorRoutes = require('./routes/tutorRoutes');
const studentRoutes = require('./routes/studentRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const materialRoutes = require('./routes/materialRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);

app.use(helmet());

app.use(
  cors({
    origin: (origin, callback) =>
      callback(null, !origin || require('./config/origins').isAllowedOrigin(origin)),
    credentials: true,
  })
);

morgan.token('safe-url', (req) => req.originalUrl.split('?')[0]);

app.use(morgan(':method :safe-url :status :response-time ms'));

app.use(express.json());

app.use(express.urlencoded({ extended: false }));

app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.get('/ready', async (_req, res) => {
  try {
    const mongo = require('./config/mongo');

    if (mongo.connection.readyState !== 1) return res.status(503).json({ status: 'unavailable' });

    await Promise.all([
      require('./models').sequelize.authenticate(),
      mongo.connection.db.admin().ping(),
    ]);
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

app.use('/api/auth', require('./routes/authRoutes'));

app.get('/api/avatars/:key', require('./services/avatars').get);
app.post(
  '/api/profile/avatar',
  require('./middleware/auth').authenticate,
  require('./services/cookies').originOnly,
  require('express-rate-limit').rateLimit({ windowMs: 60000, limit: 15 }),
  require('./services/avatars').upload,
  require('./services/avatars').save
);
app.delete(
  '/api/profile/avatar',
  require('./middleware/auth').authenticate,
  require('./services/cookies').origin,
  require('./services/avatars').remove
);

app.use('/api/admin', require('./routes/adminRoutes'));

app.get(
  '/api/dashboard',
  require('./middleware/auth').authenticate,
  require('./controllers/dashboardController').get
);

app.get(
  '/api/profile',
  require('./middleware/auth').authenticate,
  require('./controllers/profileController').get
);

app.patch(
  '/api/profile',
  require('./middleware/auth').authenticate,
  require('./services/cookies').origin,
  require('./controllers/profileController').update
);

app.use('/api', require('./routes/documentRoutes'));

app.use('/api', require('./routes/lessonWorkspaceRoutes'));

app.use('/api', require('./routes/recordingRoutes'));

app.use('/api/materials', require('./routes/uploadRoutes'));

app.get('/api/tutors/options', require('./controllers/tutorController').options);

app.use('/api', require('./middleware/validate'));

app.use('/api', require('./middleware/access').authorize);

app.use('/api/subjects', subjectRoutes);

app.use('/api/tutors', tutorRoutes);

app.use('/api/students', studentRoutes);

app.use('/api/lessons', lessonRoutes);

app.use('/api/bookings', bookingRoutes);

app.use('/api/materials', materialRoutes);

app.use(notFound);

app.use(errorHandler);

module.exports = app;
