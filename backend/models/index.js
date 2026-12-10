'use strict';

const { Sequelize, DataTypes } = require('sequelize');
const config = require('../config/database')[process.env.NODE_ENV || 'development'];

const sequelize = config.use_env_variable
  ? new Sequelize(process.env[config.use_env_variable], config)
  : new Sequelize(config.database, config.username, config.password, config);

const User = require('./User')(sequelize, DataTypes);
const Subject = require('./Subject')(sequelize, DataTypes);
const Tutor = require('./Tutor')(sequelize, DataTypes);
const Student = require('./Student')(sequelize, DataTypes);
const Lesson = require('./Lesson')(sequelize, DataTypes);
const Booking = require('./Booking')(sequelize, DataTypes);
const Material = require('./Material')(sequelize, DataTypes);
const EmailOutbox = require('./EmailOutbox')(sequelize, DataTypes);
const PendingRegistration = require('./PendingRegistration')(sequelize, DataTypes);
const HomeworkSubmission = require('./HomeworkSubmission')(sequelize, DataTypes);
const LessonBoardItem = require('./LessonBoardItem')(sequelize, DataTypes);
const LessonQuiz = require('./LessonQuiz')(sequelize, DataTypes);
const QuizAttempt = require('./QuizAttempt')(sequelize, DataTypes);
QuizAttempt.belongsTo(User, { foreignKey: 'studentUserId', as: 'student' });
HomeworkSubmission.belongsTo(User, { foreignKey: 'studentUserId', as: 'student' });
Material.belongsTo(User, { foreignKey: 'uploadedBy', as: 'uploader' });

// User ↔ Tutor / Student
User.hasOne(Tutor, { foreignKey: 'userId', as: 'tutorProfile' });

Tutor.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasOne(Student, { foreignKey: 'userId', as: 'studentProfile' });

Student.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Subject → Tutor / Lesson / Material
Subject.hasMany(Lesson, { foreignKey: 'subjectId', as: 'lessons' });

Lesson.belongsTo(Subject, { foreignKey: 'subjectId', as: 'subject' });

Subject.hasMany(Material, { foreignKey: 'subjectId', as: 'materials' });

Material.belongsTo(Subject, { foreignKey: 'subjectId', as: 'subject' });

// Tutor → Lesson / Booking / Material
Tutor.hasMany(Lesson, { foreignKey: 'tutorId', as: 'lessons' });

Lesson.belongsTo(Tutor, { foreignKey: 'tutorId', as: 'tutor' });

Tutor.hasMany(Booking, { foreignKey: 'tutorId', as: 'bookings' });

Booking.belongsTo(Tutor, { foreignKey: 'tutorId', as: 'tutor' });

Tutor.hasMany(Material, { foreignKey: 'tutorId', as: 'materials' });

Material.belongsTo(Tutor, { foreignKey: 'tutorId', as: 'tutor' });

// Student → Booking
Student.hasMany(Booking, { foreignKey: 'studentId', as: 'bookings' });

Booking.belongsTo(Student, { foreignKey: 'studentId', as: 'student' });

Subject.hasMany(Booking, { foreignKey: 'subjectId', as: 'bookings' });

Booking.belongsTo(Subject, { foreignKey: 'subjectId', as: 'subject' });

Booking.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson' });

// Many-to-many links

const LessonStudents = sequelize.define(
  'LessonStudents',
  {
    lessonId: { type: DataTypes.INTEGER, primaryKey: true },
    studentId: { type: DataTypes.INTEGER, primaryKey: true },
  },
  { timestamps: false, freezeTableName: true }
);

Lesson.belongsToMany(Student, {
  through: LessonStudents,
  foreignKey: 'lessonId',
  otherKey: 'studentId',
  as: 'students',
});

Student.belongsToMany(Lesson, {
  through: LessonStudents,
  foreignKey: 'studentId',
  otherKey: 'lessonId',
  as: 'lessons',
});

const TutorSubjects = sequelize.define(
  'TutorSubjects',
  {
    tutorId: { type: DataTypes.INTEGER, primaryKey: true },
    subjectId: { type: DataTypes.INTEGER, primaryKey: true },
  },
  { timestamps: false, freezeTableName: true }
);

Tutor.belongsToMany(Subject, {
  through: TutorSubjects,
  foreignKey: 'tutorId',
  otherKey: 'subjectId',
  as: 'subjects',
});

Subject.belongsToMany(Tutor, {
  through: TutorSubjects,
  foreignKey: 'subjectId',
  otherKey: 'tutorId',
  as: 'tutors',
});

const LessonMaterials = sequelize.define(
  'LessonMaterials',
  {
    materialId: { type: DataTypes.INTEGER, primaryKey: true },
    lessonId: { type: DataTypes.INTEGER, primaryKey: true },
  },
  { timestamps: false, freezeTableName: true }
);

Material.belongsToMany(Lesson, {
  through: LessonMaterials,
  foreignKey: 'materialId',
  otherKey: 'lessonId',
  as: 'lessons',
});

Lesson.belongsToMany(Material, {
  through: LessonMaterials,
  foreignKey: 'lessonId',
  otherKey: 'materialId',
  as: 'materials',
});

const StudentParents = sequelize.define(
  'StudentParents',
  {
    studentId: { type: DataTypes.INTEGER, primaryKey: true },
    parentId: { type: DataTypes.INTEGER, primaryKey: true },
  },
  { timestamps: false, freezeTableName: true }
);

Student.belongsToMany(User, {
  through: StudentParents,
  foreignKey: 'studentId',
  otherKey: 'parentId',
  as: 'parents',
});

User.belongsToMany(Student, {
  through: StudentParents,
  foreignKey: 'parentId',
  otherKey: 'studentId',
  as: 'children',
});

Lesson.hasMany(Booking, { foreignKey: 'lessonId', as: 'bookings' });

module.exports = {
  sequelize,
  Sequelize,
  User,
  Subject,
  Tutor,
  Student,
  Lesson,
  Booking,
  Material,
  EmailOutbox,
  PendingRegistration,
  HomeworkSubmission,
  LessonBoardItem,
  LessonQuiz,
  QuizAttempt,
};
