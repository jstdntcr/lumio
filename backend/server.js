require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const morgan  = require('morgan');
const helmet  = require('helmet');
const path    = require('path');

const tutorRoutes    = require('./routes/tutorRoutes');
const studentRoutes  = require('./routes/studentRoutes');
const subjectRoutes  = require('./routes/subjectRoutes');
const lessonRoutes   = require('./routes/lessonRoutes');
const bookingRoutes  = require('./routes/bookingRoutes');
const materialRoutes = require('./routes/materialRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const db = require('./models');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || '*', credentials: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/health', (_req, res) =>
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
);

app.use('/api/subjects',  subjectRoutes);
app.use('/api/tutors',    tutorRoutes);
app.use('/api/students',  studentRoutes);
app.use('/api/lessons',   lessonRoutes);
app.use('/api/bookings',  bookingRoutes);
app.use('/api/materials', materialRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function start() {
  try {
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
