'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class User extends Model {}

  User.init({
    name: { type: DataTypes.STRING, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    passwordHash: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    googleId: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },
    avatarUrl: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    role: {
      type: DataTypes.ENUM('admin', 'tutor', 'student', 'parent'),
      allowNull: false,
      defaultValue: 'student',
    },
    refreshToken: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    locale: {
      type: DataTypes.STRING(5),
      allowNull: false,
      defaultValue: 'ru',
    },
    currency: {
      type: DataTypes.STRING(5),
      allowNull: false,
      defaultValue: 'BYN',
    },
  }, {
    sequelize,
    modelName: 'User',
    defaultScope: {
      attributes: { exclude: ['passwordHash', 'refreshToken', 'googleId', 'tokenVersion'] },
    },
    scopes: {
      withSecrets: { attributes: {} },
    },
  });

  return User;
};
