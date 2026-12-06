'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Student extends Model {}

  Student.init(
    {
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: { notEmpty: true },
      },
      grade: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: { min: 1, max: 11 },
      },
      phone: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      goal: {
        type: DataTypes.TEXT,
        allowNull: true,
        validate: { len: [0, 2000] },
      },
    },
    {
      sequelize,
      modelName: 'Student',
    }
  );

  return Student;
};
