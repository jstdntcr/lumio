'use strict';

const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Material extends Model {}

  Material.init(
    {
      storageKey: { type: DataTypes.STRING, allowNull: true, unique: true },
      uploadedBy: { type: DataTypes.INTEGER, allowNull: true },
      title: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: { notEmpty: true },
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      type: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'file',
        comment: 'file | link | video',
      },
      fileUrl: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      fileName: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      mimeType: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      fileSize: {
        type: DataTypes.INTEGER,
        allowNull: true,
        comment: 'Size in bytes',
      },
      tutorId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      subjectId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: 'Material',
      defaultScope: { attributes: { exclude: ['storageKey'] } },
      scopes: { withStorage: { attributes: {} } },
    }
  );

  return Material;
};
