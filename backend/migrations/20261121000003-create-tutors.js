'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Tutors', {
      id:              { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      userId:          { type: Sequelize.INTEGER, allowNull: false, unique: true,
                         references: { model: 'Users', key: 'id' }, onDelete: 'CASCADE' },
      subjectId:       { type: Sequelize.INTEGER, allowNull: true,
                         references: { model: 'Subjects', key: 'id' }, onDelete: 'SET NULL' },
      name:            { type: Sequelize.STRING,  allowNull: false },
      bio:             { type: Sequelize.TEXT,    allowNull: true },
      hourlyRate:      { type: Sequelize.INTEGER, allowNull: true },
      city:            { type: Sequelize.STRING,  allowNull: true },
      experienceYears: { type: Sequelize.INTEGER, allowNull: true },
      rating:          { type: Sequelize.FLOAT,   allowNull: false, defaultValue: 0 },
      reviewCount:     { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      photoUrl:        { type: Sequelize.STRING,  allowNull: true },
      phone:           { type: Sequelize.STRING,  allowNull: true },
      isActive:        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt:       { type: Sequelize.DATE,    allowNull: false },
      updatedAt:       { type: Sequelize.DATE,    allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('Tutors');
  },
};
