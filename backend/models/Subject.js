'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Subject extends Model {}

  Subject.init(
    {
      name: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: { notEmpty: true },
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      iconName: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: 'book',
      },
    },
    {
      sequelize,
      modelName: 'Subject',
    }
  );

  return Subject;
};
