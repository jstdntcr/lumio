'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Lesson extends Model {}

  Lesson.init(
    {
      tutorId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      subjectId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      topic: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: { notEmpty: true },
      },
      scheduledAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      durationMinutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 60,
        validate: { min: 15 },
      },
      status: {
        type: DataTypes.ENUM('planned', 'done', 'cancelled'),
        allowNull: false,
        defaultValue: 'planned',
      },
      meetingLink: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: 'Lesson',
    }
  );

  return Lesson;
};
