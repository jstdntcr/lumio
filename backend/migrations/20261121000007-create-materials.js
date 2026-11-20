'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Materials', {
      id:          { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      tutorId:     { type: Sequelize.INTEGER, allowNull: true,
                     references: { model: 'Tutors', key: 'id' }, onDelete: 'SET NULL' },
      subjectId:   { type: Sequelize.INTEGER, allowNull: true,
                     references: { model: 'Subjects', key: 'id' }, onDelete: 'SET NULL' },
      lessonId:    { type: Sequelize.INTEGER, allowNull: true,
                     references: { model: 'Lessons', key: 'id' }, onDelete: 'SET NULL' },
      title:       { type: Sequelize.STRING,  allowNull: false },
      description: { type: Sequelize.TEXT,    allowNull: true },
      type:        { type: Sequelize.STRING,  allowNull: false, defaultValue: 'file' },
      fileUrl:     { type: Sequelize.STRING,  allowNull: false },
      fileName:    { type: Sequelize.STRING,  allowNull: true },
      mimeType:    { type: Sequelize.STRING,  allowNull: true },
      fileSize:    { type: Sequelize.INTEGER, allowNull: true },
      createdAt:   { type: Sequelize.DATE,    allowNull: false },
      updatedAt:   { type: Sequelize.DATE,    allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('Materials');
  },
};
