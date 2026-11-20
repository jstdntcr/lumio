'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Subjects', {
      id:          { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:        { type: Sequelize.STRING,  allowNull: false, unique: true },
      description: { type: Sequelize.TEXT,    allowNull: true },
      iconName:    { type: Sequelize.STRING,  allowNull: true, defaultValue: 'book' },
      createdAt:   { type: Sequelize.DATE,    allowNull: false },
      updatedAt:   { type: Sequelize.DATE,    allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('Subjects');
  },
};
