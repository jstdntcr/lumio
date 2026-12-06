'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Users', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      email: { type: Sequelize.STRING, allowNull: false, unique: true },
      passwordHash: { type: Sequelize.STRING, allowNull: true },
      googleId: { type: Sequelize.STRING, allowNull: true, unique: true },
      avatarUrl: { type: Sequelize.STRING, allowNull: true },
      role: {
        type: Sequelize.ENUM('admin', 'tutor', 'student', 'parent'),
        allowNull: false,
        defaultValue: 'student',
      },
      refreshToken: { type: Sequelize.TEXT, allowNull: true },
      locale: {
        type: Sequelize.STRING(5),
        allowNull: false,
        defaultValue: 'ru',
      },
      currency: {
        type: Sequelize.STRING(5),
        allowNull: false,
        defaultValue: 'BYN',
      },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('Users');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Users_role";');
  },
};
