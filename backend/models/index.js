'use strict';
const { Sequelize, DataTypes } = require('sequelize');
const config = require('../config/database')[process.env.NODE_ENV || 'development'];

const sequelize = config.use_env_variable
  ? new Sequelize(process.env[config.use_env_variable], config)
  : new Sequelize(config.database, config.username, config.password, config);

const User     = require('./User')(sequelize, DataTypes);
const Subject  = require('./Subject')(sequelize, DataTypes);
const Tutor    = require('./Tutor')(sequelize, DataTypes);
const Student  = require('./Student')(sequelize, DataTypes);
const Lesson   = require('./Lesson')(sequelize, DataTypes);
const Booking  = require('./Booking')(sequelize, DataTypes);
const Material = require('./Material')(sequelize, DataTypes);

// User ↔ Tutor / Student
User.hasOne(Tutor,    { foreignKey: 'userId', as: 'tutorProfile'   });
Tutor.belongsTo(User, { foreignKey: 'userId', as: 'user'           });
User.hasOne(Student,     { foreignKey: 'userId', as: 'studentProfile' });
Student.belongsTo(User,  { foreignKey: 'userId', as: 'user'           });

// Subject → Tutor / Lesson / Material
Subject.hasMany(Tutor,    { foreignKey: 'subjectId', as: 'tutors'    });
Tutor.belongsTo(Subject,  { foreignKey: 'subjectId', as: 'subject'   });
Subject.hasMany(Lesson,   { foreignKey: 'subjectId', as: 'lessons'   });
Lesson.belongsTo(Subject, { foreignKey: 'subjectId', as: 'subject'   });
Subject.hasMany(Material, { foreignKey: 'subjectId', as: 'materials' });
Material.belongsTo(Subject, { foreignKey: 'subjectId', as: 'subject' });

// Tutor → Lesson / Booking / Material
Tutor.hasMany(Lesson,    { foreignKey: 'tutorId', as: 'lessons'   });
Lesson.belongsTo(Tutor,  { foreignKey: 'tutorId', as: 'tutor'     });
Tutor.hasMany(Booking,   { foreignKey: 'tutorId', as: 'bookings'  });
Booking.belongsTo(Tutor, { foreignKey: 'tutorId', as: 'tutor'     });
Tutor.hasMany(Material,  { foreignKey: 'tutorId', as: 'materials' });
Material.belongsTo(Tutor, { foreignKey: 'tutorId', as: 'tutor'    });

// Student → Lesson / Booking
Student.hasMany(Lesson,    { foreignKey: 'studentId', as: 'lessons'  });
Lesson.belongsTo(Student,  { foreignKey: 'studentId', as: 'student'  });
Student.hasMany(Booking,   { foreignKey: 'studentId', as: 'bookings' });
Booking.belongsTo(Student, { foreignKey: 'studentId', as: 'student'  });

Subject.hasMany(Booking, { foreignKey: 'subjectId', as: 'bookings' });
Booking.belongsTo(Subject, { foreignKey: 'subjectId', as: 'subject' });
User.hasMany(Student, { foreignKey: 'parentId', as: 'children' });
Student.belongsTo(User, { foreignKey: 'parentId', as: 'parent' });
Booking.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson' });

// Lesson → Material
Lesson.hasMany(Material,   { foreignKey: 'lessonId', as: 'materials' });
Material.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson'    });

module.exports = {
  sequelize, Sequelize,
  User, Subject, Tutor, Student, Lesson, Booking, Material,
};
